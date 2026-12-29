package io.github.vlovric.dazaikindle.files;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import io.github.vlovric.dazaikindle.BookFormat;
import io.github.vlovric.dazaikindle.EpubLoader;
import io.github.vlovric.dazaikindle.calibration.CalibrationFit;
import io.github.vlovric.dazaikindle.calibration.CalibrationFitter;
import io.github.vlovric.dazaikindle.calibre.BookPreprocessor;
import io.github.vlovric.dazaikindle.common.clippings.ClippingsRepository;
import io.github.vlovric.dazaikindle.common.run.RunRepository;
import io.github.vlovric.dazaikindle.common.template.TemplateRepository;
import io.github.vlovric.dazaikindle.execute.dto.CalibrationFileDownload;
import io.github.vlovric.dazaikindle.execute.exceptions.MissingRequiredFieldException;
import io.github.vlovric.dazaikindle.execute.exceptions.PipelineExecutionException;
import io.github.vlovric.dazaikindle.files.dto.ApplyCalibrationRequest;
import io.github.vlovric.dazaikindle.files.dto.ApplyCalibrationResponse;
import io.github.vlovric.dazaikindle.files.dto.BookHeadingsResponse;
import io.github.vlovric.dazaikindle.files.dto.CalibrationEntriesResponse;
import io.github.vlovric.dazaikindle.files.dto.DownloadCalibrationRequest;
import io.github.vlovric.dazaikindle.files.dto.FileListResponse;
import io.github.vlovric.dazaikindle.files.dto.FileType;
import io.github.vlovric.dazaikindle.files.dto.TocHeadingResponse;
import io.github.vlovric.dazaikindle.files.dto.UploadedFileResponse;
import io.github.vlovric.dazaikindle.files.exceptions.FileReferenceNotFoundException;
import io.github.vlovric.dazaikindle.files.exceptions.InvalidCalibrationException;
import io.github.vlovric.dazaikindle.files.exceptions.InvalidFileTypeException;
import io.github.vlovric.dazaikindle.mobi.MobiBook;
import io.github.vlovric.dazaikindle.mobi.MobiBookParser;
import io.github.vlovric.dazaikindle.models.TocEntry;
import io.github.vlovric.dazaikindle.pipeline.steps.FitCalibrationStep;
import io.github.vlovric.dazaikindle.pipeline.steps.PrintCalibrationTemplateStep;
import io.github.vlovric.dazaikindle.toc.TocParserResolver;

@Service
public class FilesService {

    private static final int PAGE_SIZE = 12;

    private final RunRepository runRepository;
    private final TemplateRepository templateRepository;
    private final ClippingsRepository clippingsRepository;

    public FilesService(RunRepository runRepository, TemplateRepository templateRepository,
                         ClippingsRepository clippingsRepository) {
        this.runRepository = runRepository;
        this.templateRepository = templateRepository;
        this.clippingsRepository = clippingsRepository;
    }

    public UploadedFileResponse uploadBook(MultipartFile file, String draftId) {
        return storeIntoDraft(file, FileType.BOOK, draftId);
    }

    public UploadedFileResponse uploadCalibration(MultipartFile file, String draftId) {
        return storeIntoDraft(file, FileType.CALIBRATION, draftId);
    }

    /**
     * Templates aren't run-scoped - they live flatly in the Templates
     * storage path (FR09), keyed by their own filename rather than a
     * per-run draftId, so they survive independently of any run.
     */
    public UploadedFileResponse uploadTemplate(MultipartFile file) {
        return storeIntoTemplates(file, FileType.TEMPLATE);
    }

    public UploadedFileResponse uploadHeadingsTemplate(MultipartFile file) {
        return storeIntoTemplates(file, FileType.HEADING_TEMPLATE);
    }

    /**
     * Clippings aren't run-scoped - there's a single fixed clippings file,
     * always overwritten, independent of any draft.
     */
    public UploadedFileResponse uploadClippings(MultipartFile file) {
        validateExtension(file, ".txt");
        clippingsRepository.store(file);
        return new UploadedFileResponse(file.getOriginalFilename(), Instant.now(), null, ".txt");
    }

    public FileListResponse listFiles(FileType type, String search, int page) {
        List<UploadedFileResponse> matches = type.isTemplate()
            ? listTemplateFiles(type, search)
            : listRunFiles(type, search);

        int totalPages = Math.max(1, (matches.size() + PAGE_SIZE - 1) / PAGE_SIZE);
        int currentPage = Math.min(Math.max(page, 0), totalPages - 1);
        int from = Math.min(currentPage * PAGE_SIZE, matches.size());
        int to = Math.min(from + PAGE_SIZE, matches.size());

        return new FileListResponse(matches.subList(from, to), totalPages, currentPage);
    }

