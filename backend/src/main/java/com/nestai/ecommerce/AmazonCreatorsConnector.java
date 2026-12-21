package com.nestai.ecommerce;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nestai.config.EcommerceProperties;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Amazon.in via the Amazon Creators API (replacement for the deprecated Product Advertising API 5.0).
 * Auth: OAuth 2.0 client credentials (Login with Amazon). The bearer token is cached until shortly
 * before it expires — the token endpoint throttles clients that fetch a token per call.
 * Search: POST {apiBaseUrl}/catalog/v1/searchItems with the x-marketplace header.
 */
@Component
public class AmazonCreatorsConnector implements StoreConnector {

    private static final Logger log = LoggerFactory.getLogger(AmazonCreatorsConnector.class);
    static final List<String> RESOURCES = List.of(
            "images.primary.medium",
            "itemInfo.title",
            "itemInfo.byLineInfo",
            "offersV2.listings.price",
            "offersV2.listings.availability",
            "offersV2.listings.merchantInfo");

    private final EcommerceProperties props;
    private final EcommerceProperties.Amazon cfg;
    private final ObjectMapper json;
    private final HttpClient http;

    private String token;
    private Instant tokenExpires = Instant.EPOCH;

    public AmazonCreatorsConnector(EcommerceProperties props, ObjectMapper json) {
        this.props = props;
        this.cfg = props.amazon();
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    }

    @Override
    public String id() {
        return "amazon";
    }

    @Override
    public String name() {
        return "Amazon.in";
    }

    @Override
    public String api() {
        return "Amazon Creators API";
    }

    @Override
    public boolean isConfigured() {
        return cfg != null && cfg.isConfigured();
    }

    @Override
    public boolean docsVerified() {
        return true;
    }

    @Override
    public List<OnlineListing> search(String query, int limit) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerTag", cfg.partnerTag());
        body.put("marketplace", cfg.marketplace());
        body.put("keywords", query);
        body.put("searchIndex", "All");
        body.put("itemCount", Math.max(1, Math.min(10, limit)));
        body.put("currencyOfPreference", "INR");
        body.put("languagesOfPreference", List.of("en_IN"));
        body.put("resources", RESOURCES);
        String payload = json.writeValueAsString(body);

