package io.github.vlovric.dazaikindle;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class ArgsParserTest {

    @TempDir
    Path tempDir;

    @Test
    void parse_fullRunWithoutCalibrate_succeeds() throws Exception {
        AppArgs args = new ArgsParser().parse(new String[]{
            "--book", "book.epub",
            "--clippings", "clippings.txt",
            "--template", "template.ftl"
        });

        assertEquals(Path.of("book.epub"), args.book());
        assertNull(args.calibrate());
        assertEquals(Path.of("clippings.txt"), args.clippings());
        assertEquals(Path.of("template.ftl"), args.template());
    }

    @Test
    void parse_headingsOnlyWithoutCalibrate_succeeds() throws Exception {
        AppArgs args = new ArgsParser().parse(new String[]{
            "--book", "book.epub",
            "--headings-only"
        });

        assertTrue(args.headingsOnly());
        assertNull(args.calibrate());
    }

    @Test
    void parse_existingCalibrateFile_succeeds() throws Exception {
        Path calib = tempDir.resolve("calibration.txt");
        Files.writeString(calib, "Chapter 1 - 100\nChapter 2 - 200\n");

        AppArgs args = new ArgsParser().parse(new String[]{
            "--book", "book.epub",
            "--calibrate", calib.toString(),
            "--headings-only"
        });

        assertEquals(calib, args.calibrate());
    }

    @Test
    void parse_nonExistentCalibrateFile_throwsIllegalArgumentException() {
        Path missing = tempDir.resolve("does-not-exist.txt");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
            new ArgsParser().parse(new String[]{
                "--book", "book.epub",
                "--calibrate", missing.toString(),
                "--headings-only"
            })
        );

        assertTrue(ex.getMessage().contains("Calibration file not found"));
    }

    @Test
    void parse_fullRunMissingClippings_throwsIllegalArgumentException() {
        assertThrows(IllegalArgumentException.class, () ->
            new ArgsParser().parse(new String[]{
                "--book", "book.epub",
                "--template", "template.ftl"
            })
        );
    }

    @Test
    void parse_fullRunMissingTemplate_throwsIllegalArgumentException() {
        assertThrows(IllegalArgumentException.class, () ->
            new ArgsParser().parse(new String[]{
                "--book", "book.epub",
                "--clippings", "clippings.txt"
            })
        );
    }
}
