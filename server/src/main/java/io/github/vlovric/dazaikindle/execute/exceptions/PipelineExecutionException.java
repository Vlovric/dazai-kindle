package io.github.vlovric.dazaikindle.execute.exceptions;

import org.springframework.http.HttpStatus;

import io.github.vlovric.dazaikindle.common.exception.ApiException;

public class PipelineExecutionException extends ApiException {
    public PipelineExecutionException(Exception cause) {
        super(HttpStatus.INTERNAL_SERVER_ERROR, formatMessage(cause));
    }

    private static String formatMessage(Exception cause) {
        String raw = cause.getMessage();
        if (raw == null || raw.isBlank()) {
            return "Pipeline execution failed";
        }
        String cleaned = raw.replaceFirst("^\\[DazaiKindle]\\s*❌\\s*", "").trim();
        return cleaned.isEmpty() ? "Pipeline execution failed" : cleaned;
    }
}
