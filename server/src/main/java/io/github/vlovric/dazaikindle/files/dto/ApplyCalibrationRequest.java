package io.github.vlovric.dazaikindle.files.dto;

import java.util.Map;

public record ApplyCalibrationRequest(
    String bookRef,
    String draftId,
    Map<String, Integer> entries
) {}
