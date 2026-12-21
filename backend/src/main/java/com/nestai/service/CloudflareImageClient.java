package com.nestai.service;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import javax.imageio.ImageIO;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nestai.config.AiProperties;
import com.nestai.config.CloudflareAiProperties;
import com.nestai.exception.AiProviderException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Cloudflare Workers AI text-to-image — the free option (Workers Free plan daily allowance).
 * POST {baseUrl}/accounts/{accountId}/ai/run/{model} with {"prompt", "steps"}; the image comes back as
 * base64 in result.image (some models return raw image bytes instead; both are handled).
 * This model draws from a text description only; it cannot redesign an uploaded photo.
 */
@Component
public class CloudflareImageClient implements ImageGenerator {

    private static final Logger log = LoggerFactory.getLogger(CloudflareImageClient.class);
    private static final int MAX_PROMPT = 2048;
    private static final int MAX_ATTEMPTS = 2;

    private final CloudflareAiProperties cfg;
    private final AiProperties ai;
    private final ObjectMapper json;
    private final HttpClient http;

    public CloudflareImageClient(CloudflareAiProperties cfg, AiProperties ai, ObjectMapper json) {
        this.cfg = cfg;
        this.ai = ai;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    @Override
    public String id() {
        return "cloudflare";
    }

    @Override
    public String provider() {
        return "Cloudflare Workers AI (free)";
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
        return "No Cloudflare account ID / API token is configured on the server.";
    }

    @Override
    public boolean supportsPhoto() {
        return false;
    }

    @Override
    public int previewStages() {
        return 1;
    }

    @Override
    public boolean free() {
        return true;
    }

    @Override
    public byte[] edit(String prompt, byte[] pngPhoto, PartialListener listener) {
        throw new UnsupportedOperationException("Cloudflare text-to-image cannot edit photos");
    }

    @Override
    public byte[] generate(String prompt, PartialListener listener) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("prompt", prompt.length() > MAX_PROMPT ? prompt.substring(0, MAX_PROMPT) : prompt);
        body.put("steps", Math.max(1, Math.min(8, cfg.steps())));
        String base = cfg.baseUrl().endsWith("/") ? cfg.baseUrl().substring(0, cfg.baseUrl().length() - 1) : cfg.baseUrl();
        HttpRequest request = HttpRequest.newBuilder(URI.create(base + "/accounts/" + cfg.accountId().trim() + "/ai/run/" + cfg.model()))
                .timeout(ai.requestTimeout())
                .header("Authorization", "Bearer " + cfg.apiToken().trim())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build();

        AiProviderException last = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                HttpResponse<byte[]> res = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
                if (res.statusCode() / 100 == 2) {
                    return toJpeg(extractImage(res));
                }
                last = toException(res.statusCode(), new String(res.body(), java.nio.charset.StandardCharsets.UTF_8));
            } catch (AiProviderException e) {
                last = e;
            } catch (HttpTimeoutException e) {
                last = new AiProviderException("The free AI service took too long to respond. Please try again.", "timeout", true);
            } catch (IOException e) {
                last = new AiProviderException("Could not reach the free AI service. Please try again.", "io: " + e.getMessage(), true);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AiProviderException("Design generation was cancelled.", "interrupted", false);
            }
            log.warn("Cloudflare AI attempt {} failed: {}", attempt, last.getMessage());
            if (!last.isRetryable() || attempt == MAX_ATTEMPTS) {
                break;
            }
            sleep(1500L * attempt);
        }
        throw last;
    }

    private byte[] extractImage(HttpResponse<byte[]> res) {
        String type = res.headers().firstValue("content-type").orElse("").toLowerCase(Locale.ROOT);
        if (type.startsWith("image/")) {
            return res.body();
        }
        JsonNode root = json.readTree(res.body());
        String b64 = root.path("result").path("image").asString("");
        if (b64.isBlank()) {
            b64 = root.path("image").asString(""); // tolerate an unwrapped result
        }
        if (b64.isBlank()) {
            throw new AiProviderException("The free AI service returned no image. Please try again.", "no result.image", true);
        }
        return Base64.getDecoder().decode(b64);
    }

    /** Stored designs are JPEG; convert if the model returned PNG or another format. */
    static byte[] toJpeg(byte[] image) {
        if (image.length > 3 && (image[0] & 0xFF) == 0xFF && (image[1] & 0xFF) == 0xD8) {
            return image;
        }
        try {
            BufferedImage src = ImageIO.read(new ByteArrayInputStream(image));
            if (src == null) {
                throw new AiProviderException("The free AI service returned an unreadable image.", "undecodable image", true);
            }
            BufferedImage rgb = new BufferedImage(src.getWidth(), src.getHeight(), BufferedImage.TYPE_INT_RGB);
            rgb.createGraphics().drawImage(src, 0, 0, java.awt.Color.WHITE, null);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(rgb, "jpg", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new AiProviderException("The free AI service returned an unreadable image.", "convert: " + e.getMessage(), true);
        }
    }

    /** Maps Cloudflare errors to customer-safe messages. Details go to the log only. */
    AiProviderException toException(int status, String body) {
        String message = "";
        try {
            JsonNode errors = json.readTree(body).path("errors");
            if (errors.isArray() && !errors.isEmpty()) {
                message = errors.path(0).path("message").asString("");
            }
        } catch (RuntimeException ignored) {
            // non-JSON error body
        }
        String detail = "HTTP " + status + ": " + (message.isBlank() ? truncate(body) : message);
        String lower = message.toLowerCase(Locale.ROOT);
        if (status == 429 || lower.contains("neuron") || lower.contains("allocation") || lower.contains("quota")) {
            return new AiProviderException(
                    "Today's free AI allowance is used up (or too many requests at once). It resets daily at 5:30 AM IST — please try again later.",
                    detail, false);
        }
        if (status == 401 || status == 403) {
            return new AiProviderException("Cloudflare rejected the server's API token. Check it has the Workers AI Read and Edit permissions.", detail, false);
        }
        if (status == 404) {
            return new AiProviderException("The configured Cloudflare account ID or AI model was not found.", detail, false);
        }
        if (status == 400 && (lower.contains("nsfw") || lower.contains("safety") || lower.contains("flagged"))) {
            return new AiProviderException("The AI safety filter blocked this request. Try different instructions.", detail, false);
        }
        if (status >= 500) {
            return new AiProviderException("The free AI service is busy. Please try again in a moment.", detail, true);
        }
        return new AiProviderException("The free AI service could not create this design.", detail, false);
    }

    private static String truncate(String s) {
        return s == null ? "" : s.length() > 200 ? s.substring(0, 200) : s;
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
