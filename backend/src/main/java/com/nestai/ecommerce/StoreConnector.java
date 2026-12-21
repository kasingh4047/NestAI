package com.nestai.ecommerce;

import java.util.List;

/** An official partner API for one online store. Implementations must never log credentials. */
public interface StoreConnector {

    String id();

    String name();

    /** Name of the partner API, shown to users. */
    String api();

    boolean isConfigured();

    /** True once the integration has been checked against the provider's current documentation. */
    boolean docsVerified();

    /** Searches the store. Throws {@link StoreException} with a user-safe message on failure. */
    List<OnlineListing> search(String query, int limit);
}
