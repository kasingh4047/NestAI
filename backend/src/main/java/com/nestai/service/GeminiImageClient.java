package com.nestai.service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nestai.config.AiProperties;
import com.nestai.config.GeminiAiProperties;
import com.nestai.exception.AiProviderException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Google Gemini image generation ("Nano Banana") through the Gemini API Interactions endpoint:
 * POST {baseUrl}/interactions with headers x-goog-api-key and Api-Revision, body
 * {"model", "input": [{"type":"text","text"}, {"type":"image","mime_type","data"}], "response_format"}.
 * The generated image is read from output_image.data (or the last image block in steps[].content[]).
 * Supports redesigning an uploaded room photo.
 */
@Component
public class GeminiImageClient implements ImageGenerator {

    private static final Logger log = LoggerFactory.getLogger(GeminiImageClient.class);
    private static final int MAX_ATTEMPTS = 2;

    private final GeminiAiProperties cfg;
    private final AiProperties ai;
    private final ObjectMapper json;
    private final HttpClient http;

    public GeminiImageClient(GeminiAiProperties cfg, AiProperties ai, ObjectMapper json) {
        this.cfg = cfg;
        this.ai = ai;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    @Override
    public String id() {
        return "gemini";
    }

    @Override
    public String provider() {
        return "Google Gemini";
    }

    @Override
    public String model() {
        return cfg.model();
    }

    @Override
    public boolean isConfigured() {
        return cfg.isConfigured();
    }

    @Override
    public String notConfiguredReason() {
        return "No Gemini API key is configured on the server.";
    }

    @Override
    public boolean supportsPhoto() {
        return true;
    }

    @Override
    public int previewStages() {
        return 1;
    }

    @Override
    public boolean free() {
        return false;
    }

    @Override
    public byte[] generate(String prompt, PartialListener listener) {
        return call(List.of(textPart(prompt)));
    }

    @Override
    public byte[] edit(String prompt, byte[] pngPhoto, PartialListener listener) {
        Map<String, Object> image = new LinkedHashMap<>();
        image.put("type", "image");
        image.put("mime_type", "image/png");
        image.put("data", Base64.getEncoder().encodeToString(pngPhoto));
        return call(List.of(textPart(prompt), image));
    }

    private static Map<String, Object> textPart(String prompt) {
        Map<String, Object> text = new LinkedHashMap<>();
        text.put("type", "text");
        text.put("text", prompt);
        return text;
    }

    private byte[] call(List<Map<String, Object>> input) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", cfg.model());
        body.put("input", input);
        Map<String, Object> format = new LinkedHashMap<>();
        format.put("type", "image");
        if (notBlank(cfg.aspectRatio())) format.put("aspect_ratio", cfg.aspectRatio().trim());
        if (notBlank(cfg.imageSize())) format.put("image_size", cfg.imageSize().trim().toUpperCase(Locale.ROOT));
        format.put("mime_type", "image/jpeg");
        body.put("response_format", format);

        String base = cfg.baseUrl().endsWith("/") ? cfg.baseUrl().substring(0, cfg.baseUrl().length() - 1) : cfg.baseUrl();
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(base + "/interactions"))
                .timeout(ai.requestTimeout())
                .header("x-goog-api-key", cfg.apiKey().trim())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        if (notBlank(cfg.apiRevision())) builder.header("Api-Revision", cfg.apiRevision().trim());
        HttpRequest request = builder.build();

