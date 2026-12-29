package io.github.vlovric.dazaikindle.files.dto;

import java.util.List;

public record BookHeadingsResponse(
    String bookTitle,
    List<TocHeadingResponse> headings
) {}
