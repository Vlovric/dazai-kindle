package io.github.vlovric.dazaikindle.files.exceptions;

import org.springframework.http.HttpStatus;

import io.github.vlovric.dazaikindle.common.exception.ApiException;

public class InvalidCalibrationException extends ApiException {

    public InvalidCalibrationException(String message) {
        super(HttpStatus.BAD_REQUEST, message);
    }
}
