package com.nestai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cloudflare Workers AI (prefix {@code nestai.ai.cloudflare}) — the free option: the Workers Free plan
 * includes a daily allowance of AI compute ("neurons"). The API token stays on the server.
 */
@ConfigurationProperties(prefix = "nestai.ai.cloudflare")
public record CloudflareAiProperties(
        String accountId,
        String apiToken,
        /** e.g. @cf/black-forest-labs/flux-1-schnell (zero data retention). */
        String model,
        /** Diffusion steps (flux-1-schnell: 1–8). More steps = more detail and more of the daily allowance. */
        int steps,
        String baseUrl) {

    public boolean isConfigured() {
        return accountId != null && !accountId.isBlank() && apiToken != null && !apiToken.isBlank();
    }
}
