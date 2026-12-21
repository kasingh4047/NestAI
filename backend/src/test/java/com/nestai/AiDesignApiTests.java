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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.ObjectMapper;

/**
 * End-to-end tests of the AI design API against a local fake of the OpenAI Images API.
 * Verifies the wire format sent to OpenAI, job lifecycle, photo editing, error mapping and image serving.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AiDesignApiTests {

    record Captured(String path, String authorization, Map<String, Object> body) {
    }

    static final List<Captured> CAPTURED = new CopyOnWriteArrayList<>();
    static final ObjectMapper JSON = new ObjectMapper();
    static final HttpServer FAKE_OPENAI = startFakeOpenAi();

    @DynamicPropertySource
    static void aiProps(DynamicPropertyRegistry r) {
        r.add("nestai.ai.openai-api-key", () -> "test-key-123");
        r.add("nestai.ai.openai-base-url", () -> "http://127.0.0.1:" + FAKE_OPENAI.getAddress().getPort() + "/v1");
        r.add("nestai.ai.storage-dir", () -> System.getProperty("java.io.tmpdir") + "/nestai-test-" + UUID.randomUUID());
    }

    @AfterAll
    static void stop() {
        FAKE_OPENAI.stop(0);
    }

    @Value("${local.server.port}")
    int port;

    @Autowired
    ObjectMapper mapper;

    final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void reset() {
        CAPTURED.clear();
    }

    // ---------------------------------------------------------------- tests

    @Test
    void statusReportsAvailableWithoutRevealingKey() throws Exception {
        HttpResponse<String> res = get("/api/v1/ai/status");
        assertThat(res.statusCode()).isEqualTo(200);
        assertThat(res.body()).contains("\"available\":true").contains("gpt-image").doesNotContain("test-key-123");
    }

    @Test
    void dimensionBasedGenerationProducesThreeImages() throws Exception {
        HttpResponse<String> start = postGenerate(requestJson("dimension", "Keep a reading corner"), null, null);
        assertThat(start.statusCode()).isEqualTo(202);
        Map<String, Object> job = awaitJob(read(start.body()).get("jobId").toString());

        assertThat(job.get("status")).isEqualTo("COMPLETED");
        List<Map<String, Object>> designs = list(job.get("designs"));
        assertThat(designs).hasSize(3);
        assertThat(designs).extracting(d -> d.get("variant")).containsExactlyInAnyOrder("signature", "soft", "statement");

        // Wire format sent to OpenAI
        assertThat(CAPTURED).hasSize(3).allSatisfy(c -> {
            assertThat(c.path()).isEqualTo("/v1/images/generations");
            assertThat(c.authorization()).isEqualTo("Bearer test-key-123");
            assertThat(c.body()).containsEntry("model", "gpt-image-2.6-sunburst")
                    .containsEntry("size", "1536x1024")
                    .containsEntry("quality", "medium")
                    .containsEntry("output_format", "jpeg")
                    .containsEntry("output_compression", 85)
                    .containsEntry("n", 1)
                    .containsEntry("stream", true)
                    .containsEntry("partial_images", 2);
            String prompt = c.body().get("prompt").toString();
            assertThat(prompt).contains("living room").contains("16 x 12 feet").contains("Scandinavian").contains("#E4EAE2").contains("reading corner");
        });

        // The generated image is served as a JPEG
        HttpResponse<byte[]> image = http.send(HttpRequest.newBuilder(uri(designs.get(0).get("imageUrl").toString())).build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(image.statusCode()).isEqualTo(200);
        assertThat(image.headers().firstValue("Content-Type")).hasValue("image/jpeg");
        assertThat(image.body()[0] & 0xff).isEqualTo(0xff);
        assertThat(image.body()[1] & 0xff).isEqualTo(0xd8);
    }

    @Test
    void photoBasedGenerationSendsPhotoToEditEndpointAsPng() throws Exception {
        byte[] jfif = jpeg(1200, 900); // ImageIO writes a JFIF-format JPEG
        HttpResponse<String> start = postGenerate(requestJson("photo", ""), jfif, "living-room.jfif");
        assertThat(start.statusCode()).isEqualTo(202);
        Map<String, Object> job = awaitJob(read(start.body()).get("jobId").toString());
        assertThat(job.get("status")).isEqualTo("COMPLETED");

        assertThat(CAPTURED).hasSize(3).allSatisfy(c -> {
            assertThat(c.path()).isEqualTo("/v1/images/edits");
            List<Map<String, Object>> images = list(c.body().get("images"));
            assertThat(images).hasSize(1);
            String dataUrl = images.get(0).get("image_url").toString();
            assertThat(dataUrl).startsWith("data:image/png;base64,");
            byte[] sent = Base64.getDecoder().decode(dataUrl.substring(dataUrl.indexOf(',') + 1));
            assertThat(sent[1]).isEqualTo((byte) 'P'); // re-encoded as PNG (metadata stripped)
            assertThat(c.body().get("prompt").toString()).contains("Keep the room's architecture exactly as it is");
        });
    }

    @Test
    void liveEventsDeliverPartialPreviewsBeforeCompletion() throws Exception {
        HttpResponse<String> start = postGenerate(requestJson("dimension", ""), null, null);
        String jobId = read(start.body()).get("jobId").toString();

        HttpRequest sseRequest = HttpRequest.newBuilder(uri("/api/v1/generation-jobs/" + jobId + "/events")).header("Accept", "text/event-stream").build();
        HttpResponse<java.util.stream.Stream<String>> sse = http.send(sseRequest, HttpResponse.BodyHandlers.ofLines());
        assertThat(sse.statusCode()).isEqualTo(200);
        assertThat(sse.headers().firstValue("Content-Type").orElse("")).startsWith("text/event-stream");

        List<Map<String, Object>> events = new java.util.ArrayList<>();
        sse.body().filter(l -> l.startsWith("data:")).map(l -> read(l.substring(5))).forEach(events::add); // ends when the job finishes

        assertThat(events.get(events.size() - 1).get("status")).isEqualTo("COMPLETED");
        // Some update showed a variant still RENDERING with a preview image and stage 1 or 2 of 3
        boolean sawPreview = events.stream().flatMap(e -> list(e.get("variants")).stream())
                .anyMatch(v -> "RENDERING".equals(v.get("status")) && v.get("previewUrl") != null && ((Number) v.get("stage")).intValue() >= 1);
        assertThat(sawPreview).as("partial preview pushed while rendering").isTrue();
        Map<String, Object> last = events.get(events.size() - 1);
        assertThat(list(last.get("variants"))).allSatisfy(v -> {
            assertThat(v.get("status")).isEqualTo("DONE");
            assertThat(v.get("stage")).isEqualTo(3);
            assertThat(v.get("totalStages")).isEqualTo(3);
        });
        assertThat(list(last.get("designs"))).hasSize(3);
        // Progress only moves forward
        List<Integer> progress = events.stream().map(e -> ((Number) e.get("progress")).intValue()).toList();
        assertThat(progress).isSorted();
    }

    @Test
    void errorEventMidStreamFailsVariantWithFriendlyMessage() throws Exception {
        HttpResponse<String> start = postGenerate(requestJson("dimension", "STREAMERR"), null, null);
        Map<String, Object> job = awaitJob(read(start.body()).get("jobId").toString());
        assertThat(job.get("status")).isEqualTo("FAILED");
        assertThat(job.get("error").toString()).contains("safety system");
        assertThat(CAPTURED).hasSize(3); // previews were shown, so no silent retry
    }

    @Test
    void photoThatIsNotAnImageIsRejected() throws Exception {
        HttpResponse<String> res = postGenerate(requestJson("photo", ""), "not an image".getBytes(StandardCharsets.UTF_8), "fake.jfif");
        assertThat(res.statusCode()).isEqualTo(400);
        assertThat(res.body()).contains("JFIF");
        assertThat(CAPTURED).isEmpty();
    }

    @Test
    void moderationBlockBecomesFriendlyFailure() throws Exception {
        HttpResponse<String> start = postGenerate(requestJson("dimension", "BLOCKME please"), null, null);
        Map<String, Object> job = awaitJob(read(start.body()).get("jobId").toString());
        assertThat(job.get("status")).isEqualTo("FAILED");
        assertThat(job.get("error").toString()).contains("safety system");
        assertThat(CAPTURED).hasSize(3); // not retried
    }

    @Test
    void invalidRequestReturnsFieldErrors() throws Exception {
        String bad = requestJson("dimension", "").replace("\"length\":16", "\"length\":-3");
        HttpResponse<String> res = postGenerate(bad, null, null);
        assertThat(res.statusCode()).isEqualTo(400);
        assertThat(res.body()).contains("room.length");
    }

    @Test
    void imagePathTraversalIsRejected() throws Exception {
        assertThat(get("/api/v1/design-images/..%2F..%2Fapplication.properties").statusCode()).isIn(400, 404);
        assertThat(get("/api/v1/design-images/not-a-uuid.jpeg").statusCode()).isEqualTo(404);
    }

    // ---------------------------------------------------------------- helpers

    static String requestJson(String mode, String instructions) {
        return """
                {"mode":"%s","style":"Scandinavian","instructions":"%s","materials":["Wood finishes"],"budget":320000,
                 "room":{"name":"Living Room","type":"Living Room","length":16,"width":12,"height":10,"unit":"ft"},
                 "palette":{"name":"Earthy greens","colors":["#E4EAE2","#A9B9A5","#5E7A63","#263B32"]}}
                """.formatted(mode, instructions);
    }

    HttpResponse<String> postGenerate(String requestJson, byte[] photo, String photoName) throws Exception {
        String boundary = "----nestai" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"request\"\r\nContent-Type: application/json\r\n\r\n" + requestJson + "\r\n")
                .getBytes(StandardCharsets.UTF_8));
        if (photo != null) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"" + photoName
                    + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            body.write(photo);
            body.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        body.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        HttpRequest req = HttpRequest.newBuilder(uri("/api/v1/rooms/r-1/designs/generate"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build();
        return http.send(req, HttpResponse.BodyHandlers.ofString());
    }

    Map<String, Object> awaitJob(String jobId) throws Exception {
        for (int i = 0; i < 100; i++) {
            Map<String, Object> job = read(get("/api/v1/generation-jobs/" + jobId).body());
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
    static Map<String, Object> read(String json) {
        return JSON.readValue(json, Map.class);
    }

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> list(Object o) {
        return (List<Map<String, Object>>) o;
    }

    static byte[] jpeg(int w, int h) {
        try {
            BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            img.getGraphics().fillRect(10, 10, w / 2, h / 2);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "jpeg", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }

    static void sse(java.io.OutputStream out, String event, String data) throws IOException {
        out.write(("event: " + event + "\ndata: " + data + "\n\n").getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    /** Fake OpenAI Images API: records requests and returns a small JPEG (streamed or not), or a moderation error. */
    static HttpServer startFakeOpenAi() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            String b64 = Base64.getEncoder().encodeToString(jpeg(64, 48));
            server.setExecutor(java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor());
            server.createContext("/v1/images/", exchange -> {
                String raw = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                Map<String, Object> body = read(raw);
                CAPTURED.add(new Captured(exchange.getRequestURI().getPath(), exchange.getRequestHeaders().getFirst("Authorization"), body));
                String prompt = body.getOrDefault("prompt", "").toString();
                boolean blocked = prompt.contains("BLOCKME");
                if (!blocked && Boolean.TRUE.equals(body.get("stream"))) {
                    // Stream like the real API: partial previews, then the completed image (or an error event).
                    String prefix = exchange.getRequestURI().getPath().endsWith("edits") ? "image_edit" : "image_generation";
                    exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
                    exchange.sendResponseHeaders(200, 0);
                    var out = exchange.getResponseBody();
                    int partials = ((Number) body.get("partial_images")).intValue();
                    try {
                        for (int i = 0; i < partials; i++) {
                            Thread.sleep(250);
                            sse(out, prefix + ".partial_image", "{\"type\":\"" + prefix + ".partial_image\",\"b64_json\":\"" + b64 + "\",\"partial_image_index\":" + i + "}");
                        }
                        Thread.sleep(250);
                        if (prompt.contains("STREAMERR")) {
                            sse(out, "error", "{\"type\":\"error\",\"error\":{\"message\":\"blocked mid-stream\",\"code\":\"moderation_blocked\"}}");
                        } else {
                            sse(out, prefix + ".completed", "{\"type\":\"" + prefix + ".completed\",\"b64_json\":\"" + b64 + "\",\"usage\":{\"total_tokens\":99}}");
                        }
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    exchange.close();
                    return;
                }
                String response = blocked
                        ? "{\"error\":{\"message\":\"Request blocked\",\"type\":\"image_generation_user_error\",\"code\":\"moderation_blocked\"}}"
                        : "{\"created\":1,\"data\":[{\"b64_json\":\"" + b64 + "\"}],\"usage\":{\"total_tokens\":1234}}";
                byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(blocked ? 400 : 200, bytes.length);
                exchange.getResponseBody().write(bytes);
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }
}