    /**
     * Resolves a ref to an artifact Path. For book/calibration a ref is
     * either an existing run's title (reuse from the library) or a draftId
     * (a freshly uploaded artifact still sitting in its draft folder). For
     * templates a ref is simply the template's filename in the Templates
     * storage path - templates were never run/draft-scoped to begin with.
     */
    public Optional<Path> resolveArtifact(FileType type, String ref) {
        return type.isTemplate()
            ? templateRepository.resolve(ref)
            : runRepository.findArtifactByRef(ref, type.baseName());
    }

    /**
     * Parses a book's Table of Contents without modifying or deleting the
     * book's draft folder. Powers the in-browser EPUB calibration editor.
     */
    public BookHeadingsResponse getBookHeadings(String bookRef) {
        Path book = resolveRequiredBook(bookRef);
        ParsedBookToc parsed = parseBookToc(book);
        List<TocHeadingResponse> headings = parsed.tocEntries().stream()
            .map(entry -> new TocHeadingResponse(entry.title(), entry.level()))
            .toList();
        return new BookHeadingsResponse(parsed.bookTitle(), headings);
    }

    /**
     * Validates entered calibration points via core's CalibrationFitter (for EPUBs),
     * formats calibration.txt via core's PrintCalibrationTemplateStep, and writes
     * it directly into the active draft folder on disk so it persists into the
     * finalized run folder once Execute runs.
     */
    public ApplyCalibrationResponse applyCalibration(ApplyCalibrationRequest request) {
        Path book = resolveRequiredBook(request.bookRef());
        Map<String, Integer> sanitizedEntries = validateEntries(request.entries(), true);

        ApplyFitOutcome outcome = fitAndBuildCalibration(book, sanitizedEntries);

        Path draft = resolveTargetDraft(request.draftId(), request.bookRef());
        runRepository.findArtifact(draft, FileType.CALIBRATION.baseName()).ifPresent(runRepository::delete);
        runRepository.storeText(outcome.calibrationTxt(), draft, FileType.CALIBRATION.baseName() + ".txt");

        Double rmse = outcome.rmseLocations();
        boolean highRmseWarning = rmse != null && rmse > FitCalibrationStep.RMSE_WARNING_THRESHOLD;

        return new ApplyCalibrationResponse(
            FileType.CALIBRATION.baseName() + ".txt",
            Instant.now(),
            draft.getFileName().toString(),
            ".txt",
            outcome.pointsUsed(),
            rmse,
            highRmseWarning
        );
    }

    /**
     * Formats calibration.txt (blank when entries is empty, or pre-filled with
     * any entered locations) via core's PrintCalibrationTemplateStep and returns
     * the file bytes for download without deleting the book's draft folder.
     */
    public CalibrationFileDownload downloadCalibration(DownloadCalibrationRequest request) {
        Path book = resolveRequiredBook(request.bookRef());
        Map<String, Integer> sanitizedEntries = validateEntries(request.entries(), false);
        ParsedBookToc parsed = parseBookToc(book);
        String content = PrintCalibrationTemplateStep.buildCalibrationTemplate(parsed.tocEntries(), sanitizedEntries);
        return new CalibrationFileDownload(content.getBytes(StandardCharsets.UTF_8), "calibration.txt");
    }

    /**
     * Parses a stored calibration.txt file (from an active draft or completed run)
     * via core's CalibrationFitter so the in-browser editor can pre-populate
     * existing entries without any parsing logic on the frontend.
     */
    public CalibrationEntriesResponse getCalibrationEntries(String calibrationRef) {
        if (calibrationRef == null || calibrationRef.isBlank()) {
            throw new MissingRequiredFieldException("calibrationRef");
        }
        Path calibration = resolveArtifact(FileType.CALIBRATION, calibrationRef)
            .orElseThrow(() -> new FileReferenceNotFoundException(calibrationRef));
        try {
            Map<String, Integer> entries = new CalibrationFitter().parseCalibrationFile(calibration);
            return new CalibrationEntriesResponse(entries);
        } catch (IOException e) {
            throw new InvalidCalibrationException(cleanCoreMessage(e.getMessage()));
        }
    }

    private Path resolveRequiredBook(String bookRef) {
        if (bookRef == null || bookRef.isBlank()) {
            throw new MissingRequiredFieldException("bookRef");
        }
        return resolveArtifact(FileType.BOOK, bookRef)
            .orElseThrow(() -> new FileReferenceNotFoundException(bookRef));
    }

    private Path resolveTargetDraft(String draftId, String bookRef) {
        if (draftId != null && !draftId.isBlank()) {
            return runRepository.resolveDraft(draftId);
        }
        return runRepository.asExistingDraft(bookRef).orElseGet(runRepository::createDraft);
    }