        HttpResponse<String> res = post(payload, false);
        if (res.statusCode() == 401) { // token expired or revoked early: refresh once
            res = post(payload, true);
        }
        if (res.statusCode() != 200) throw mapError(res);
        return parse(json.readTree(res.body()));
    }

    private HttpResponse<String> post(String payload, boolean forceNewToken) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(strip(cfg.apiBaseUrl()) + "/catalog/v1/searchItems"))
                .timeout(props.requestTimeout())
                .header("Authorization", "Bearer " + accessToken(forceNewToken))
                .header("Content-Type", "application/json")
                .header("x-marketplace", cfg.marketplace())
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();
        return send(req);
    }

    synchronized String accessToken(boolean forceNew) {
        if (!forceNew && token != null && Instant.now().isBefore(tokenExpires)) return token;
        Map<String, String> body = Map.of(
                "grant_type", "client_credentials",
                "client_id", cfg.credentialId(),
                "client_secret", cfg.credentialSecret(),
                "scope", "creatorsapi::default");
        HttpRequest req = HttpRequest.newBuilder(URI.create(cfg.tokenUrl()))
                .timeout(props.requestTimeout())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build();
        HttpResponse<String> res = send(req);
        if (res.statusCode() == 429) throw new StoreException("Amazon sign-in is rate limited. Try again in a few minutes.");
        if (res.statusCode() != 200) {
            log.warn("Amazon token request failed: HTTP {}", res.statusCode());
            throw new StoreException("Amazon rejected the NestAI credentials. Check the Credential ID/Secret and the token URL for your credential version.");
        }
        JsonNode node = json.readTree(res.body());
        String value = node.path("access_token").asString("");
        if (value.isBlank()) throw new StoreException("Amazon sign-in returned no access token.");
        long ttl = node.path("expires_in").asLong(3600);
        token = value;
        tokenExpires = Instant.now().plusSeconds(Math.max(60, ttl - 60)); // renew a minute early
        return token;
    }

    private StoreException mapError(HttpResponse<String> res) {
        String type = "";
        String reason = "";
        try {
            JsonNode n = json.readTree(res.body());
            type = n.path("type").asString(n.path("__type").asString(""));
            reason = n.path("reason").asString("");
        } catch (RuntimeException ignored) {
            // non-JSON error body
        }
        log.warn("Amazon searchItems failed: HTTP {} {} {}", res.statusCode(), type, reason);
        return switch (res.statusCode()) {
            case 429 -> new StoreException("Amazon's request limit was reached. Try again shortly.");
            case 400 -> new StoreException(reason.contains("PartnerTag") || reason.contains("Associate")
                    ? "Amazon says the partner tag isn't linked to this credential for Amazon.in."
                    : "Amazon couldn't process this search.");
            case 401 -> new StoreException("Amazon rejected the access token.");
            case 403 -> new StoreException("AssociateNotEligible".equals(reason)
                    ? "This Amazon Associates account isn't eligible for the Creators API yet (it needs recent qualifying sales)."
                    : "Amazon denied access to the Creators API for this account.");
            default -> new StoreException("Amazon is not responding right now.");
        };
    }

    List<OnlineListing> parse(JsonNode root) {
        List<OnlineListing> out = new ArrayList<>();
        for (JsonNode item : root.path("searchResult").path("items")) {
            String asin = item.path("asin").asString("");
            JsonNode listing = item.path("offersV2").path("listings").path(0);
            JsonNode price = listing.path("price");
            boolean hidePrice = listing.path("violatesMAP").asBoolean(false);
            BigDecimal amount = hidePrice ? null : decimal(price.path("money").path("amount"));
            BigDecimal mrp = hidePrice ? null : decimal(price.path("savingBasis").path("money").path("amount"));
            if (mrp != null && amount != null && mrp.compareTo(amount) <= 0) mrp = null;
            JsonNode avail = listing.path("availability");
            out.add(new OnlineListing(
                    "amazon:" + asin,
                    id(),
                    item.path("itemInfo").path("title").path("displayValue").asString(asin),
                    text(item.path("itemInfo").path("byLineInfo").path("brand").path("displayValue")),
                    text(listing.path("merchantInfo").path("name")),
                    item.path("detailPageURL").asString(""), // must be used unmodified (affiliate attribution)
                    text(item.path("images").path("primary").path("medium").path("url")),
                    amount,
                    mrp,
                    discountPct(amount, mrp),
                    price.path("money").path("currency").asString("INR"),
                    availability(avail.path("type").asString(""), listing.isMissingNode()),
                    text(avail.path("message")),
                    hidePrice ? "Price shown on Amazon only (manufacturer's advertised-price policy)." : null));
        }
        return out;
    }

    static String availability(String type, boolean noOffer) {
        if (noOffer) return "out"; // Amazon: no featured offer means out of stock
        return switch (type) {
            case "IN_STOCK" -> "in_stock";
            case "IN_STOCK_SCARCE" -> "low";
            case "OUT_OF_STOCK", "UNAVAILABLE" -> "out";
            case "PREORDER", "AVAILABLE_DATE", "LEADTIME" -> "preorder";
            default -> "unknown";
        };
    }

    private HttpResponse<String> send(HttpRequest req) {
        try {
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new StoreException("Couldn't reach Amazon.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new StoreException("Amazon search was cancelled.");
        }
    }

    static Integer discountPct(BigDecimal price, BigDecimal mrp) {
        if (price == null || mrp == null) return null;
        return mrp.subtract(price).multiply(BigDecimal.valueOf(100)).divide(mrp, 0, RoundingMode.HALF_UP).intValue();
    }

    static BigDecimal decimal(JsonNode n) {
        if (n.isNumber()) return n.decimalValue();
        if (n.isString() && !n.asString().isBlank()) {
            try {
                return new BigDecimal(n.asString().trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    static String text(JsonNode n) {
        String s = n.asString("");
        return s.isBlank() ? null : s;
    }

    static String strip(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
