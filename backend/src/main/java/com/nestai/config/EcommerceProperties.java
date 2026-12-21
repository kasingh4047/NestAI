package com.nestai.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Online-store connector settings (prefix {@code nestai.ecommerce}). Credentials come from environment
 * variables or the untracked backend/config/application.properties file — never from source control
 * and never from the frontend.
 */
@ConfigurationProperties(prefix = "nestai.ecommerce")
public record EcommerceProperties(
        /** How long live prices are reused. Amazon's guidance caps cached offer data at 1 hour. */
        Duration cacheTtl,
        Duration requestTimeout,
        /** Listings requested per platform (Amazon allows 1–10). */
        int resultsPerPlatform,
        Amazon amazon,
        Flipkart flipkart) {

    /** Amazon Creators API (successor of Product Advertising API 5.0). OAuth 2.0 client credentials. */
    public record Amazon(String credentialId, String credentialSecret, String partnerTag, String tokenUrl, String apiBaseUrl, String marketplace) {
        public boolean isConfigured() {
            return notBlank(credentialId) && notBlank(credentialSecret) && notBlank(partnerTag);
        }
    }

    /** Flipkart Affiliate API (product search). */
    public record Flipkart(String affiliateId, String affiliateToken, String searchUrl) {
        public boolean isConfigured() {
            return notBlank(affiliateId) && notBlank(affiliateToken);
        }
    }

    static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
