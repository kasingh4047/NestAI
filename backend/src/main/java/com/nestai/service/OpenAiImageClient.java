package com.nestai.service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.util.Base64;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.nestai.config.AiProperties;
import com.nestai.exception.AiProviderException;

import tools.jackson.databind.ObjectMapper;

/**
 * Minimal client for the OpenAI Images API (POST /images/generations and /images/edits, JSON bodies).
 * GPT Image models always return base64 image data in data[0].b64_json.
 * The API key is sent only in the Authorization header and is never logged.
 */
@Component
public class OpenAiImageClient implements ImageGenerator {

    private static final Logger log = LoggerFactory.getLogger(OpenAiImageClient.class);
    private static final int MAX_ATTEMPTS = 2;

    private final AiProperties props;
    private final ObjectMapper json;
    private final HttpClient http;

    public OpenAiImageClient(AiProperties props, ObjectMapper json) {
        this.props = props;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(15)).build();
    }

    @Override
    public String id() {
        return "openai";
    }

    @Override
    public String provider() {
        return "OpenAI";
    }

    @Override
    public String model() {
        return props.imageModel();
    }

    @Override
    public boolean isConfigured() {
        return props.isConfigured();
    }

    @Override
    public String notConfiguredReason() {
        return "No OpenAI API key is configured on the server.";
    }

    @Override
    public boolean supportsPhoto() {
        return true;
    }

    @Override
    public int previewStages() {
        return Math.max(0, props.partialImages()) + 1;
    }

    @Override
    public boolean free() {
        return false;
    }

    /** Text-to-image. Streams partial previews to {@code listener}; returns the final JPEG bytes. */
    @Override
    public byte[] generate(String prompt, PartialListener listener) {
        boolean stream = props.partialImages() > 0;
        var body = new GenerationRequest(props.imageModel(), prompt, 1, props.imageSize(), props.imageQuality(), "jpeg", props.outputCompression(),
                stream ? Boolean.TRUE : null, stream ? props.partialImages() : null);
        return call("/images/generations", body, stream, listener);
    }

    /** Redesigns the supplied room photo (PNG bytes). Streams partial previews; returns the final JPEG bytes. */
    @Override
    public byte[] edit(String prompt, byte[] pngPhoto, PartialListener listener) {
        boolean stream = props.partialImages() > 0;
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(pngPhoto);
        var body = new EditRequest(props.imageModel(), prompt, List.of(new ImageRef(dataUrl)), 1, props.imageSize(), props.imageQuality(), "jpeg",
                props.outputCompression(), stream ? Boolean.TRUE : null, stream ? props.partialImages() : null);
        return call("/images/edits", body, stream, listener);
    }

    private byte[] call(String path, Object body, boolean stream, PartialListener listener) {
        String payload = json.writeValueAsString(body);
        HttpRequest request = HttpRequest.newBuilder(URI.create(stripSlash(props.openaiBaseUrl()) + path))
                .timeout(props.requestTimeout())
                .header("Authorization", "Bearer " + props.openaiApiKey())
                .header("Content-Type", "application/json")
                .header("Accept", stream ? "text/event-stream" : "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();

        AiProviderException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            boolean[] sawPartial = {false};
            try {
                if (stream) {
                    HttpResponse<Stream<String>> response = http.send(request, HttpResponse.BodyHandlers.ofLines());
                    if (response.statusCode() / 100 == 2) {
                        return readEventStream(response.body(), (i, img) -> {
                            sawPartial[0] = true;
                            listener.onPartial(i, img);
                        });
                    }
                    last = toException(response.statusCode(), response.body().collect(Collectors.joining("\n")));
                } else {
                    HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
                    if (response.statusCode() / 100 == 2) {
                        return decode(response.body());
                    }
                    last = toException(response.statusCode(), response.body());
                }
            } catch (AiProviderException e) {
                last = e;
            } catch (HttpTimeoutException e) {
                last = new AiProviderException("The AI service took too long to respond. Please try again.", "timeout", true);
            } catch (IOException e) {
                last = new AiProviderException("Could not reach the AI service. Please try again.", "io: " + e.getMessage(), true);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AiProviderException("Design generation was cancelled.", "interrupted", false);
            }
            log.warn("OpenAI {} attempt {} failed: {}", path, attempt, last.getMessage());
            // Once previews have been shown, a silent retry would restart the image; report the failure instead.
            if (!last.isRetryable() || attempt == MAX_ATTEMPTS || sawPartial[0]) {
                break;
            }
            sleep(2000L * attempt);
        }
        throw last;
    }

    /**
     * Reads Server-Sent Events from OpenAI: "*.partial_image" events carry previews, "*.completed" the final
     * image (both as b64_json). Events are separated by blank lines; data may span several "data:" lines.
     */
    private byte[] readEventStream(Stream<String> lines, PartialListener listener) {
        byte[][] result = {null};
        StringBuilder data = new StringBuilder();
        try (lines) {
            var it = lines.iterator();
            while (it.hasNext()) {
                String line = it.next();
                if (line.isEmpty()) {
                    dispatch(data, listener, result);
                } else if (line.startsWith("data:")) {
                    data.append(line.substring(5).stripLeading());
                }
            }
            dispatch(data, listener, result);
        }
        if (result[0] == null) {
            throw new AiProviderException("The AI service stopped before the image was finished. Please try again.", "stream ended without completed event", true);
        }
        return result[0];
    }

    private void dispatch(StringBuilder data, PartialListener listener, byte[][] result) {
        if (data.isEmpty()) {
            return;
        }
        String payload = data.toString();
        data.setLength(0);
        if ("[DONE]".equals(payload)) {
            return;
        }
        StreamEvent event = json.readValue(payload, StreamEvent.class);
        if (event.error() != null) {
            throw toException(400, "{\"error\":" + json.writeValueAsString(event.error()) + "}");
        }
        String type = event.type() == null ? "" : event.type();
        if (type.endsWith("partial_image") && event.b64Json() != null) {
            int index = event.partialImageIndex() == null ? 0 : event.partialImageIndex();
            listener.onPartial(index, Base64.getDecoder().decode(event.b64Json()));
        } else if (type.endsWith("completed") && event.b64Json() != null) {
            if (event.usage() != null) {
                log.info("OpenAI image usage: total_tokens={}", event.usage().totalTokens());
            }
            result[0] = Base64.getDecoder().decode(event.b64Json());
        }
    }

    private byte[] decode(String responseBody) {
        ImagesResponse parsed = json.readValue(responseBody, ImagesResponse.class);
        if (parsed.data() == null || parsed.data().isEmpty() || parsed.data().get(0).b64Json() == null) {
            throw new AiProviderException("The AI service returned no image. Please try again.", "empty data", true);
        }
        if (parsed.usage() != null) {
            log.info("OpenAI image usage: total_tokens={}", parsed.usage().totalTokens());
        }
        return Base64.getDecoder().decode(parsed.data().get(0).b64Json());
    }

    /** Maps provider errors to customer-safe messages. Details go to the log only. */
    AiProviderException toException(int status, String responseBody) {
        ErrorBody error = null;
        try {
            ErrorResponse parsed = json.readValue(responseBody, ErrorResponse.class);
            error = parsed.error();
        } catch (RuntimeException ignored) {
            // non-JSON error body
        }
        String code = error != null && error.code() != null ? error.code() : "";
        String detail = "HTTP " + status + " " + code + ": " + (error != null ? error.message() : truncate(responseBody));

        if ("moderation_blocked".equals(code)) {
            return new AiProviderException("The AI provider's safety system blocked this request. Try different instructions or another photo.", detail, false);
        }
        if (status == 401) {
            return new AiProviderException("The AI service rejected the server's API key. An administrator needs to check the key.", detail, false);
        }
        if (status == 403) {
            return new AiProviderException("The AI account isn't allowed to use this image model yet (it may need organisation verification).", detail, false);
        }
        if (status == 429 && "insufficient_quota".equals(code)) {
            return new AiProviderException("The AI account has run out of credits. An administrator needs to add credit.", detail, false);
        }
        if (status == 429) {
            return new AiProviderException("The AI service is busy right now. Please try again in a minute.", detail, true);
        }
        if (status >= 500) {
            return new AiProviderException("The AI service is temporarily unavailable. Please try again shortly.", detail, true);
        }
        return new AiProviderException("The AI service could not process this request. Try a different photo or instructions.", detail, false);
    }

    private static String stripSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private static String truncate(String s) {
        return s == null ? "" : s.length() > 300 ? s.substring(0, 300) + "…" : s;
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    // ---- wire format ----

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record GenerationRequest(String model, String prompt, Integer n, String size, String quality,
            @JsonProperty("output_format") String outputFormat,
            @JsonProperty("output_compression") Integer outputCompression,
            Boolean stream,
            @JsonProperty("partial_images") Integer partialImages) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record EditRequest(String model, String prompt, List<ImageRef> images, Integer n, String size, String quality,
            @JsonProperty("output_format") String outputFormat,
            @JsonProperty("output_compression") Integer outputCompression,
            Boolean stream,
            @JsonProperty("partial_images") Integer partialImages) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record StreamEvent(String type,
            @JsonProperty("b64_json") String b64Json,
            @JsonProperty("partial_image_index") Integer partialImageIndex,
            Usage usage,
            ErrorBody error) {
    }

    record ImageRef(@JsonProperty("image_url") String imageUrl) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ImagesResponse(List<ImageData> data, Usage usage) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ImageData(@JsonProperty("b64_json") String b64Json) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Usage(@JsonProperty("total_tokens") Long totalTokens) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ErrorResponse(ErrorBody error) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ErrorBody(String message, String type, String code) {
    }
}
