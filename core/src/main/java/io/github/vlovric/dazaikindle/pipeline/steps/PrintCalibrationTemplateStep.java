package io.github.vlovric.dazaikindle.pipeline.steps;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import io.github.vlovric.dazaikindle.models.TocEntry;
import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.pipeline.PipelineContext;
import io.github.vlovric.dazaikindle.pipeline.PipelineStep;
import io.github.vlovric.dazaikindle.pipeline.StepResult;

/**
 * Writes a calibration template file pre-filled with TOC heading titles and blank location fields.
 * When {@code --print-calibration-template} is not set, this step is a no-op and the pipeline continues.
 * When it is set, the file is written and the pipeline finishes — no further steps run.
 */
public class PrintCalibrationTemplateStep implements PipelineStep {

    private final AppArgs args;

    public PrintCalibrationTemplateStep(AppArgs args) {
        this.args = args;
    }

    @Override
    public StepResult execute(PipelineContext ctx) throws Exception {
        if (args.printCalibrationTemplate() == null) {
            return StepResult.CONTINUE;
        }

        String content = buildCalibrationTemplate(ctx.tocEntries);

        if (ctx.debug != null) {
            ctx.debug.writeText("03_calibration_template_preview.txt", content);
        }

        Path outputPath = args.printCalibrationTemplate();
        Path parent = outputPath.toAbsolutePath().getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }

        Files.writeString(outputPath, content, StandardCharsets.UTF_8);
        System.out.println("[DazaiKindle] ✅ Calibration template written to " + outputPath.toAbsolutePath());

        return StepResult.FINISH;
    }

    /**
     * Builds the calibration file content from TOC entries with blank location fields.
     * Package-private so tests can assert the output format directly.
     */
    static String buildCalibrationTemplate(List<TocEntry> tocEntries) {
        return buildCalibrationTemplate(tocEntries, Map.of());
    }

    /**
     * Builds the calibration file content from TOC entries, optionally pre-filling known
     * Kindle locations by heading title. Entries are indented by level and separated by
     * blank lines on level changes so the file is easy to scan and edit.
     */
    public static String buildCalibrationTemplate(List<TocEntry> tocEntries, Map<String, Integer> locations) {
        StringBuilder sb = new StringBuilder();
        sb.append("# DazaiKindle calibration template\n");
        sb.append("# Fill in at least 2 locations, keep the rest blank.\n");
        sb.append("# Format: Title - 123\n\n");

        Map<String, Integer> filled = locations == null ? Map.of() : locations;
        Set<String> emitted = new HashSet<>();
        int prevLevel = -1;
        boolean first = true;
        for (TocEntry e : tocEntries) {
            int level = e.level();
            if (!first && (level == 1 || (prevLevel != -1 && level != prevLevel))) {
                sb.append("\n");
            }
            String indent = "  ".repeat(Math.max(0, level - 1));
            Integer loc = emitted.contains(e.title()) ? null : filled.get(e.title());
            if (loc != null && loc > 0) {
                sb.append(indent).append(e.title()).append(" - ").append(loc).append("\n");
                emitted.add(e.title());
            } else {
                sb.append(indent).append(e.title()).append(" - \n");
            }
            prevLevel = level;
            first = false;
        }

        return sb.toString();
    }
}
