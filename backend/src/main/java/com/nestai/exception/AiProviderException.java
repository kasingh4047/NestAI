package com.nestai.exception;

/**
 * Failure from the image provider. {@code userMessage} is safe to show customers;
 * {@code retryable} marks transient failures (rate limits, 5xx, timeouts).
 */
public class AiProviderException extends RuntimeException {

    private final String userMessage;
    private final boolean retryable;

    public AiProviderException(String userMessage, String detail, boolean retryable) {
        super(detail);
        this.userMessage = userMessage;
        this.retryable = retryable;
    }

    public String getUserMessage() {
        return userMessage;
    }

    public boolean isRetryable() {
        return retryable;
    }
}
