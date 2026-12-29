package io.github.vlovric.dazaikindle.files.dto;

import java.time.Instant;

public record ApplyCalibrationResponse(
    String name,
    Instant lastModified,
    String draftId,
    String format,
    int pointsUsed,
    Double rmseLocations,
    boolean highRmseWarning
) {}
