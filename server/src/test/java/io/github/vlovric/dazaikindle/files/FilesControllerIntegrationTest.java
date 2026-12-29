package io.github.vlovric.dazaikindle.files;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.result.MockMvcResultMatchers;

import io.github.vlovric.dazaikindle.files.dto.ApplyCalibrationRequest;
import io.github.vlovric.dazaikindle.files.dto.DownloadCalibrationRequest;
import io.github.vlovric.dazaikindle.support.IntegrationTestSupport;

class FilesControllerIntegrationTest extends IntegrationTestSupport {

    /** FR06_01-HP_01: uploading a book with a supported extension mints a new draft. */
    @Test
    void uploadBook_validExtension_createsNewDraftWithId() throws Exception {
        var request = multipart("/api/files/book", "book bytes".getBytes(), "mybook.epub", "file");

        String response = mockMvc.perform(request)
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andExpect(MockMvcResultMatchers.jsonPath("$.name").value("mybook.epub"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.draftId").isNotEmpty())
            .andExpect(MockMvcResultMatchers.jsonPath("$.format").value(".epub"))
            .andReturn().getResponse().getContentAsString();

        String draftId = objectMapper.readTree(response).get("draftId").asText();
        Assertions.assertTrue(Files.isDirectory(storageConfig.getLibraryPath().resolve(draftId)));
    }

    /** FR06_01-EC_01: an unsupported book extension is rejected with 400. */
    @Test
    void uploadBook_invalidExtension_returns400() throws Exception {
        var request = multipart("/api/files/book", "not a book".getBytes(), "notes.pdf", "file");

        assertErrorMessage(mockMvc.perform(request), 400, null);
    }

    /** FR06_01: a second upload passing the same draftId lands in the same draft folder. */
    @Test
    void uploadBook_secondUploadSameDraftId_reusesSameFolder() throws Exception {
        String firstResponse = mockMvc.perform(
                multipart("/api/files/book", "v1".getBytes(), "book.epub", "file"))
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(firstResponse).get("draftId").asText();

        var secondRequest = multipart("/api/files/calibration", "calib content".getBytes(), "calibration.txt", "file")
            .param("draftId", draftId);
        String secondResponse = mockMvc.perform(secondRequest)
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();

        Assertions.assertEquals(draftId, objectMapper.readTree(secondResponse).get("draftId").asText());

        try (var entries = Files.list(storageConfig.getLibraryPath())) {
            Assertions.assertEquals(1, entries.count(), "Expected only one draft folder under the library path");
        }
    }

    /**
     * FR06_01-EC_02: uploading a second book into the same draft replaces the
     * prior book artifact by type (its fixed "book" base name), regardless of
     * the new file's own filename/extension - not by matching filename.
     */
    @Test
    void uploadBook_secondUploadDifferentExtensionSameDraft_overwritesByType() throws Exception {
        String firstResponse = mockMvc.perform(
                multipart("/api/files/book", "v1".getBytes(), "book.epub", "file"))
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(firstResponse).get("draftId").asText();

        mockMvc.perform(multipart("/api/files/book", "v2".getBytes(), "book.mobi", "file")
                .param("draftId", draftId))
            .andExpect(MockMvcResultMatchers.status().isCreated());

        Path draftDir = storageConfig.getLibraryPath().resolve(draftId);
        List<Path> bookFiles;
        try (var entries = Files.list(draftDir)) {
            bookFiles = entries.filter(p -> p.getFileName().toString().startsWith("book.")).toList();
        }
        Assertions.assertEquals(1, bookFiles.size(), "Expected the old book artifact to be replaced, not kept alongside the new one");
        Assertions.assertEquals("book.mobi", bookFiles.get(0).getFileName().toString());
        Assertions.assertEquals("v2", Files.readString(bookFiles.get(0)));
    }

    /** FR06_01-EC_02: clippings uploads always overwrite the single fixed file. */
    @Test
    void uploadClippings_alwaysOverwritesFixedFile() throws Exception {
        mockMvc.perform(multipart("/api/files/clippings", "first".getBytes(), "a.txt", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated());
        mockMvc.perform(multipart("/api/files/clippings", "second".getBytes(), "b.txt", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated());

        Assertions.assertEquals("second", Files.readString(storageConfig.getClippingsFile()));
    }

    @Test
    void uploadClippings_invalidExtension_returns400() throws Exception {
        var request = multipart("/api/files/clippings", "bytes".getBytes(), "clippings.pdf", "file");

        assertErrorMessage(mockMvc.perform(request), 400, null);
    }

    /** FR09_01: uploading a non-"_h" .ftl file to /files/template stores it as an output template. */
    @Test
    void uploadTemplate_validNaming_returns201() throws Exception {
        var request = multipart("/api/files/template", resourcePath("testing/template.ftl"), "template.ftl", "file");

        mockMvc.perform(request).andExpect(MockMvcResultMatchers.status().isCreated());
    }

    /** FR09_01: a "_h"-suffixed filename is rejected on /files/template - that's the headings endpoint's job. */
    @Test
    void uploadTemplate_headingNamedFile_returns400() throws Exception {
        var request = multipart("/api/files/template", resourcePath("testing/output-template_h.ftl"), "template_h.ftl", "file");

        assertErrorMessage(mockMvc.perform(request), 400, null);
    }

    /** FR09_02: uploading a "_h"-suffixed .ftl file to /files/headingsTemplate stores it as a heading template. */
    @Test
    void uploadHeadingsTemplate_validNaming_returns201() throws Exception {
        var request = multipart("/api/files/headingsTemplate", resourcePath("testing/output-template_h.ftl"),
            "template_h.ftl", "file");

        mockMvc.perform(request).andExpect(MockMvcResultMatchers.status().isCreated());
    }

    /** FR09_02: a non-"_h" filename is rejected on /files/headingsTemplate - that's /files/template's job. */
    @Test
    void uploadHeadingsTemplate_nonHeadingNamedFile_returns400() throws Exception {
        var request = multipart("/api/files/headingsTemplate", resourcePath("testing/template.ftl"), "template.ftl", "file");

        assertErrorMessage(mockMvc.perform(request), 400, null);
    }

    /** FR06_02-HP_01: type=book lists completed runs that have a book artifact. */
    @Test
    void listFiles_typeBook_listsRunsWithBookArtifact() throws Exception {
        createFinishedRun("Has Book", "Author", 1, Map.of("book.epub", "x"));
        createFinishedRun("No Book", "Author", 1, Map.of("calibration.txt", "x"));

        mockMvc.perform(MockMvcRequestBuilders.get("/api/files").param("type", "book"))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.jsonPath("$.files.length()").value(1))
            .andExpect(MockMvcResultMatchers.jsonPath("$.files[0].name").value("Has Book"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.files[0].draftId").isEmpty())
            .andExpect(MockMvcResultMatchers.jsonPath("$.files[0].format").value(".epub"));
    }

    /** FR06_02-HP_01: search filters GET /files results by run name. */
    @Test
    void listFiles_searchFilter_returnsOnlyMatching() throws Exception {
        createFinishedRun("Dazai Osamu", "Author", 1, Map.of("book.epub", "x"));
        createFinishedRun("Kafka Franz", "Author", 1, Map.of("book.epub", "x"));

        mockMvc.perform(MockMvcRequestBuilders.get("/api/files").param("type", "book").param("search", "kafka"))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.jsonPath("$.files.length()").value(1))
            .andExpect(MockMvcResultMatchers.jsonPath("$.files[0].name").value("Kafka Franz"));
    }

    @Test
    void listFiles_invalidType_returns400() throws Exception {
        assertErrorMessage(mockMvc.perform(MockMvcRequestBuilders.get("/api/files").param("type", "bogus")),
            400, null);
    }

    /**
     * FR06_02 (API spec): FilesController#listFiles's required `type` param
     * currently 500s instead of 400ing when omitted - GlobalExceptionHandler's
     * catch-all @ExceptionHandler(Exception.class) intercepts Spring's own
     * MissingServletRequestParameterException before its normal 400 mapping
     * applies. This test documents that actual current behavior; fixing
     * GlobalExceptionHandler is explicitly out of scope here (see plan.md).
     */
    @Test
    void listFiles_missingTypeParam_returns500() throws Exception {
        assertErrorMessage(mockMvc.perform(MockMvcRequestBuilders.get("/api/files")), 500, null);
    }

    @Test
    void getBookHeadings_validEpubDraft_returnsParsedTocAndKeepsDraft() throws Exception {
        byte[] epubBytes = minimalEpubBytes();
        String uploadResp = mockMvc.perform(multipart("/api/files/book", epubBytes, "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        mockMvc.perform(MockMvcRequestBuilders.get("/api/files/book/headings").param("bookRef", draftId))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.jsonPath("$.bookTitle").value("Sample EPUB"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.headings.length()").value(3))
            .andExpect(MockMvcResultMatchers.jsonPath("$.headings[0].title").value("Chapter 1"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.headings[0].level").value(1))
            .andExpect(MockMvcResultMatchers.jsonPath("$.headings[1].title").value("Chapter 2"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.headings[2].title").value("Chapter 3"));

        Assertions.assertTrue(Files.isDirectory(storageConfig.getLibraryPath().resolve(draftId)),
            "Fetching TOC headings must not delete the active draft folder");
    }

    @Test
    void getBookHeadings_unknownBookRef_returns404() throws Exception {
        assertErrorMessage(
            mockMvc.perform(MockMvcRequestBuilders.get("/api/files/book/headings").param("bookRef", "does-not-exist")),
            404,
            null
        );
    }

    @Test
    void getBookHeadings_blankBookRef_returns400() throws Exception {
        assertErrorMessage(
            mockMvc.perform(MockMvcRequestBuilders.get("/api/files/book/headings").param("bookRef", "  ")),
            400,
            null
        );
    }

    @Test
    void applyCalibration_validEntries_writesCalibrationFileIntoActiveDraft() throws Exception {
        String uploadResp = mockMvc.perform(multipart("/api/files/book", minimalEpubBytes(), "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        ApplyCalibrationRequest req = new ApplyCalibrationRequest(
            draftId,
            draftId,
            Map.of("Chapter 1", 10, "Chapter 3", 90)
        );
        mockMvc.perform(MockMvcRequestBuilders.post("/api/files/calibration/apply")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(req)))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andExpect(MockMvcResultMatchers.jsonPath("$.name").value("calibration.txt"))
            .andExpect(MockMvcResultMatchers.jsonPath("$.draftId").value(draftId))
            .andExpect(MockMvcResultMatchers.jsonPath("$.pointsUsed").value(2))
            .andExpect(MockMvcResultMatchers.jsonPath("$.highRmseWarning").value(false));

        Path calibOnDisk = storageConfig.getLibraryPath().resolve(draftId).resolve("calibration.txt");
        Assertions.assertTrue(Files.isRegularFile(calibOnDisk), "calibration.txt must be written inside the draft folder");
        String content = Files.readString(calibOnDisk);
        Assertions.assertTrue(content.contains("Chapter 1 - 10"));
        Assertions.assertTrue(content.contains("Chapter 2 - "));
        Assertions.assertTrue(content.contains("Chapter 3 - 90"));
    }

    @Test
    void applyCalibration_highRmse_savesCalibrationAndFlagsWarning() throws Exception {
        String uploadResp = mockMvc.perform(multipart("/api/files/book", minimalEpubBytes(), "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        // Non-linear locations produce a large RMSE > 5.0 while keeping positive slope
        ApplyCalibrationRequest req = new ApplyCalibrationRequest(
            draftId,
            draftId,
            Map.of("Chapter 1", 10, "Chapter 2", 200, "Chapter 3", 210)
        );
        mockMvc.perform(MockMvcRequestBuilders.post("/api/files/calibration/apply")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(req)))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andExpect(MockMvcResultMatchers.jsonPath("$.pointsUsed").value(3))
            .andExpect(MockMvcResultMatchers.jsonPath("$.rmseLocations").value(org.hamcrest.Matchers.greaterThan(5.0)))
            .andExpect(MockMvcResultMatchers.jsonPath("$.highRmseWarning").value(true));
    }

    @Test
    void applyCalibration_nonPositiveSlope_returns400() throws Exception {
        String uploadResp = mockMvc.perform(multipart("/api/files/book", minimalEpubBytes(), "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        ApplyCalibrationRequest req = new ApplyCalibrationRequest(
            draftId,
            draftId,
            Map.of("Chapter 1", 100, "Chapter 3", 10)
        );
        assertErrorMessage(
            mockMvc.perform(MockMvcRequestBuilders.post("/api/files/calibration/apply")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(req))),
            400,
            "slope"
        );
    }

    @Test
    void applyCalibration_fewerThanTwoPoints_returns400() throws Exception {
        String uploadResp = mockMvc.perform(multipart("/api/files/book", minimalEpubBytes(), "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        ApplyCalibrationRequest req = new ApplyCalibrationRequest(draftId, draftId, Map.of("Chapter 1", 10));
        assertErrorMessage(
            mockMvc.perform(MockMvcRequestBuilders.post("/api/files/calibration/apply")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(req))),
            400,
            "at least 2"
        );
    }

    @Test
    void downloadCalibration_withAndWithoutEntries_streamsFileAndKeepsDraft() throws Exception {
        String uploadResp = mockMvc.perform(multipart("/api/files/book", minimalEpubBytes(), "sample.epub", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        String filled = mockMvc.perform(MockMvcRequestBuilders.post("/api/files/calibration/download")
                .contentType("application/json")
                .content(objectMapper.writeValueAsString(
                    new DownloadCalibrationRequest(draftId, Map.of("Chapter 1", 15, "Chapter 3", 85)))))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.header().string(
                "Content-Disposition", org.hamcrest.Matchers.containsString("calibration.txt")))
            .andReturn().getResponse().getContentAsString();

        Assertions.assertTrue(filled.contains("Chapter 1 - 15"));
        Assertions.assertTrue(filled.contains("Chapter 2 - "));
        Assertions.assertTrue(filled.contains("Chapter 3 - 85"));
        Assertions.assertTrue(Files.isDirectory(storageConfig.getLibraryPath().resolve(draftId)),
            "Downloading calibration.txt must not delete the draft folder");
    }

    @Test
    void getCalibrationEntries_existingDraftAndCompletedRun_returnsParsedMap() throws Exception {
        String calibText = "# DazaiKindle calibration template\nChapter 1 - 10\nChapter 2 - 50\n";
        String uploadResp = mockMvc.perform(
                multipart("/api/files/calibration", calibText.getBytes(StandardCharsets.UTF_8), "calibration.txt", "file"))
            .andExpect(MockMvcResultMatchers.status().isCreated())
            .andReturn().getResponse().getContentAsString();
        String draftId = objectMapper.readTree(uploadResp).get("draftId").asText();

        mockMvc.perform(MockMvcRequestBuilders.get("/api/files/calibration/entries").param("calibrationRef", draftId))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.jsonPath("$.entries['Chapter 1']").value(10))
            .andExpect(MockMvcResultMatchers.jsonPath("$.entries['Chapter 2']").value(50));

        createFinishedRun("Saved Book", "Author", 1, Map.of("calibration.txt", calibText));
        mockMvc.perform(MockMvcRequestBuilders.get("/api/files/calibration/entries").param("calibrationRef", "Saved Book"))
            .andExpect(MockMvcResultMatchers.status().isOk())
            .andExpect(MockMvcResultMatchers.jsonPath("$.entries['Chapter 1']").value(10));
    }

    @Test
    void getCalibrationEntries_unknownRef_returns404() throws Exception {
        assertErrorMessage(
            mockMvc.perform(MockMvcRequestBuilders.get("/api/files/calibration/entries").param("calibrationRef", "missing")),
            404,
            null
        );
    }

    private static byte[] minimalEpubBytes() throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "META-INF/container.xml", """
                <?xml version="1.0"?>
                <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
                  <rootfiles>
                    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
                  </rootfiles>
                </container>
                """);
            addZipEntry(zos, "OEBPS/content.opf", """
                <?xml version="1.0" encoding="utf-8"?>
                <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
                  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
                    <dc:title>Sample EPUB</dc:title>
                    <dc:creator>Test Author</dc:creator>
                  </metadata>
                  <manifest>
                    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
                    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
                    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
                    <item id="ch3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
                  </manifest>
                  <spine>
                    <itemref idref="ch1"/>
                    <itemref idref="ch2"/>
                    <itemref idref="ch3"/>
                  </spine>
                </package>
                """);
            addZipEntry(zos, "OEBPS/nav.xhtml", """
                <?xml version="1.0" encoding="utf-8"?>
                <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
                  <body>
                    <nav epub:type="toc">
                      <ol>
                        <li><a href="ch1.xhtml">Chapter 1</a></li>
                        <li><a href="ch2.xhtml">Chapter 2</a></li>
                        <li><a href="ch3.xhtml">Chapter 3</a></li>
                      </ol>
                    </nav>
                  </body>
                </html>
                """);
            addZipEntry(zos, "OEBPS/ch1.xhtml", "<html><body><h1>Chapter 1</h1><p>" + "Hello world. ".repeat(40) + "</p></body></html>");
            addZipEntry(zos, "OEBPS/ch2.xhtml", "<html><body><h1>Chapter 2</h1><p>" + "Second chapter. ".repeat(40) + "</p></body></html>");
            addZipEntry(zos, "OEBPS/ch3.xhtml", "<html><body><h1>Chapter 3</h1><p>" + "Third chapter. ".repeat(40) + "</p></body></html>");
        }
        return baos.toByteArray();
    }

    private static void addZipEntry(ZipOutputStream zos, String name, String content) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }
}
