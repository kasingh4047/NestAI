package com.nestai.service;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Semaphore;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.nestai.config.AiProperties;
import com.nestai.dto.AiStatusResponse;
import com.nestai.dto.GenerateDesignRequest;
import com.nestai.dto.GenerationJobResponse;
import com.nestai.dto.GenerationJobResponse.DesignConcept;
import com.nestai.dto.GenerationJobResponse.JobStatus;
import com.nestai.dto.GenerationJobResponse.VariantProgress;
import com.nestai.dto.GenerationJobResponse.VariantStatus;
import com.nestai.exception.AiProviderException;
import com.nestai.exception.ApiException;
import com.nestai.service.DesignPromptBuilder.Variant;

/**
 * Runs design generation as background jobs: QUEUED → PROCESSING → COMPLETED / FAILED.
 * Each job draws three variants in parallel. While an image is being drawn, OpenAI streams partial
 * previews; each one is saved and pushed to subscribed browsers immediately (Server-Sent Events),
 * so customers watch the designs appear in real time. Jobs are kept in memory for an hour
 * (they move to the generation_jobs table when the database arrives in Phase 2).
 */
@Service
public class DesignGenerationService {

    private static final Logger log = LoggerFactory.getLogger(DesignGenerationService.class);
    private static final Duration JOB_TTL = Duration.ofHours(1);
    private static final Duration STREAM_TIMEOUT = Duration.ofMinutes(6);
    /**
     * Live-update limits. Every open stream holds one of the server's connections until the job ends or the
     * timeout fires, even if the browser has gone away, so without a cap a script opening ~8,000 streams locks
     * every visitor out (stress test, 4 Dec 2026). A refused browser falls back to polling.
     */
    static final int MAX_STREAMS_PER_JOB = 5;
    static final int MAX_STREAMS_TOTAL = 200;
    private final java.util.concurrent.atomic.AtomicInteger openStreams = new java.util.concurrent.atomic.AtomicInteger();

    private final AiProperties props;
    private final List<ImageGenerator> generators;
    private final DesignPromptBuilder prompts;
    private final ImageStorageService storage;
    private final PhotoPreparationService photos;
    private final ExecutorService executor;
    private final Semaphore slots;
    private final Map<String, Job> jobs = new ConcurrentHashMap<>();

    public DesignGenerationService(AiProperties props, List<ImageGenerator> generators, DesignPromptBuilder prompts, ImageStorageService storage,
            PhotoPreparationService photos, ExecutorService aiExecutor) {
        this.props = props;
        this.generators = generators;
        this.prompts = prompts;
        this.storage = storage;
        this.photos = photos;
        this.executor = aiExecutor;
        this.slots = new Semaphore(Math.max(1, props.maxConcurrentJobs()));
    }

    /**
     * The image service to use. nestai.ai.provider = openai | cloudflare picks one explicitly;
     * auto (default) uses the first configured of OpenAI, Gemini, then the free Cloudflare service.
     */
    ImageGenerator active() {
        String wanted = props.provider() == null ? "auto" : props.provider().trim().toLowerCase(java.util.Locale.ROOT);
        if (!"auto".equals(wanted) && !wanted.isEmpty()) {
            return generators.stream().filter(g -> g.id().equals(wanted)).findFirst()
                    .orElseThrow(() -> new IllegalStateException("Unknown nestai.ai.provider: " + wanted));
        }
        for (String id : List.of("openai", "gemini", "cloudflare")) {
            var configured = generators.stream().filter(g -> g.id().equals(id) && g.isConfigured()).findFirst();
            if (configured.isPresent()) return configured.get();
        }
        return generators.stream().filter(g -> g.id().equals("gemini")).findFirst()
                .or(() -> generators.stream().filter(g -> g.id().equals("openai")).findFirst())
                .orElseThrow();
    }

    public AiStatusResponse status() {
        ImageGenerator g = active();
        if (!g.isConfigured()) {
            String reason = "auto".equalsIgnoreCase(String.valueOf(props.provider()))
                    ? "No AI image service is configured on the server (add a Gemini API key, a free Cloudflare Workers AI token, or an OpenAI key)."
                    : g.notConfiguredReason();
            return new AiStatusResponse(false, g.provider(), g.model(), reason, g.free(), g.supportsPhoto());
        }
        return new AiStatusResponse(true, g.provider(), g.model(), null, g.free(), g.supportsPhoto());
    }

