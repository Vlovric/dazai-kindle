package io.github.vlovric.dazaikindle.pipeline;

import java.util.List;

import io.github.vlovric.dazaikindle.AppArgs;

/**
 * Strategy that supplies the format-specific leading {@link PipelineStep}s responsible for
 * loading the book, extracting metadata and TOC entries, performing any format-specific
 * calibration, and populating {@link PipelineContext#resolvedHeadings}.
 *
 * All downstream steps (headings-only export, clippings parsing, grouping, template rendering)
 * are format-agnostic and composed uniformly by {@link Pipeline}.
 */
public interface BookLoadingStrategy {

    List<PipelineStep> buildSteps(AppArgs args);
}
