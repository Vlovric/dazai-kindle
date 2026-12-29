package io.github.vlovric.dazaikindle.mobi;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.OptionalInt;

import io.github.vlovric.dazaikindle.models.Heading;
import io.github.vlovric.dazaikindle.models.TocEntry;

/**
 * High-level parser for DRM-free {@code .azw3} (standalone KF8), legacy {@code .mobi} (MOBI6/7),
 * and dual-format (joint MOBI7 + KF8) Kindle files.
 *
 * Extracts book metadata and exact Kindle heading locations directly from the binary PDB/MOBI/KF8
 * headers and embedded NCX INDX records without decompressing book text or invoking Calibre.
 */
public final class MobiBookParser {

    private final NcxIndexParser ncxIndexParser;

    public MobiBookParser() {
        this(new NcxIndexParser());
    }

    MobiBookParser(NcxIndexParser ncxIndexParser) {
        this.ncxIndexParser = ncxIndexParser;
    }

    public MobiBook parse(Path file) throws IOException {
        return parse(PdbReader.open(file));
    }

    public MobiBook parse(byte[] bytes) throws IOException {
        return parse(PdbReader.fromBytes(bytes));
    }

    private MobiBook parse(PdbReader pdb) throws IOException {
        MobiHeader record0Header = MobiHeader.parse(pdb.record(0));

        MobiHeader activeHeader = record0Header;
        int headerBaseRecord = 0;
        boolean dualFormat = false;

        OptionalInt boundary = record0Header.kf8BoundaryRecord();
        if (boundary.isPresent()) {
            int kf8RecordIdx = resolveKf8HeaderRecord(pdb, boundary.getAsInt());
            activeHeader = MobiHeader.parse(pdb.record(kf8RecordIdx));
            headerBaseRecord = kf8RecordIdx;
            dualFormat = true;
        }

        String title = firstNonBlank(activeHeader.resolvedTitle(), record0Header.resolvedTitle(), pdb.databaseName());
        String author = firstNonBlank(activeHeader.resolvedAuthor(), record0Header.resolvedAuthor(), null);

        if (!activeHeader.hasNcx()) {
            return new MobiBook(title, author, activeHeader.formatVersion(), dualFormat, false, List.of(), List.of());
        }

        int ncxRecordIndex = resolveNcxRecordIndex(pdb, headerBaseRecord, activeHeader.ncxIndex());
        List<Heading> headings = ncxIndexParser.parse(pdb, ncxRecordIndex, activeHeader.charset());
        List<TocEntry> tocEntries = headings.stream().map(Heading::tocEntry).toList();

        return new MobiBook(title, author, activeHeader.formatVersion(), dualFormat, true, tocEntries, headings);
    }

    /**
     * Resolves EXTH tag 121 (KF8 boundary record) to the actual KF8 MOBI header record index.
     * Handles both standard convention (points directly to the KF8 header record after the BOUNDARY
     * marker) and generators that point to the BOUNDARY marker record itself.
     */
    private static int resolveKf8HeaderRecord(PdbReader pdb, int boundaryIndex) throws IOException {
        byte[] candidate = pdb.record(boundaryIndex);
        if (MobiHeader.isBoundaryMarker(candidate)) {
            return boundaryIndex + 1;
        }
        return boundaryIndex;
    }

    /**
     * Resolves the MOBI header's {@code ncx_idx} to an absolute PDB record index.
     * In joint MOBI7+KF8 files, KF8's {@code ncx_idx} is relative to the KF8 header record;
     * falls back to absolute indexing if a generator stored an absolute record index.
     */
    private static int resolveNcxRecordIndex(PdbReader pdb, int headerBaseRecord, long rawNcxIndex) throws IOException {
        long relativeCandidate = headerBaseRecord + rawNcxIndex;
        if (relativeCandidate < pdb.recordCount()
                && MobiHeader.hasMagic(pdb.record((int) relativeCandidate), 0, "INDX")) {
            return (int) relativeCandidate;
        }
        if (headerBaseRecord > 0 && rawNcxIndex < pdb.recordCount()
                && MobiHeader.hasMagic(pdb.record((int) rawNcxIndex), 0, "INDX")) {
            return (int) rawNcxIndex;
        }
        throw new IOException(
            "[DazaiKindle] ❌ Could not locate NCX INDX record (base=" + headerBaseRecord + ", ncxIndex=" + rawNcxIndex + ")."
        );
    }

    private static String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank()) {
                return c;
            }
        }
        return null;
    }
}
