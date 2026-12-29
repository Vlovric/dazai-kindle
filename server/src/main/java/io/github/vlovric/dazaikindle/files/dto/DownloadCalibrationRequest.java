package io.github.vlovric.dazaikindle.files.dto;

import java.util.Map;

public record DownloadCalibrationRequest(
    String bookRef,
    Map<String, Integer> entries
) {}
