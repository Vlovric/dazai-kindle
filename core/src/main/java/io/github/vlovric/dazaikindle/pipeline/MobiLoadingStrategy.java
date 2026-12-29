package io.github.vlovric.dazaikindle.pipeline;

import java.util.List;

import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.pipeline.steps.LoadMobiStep;

/**
 * Direct binary MOBI/KF8 (.azw3/.mobi) loading pipeline.
 * Extracts metadata and exact Kindle heading locations directly from embedded NCX INDX records
 * without Calibre or calibration, falling back to {@link EpubLoadingStrategy} only if the file
 * has no embedded NCX index ({@code ncx_idx == 0xFFFFFFFF}).
 */
public class MobiLoadingStrategy implements BookLoadingStrategy {

    private final BookLoadingStrategy epubFallbackStrategy;

    public MobiLoadingStrategy(BookLoadingStrategy epubFallbackStrategy) {
        this.epubFallbackStrategy = epubFallbackStrategy;
    }

    @Override
    public List<PipelineStep> buildSteps(AppArgs args) {
        return List.of(
            new LoadMobiStep(args, epubFallbackStrategy)
        );
    }
}
