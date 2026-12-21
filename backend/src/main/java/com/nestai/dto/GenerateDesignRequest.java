package com.nestai.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * Design brief for one room. Until rooms are stored on the server (Phase 2), the frontend sends
 * the room details with the request.
 */
public record GenerateDesignRequest(
        @NotNull @Pattern(regexp = "photo|dimension") String mode,
        @Valid @NotNull Room room,
        @NotBlank @Size(max = 40) String style,
        @Valid @NotNull Palette palette,
        @Size(max = 500) String instructions,
        @Size(max = 10) List<@Size(max = 40) String> materials,
        @Positive Double budget) {

    public record Room(
            @NotBlank @Size(max = 80) String name,
            @NotBlank @Size(max = 40) String type,
            @NotNull @DecimalMin("0.5") @DecimalMax("200") Double length,
            @NotNull @DecimalMin("0.5") @DecimalMax("200") Double width,
            @DecimalMin("1.5") @DecimalMax("50") Double height,
            @NotNull @Pattern(regexp = "ft|m") String unit) {
    }

    public record Palette(
            @NotBlank @Size(max = 40) String name,
            @NotNull @Size(min = 1, max = 6) List<@Pattern(regexp = "#[0-9a-fA-F]{6}") String> colors) {
    }
}
