package com.nestai.dto;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Status of an asynchronous design-generation job. Sent to the browser on every change (Server-Sent
 * Events) and also available by polling. {@code variants} shows each concept's live progress,
 * including the latest partial preview image while it is still being drawn.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GenerationJobResponse(
        String jobId,
        JobStatus status,
        int progress,
        String error,
        String warning,
        String provider,
        String model,
        Instant createdAt,
        List<VariantProgress> variants,
        List<DesignConcept> designs) {

    public enum JobStatus { QUEUED, PROCESSING, COMPLETED, FAILED }

    public enum VariantStatus { WAITING, RENDERING, DONE, FAILED }

    /**
     * Live state of one concept. {@code previewUrl} is the newest partial image while rendering and the
     * final image once done; {@code stage} counts previews received ({@code totalStages} = partials + final).
     */
    public record VariantProgress(String key, String title, String summary, VariantStatus status, String previewUrl, int stage, int totalStages,
            String error) {
    }

    /** One finished concept. imageUrl is served by this API. */
    public record DesignConcept(String id, String variant, String title, String style, String summary, String imageUrl) {
    }
}
