package io.github.vlovric.dazaikindle.pipeline.steps;

import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;

import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.mobi.MobiBook;
import io.github.vlovric.dazaikindle.mobi.MobiBookParser;
import io.github.vlovric.dazaikindle.pipeline.BookLoadingStrategy;
import io.github.vlovric.dazaikindle.pipeline.PipelineContext;
import io.github.vlovric.dazaikindle.pipeline.PipelineStep;
import io.github.vlovric.dazaikindle.pipeline.StepResult;

/**
 * Directly parses binary {@code .azw3} and {@code .mobi} files using {@link MobiBookParser}
 * to populate book metadata, TOC entries, and exact Kindle heading locations without Calibre
 * conversion or manual calibration.
 *
 * If the file contains no embedded NCX index ({@code ncx_idx == 0xFFFFFFFF}), delegates cleanly
 * to the configured fallback {@link BookLoadingStrategy} (Calibre → EPUB + optional calibration)
 * so legacy MOBI files with inline HTML headings can still recover TOC structure.
 */
public class LoadMobiStep implements PipelineStep {

    private final AppArgs args;
    private final MobiBookParser parser;
    private final BookLoadingStrategy fallbackStrategy;

    public LoadMobiStep(AppArgs args, BookLoadingStrategy fallbackStrategy) {
        this(args, new MobiBookParser(), fallbackStrategy);
    }

    public LoadMobiStep(AppArgs args, MobiBookParser parser, BookLoadingStrategy fallbackStrategy) {
        this.args = args;
        this.parser = parser;
        this.fallbackStrategy = fallbackStrategy;
    }

    @Override
    public StepResult execute(PipelineContext ctx) throws Exception {
        if (!Files.exists(args.book())) {
            throw new IOException("[DazaiKindle] ❌ Book file not found: " + args.book().toAbsolutePath());
        }

        ctx.bookPath = args.book();
        System.out.println("[DazaiKindle] 📖 Parsing Kindle binary directly: " + args.book());

        MobiBook book = parser.parse(args.book());

        if (!book.hasNcx()) {
            System.out.println(
                "[DazaiKindle] ⚠️  No embedded NCX index found in " + args.book().getFileName()
                    + " — falling back to Calibre → EPUB pipeline."
            );
            List<PipelineStep> fallbackSteps = fallbackStrategy.buildSteps(args);
            for (PipelineStep step : fallbackSteps) {
                if (step.execute(ctx) == StepResult.FINISH) {
                    return StepResult.FINISH;
                }
            }
            return StepResult.CONTINUE;
        }

        if (args.calibrate() != null) {
            System.out.println(
                "[DazaiKindle] ℹ️  --calibrate is not required for .azw3/.mobi files "
                    + "(exact Kindle locations are read directly from NCX) and is ignored."
            );
        }

        ctx.epubTitle        = book.title();
        ctx.epubAuthor       = book.author();
        ctx.tocEntries       = book.tocEntries();
        ctx.resolvedHeadings = book.headings();

        if (ctx.debug != null) {
            ctx.debug.writeJson("01_mobi_metadata.json", Map.of(
                "bookPath",      args.book().toAbsolutePath().toString(),
                "formatVersion", book.formatVersion(),
                "dualFormat",    book.dualFormat(),
                "title",         ctx.epubTitle  != null ? ctx.epubTitle  : "",
                "author",        ctx.epubAuthor != null ? ctx.epubAuthor : ""
            ));
            ctx.debug.writeJson("02_toc_entries.json", ctx.tocEntries);
            ctx.debug.writeJson("03_resolved_headings.json", ctx.resolvedHeadings);
        }

        System.out.println(
            "[DazaiKindle] 📑 Loaded " + book.headings().size()
                + " exact NCX headings (no Calibre or calibration needed)."
        );

        if (args.printCalibrationTemplate() != null) {
            System.out.println(
                "[DazaiKindle] ℹ️  Note: calibration is not required for .azw3/.mobi files — "
                    + "exact Kindle locations are parsed directly."
            );
            return new PrintCalibrationTemplateStep(args).execute(ctx);
        }

        return StepResult.CONTINUE;
    }
}
