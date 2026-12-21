package com.nestai;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Live store search against local fakes of the Amazon Creators API (OAuth token + searchItems)
 * and the Flipkart Affiliate API. Verifies the wire format, token caching, parsing, error mapping and caching.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class LiveShopApiTests {

    record Captured(String path, Map<String, List<String>> headers, String query, String body) {
    }

    static final ObjectMapper JSON = new ObjectMapper();
    static final List<Captured> CAPTURED = new CopyOnWriteArrayList<>();
    static final AtomicInteger TOKEN_CALLS = new AtomicInteger();
    /** Body of the first token request (the token is cached across tests, so it may come from any test). */
    static final AtomicReference<String> TOKEN_BODY = new AtomicReference<>();
    /** Next status for searchItems (200 = normal). */
    static final AtomicReference<Integer> AMAZON_STATUS = new AtomicReference<>(200);
    static final HttpServer FAKE = startFake();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        String base = "http://127.0.0.1:" + FAKE.getAddress().getPort();
        r.add("nestai.ecommerce.amazon.credential-id", () -> "cred-id-1");
        r.add("nestai.ecommerce.amazon.credential-secret", () -> "cred-secret-xyz");
        r.add("nestai.ecommerce.amazon.partner-tag", () -> "nestai-21");
        r.add("nestai.ecommerce.amazon.token-url", () -> base + "/auth/o2/token");
        r.add("nestai.ecommerce.amazon.api-base-url", () -> base);
        r.add("nestai.ecommerce.flipkart.affiliate-id", () -> "fkid");
        r.add("nestai.ecommerce.flipkart.affiliate-token", () -> "fk-token-abc");
        r.add("nestai.ecommerce.flipkart.search-url", () -> base + "/affiliate/1.0/search.json");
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
        AMAZON_STATUS.set(200);
    }

    @Test
    void platformsReportLiveWithoutRevealingCredentials() throws Exception {
        HttpResponse<String> res = get("/api/v1/ecommerce/live/platforms");
        assertThat(res.statusCode()).isEqualTo(200);
        assertThat(res.body()).contains("\"id\":\"amazon\"").contains("\"status\":\"live\"").contains("Amazon Creators API")
                .doesNotContain("cred-secret-xyz").doesNotContain("fk-token-abc");
    }

    @Test
    void searchesBothStoresWithCorrectWireFormat() throws Exception {
        HttpResponse<String> res = get("/api/v1/ecommerce/live/search?q=" + enc("wooden sofa set") + "&platforms=amazon,flipkart");
        assertThat(res.statusCode()).isEqualTo(200);
        JsonNode body = JSON.readTree(res.body());
        assertThat(body.path("query").asString()).isEqualTo("wooden sofa set");

        // Amazon request
        JsonNode tokenBody = JSON.readTree(TOKEN_BODY.get());
        assertThat(tokenBody.path("grant_type").asString()).isEqualTo("client_credentials");
        assertThat(tokenBody.path("scope").asString()).isEqualTo("creatorsapi::default");
        assertThat(tokenBody.path("client_id").asString()).isEqualTo("cred-id-1");
        Captured search = CAPTURED.stream().filter(c -> c.path().equals("/catalog/v1/searchItems")).findFirst().orElseThrow();
        assertThat(search.headers().get("Authorization")).containsExactly("Bearer test-access-token");
        assertThat(search.headers().get("X-marketplace")).containsExactly("www.amazon.in");
        JsonNode sb = JSON.readTree(search.body());
        assertThat(sb.path("partnerTag").asString()).isEqualTo("nestai-21");
        assertThat(sb.path("keywords").asString()).isEqualTo("wooden sofa set");
        assertThat(sb.path("itemCount").asInt()).isEqualTo(8);
        assertThat(sb.path("resources").toString()).contains("offersV2.listings.price").contains("offersV2.listings.availability");

        // Flipkart request
        Captured fk = CAPTURED.stream().filter(c -> c.path().startsWith("/affiliate")).findFirst().orElseThrow();
        assertThat(fk.headers().get("Fk-affiliate-id")).containsExactly("fkid");
        assertThat(fk.headers().get("Fk-affiliate-token")).containsExactly("fk-token-abc");
        assertThat(fk.query()).contains("query=wooden+sofa+set").contains("resultCount=8");

        // Parsed Amazon listings
        JsonNode amazon = result(body, "amazon");
        assertThat(amazon.path("status").asString()).isEqualTo("ok");
        assertThat(amazon.path("fetchedAt").asString()).isNotBlank();
        JsonNode a0 = amazon.path("listings").path(0);
        assertThat(a0.path("title").asString()).isEqualTo("Sheesham Wood 3 Seater Sofa");
        assertThat(a0.path("price").decimalValue()).isEqualByComparingTo("24999");
        assertThat(a0.path("mrp").decimalValue()).isEqualByComparingTo("39999");
        assertThat(a0.path("discountPct").asInt()).isEqualTo(38);
        assertThat(a0.path("availability").asString()).isEqualTo("low");
        assertThat(a0.path("url").asString()).isEqualTo("https://www.amazon.in/dp/B0SOFA1?tag=nestai-21");
        assertThat(a0.path("brand").asString()).isEqualTo("WoodCraft");
        JsonNode a1 = amazon.path("listings").path(1); // MAP item: price must be hidden
        assertThat(a1.has("price")).isFalse();
        assertThat(a1.path("priceNote").asString()).contains("advertised-price");
        JsonNode a2 = amazon.path("listings").path(2); // no offer => out of stock
        assertThat(a2.path("availability").asString()).isEqualTo("out");

        // Parsed Flipkart listings
        JsonNode f0 = result(body, "flipkart").path("listings").path(0);
        assertThat(f0.path("price").decimalValue()).isEqualByComparingTo("21499");
        assertThat(f0.path("mrp").decimalValue()).isEqualByComparingTo("32000");
        assertThat(f0.path("availability").asString()).isEqualTo("in_stock");
        assertThat(f0.path("imageUrl").asString()).isEqualTo("https://img.example/400.jpg");
        assertThat(result(body, "flipkart").path("listings").path(1).path("availability").asString()).isEqualTo("out");
    }

    @Test
    void cachesResultsAndReusesTheToken() throws Exception {
        int tokensBefore = TOKEN_CALLS.get();
        get("/api/v1/ecommerce/live/search?q=" + enc("pendant light") + "&platforms=amazon");
        get("/api/v1/ecommerce/live/search?q=" + enc("Pendant  Light") + "&platforms=amazon"); // same query, cached
        get("/api/v1/ecommerce/live/search?q=" + enc("floor lamp") + "&platforms=amazon");
        long searches = CAPTURED.stream().filter(c -> c.path().equals("/catalog/v1/searchItems")).count();
        assertThat(searches).isEqualTo(2);
        assertThat(TOKEN_CALLS.get() - tokensBefore).isLessThanOrEqualTo(1);
    }

    @Test
    void oneStoreFailingDoesNotBreakTheOther() throws Exception {
        AMAZON_STATUS.set(403);
        HttpResponse<String> res = get("/api/v1/ecommerce/live/search?q=" + enc("ineligible test") + "&platforms=amazon,flipkart");
        assertThat(res.statusCode()).isEqualTo(200);
        JsonNode body = JSON.readTree(res.body());
        assertThat(result(body, "amazon").path("status").asString()).isEqualTo("error");
        assertThat(result(body, "amazon").path("message").asString()).contains("isn't eligible");
        assertThat(result(body, "flipkart").path("status").asString()).isEqualTo("ok");
    }

    @Test
    void throttlingIsReportedAndNotCached() throws Exception {
        AMAZON_STATUS.set(429);
        JsonNode first = JSON.readTree(get("/api/v1/ecommerce/live/search?q=" + enc("throttle test") + "&platforms=amazon").body());
        assertThat(result(first, "amazon").path("message").asString()).contains("request limit");
        AMAZON_STATUS.set(200);
        JsonNode second = JSON.readTree(get("/api/v1/ecommerce/live/search?q=" + enc("throttle test") + "&platforms=amazon").body());
        assertThat(result(second, "amazon").path("status").asString()).isEqualTo("ok");
    }

    @Test
    void rejectsEmptyQuery() throws Exception {
        assertThat(get("/api/v1/ecommerce/live/search?q=%20").statusCode()).isEqualTo(400);
    }

    // ---------------------------------------------------------------- helpers

    static JsonNode result(JsonNode body, String platform) {
        for (JsonNode r : body.path("results")) if (r.path("platformId").asString().equals(platform)) return r;
        throw new AssertionError("no result for " + platform + ": " + body);
    }

    HttpResponse<String> get(String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    static HttpServer startFake() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/auth/o2/token", ex -> {
                capture(ex);
                TOKEN_BODY.compareAndSet(null, CAPTURED.get(CAPTURED.size() - 1).body());
                TOKEN_CALLS.incrementAndGet();
                reply(ex, 200, "{\"access_token\":\"test-access-token\",\"scope\":\"creatorsapi::default\",\"token_type\":\"bearer\",\"expires_in\":3600}");
            });
            server.createContext("/catalog/v1/searchItems", ex -> {
                capture(ex);
                int status = AMAZON_STATUS.get();
                if (status == 403) {
                    reply(ex, 403, "{\"type\":\"AccessDeniedException\",\"message\":\"Your account does not currently meet the eligibility requirements.\",\"reason\":\"AssociateNotEligible\"}");
                } else if (status == 429) {
                    reply(ex, 429, "{\"type\":\"ThrottleException\",\"message\":\"The request was denied due to request throttling.\"}");
                } else {
                    reply(ex, 200, AMAZON_RESPONSE);
                }
            });
            server.createContext("/affiliate/1.0/search.json", ex -> {
                capture(ex);
                reply(ex, 200, FLIPKART_RESPONSE);
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    static void capture(HttpExchange ex) throws IOException {
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        CAPTURED.add(new Captured(ex.getRequestURI().getPath(), Map.copyOf(ex.getRequestHeaders()), ex.getRequestURI().getRawQuery(), body));
    }

    static void reply(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }

    static final String AMAZON_RESPONSE = """
            {"searchResult":{"totalResultCount":3,"items":[
              {"asin":"B0SOFA1","detailPageURL":"https://www.amazon.in/dp/B0SOFA1?tag=nestai-21",
               "images":{"primary":{"medium":{"url":"https://m.media-amazon.com/sofa.jpg","height":160,"width":160}}},
               "itemInfo":{"title":{"displayValue":"Sheesham Wood 3 Seater Sofa"},"byLineInfo":{"brand":{"displayValue":"WoodCraft"}}},
               "offersV2":{"listings":[{"availability":{"type":"IN_STOCK_SCARCE","message":"Only 2 left in stock."},
                 "merchantInfo":{"name":"WoodCraft Store"},
                 "price":{"money":{"amount":24999,"currency":"INR","displayAmount":"₹24,999"},
                          "savingBasis":{"money":{"amount":39999,"currency":"INR"},"savingBasisType":"LIST_PRICE"}}}]}},
              {"asin":"B0MAP","detailPageURL":"https://www.amazon.in/dp/B0MAP?tag=nestai-21",
               "itemInfo":{"title":{"displayValue":"Designer Recliner"}},
               "offersV2":{"listings":[{"availability":{"type":"IN_STOCK"},"violatesMAP":true,
                 "price":{"money":{"amount":55000,"currency":"INR"}}}]}},
              {"asin":"B0NONE","detailPageURL":"https://www.amazon.in/dp/B0NONE?tag=nestai-21",
               "itemInfo":{"title":{"displayValue":"Teak Sofa (no offers)"}}}
            ]}}
            """;

    static final String FLIPKART_RESPONSE = """
            {"products":[
              {"productBaseInfoV1":{"productId":"SOFA123","title":"Solid Wood 3 Seater Sofa","productBrand":"HomeTown",
                "productUrl":"https://dl.flipkart.com/dl/sofa?affid=fkid",
                "imageUrls":{"200x200":"https://img.example/200.jpg","400x400":"https://img.example/400.jpg"},
                "maximumRetailPrice":{"amount":32000.0,"currency":"INR"},
                "flipkartSellingPrice":{"amount":22999.0,"currency":"INR"},
                "flipkartSpecialPrice":{"amount":21499.0,"currency":"INR"},
                "inStock":true},
               "productShippingInfoV1":{"sellerName":"RetailNet"}},
              {"productBaseInfoV1":{"productId":"SOFA999","title":"Fabric Sofa","productUrl":"https://dl.flipkart.com/dl/x",
                "flipkartSellingPrice":{"amount":15999.0,"currency":"INR"},"inStock":false}}
            ]}
            """;
}
