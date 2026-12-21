package com.nestai.ecommerce;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.nestai.config.EcommerceProperties;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Flipkart via the Flipkart Affiliate API keyword search:
 * GET {searchUrl}?query=…&resultCount=… with Fk-Affiliate-Id / Fk-Affiliate-Token headers,
 * response products[].productBaseInfoV1.
 * NOTE: Flipkart's public API docs page was unavailable when this was written, so this follows the
 * long-standing v1.0 format. The URL is configurable; verify it against the docs in your affiliate dashboard.
 */
@Component
public class FlipkartAffiliateConnector implements StoreConnector {

    private static final Logger log = LoggerFactory.getLogger(FlipkartAffiliateConnector.class);

    private final EcommerceProperties props;
    private final EcommerceProperties.Flipkart cfg;
    private final ObjectMapper json;
    private final HttpClient http;

    public FlipkartAffiliateConnector(EcommerceProperties props, ObjectMapper json) {
        this.props = props;
        this.cfg = props.flipkart();
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NORMAL).build();
    }

    @Override
    public String id() {
        return "flipkart";
    }

    @Override
    public String name() {
        return "Flipkart";
    }

    @Override
    public String api() {
        return "Flipkart Affiliate API";
    }

    @Override
    public boolean isConfigured() {
        return cfg != null && cfg.isConfigured();
    }

    @Override
    public boolean docsVerified() {
        return false;
    }

    @Override
    public List<OnlineListing> search(String query, int limit) {
        String url = cfg.searchUrl() + (cfg.searchUrl().contains("?") ? "&" : "?")
                + "query=" + URLEncoder.encode(query, StandardCharsets.UTF_8)
                + "&resultCount=" + Math.max(1, Math.min(10, limit));
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(props.requestTimeout())
                .header("Fk-Affiliate-Id", cfg.affiliateId())
                .header("Fk-Affiliate-Token", cfg.affiliateToken())
                .header("Accept", "application/json")
                .GET()
                .build();
        HttpResponse<String> res;
        try {
            res = http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new StoreException("Couldn't reach Flipkart.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new StoreException("Flipkart search was cancelled.");
        }
        if (res.statusCode() != 200) {
            log.warn("Flipkart search failed: HTTP {}", res.statusCode());
            throw switch (res.statusCode()) {
                case 401, 403 -> new StoreException("Flipkart rejected the affiliate ID/token.");
                case 404, 410 -> new StoreException("Flipkart's search address has changed. Update nestai.ecommerce.flipkart.search-url from your affiliate dashboard.");
                case 429 -> new StoreException("Flipkart's request limit was reached. Try again shortly.");
                default -> new StoreException("Flipkart is not responding right now.");
            };
        }
        return parse(json.readTree(res.body()));
    }

    List<OnlineListing> parse(JsonNode root) {
        List<OnlineListing> out = new ArrayList<>();
        JsonNode products = root.path("products").isArray() ? root.path("products") : root.path("productInfoList");
        for (JsonNode p : products) {
            JsonNode b = p.path("productBaseInfoV1");
            if (b.isMissingNode()) continue;
            BigDecimal special = AmazonCreatorsConnector.decimal(b.path("flipkartSpecialPrice").path("amount"));
            BigDecimal selling = AmazonCreatorsConnector.decimal(b.path("flipkartSellingPrice").path("amount"));
            BigDecimal price = special != null ? special : selling;
            BigDecimal mrp = AmazonCreatorsConnector.decimal(b.path("maximumRetailPrice").path("amount"));
            if (mrp != null && price != null && mrp.compareTo(price) <= 0) mrp = null;
            JsonNode inStock = b.path("inStock");
            String productId = b.path("productId").asString("");
            out.add(new OnlineListing(
                    "flipkart:" + productId,
                    id(),
                    b.path("title").asString(productId),
                    AmazonCreatorsConnector.text(b.path("productBrand")),
                    AmazonCreatorsConnector.text(p.path("productShippingInfoV1").path("sellerName")),
                    b.path("productUrl").asString(""),
                    firstImage(b.path("imageUrls")),
                    price,
                    mrp,
                    AmazonCreatorsConnector.discountPct(price, mrp),
                    b.path("flipkartSellingPrice").path("currency").asString("INR"),
                    inStock.isBoolean() ? (inStock.asBoolean() ? "in_stock" : "out") : "unknown",
                    null,
                    null));
        }
        return out;
    }

    private static String firstImage(JsonNode urls) {
        for (String size : List.of("400x400", "200x200", "800x800")) {
            String u = urls.path(size).asString("");
            if (!u.isBlank()) return u;
        }
        for (JsonNode n : urls) {
            String u = n.asString("");
            if (!u.isBlank()) return u;
        }
        return null;
    }
}
