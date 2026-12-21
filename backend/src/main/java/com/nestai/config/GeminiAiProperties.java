package com.nestai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Google Gemini image generation ("Nano Banana" models) via the Gemini API Interactions endpoint
 * (prefix {@code nestai.ai.gemini}). The API key stays on the server. Image output is paid
 * (no free tier for image output at the time of writing).
 */
@ConfigurationProperties(prefix = "nestai.ai.gemini")
public record GeminiAiProperties(
        String apiKey,
        /** e.g. gemini-nano-banana-2.1 */
        String model,
        String baseUrl,
        /** Value of the Api-Revision header used by the Interactions API. */
        String apiRevision,
        /** e.g. 3:2 (landscape room view). Blank = model default. */
        String aspectRatio,
        /** 1K, 2K or 4K (uppercase K). Blank = model default (1K). */
        String imageSize) {

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }
}
