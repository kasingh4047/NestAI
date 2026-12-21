package com.nestai;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.ObjectMapper;

/**
 * Google Gemini image generation against a local fake of POST /v1beta/interactions.
 * Gemini and Cloudflare are both configured; provider=auto must prefer Gemini.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GeminiAiTests {

    record Captured(String path, Headers headers, Map<String, Object> body) {
    }

    static final ObjectMapper JSON = new ObjectMapper();
    static final List<Captured> CAPTURED = new CopyOnWriteArrayList<>();
    static final HttpServer FAKE = startFake();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("nestai.ai.openai-api-key", () -> "");
        r.add("nestai.ai.provider", () -> "auto");
        r.add("nestai.ai.gemini.api-key", () -> "gemini-test-key-1234567890");
        r.add("nestai.ai.gemini.base-url", () -> "http://127.0.0.1:" + FAKE.getAddress().getPort() + "/v1beta");
        r.add("nestai.ai.cloudflare.account-id", () -> "0123456789abcdef0123456789abcdef");
        r.add("nestai.ai.cloudflare.api-token", () -> "cf-token-should-not-be-used-123456");
        r.add("nestai.ai.storage-dir", () -> System.getProperty("java.io.tmpdir") + "/nestai-gemini-test-" + UUID.randomUUID());
    }

    @AfterAll
    static void stop() {
        FAKE.stop(0);
    }

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void reset() {
        CAPTURED.clear();
    }

    @Test
    void statusPrefersGeminiAndHidesKey() throws Exception {
        String body = get("/api/v1/ai/status").body();
        assertThat(body).contains("\"available\":true").contains("Google Gemini").contains("gemini-nano-banana-2.1")
                .contains("\"photoSupported\":true").contains("\"free\":false").doesNotContain("gemini-test-key");
    }

    @Test
    @SuppressWarnings("unchecked")
    void dimensionDesignUsesInteractionsApi() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "Add a reading nook"), null));
        assertThat(job.get("status")).isEqualTo("COMPLETED");
        assertThat(job.get("provider")).isEqualTo("Google Gemini");
        assertThat(AiDesignApiTests.list(job.get("designs"))).hasSize(3);

        Captured call = CAPTURED.get(0);
        assertThat(call.path()).isEqualTo("/v1beta/interactions");
        assertThat(call.headers().getFirst("x-goog-api-key")).isEqualTo("gemini-test-key-1234567890");
        assertThat(call.headers().getFirst("Api-Revision")).isEqualTo("2026-05-20");
        assertThat(call.body().get("model")).isEqualTo("gemini-nano-banana-2.1");
        List<Map<String, Object>> input = (List<Map<String, Object>>) call.body().get("input");
        assertThat(input).hasSize(1);
        assertThat(input.get(0).get("type")).isEqualTo("text");
        assertThat(input.get(0).get("text").toString()).contains("Scandinavian").contains("reading nook");
        Map<String, Object> format = (Map<String, Object>) call.body().get("response_format");
        assertThat(format).containsEntry("type", "image").containsEntry("aspect_ratio", "3:2").containsEntry("image_size", "1K");
    }

    @Test
    @SuppressWarnings("unchecked")
    void photoDesignSendsThePhotoAndReadsImageFromSteps() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("photo", "STEPS"), AiDesignApiTests.jpeg(800, 600)));
        assertThat(job.get("status")).isEqualTo("COMPLETED");
        assertThat(job.get("warning")).isNull();
        List<Map<String, Object>> input = (List<Map<String, Object>>) CAPTURED.get(0).body().get("input");
        assertThat(input).hasSize(2);
        assertThat(input.get(0).get("text").toString()).contains("shown in this photo");
        assertThat(input.get(1)).containsEntry("type", "image").containsEntry("mime_type", "image/png");
        byte[] sent = Base64.getDecoder().decode(input.get(1).get("data").toString());
        assertThat(sent[1]).isEqualTo((byte) 'P'); // PNG

        String url = AiDesignApiTests.list(job.get("designs")).get(0).get("imageUrl").toString();
        byte[] img = http.send(HttpRequest.newBuilder(uri(url)).build(), HttpResponse.BodyHandlers.ofByteArray()).body();
        assertThat(img[0] & 0xFF).isEqualTo(0xFF); // stored as JPEG (fake returned PNG for STEPS)
    }

    @Test
    void billingRequiredIsExplained() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "BILLING"), null));
        assertThat(job.get("status")).isEqualTo("FAILED");
        assertThat(job.get("error").toString()).contains("isn't included in Gemini's free tier");
        assertThat(CAPTURED).hasSize(3); // not retried
    }

    @Test
    void noImageInResponseIsExplained() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "TEXTONLY"), null));
        assertThat(job.get("status")).isEqualTo("FAILED");
        assertThat(job.get("error").toString()).contains("didn't return an image");
    }

    // ---------------------------------------------------------------- helpers

    String start(String requestJson, byte[] photo) throws Exception {
        String boundary = "----nestai" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"request\"\r\nContent-Type: application/json\r\n\r\n" + requestJson + "\r\n")
                .getBytes(StandardCharsets.UTF_8));
        if (photo != null) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"room.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n")
                    .getBytes(StandardCharsets.UTF_8));
            body.write(photo);
            body.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        body.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(uri("/api/v1/rooms/r-1/designs/generate"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build(), HttpResponse.BodyHandlers.ofString());
        assertThat(res.statusCode()).as(res.body()).isEqualTo(202);
        return AiDesignApiTests.read(res.body()).get("jobId").toString();
    }

    Map<String, Object> awaitJob(String jobId) throws Exception {
        for (int i = 0; i < 150; i++) {
            Map<String, Object> job = AiDesignApiTests.read(get("/api/v1/generation-jobs/" + jobId).body());
            if (List.of("COMPLETED", "FAILED").contains(job.get("status"))) {
                return job;
            }
            Thread.sleep(100);
        }
        throw new AssertionError("job did not finish");
    }

    HttpResponse<String> get(String path) throws Exception {
        return http.send(HttpRequest.newBuilder(uri(path)).build(), HttpResponse.BodyHandlers.ofString());
    }

    URI uri(String path) {
        return URI.create("http://127.0.0.1:" + port + path);
    }

    @SuppressWarnings("unchecked")
    static HttpServer startFake() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/v1beta/interactions", ex -> {
                Map<String, Object> body = JSON.readValue(ex.getRequestBody().readAllBytes(), Map.class);
                CAPTURED.add(new Captured(ex.getRequestURI().getPath(), ex.getRequestHeaders(), body));
                String text = ((List<Map<String, Object>>) body.get("input")).get(0).get("text").toString();
                int status = 200;
                String response;
                if (text.contains("BILLING")) {
                    status = 429;
                    response = "{\"error\":{\"code\":429,\"message\":\"Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-nano-banana-2.1\",\"status\":\"RESOURCE_EXHAUSTED\"}}";
                } else if (text.contains("TEXTONLY")) {
                    response = "{\"id\":\"i-1\",\"steps\":[{\"type\":\"model_output\",\"content\":[{\"type\":\"text\",\"text\":\"I can't help with that.\"}]}]}";
                } else if (text.contains("STEPS")) {
                    String png = Base64.getEncoder().encodeToString(CloudflareAiTests.png());
                    response = "{\"id\":\"i-2\",\"steps\":[{\"type\":\"model_output\",\"content\":[{\"type\":\"text\",\"text\":\"Here you go\"},{\"type\":\"image\",\"mime_type\":\"image/png\",\"data\":\"" + png + "\"}]}]}";
                } else {
                    String jpg = Base64.getEncoder().encodeToString(AiDesignApiTests.jpeg(96, 64));
                    response = "{\"id\":\"i-3\",\"output_image\":{\"type\":\"image\",\"mime_type\":\"image/jpeg\",\"data\":\"" + jpg + "\"}}";
                }
                byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(status, bytes.length);
                ex.getResponseBody().write(bytes);
                ex.close();
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }
}