    public GenerationJobResponse start(GenerateDesignRequest request, MultipartFile photo) {
        ImageGenerator generator = active();
        if (!generator.isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI image generation is not configured on the server.");
        }
        boolean fromPhoto = "photo".equals(request.mode());
        byte[] checked = fromPhoto ? photos.prepare(photo) : null; // validate before using a slot
        byte[] png = generator.supportsPhoto() ? checked : null;
        purgeExpired();
        if (!slots.tryAcquire()) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Other designs are being generated right now. Please try again in a minute.");
        }
        Job job = new Job(UUID.randomUUID().toString(), request, generator, generator.previewStages());
        if (fromPhoto && png == null) {
            job.warning = "The free AI service can't redesign photos, so these concepts were drawn from your room details and style.";
        }
        jobs.put(job.id, job);
        CompletableFuture.runAsync(() -> run(job, png), executor).whenComplete((ok, err) -> {
            slots.release();
            if (err != null) {
                log.error("Job {} crashed", job.id, err);
                job.fail("Design generation failed. Please try again.");
            }
        });
        return job.snapshot();
    }

    public GenerationJobResponse get(String jobId) {
        return job(jobId).snapshot();
    }

    /**
     * Live updates for one job: an initial snapshot, then one "job" event per change until it finishes.
     * Returns null when the per-job or server-wide stream limit is reached; the caller answers 429.
     */
    public SseEmitter subscribe(String jobId) {
        Job job = job(jobId);
        if (job.listeners.size() >= MAX_STREAMS_PER_JOB) {
            return null;
        }
        if (openStreams.incrementAndGet() > MAX_STREAMS_TOTAL) {
            openStreams.decrementAndGet();
            return null;
        }
        SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT.toMillis());
        java.util.concurrent.atomic.AtomicBoolean released = new java.util.concurrent.atomic.AtomicBoolean();
        Runnable release = () -> {
            job.listeners.remove(emitter);
            if (released.compareAndSet(false, true)) {
                openStreams.decrementAndGet();
            }
        };
        job.listeners.add(emitter);
        emitter.onCompletion(release);
        emitter.onTimeout(release);
        emitter.onError(e -> release.run());
        job.push(emitter);
        if (job.status == JobStatus.COMPLETED || job.status == JobStatus.FAILED) {
            emitter.complete(); // already finished: the snapshot above is the last event, don't hold the line
        }
        return emitter;
    }

    private Job job(String jobId) {
        Job job = jobs.get(jobId);
        if (job == null) {
            throw ApiException.notFound("This generation job has expired or does not exist.");
        }
        return job;
    }

    private void run(Job job, byte[] png) {
        job.status = JobStatus.PROCESSING;
        job.changed();
        List<CompletableFuture<Void>> futures = new ArrayList<>();
        for (VariantState v : job.variants) {
            futures.add(CompletableFuture.runAsync(() -> renderVariant(job, v, png), executor));
        }
        futures.forEach(CompletableFuture::join); // renderVariant never throws

        List<VariantState> failed = job.variants.stream().filter(v -> v.status == VariantStatus.FAILED).toList();
        if (failed.size() == job.variants.size()) {
            job.fail(failed.get(0).error);
        } else {
            if (!failed.isEmpty()) {
                String failure = failed.size() + " of " + job.variants.size() + " concepts could not be generated: " + failed.get(0).error;
                job.warning = job.warning == null ? failure : job.warning + " " + failure;
            }
            job.status = JobStatus.COMPLETED;
            job.changed();
            job.completeListeners();
        }
        log.info("Job {} finished: {}", job.id, job.status);
    }

    private void renderVariant(Job job, VariantState v, byte[] png) {
        v.status = VariantStatus.RENDERING;
        job.changed();
        try {
            String prompt = prompts.build(job.request, v.variant, png != null);
            ImageGenerator.PartialListener onPartial = (index, jpeg) -> {
                String file = storage.saveJpeg(jpeg);
                job.partialFiles.add(file);
                v.previewUrl = "/api/v1/design-images/" + file;
                v.stage = Math.max(v.stage, index + 1);
                job.changed();
            };
            byte[] jpeg = png != null ? job.generator.edit(prompt, png, onPartial) : job.generator.generate(prompt, onPartial);
            String file = storage.saveJpeg(jpeg);
            String url = "/api/v1/design-images/" + file;
            v.previewUrl = url;
            v.stage = job.totalStages;
            v.design = new DesignConcept(UUID.randomUUID().toString(), v.key, v.title, job.request.style(), v.variant.summary(), url);
            v.status = VariantStatus.DONE;
        } catch (AiProviderException e) {
            log.warn("Variant {} failed for job {}: {}", v.key, job.id, e.getMessage());
            v.error = e.getUserMessage();
            v.status = VariantStatus.FAILED;
        } catch (RuntimeException e) {
            log.error("Variant {} failed for job {}", v.key, job.id, e);
            v.error = "This concept could not be generated.";
            v.status = VariantStatus.FAILED;
        }
        job.changed();
    }

    private void purgeExpired() {
        Instant cutoff = Instant.now().minus(JOB_TTL);
        jobs.values().removeIf(j -> {
            if (j.createdAt.isAfter(cutoff)) {
                return false;
            }
            j.partialFiles.forEach(storage::delete); // final images stay; previews are temporary
            return true;
        });
    }

    // ---------------------------------------------------------------- state

    private static final class VariantState {
        final Variant variant;
        final String key;
        final String title;
        volatile VariantStatus status = VariantStatus.WAITING;
        volatile String previewUrl;
        volatile int stage;
        volatile String error;
        volatile DesignConcept design;

        VariantState(Variant variant, GenerateDesignRequest request) {
            this.variant = variant;
            this.key = variant.name().toLowerCase();
            this.title = variant.label() + " " + request.style() + " " + request.room().type();
        }
    }

    private static final class Job {
        final String id;
        final GenerateDesignRequest request;
        final int totalStages;
        final ImageGenerator generator;
        final Instant createdAt = Instant.now();
        final List<VariantState> variants;
        final List<String> partialFiles = new CopyOnWriteArrayList<>();
        final List<SseEmitter> listeners = new CopyOnWriteArrayList<>();
        volatile JobStatus status = JobStatus.QUEUED;
        volatile String error;
        volatile String warning;

        Job(String id, GenerateDesignRequest request, ImageGenerator generator, int totalStages) {
            this.generator = generator;
            this.id = id;
            this.request = request;
            this.totalStages = totalStages;
            this.variants = java.util.Arrays.stream(Variant.values()).map(v -> new VariantState(v, request)).toList();
        }

        void fail(String message) {
            error = message;
            status = JobStatus.FAILED;
            changed();
            completeListeners();
        }

        GenerationJobResponse snapshot() {
            List<VariantProgress> progress = variants.stream()
                    .map(v -> new VariantProgress(v.key, v.title, v.variant.summary(), v.status, v.previewUrl, v.stage, totalStages, v.error))
                    .toList();
            List<DesignConcept> designs = status == JobStatus.COMPLETED
                    ? variants.stream().filter(v -> v.design != null).map(v -> v.design).toList()
                    : null;
            return new GenerationJobResponse(id, status, progress(), error, warning, generator.provider(), generator.model(), createdAt, progress, designs);
        }

        /** Each variant moves through waiting → previews → final; overall progress is their average. */
        private int progress() {
            return switch (status) {
                case QUEUED -> 2;
                case COMPLETED -> 100;
                case FAILED -> 0;
                case PROCESSING -> {
                    double sum = 0;
                    for (VariantState v : variants) {
                        sum += switch (v.status) {
                            case WAITING -> 0;
                            case RENDERING -> 0.1 + 0.8 * v.stage / totalStages;
                            case DONE, FAILED -> 1;
                        };
                    }
                    yield (int) Math.min(97, Math.round(5 + 92 * sum / variants.size()));
                }
            };
        }

        void changed() {
            for (SseEmitter emitter : listeners) {
                push(emitter);
            }
        }

        void push(SseEmitter emitter) {
            try {
                emitter.send(SseEmitter.event().name("job").data(snapshot(), MediaType.APPLICATION_JSON));
            } catch (IOException | IllegalStateException e) {
                listeners.remove(emitter); // browser went away
            }
        }

        void completeListeners() {
            for (SseEmitter emitter : listeners) {
                emitter.complete();
            }
            listeners.clear();
        }
    }
}