    private Map<String, Integer> validateEntries(Map<String, Integer> rawEntries, boolean requireAtLeastTwo) {
        Map<String, Integer> cleaned = new LinkedHashMap<>();
        if (rawEntries != null) {
            for (Map.Entry<String, Integer> entry : rawEntries.entrySet()) {
                String title = entry.getKey() == null ? "" : entry.getKey().trim();
                Integer loc = entry.getValue();
                if (title.isEmpty() || loc == null) {
                    continue;
                }
                if (loc <= 0) {
                    throw new InvalidCalibrationException(
                        "Calibration location must be a positive integer (" + loc + ") for: '" + title + "'"
                    );
                }
                cleaned.put(title, loc);
            }
        }
        if (requireAtLeastTwo && cleaned.size() < 2) {
            throw new InvalidCalibrationException(
                "Enter Kindle locations for at least 2 headings (got " + cleaned.size() + ")."
            );
        }
        return cleaned;
    }

    private ApplyFitOutcome fitAndBuildCalibration(Path book, Map<String, Integer> entries) {
        try {
            BookFormat format = BookFormat.fromPath(book);
            if (format.isKindleBinary()) {
                MobiBook mobi = new MobiBookParser().parse(book);
                if (mobi.hasNcx()) {
                    String content = PrintCalibrationTemplateStep.buildCalibrationTemplate(mobi.tocEntries(), entries);
                    return new ApplyFitOutcome(content, entries.size(), null);
                }
                Path scratch = runRepository.createScratchDir("dazaikindle-calib-fit-");
                try {
                    Path copied = runRepository.copyIntoDraft(book, scratch, book.getFileName().toString());
                    Path epub = BookPreprocessor.preprocess(copied);
                    return fitAndBuildForEpub(epub, entries);
                } finally {
                    runRepository.deleteRecursively(scratch);
                }
            }
            return fitAndBuildForEpub(book, entries);
        } catch (InvalidCalibrationException e) {
            throw e;
        } catch (Exception e) {
            throw new PipelineExecutionException(e);
        }
    }

    private ApplyFitOutcome fitAndBuildForEpub(Path epubPath, Map<String, Integer> entries) throws Exception {
        try (EpubLoader loader = new EpubLoader(epubPath)) {
            loader.open();
            List<TocEntry> tocEntries = new TocParserResolver(loader).parse();
            CalibrationFit fit;
            try {
                fit = new CalibrationFitter().fit(entries, loader, tocEntries);
            } catch (IOException e) {
                throw new InvalidCalibrationException(cleanCoreMessage(e.getMessage()));
            }
            String content = PrintCalibrationTemplateStep.buildCalibrationTemplate(tocEntries, entries);
            return new ApplyFitOutcome(content, fit.pointsUsed(), fit.rmseLocations());
        }
    }

    private ParsedBookToc parseBookToc(Path book) {
        try {
            BookFormat format = BookFormat.fromPath(book);
            if (format.isKindleBinary()) {
                MobiBook mobi = new MobiBookParser().parse(book);
                if (mobi.hasNcx()) {
                    return new ParsedBookToc(mobi.title(), mobi.tocEntries());
                }
                Path scratch = runRepository.createScratchDir("dazaikindle-toc-");
                try {
                    Path copied = runRepository.copyIntoDraft(book, scratch, book.getFileName().toString());
                    Path epub = BookPreprocessor.preprocess(copied);
                    return parseEpubToc(epub);
                } finally {
                    runRepository.deleteRecursively(scratch);
                }
            }
            return parseEpubToc(book);
        } catch (Exception e) {
            throw new PipelineExecutionException(e);
        }
    }

    private ParsedBookToc parseEpubToc(Path epubPath) throws Exception {
        try (EpubLoader loader = new EpubLoader(epubPath)) {
            loader.open();
            List<TocEntry> tocEntries = new TocParserResolver(loader).parse();
            return new ParsedBookToc(loader.getBookTitle(), tocEntries);
        }
    }

    private String cleanCoreMessage(String message) {
        if (message == null || message.isBlank()) {
            return "Invalid calibration data";
        }
        return message.replaceFirst("^\\[DazaiKindle]\\s*❌\\s*", "").trim();
    }

    private record ParsedBookToc(String bookTitle, List<TocEntry> tocEntries) {}

    private record ApplyFitOutcome(String calibrationTxt, int pointsUsed, Double rmseLocations) {}

    private UploadedFileResponse storeIntoDraft(MultipartFile file, FileType type, String draftId) {
        String extension = extensionOf(file.getOriginalFilename());
        validateExtension(file, type);

        Path draft = (draftId == null || draftId.isBlank())
            ? runRepository.createDraft()
            : runRepository.resolveDraft(draftId);

        runRepository.findArtifact(draft, type.baseName()).ifPresent(runRepository::delete);
        runRepository.storeArtifact(file, draft, type.baseName() + extension);

        return new UploadedFileResponse(
            file.getOriginalFilename(),
            Instant.now(),
            draft.getFileName().toString(),
            extension.toLowerCase(Locale.ROOT)
        );
    }

