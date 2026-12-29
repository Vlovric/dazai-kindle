package io.github.vlovric.dazaikindle.pipeline;

import java.util.List;

import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.pipeline.steps.FitCalibrationStep;
import io.github.vlovric.dazaikindle.pipeline.steps.LoadEpubStep;
import io.github.vlovric.dazaikindle.pipeline.steps.ParseTocStep;
import io.github.vlovric.dazaikindle.pipeline.steps.PreprocessBookStep;
import io.github.vlovric.dazaikindle.pipeline.steps.PrintCalibrationTemplateStep;
import io.github.vlovric.dazaikindle.pipeline.steps.ResolveHeadingsStep;

/**
 * Standard EPUB loading pipeline: optional Calibre preprocessing (when used as fallback for
 * NCX-less legacy MOBI/AZW3 files), EPUB extraction, TOC parsing, optional calibration template
 * export, optional OLS calibration fit, and byte-offset heading resolution.
 */
public class EpubLoadingStrategy implements BookLoadingStrategy {

    @Override
    public List<PipelineStep> buildSteps(AppArgs args) {
        return List.of(
            new PreprocessBookStep(args),           // validates file; converts .azw3/.mobi via Calibre if invoked as fallback
            new LoadEpubStep(),                     // extract zip, parse OPF/spine/metadata
            new ParseTocStep(),                     // NCX or XHTML TOC → List<TocEntry>
            new PrintCalibrationTemplateStep(args), // [EXIT] if --print-calibration-template
            new FitCalibrationStep(args),           // optional least-squares fit from calibration file (falls back to defaults)
            new ResolveHeadingsStep()               // byte offsets → Kindle locations
        );
    }
}
