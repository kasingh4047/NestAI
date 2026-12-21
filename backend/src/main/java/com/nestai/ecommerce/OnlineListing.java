package com.nestai.ecommerce;

import java.math.BigDecimal;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * One product listing returned by a store's official partner API.
 * {@code price} is null when the store doesn't allow showing it (e.g. Amazon minimum-advertised-price items).
 * availability: in_stock | low | out | preorder | unknown.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record OnlineListing(
        String id,
        String platformId,
        String title,
        String brand,
        String seller,
        String url,
        String imageUrl,
        BigDecimal price,
        BigDecimal mrp,
        Integer discountPct,
        String currency,
        String availability,
        String availabilityText,
        String priceNote) {
}
