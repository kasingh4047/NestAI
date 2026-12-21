package com.nestai.ecommerce;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nestai.config.EcommerceProperties;

/**
 * Runs a search on every selected, configured store in parallel. Results are cached per store + query
 * for {@code cacheTtl} (Amazon allows offer data to be cached for at most 1 hour). Errors are never
 * cached and never fail the other stores.
 */
@Service
public class LiveShopService {

    private static final Logger log = LoggerFactory.getLogger(LiveShopService.class);
    private static final int MAX_CACHE = 500;

    public record PlatformStatus(String id, String name, String api, String status, boolean docsVerified) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PlatformResult(String platformId, String platformName, String status, String message, Instant fetchedAt, List<OnlineListing> listings) {
    }

    public record SearchResponse(String query, List<PlatformResult> results) {
    }

    private record Cached(Instant at, List<OnlineListing> listings) {
    }

    private final List<StoreConnector> connectors;
    private final EcommerceProperties props;
    private final ExecutorService executor;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public LiveShopService(List<StoreConnector> connectors, EcommerceProperties props, ExecutorService aiExecutor) {
        this.connectors = connectors;
        this.props = props;
        this.executor = aiExecutor;
    }

    public List<PlatformStatus> platforms() {
        return connectors.stream()
                .map(c -> new PlatformStatus(c.id(), c.name(), c.api(), c.isConfigured() ? "live" : "not_configured", c.docsVerified()))
                .toList();
    }

    public SearchResponse search(String rawQuery, List<String> platformIds) {
        String query = rawQuery.trim().replaceAll("\\s+", " ");
        List<StoreConnector> chosen = connectors.stream()
                .filter(c -> platformIds.isEmpty() || platformIds.contains(c.id()))
                .toList();
        List<Future<PlatformResult>> futures = new ArrayList<>();
        for (StoreConnector c : chosen) futures.add(executor.submit(() -> searchOne(c, query)));
        List<PlatformResult> results = new ArrayList<>();
        for (int i = 0; i < futures.size(); i++) {
            StoreConnector c = chosen.get(i);
            try {
                results.add(futures.get(i).get());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                results.add(new PlatformResult(c.id(), c.name(), "error", "Search was cancelled.", null, List.of()));
            } catch (Exception e) {
                log.warn("{} search crashed", c.id(), e);
                results.add(new PlatformResult(c.id(), c.name(), "error", "Search failed unexpectedly.", null, List.of()));
            }
        }
        return new SearchResponse(query, results);
    }

    private PlatformResult searchOne(StoreConnector c, String query) {
        if (!c.isConfigured()) {
            return new PlatformResult(c.id(), c.name(), "not_configured", c.api() + " credentials are not set on the server.", null, List.of());
        }
        String key = c.id() + "|" + query.toLowerCase(Locale.ROOT);
        Cached hit = cache.get(key);
        if (hit != null && hit.at().plus(props.cacheTtl()).isAfter(Instant.now())) {
            return new PlatformResult(c.id(), c.name(), "ok", null, hit.at(), hit.listings());
        }
        try {
            List<OnlineListing> listings = c.search(query, props.resultsPerPlatform());
            Instant now = Instant.now();
            if (cache.size() >= MAX_CACHE) evictExpired();
            cache.put(key, new Cached(now, listings));
            return new PlatformResult(c.id(), c.name(), "ok", null, now, listings);
        } catch (StoreException e) {
            return new PlatformResult(c.id(), c.name(), "error", e.getMessage(), null, List.of());
        }
    }

    private void evictExpired() {
        Instant cutoff = Instant.now().minus(props.cacheTtl());
        cache.entrySet().removeIf(e -> e.getValue().at().isBefore(cutoff));
        if (cache.size() >= MAX_CACHE) cache.clear();
    }
}