        AiProviderException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                HttpResponse<String> res = http.send(request, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() / 100 == 2) {
                    return CloudflareImageClient.toJpeg(extractImage(json.readTree(res.body())));
                }
                last = toException(res.statusCode(), res.body());
            } catch (AiProviderException e) {
                last = e;
            } catch (HttpTimeoutException e) {
                last = new AiProviderException("Gemini took too long to respond. Please try again.", "timeout", true);
            } catch (IOException e) {
                last = new AiProviderException("Could not reach Gemini. Please try again.", "io: " + e.getMessage(), true);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AiProviderException("Design generation was cancelled.", "interrupted", false);
            }
            log.warn("Gemini attempt {} failed: {}", attempt, last.getMessage());
            if (!last.isRetryable() || attempt == MAX_ATTEMPTS) {
                break;
            }
            sleep(2000L * attempt);
        }
        throw last;
    }

    /**
     * Finds the generated image: output_image.data, else the last image block anywhere in the response
     * (steps[].content[] with type "image"). Also tolerates the generateContent shape (inlineData / inline_data).
     */
    byte[] extractImage(JsonNode root) {
        String data = root.path("output_image").path("data").asString("");
        if (data.isBlank()) {
            List<String> found = new ArrayList<>();
            collectImages(root, found);
            if (!found.isEmpty()) data = found.get(found.size() - 1);
        }
        if (data.isBlank()) {
            log.warn("Gemini returned no image. Response keys: {}", root.propertyNames());
            throw new AiProviderException(
                    "Gemini didn't return an image for this concept (it may have been blocked by Gemini's safety filter). Try different instructions or another photo.",
                    "no image in response", false);
        }
        return Base64.getDecoder().decode(data.replaceAll("\\s", ""));
    }

    private static void collectImages(JsonNode node, List<String> out) {
        if (node.isObject()) {
            if ("image".equals(node.path("type").asString("")) && node.path("data").isString()) {
                out.add(node.path("data").asString());
            }
            for (String key : List.of("inlineData", "inline_data")) {
                JsonNode inline = node.path(key);
                if (inline.isObject() && inline.path("data").isString()
                        && inline.path(key.equals("inlineData") ? "mimeType" : "mime_type").asString("").startsWith("image/")) {
                    out.add(inline.path("data").asString());
                }
            }
            for (JsonNode child : node) collectImages(child, out);
        } else if (node.isArray()) {
            for (JsonNode child : node) collectImages(child, out);
        }
    }

    /** Maps Google API errors ({"error":{"code","message","status"}}) to customer-safe messages. */
    AiProviderException toException(int status, String body) {
        String message = "";
        String code = "";
        try {
            JsonNode err = json.readTree(body).path("error");
            message = err.path("message").asString("");
            code = err.path("status").asString("");
        } catch (RuntimeException ignored) {
            // non-JSON error body
        }
        String detail = "HTTP " + status + " " + code + ": " + (message.isBlank() ? truncate(body) : truncate(message));
        String lower = message.toLowerCase(Locale.ROOT);
        boolean billing = lower.contains("billing") || lower.contains("free tier") || lower.contains("limit: 0") || lower.contains("not available")
                || "FAILED_PRECONDITION".equals(code);
        if (billing) {
            return new AiProviderException(
                    "Gemini image generation isn't included in Gemini's free tier. Enable billing (or free-trial credits) on the Google project for this API key.",
                    detail, false);
        }
        if (status == 429 || "RESOURCE_EXHAUSTED".equals(code)) {
            return new AiProviderException("Gemini's usage limit was reached. Please try again in a minute.", detail, true);
        }
        if (status == 401 || status == 403 || lower.contains("api key")) {
            return new AiProviderException("Gemini rejected the server's API key. An administrator needs to check it.", detail, false);
        }
        if (lower.contains("safety") || lower.contains("blocked") || lower.contains("prohibited")) {
            return new AiProviderException("Gemini's safety filter blocked this request. Try different instructions or another photo.", detail, false);
        }
        if (status == 404) {
            return new AiProviderException("The configured Gemini model isn't available to this API key.", detail, false);
        }
        if (status >= 500) {
            return new AiProviderException("Gemini is busy right now. Please try again in a moment.", detail, true);
        }
        return new AiProviderException("Gemini could not create this design.", detail, false);
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String truncate(String s) {
        return s == null ? "" : s.length() > 300 ? s.substring(0, 300) : s;
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
