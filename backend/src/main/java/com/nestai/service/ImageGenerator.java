package com.nestai.service;

/**
 * An AI image service (OpenAI Images, Cloudflare Workers AI, …). The active one is chosen by
 * {@code nestai.ai.provider}. Implementations throw {@link com.nestai.exception.AiProviderException}
 * with a customer-safe message and never log credentials.
 */
public interface ImageGenerator {

    /** Receives each partial preview (JPEG bytes, 0-based index) while an image is still being drawn. */
    @FunctionalInterface
    interface PartialListener {
        void onPartial(int index, byte[] jpeg);
    }

    /** Config key used in nestai.ai.provider, e.g. "openai". */
    String id();

    /** Name shown to users, e.g. "OpenAI". */
    String provider();

    String model();

    boolean isConfigured();

    /** Message shown when not configured. */
    String notConfiguredReason();

    /** True if the service can redesign an uploaded room photo; otherwise photo briefs are drawn from the text description. */
    boolean supportsPhoto();

    /** Number of progress stages per image: partial previews + the final image. */
    int previewStages();

    /** True for services used on a free allowance (shown in the studio). */
    boolean free();

    /** Text-to-image. Returns final JPEG bytes. */
    byte[] generate(String prompt, PartialListener listener);

    /** Redesigns the supplied room photo (PNG). Only called when {@link #supportsPhoto()} is true. */
    byte[] edit(String prompt, byte[] pngPhoto, PartialListener listener);
}
