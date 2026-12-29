package io.github.vlovric.dazaikindle.unit.pipeline.steps;

import io.github.vlovric.dazaikindle.AppArgs;
import io.github.vlovric.dazaikindle.mobi.DrmEncryptedException;
import io.github.vlovric.dazaikindle.mobi.MobiBook;
import io.github.vlovric.dazaikindle.mobi.MobiBookParser;
import io.github.vlovric.dazaikindle.models.Heading;
import io.github.vlovric.dazaikindle.models.TocEntry;
import io.github.vlovric.dazaikindle.pipeline.BookLoadingStrategy;
import io.github.vlovric.dazaikindle.pipeline.PipelineContext;
import io.github.vlovric.dazaikindle.pipeline.PipelineStep;
import io.github.vlovric.dazaikindle.pipeline.StepResult;
import io.github.vlovric.dazaikindle.pipeline.steps.LoadMobiStep;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class LoadMobiStepTest {

    @TempDir
    Path tempDir;

    @Test
    void execute_bookWithNcx_populatesContextWithoutCallingFallback() throws Exception {
        Path bookFile = Files.writeString(tempDir.resolve("book.azw3"), "placeholder");
        TocEntry toc = new TocEntry("Chapter 1", "", null, 1);
        Heading heading = new Heading(toc, 300, 3);
        MobiBook parsed = new MobiBook("My Book", "Author", 8, false, true, List.of(toc), List.of(heading));

        MobiBookParser mockParser = mock(MobiBookParser.class);
        when(mockParser.parse(bookFile)).thenReturn(parsed);
        BookLoadingStrategy fallback = mock(BookLoadingStrategy.class);

        AppArgs args = new AppArgs(bookFile, null, "", null, null, false, null, false, null, null, false);
        PipelineContext ctx = new PipelineContext(null);

        StepResult result = new LoadMobiStep(args, mockParser, fallback).execute(ctx);

        assertEquals(StepResult.CONTINUE, result);
        assertEquals("My Book", ctx.epubTitle);
        assertEquals("Author", ctx.epubAuthor);
        assertEquals(List.of(toc), ctx.tocEntries);
        assertEquals(List.of(heading), ctx.resolvedHeadings);
        verifyNoInteractions(fallback);
    }

    @Test
    void execute_missingNcx_delegatesToEpubFallbackStrategy() throws Exception {
        Path bookFile = Files.writeString(tempDir.resolve("no-ncx.mobi"), "placeholder");
        MobiBook noNcxBook = new MobiBook("Legacy Book", "Author", 6, false, false, List.of(), List.of());

        MobiBookParser mockParser = mock(MobiBookParser.class);
        when(mockParser.parse(bookFile)).thenReturn(noNcxBook);

        AtomicBoolean fallbackRan = new AtomicBoolean(false);
        PipelineStep fakeFallbackStep = ctx -> {
            fallbackRan.set(true);
            ctx.epubTitle = "Fallback Title";
            return StepResult.CONTINUE;
        };
        BookLoadingStrategy fallback = a -> List.of(fakeFallbackStep);

        AppArgs args = new AppArgs(bookFile, null, "", null, null, false, null, false, null, null, false);
        PipelineContext ctx = new PipelineContext(null);

        StepResult result = new LoadMobiStep(args, mockParser, fallback).execute(ctx);

        assertEquals(StepResult.CONTINUE, result);
        assertTrue(fallbackRan.get(), "Expected fallback strategy to run when NCX is absent");
        assertEquals("Fallback Title", ctx.epubTitle);
    }

    @Test
    void execute_missingNcx_propagatesFinishFromFallback() throws Exception {
        Path bookFile = Files.writeString(tempDir.resolve("no-ncx.mobi"), "placeholder");
        MobiBook noNcxBook = new MobiBook("Legacy Book", "Author", 6, false, false, List.of(), List.of());

        MobiBookParser mockParser = mock(MobiBookParser.class);
        when(mockParser.parse(bookFile)).thenReturn(noNcxBook);

        BookLoadingStrategy fallback = a -> List.of(ctx -> StepResult.FINISH);
        AppArgs args = new AppArgs(bookFile, null, "", null, null, false, null, false, null, tempDir.resolve("cal.txt"), false);

        StepResult result = new LoadMobiStep(args, mockParser, fallback).execute(new PipelineContext(null));

        assertEquals(StepResult.FINISH, result);
    }

    @Test
    void execute_printCalibrationTemplate_writesFileAndInformsUser() throws Exception {
        Path bookFile = Files.writeString(tempDir.resolve("book.azw3"), "placeholder");
        Path calibOut = tempDir.resolve("calib.txt");
        TocEntry toc = new TocEntry("Chapter 1", "", null, 1);
        MobiBook parsed = new MobiBook("My Book", "Author", 8, false, true, List.of(toc), List.of(new Heading(toc, 300, 3)));

        MobiBookParser mockParser = mock(MobiBookParser.class);
        when(mockParser.parse(bookFile)).thenReturn(parsed);
        BookLoadingStrategy fallback = mock(BookLoadingStrategy.class);

        AppArgs args = new AppArgs(bookFile, null, "", null, null, false, null, false, null, calibOut, false);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrintStream orig = System.out;
        System.setOut(new PrintStream(out));
        StepResult result;
        try {
            result = new LoadMobiStep(args, mockParser, fallback).execute(new PipelineContext(null));
        } finally {
            System.setOut(orig);
        }

        assertEquals(StepResult.FINISH, result);
        assertTrue(Files.exists(calibOut));
        assertTrue(Files.readString(calibOut, StandardCharsets.UTF_8).contains("Chapter 1 - "));
        assertTrue(out.toString(StandardCharsets.UTF_8).contains("calibration is not required"));
        verifyNoInteractions(fallback);
    }

    @Test
    void execute_drmEncrypted_throwsWithoutCallingFallback() throws Exception {
        Path bookFile = Files.writeString(tempDir.resolve("drm.azw3"), "placeholder");

        MobiBookParser mockParser = mock(MobiBookParser.class);
        when(mockParser.parse(bookFile)).thenThrow(new DrmEncryptedException(2));
        BookLoadingStrategy fallback = mock(BookLoadingStrategy.class);

        AppArgs args = new AppArgs(bookFile, null, "", null, null, false, null, false, null, null, false);

        assertThrows(DrmEncryptedException.class,
            () -> new LoadMobiStep(args, mockParser, fallback).execute(new PipelineContext(null)));
        verifyNoInteractions(fallback);
    }
}
