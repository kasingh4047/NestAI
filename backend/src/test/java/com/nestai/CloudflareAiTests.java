package com.nestai;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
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

import javax.imageio.ImageIO;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.ObjectMapper;

/**
 * The free image option: Cloudflare Workers AI (text-to-image), against a local fake of the
 * /accounts/{id}/ai/run/{model} endpoint. No OpenAI key is set, so provider=auto must pick Cloudflare.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CloudflareAiTests {

    record Captured(String path, String authorization, Map<String, Object> body) {
    }

    static final ObjectMapper JSON = new ObjectMapper();
    static final List<Captured> CAPTURED = new CopyOnWriteArrayList<>();
    static final String ACCOUNT = "0123456789abcdef0123456789abcdef";
    static final HttpServer FAKE = startFake();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("nestai.ai.openai-api-key", () -> "");
        r.add("nestai.ai.provider", () -> "auto");
        r.add("nestai.ai.cloudflare.account-id", () -> ACCOUNT);
        r.add("nestai.ai.cloudflare.api-token", () -> "cf-test-token-1234567890-abcdefghij");
        r.add("nestai.ai.cloudflare.base-url", () -> "http://127.0.0.1:" + FAKE.getAddress().getPort() + "/client/v4");
        r.add("nestai.ai.storage-dir", () -> System.getProperty("java.io.tmpdir") + "/nestai-cf-test-" + UUID.randomUUID());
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
    void statusReportsFreeProviderWithoutRevealingToken() throws Exception {
        String body = get("/api/v1/ai/status").body();
        assertThat(body).contains("\"available\":true").contains("Cloudflare Workers AI (free)").contains("flux-1-schnell")
                .contains("\"free\":true").contains("\"photoSupported\":false").doesNotContain("cf-test-token");
    }

    @Test
    void dimensionBasedGenerationProducesThreeImages() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "Add a reading nook"), null));
        assertThat(job.get("status")).isEqualTo("COMPLETED");
        assertThat(job.get("provider")).isEqualTo("Cloudflare Workers AI (free)");
        List<Map<String, Object>> designs = AiDesignApiTests.list(job.get("designs"));
        assertThat(designs).hasSize(3);

        assertThat(CAPTURED).hasSize(3);
        Captured call = CAPTURED.get(0);
        assertThat(call.path()).isEqualTo("/client/v4/accounts/" + ACCOUNT + "/ai/run/@cf/black-forest-labs/flux-1-schnell");
        assertThat(call.authorization()).isEqualTo("Bearer cf-test-token-1234567890-abcdefghij");
        assertThat(call.body().keySet()).containsExactlyInAnyOrder("prompt", "steps");
        assertThat(call.body().get("steps")).isEqualTo(6);
        assertThat(call.body().get("prompt").toString()).contains("Scandinavian").contains("16 x 12 feet").contains("reading nook");

        HttpResponse<byte[]> image = http.send(HttpRequest.newBuilder(uri(designs.get(0).get("imageUrl").toString())).build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(image.statusCode()).isEqualTo(200);
        assertThat(image.body()[0] & 0xFF).isEqualTo(0xFF); // JPEG
    }

    @Test
    void photoBriefIsDrawnFromTextAndSaysSo() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("photo", ""), AiDesignApiTests.jpeg(800, 600)));
        assertThat(job.get("status")).isEqualTo("COMPLETED");
        assertThat(job.get("warning").toString()).contains("can't redesign photos");
        assertThat(CAPTURED.get(0).body().get("prompt").toString()).doesNotContain("shown in this photo").contains("Photorealistic");
    }

    @Test
    void pngOutputIsConvertedToJpeg() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "PNGOUT"), null));
        String url = AiDesignApiTests.list(job.get("designs")).get(0).get("imageUrl").toString();
        byte[] bytes = http.send(HttpRequest.newBuilder(uri(url)).build(), HttpResponse.BodyHandlers.ofByteArray()).body();
        assertThat(bytes[0] & 0xFF).isEqualTo(0xFF);
        assertThat(bytes[1] & 0xFF).isEqualTo(0xD8);
    }

    @Test
    void dailyAllowanceExhaustedIsExplained() throws Exception {
        Map<String, Object> job = awaitJob(start(AiDesignApiTests.requestJson("dimension", "QUOTA"), null));
        assertThat(job.get("status")).isEqualTo("FAILED");
        assertThat(job.get("error").toString()).contains("free AI allowance is used up").contains("5:30 AM IST");
        assertThat(CAPTURED).hasSize(3); // not retried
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
            server.createContext("/client/v4/accounts/", ex -> {
                Map<String, Object> body = JSON.readValue(ex.getRequestBody().readAllBytes(), Map.class);
                CAPTURED.add(new Captured(ex.getRequestURI().getPath(), ex.getRequestHeaders().getFirst("Authorization"), body));
                String prompt = body.get("prompt").toString();
                int status = 200;
                String response;
                if (prompt.contains("QUOTA")) {
                    status = 429;
                    response = "{\"success\":false,\"errors\":[{\"code\":3036,\"message\":\"Account limited: you have used up your daily free allocation of 10,000 neurons\"}],\"result\":null}";
                } else {
                    byte[] img = prompt.contains("PNGOUT") ? png() : AiDesignApiTests.jpeg(64, 48);
                    response = "{\"result\":{\"image\":\"" + Base64.getEncoder().encodeToString(img) + "\"},\"success\":true,\"errors\":[],\"messages\":[]}";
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

    static byte[] png() {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(32, 24, BufferedImage.TYPE_INT_ARGB), "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }
}