    /**
     * Stores an uploaded template under its own original filename directly
     * in the Templates storage path (silently overwriting a same-named
     * template, per FR09_01-EC_02) rather than renaming it into a draft.
     */
    private UploadedFileResponse storeIntoTemplates(MultipartFile file, FileType type) {
        validateExtension(file, type);
        String safeName = sanitizedFileName(file.getOriginalFilename());
        validateTemplateNaming(safeName, type);
        templateRepository.store(file, safeName);
        return new UploadedFileResponse(
            file.getOriginalFilename(),
            Instant.now(),
            null,
            extensionOf(safeName).toLowerCase(Locale.ROOT)
        );
    }

    /**
     * Listing tells output and heading templates apart purely by the "_h"
     * filename convention (see isHeadingTemplate), so upload has to enforce
     * the same convention against the endpoint used - otherwise a file
     * uploaded as a heading template but not named "*_h.ftl" would silently
     * resurface in the output template list instead, and vice versa.
     */
    private void validateTemplateNaming(String filename, FileType type) {
        boolean namedAsHeading = stemOf(filename).endsWith("_h");
        boolean expectedHeading = type == FileType.HEADING_TEMPLATE;
        if (namedAsHeading != expectedHeading) {
            throw InvalidFileTypeException.forTemplateNaming(filename, expectedHeading);
        }
    }

    /**
     * Strips any directory components from an uploaded filename so it can't
     * be used to write outside the Templates storage path (e.g. "../../foo").
     */
    private String sanitizedFileName(String originalFilename) {
        String name = Path.of(originalFilename).getFileName().toString();
        if (name.isBlank() || name.equals(".") || name.equals("..")) {
            throw InvalidFileTypeException.forExtension(originalFilename);
        }
        return name;
    }

    private List<UploadedFileResponse> listTemplateFiles(FileType type, String search) {
        return templateRepository.listFiles().stream()
            .filter(f -> isHeadingTemplate(f) == (type == FileType.HEADING_TEMPLATE))
            .filter(f -> matchesSearch(f, search))
            .map(f -> new UploadedFileResponse(
                f.getFileName().toString(),
                templateRepository.lastModified(f),
                null,
                extensionOf(f.getFileName().toString()).toLowerCase(Locale.ROOT)
            ))
            .sorted((a, b) -> b.lastModified().compareTo(a.lastModified()))
            .toList();
    }

    private List<UploadedFileResponse> listRunFiles(FileType type, String search) {
        return runRepository.listRunDirs().stream()
            .filter(dir -> matchesSearch(dir, search))
            .map(dir -> toResponse(dir, type))
            .flatMap(Optional::stream)
            .sorted((a, b) -> b.lastModified().compareTo(a.lastModified()))
            .toList();
    }

    /**
     * Per FR09: a template's filename determines its kind - one ending in
     * "_h" (before the extension) is a headings template, everything else
     * uploaded as a template is an output template.
     */
    private boolean isHeadingTemplate(Path file) {
        return stemOf(file.getFileName().toString()).endsWith("_h");
    }

    private String stemOf(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot < 0 ? filename : filename.substring(0, dot);
    }

    private boolean matchesSearch(Path path, String search) {
        return search == null || search.isBlank()
            || path.getFileName().toString().toLowerCase(Locale.ROOT).contains(search.toLowerCase(Locale.ROOT));
    }

    private Optional<UploadedFileResponse> toResponse(Path runDir, FileType type) {
        return runRepository.findArtifact(runDir, type.baseName())
            .map(artifact -> new UploadedFileResponse(
                runDir.getFileName().toString(),
                runRepository.lastModified(artifact),
                null,
                extensionOf(artifact.getFileName().toString()).toLowerCase(Locale.ROOT)
            ));
    }

    private void validateExtension(MultipartFile file, FileType type) {
        String extension = extensionOf(file.getOriginalFilename());
        if (!type.isAllowedExtension(extension)) {
            throw InvalidFileTypeException.forExtension(file.getOriginalFilename());
        }
    }

    private void validateExtension(MultipartFile file, String requiredExtension) {
        String extension = extensionOf(file.getOriginalFilename());
        if (!requiredExtension.equalsIgnoreCase(extension)) {
            throw InvalidFileTypeException.forExtension(file.getOriginalFilename());
        }
    }

    private String extensionOf(String filename) {
        int dot = filename == null ? -1 : filename.lastIndexOf('.');
        return dot < 0 ? "" : filename.substring(dot);
    }
}
