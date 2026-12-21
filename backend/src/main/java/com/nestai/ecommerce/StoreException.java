package com.nestai.ecommerce;

/** A store API failure; the message is safe to show users (no credentials, no raw bodies). */
public class StoreException extends RuntimeException {

    public StoreException(String message) {
        super(message);
    }
}
