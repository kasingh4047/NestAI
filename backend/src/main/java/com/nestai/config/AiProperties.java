package com.nestai.config;

import java.nio.file.Path;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * AI image generation settings (prefix {@code nestai.ai}). The API key comes from the
 * OPENAI_API_KEY environment variable or an untracked config file — never from source control.
 */
@ConfigurationProperties(prefix = "nestai.ai")
public record AiProperties(
        /** Which image service to use: auto (OpenAI if configured, else Cloudflare free), openai or cloudflare. */
        String provider,
        String openaiApiKey,
        String openaiBaseUrl,
        String imageModel,
        String imageSize,
        String imageQuality,
        int outputCompression,
        Duration requestTimeout,
        int maxConcurrentJobs,
        Path storageDir,
        /** Partial previews streamed per image (0–3). 0 disables streaming. Each preview adds a small cost. */
        int partialImages) {

    public boolean isConfigured() {
        return openaiApiKey != null && !openaiApiKey.isBlank();
    }
}
