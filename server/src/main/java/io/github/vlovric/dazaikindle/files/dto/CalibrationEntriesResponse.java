package io.github.vlovric.dazaikindle.files.dto;

import java.util.Map;

public record CalibrationEntriesResponse(
    Map<String, Integer> entries
) {}
