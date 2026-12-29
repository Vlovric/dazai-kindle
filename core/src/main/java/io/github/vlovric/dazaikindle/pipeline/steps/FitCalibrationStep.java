package io.github.vlovric.dazaikindle.pipeline.steps;

import java.util.Map;

import io.github.vlovric.dazaikindle.calibration.CalibrationFit;
import io.github.vlovric.dazaikindle.calibration.CalibrationFitter;
import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.pipeline.PipelineContext;
import io.github.vlovric.dazaikindle.pipeline.PipelineStep;
import io.github.vlovric.dazaikindle.pipeline.StepResult;
import io.github.vlovric.dazaikindle.toc.LocationResolver;

/**
 * Reads the optional user-supplied calibration file, performs a least-squares linear fit between
 * byte offsets and Kindle locations, and stores the result in {@link PipelineContext}.
 * When no calibration file is provided, falls back to the default uncalibrated parameters
 * ({@link LocationResolver#DEFAULT_BYTES_PER_LOCATION} and {@link LocationResolver#DEFAULT_LOCATION_BIAS}),
 * allowing books without headings (or uncalibrated runs) to proceed.
 */
public class FitCalibrationStep implements PipelineStep {

    /** Warn when RMSE exceeds this many locations — empirically, above ~5 the grouping becomes noticeably wrong. */
    private static final double RMSE_WARNING_THRESHOLD = 5.0;

    private final AppArgs args;

    public FitCalibrationStep(AppArgs args) {
        this.args = args;
    }

    @Override
    public StepResult execute(PipelineContext ctx) throws Exception {
        if (args.calibrate() == null) {
            ctx.bytesPerLocation = LocationResolver.DEFAULT_BYTES_PER_LOCATION;
            ctx.locationBias     = LocationResolver.DEFAULT_LOCATION_BIAS;
            System.out.printf(
                "[DazaiKindle] ⚠️  No calibration file provided — using defaults (bytesPerLocation=%.2f, bias=%.2f). Heading locations may be approximate.%n",
                ctx.bytesPerLocation, ctx.locationBias
            );
            return StepResult.CONTINUE;
        }

        CalibrationFitter fitter = new CalibrationFitter();

        Map<String, Integer> targets = fitter.parseCalibrationFile(args.calibrate());
        CalibrationFit fit = fitter.fit(targets, ctx.epubLoader, ctx.tocEntries);

        System.out.printf(
            "[DazaiKindle] 📐 Calibration: bytesPerLocation=%.2f, bias=%.2f, points=%d, rmse=%.2f locations%n",
            fit.bytesPerLocation(), fit.locationBias(), fit.pointsUsed(), fit.rmseLocations()
        );

        if (fit.rmseLocations() > RMSE_WARNING_THRESHOLD) {
            System.out.printf(
                "[DazaiKindle] ⚠️  High calibration RMSE (%.2f > %.1f). Results may be inaccurate — add more calibration points.%n",
                fit.rmseLocations(), RMSE_WARNING_THRESHOLD
            );
        }

        ctx.bytesPerLocation = fit.bytesPerLocation();
        ctx.locationBias     = fit.locationBias();

        return StepResult.CONTINUE;
    }
}
