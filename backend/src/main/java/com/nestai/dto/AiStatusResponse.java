package com.nestai.dto;

/** Tells the frontend whether real AI generation is available, without revealing any secret. */
public record AiStatusResponse(boolean available, String provider, String model, String reason,
        /** Runs on a free allowance (daily limit applies). */
        boolean free,
        /** Can redesign an uploaded room photo; if false, photo briefs are drawn from the room description. */
        boolean photoSupported) {
}
