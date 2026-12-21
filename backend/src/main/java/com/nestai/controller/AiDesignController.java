package com.nestai.controller;

import java.nio.file.Path;
import java.time.Duration;

import org.springframework.core.io.FileSystemResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.nestai.dto.AiStatusResponse;
import com.nestai.dto.GenerateDesignRequest;
import com.nestai.dto.GenerationJobResponse;
import com.nestai.service.DesignGenerationService;
import com.nestai.service.ImageStorageService;

import jakarta.validation.Valid;

/**
 * AI design endpoints. The business logic lives in {@link DesignGenerationService}.
 *
 * <pre>
 * GET  /api/v1/ai/status                         is real generation available?
 * POST /api/v1/rooms/{roomId}/designs/generate   multipart: "request" (JSON) + optional "photo"
 * GET  /api/v1/generation-jobs/{jobId}           poll job status / results
 * GET  /api/v1/generation-jobs/{jobId}/events    live updates incl. partial previews (SSE)
 * GET  /api/v1/design-images/{file}              generated image (JPEG)
 * </pre>
 */
@RestController
@RequestMapping("/api/v1")
@Validated
public class AiDesignController {

    private final DesignGenerationService generation;
    private final ImageStorageService storage;

    public AiDesignController(DesignGenerationService generation, ImageStorageService storage) {
        this.generation = generation;
        this.storage = storage;
    }

    @GetMapping("/ai/status")
    public AiStatusResponse status() {
        return generation.status();
    }

    @PostMapping(path = "/rooms/{roomId}/designs/generate", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<GenerationJobResponse> generate(
            @PathVariable String roomId,
            @Valid @RequestPart("request") GenerateDesignRequest request,
            @RequestPart(value = "photo", required = false) MultipartFile photo) {
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(generation.start(request, photo));
    }

    @GetMapping("/generation-jobs/{jobId}")
    public GenerationJobResponse job(@PathVariable String jobId) {
        return generation.get(jobId);
    }

    /** Real-time updates (Server-Sent Events): a "job" event with the full status on every change. */
    @GetMapping(path = "/generation-jobs/{jobId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> jobEvents(@PathVariable String jobId) {
        SseEmitter emitter = generation.subscribe(jobId);
        if (emitter == null) {
            // Too many live streams: refuse and close the connection so it is freed at once.
            // The browser falls back to polling GET /generation-jobs/{jobId}.
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).header("Connection", "close").header("Retry-After", "5").build();
        }
        return ResponseEntity.ok(emitter);
    }

    @GetMapping("/design-images/{file}")
    public ResponseEntity<FileSystemResource> image(@PathVariable String file) {
        Path path = storage.resolve(file);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate().immutable())
                .body(new FileSystemResource(path));
    }
}
