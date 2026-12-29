package io.github.vlovric.dazaikindle.mobi;

import io.github.vlovric.dazaikindle.calibration.CalibrationFitter;
import io.github.vlovric.dazaikindle.models.Heading;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class MobiBookParserTest {

    private final MobiBookParser parser = new MobiBookParser();

    /** Standalone KF8 (.azw3): extracts EXTH metadata and sorts breadth-first NCX entries into reading order with exact locations. */
    @Test
    void parse_standaloneKf8_extractsMetadataAndExactLocations() throws Exception {
        // Store entries breadth-first (depth 0 first, then depth 1) just like real KindleGen/Calibre AZW3 files.
        List<NcxSpec> entries = List.of(
            new NcxSpec(300, "Chapter 1", 0),       // loc = 300/150 + 1 = 3
            new NcxSpec(1500, "Chapter 2", 0),      // loc = 1500/150 + 1 = 11
            new NcxSpec(750, "Section 1.1", 1)      // loc = 750/150 + 1 = 6
        );
        byte[] pdb = buildSingleFormatPdb(
            "Standalone_KF8", 8, 65001, 0,
            "Fallback Title", "Standalone KF8 Title", "Jane Doe",
            entries, 1, 1
        );

        MobiBook book = parser.parse(pdb);

        assertEquals("Standalone KF8 Title", book.title());
        assertEquals("Jane Doe", book.author());
        assertEquals(8, book.formatVersion());
        assertFalse(book.dualFormat());
        assertTrue(book.hasNcx());
        assertEquals(3, book.headings().size());

        // Reading order: Chapter 1 -> Section 1.1 -> Chapter 2
        assertHeading(book.headings().get(0), "Chapter 1", 1, 300, 3);
        assertHeading(book.headings().get(1), "Section 1.1", 2, 750, 6);
        assertHeading(book.headings().get(2), "Chapter 2", 1, 1500, 11);
    }

    /** Legacy .mobi (MOBI6, CP1252): uses fullName when EXTH 503 is absent and computes exact locations. */
    @Test
    void parse_legacyMobi_extractsMetadataAndExactLocations() throws Exception {
        List<NcxSpec> entries = List.of(
            new NcxSpec(0, "Prologue", 0),          // loc = 1
            new NcxSpec(450, "Part I", 0),          // loc = 4
            new NcxSpec(605, "Café Scene", 1)       // loc = 5 (tests CP1252 decoding)
        );
        byte[] pdb = buildSingleFormatPdb(
            "Legacy_MOBI", 6, 1252, 0,
            "Legacy Full Name", null, "Classic Author",
            entries, 1, 1
        );

        MobiBook book = parser.parse(pdb);

        assertEquals("Legacy Full Name", book.title());
        assertEquals("Classic Author", book.author());
        assertEquals(6, book.formatVersion());
        assertFalse(book.dualFormat());
        assertTrue(book.hasNcx());
        assertEquals(3, book.headings().size());

        assertHeading(book.headings().get(0), "Prologue", 1, 0, 1);
        assertHeading(book.headings().get(1), "Part I", 1, 450, 4);
        assertHeading(book.headings().get(2), "Café Scene", 2, 605, 5);
    }

    /** Dual-format (joint MOBI7 + KF8) with EXTH 121 pointing directly to the KF8 header record. */
    @Test
    void parse_dualFormatMobi7AndKf8_directBoundaryPointer_usesKf8Header() throws Exception {
        byte[] pdb = buildDualFormatPdb(false);

        MobiBook book = parser.parse(pdb);

        assertTrue(book.dualFormat());
        assertEquals(8, book.formatVersion());
        assertEquals("Dual KF8 Title", book.title());
        assertEquals("Dual Author", book.author());
        assertTrue(book.hasNcx());
        assertEquals(2, book.headings().size());
        assertHeading(book.headings().get(0), "KF8 Chapter 1", 1, 1500, 11);
        assertHeading(book.headings().get(1), "KF8 Chapter 2", 1, 3000, 21);
    }

    /** Dual-format (joint MOBI7 + KF8) with EXTH 121 pointing to the BOUNDARY marker record itself. */
    @Test
    void parse_dualFormatMobi7AndKf8_boundaryMarkerPointer_advancesToKf8Header() throws Exception {
        byte[] pdb = buildDualFormatPdb(true);

        MobiBook book = parser.parse(pdb);

        assertTrue(book.dualFormat());
        assertEquals(8, book.formatVersion());
        assertTrue(book.hasNcx());
        assertEquals(2, book.headings().size());
        assertHeading(book.headings().get(0), "KF8 Chapter 1", 1, 1500, 11);
        assertHeading(book.headings().get(1), "KF8 Chapter 2", 1, 3000, 21);
    }

    /** Multi-record INDX (idx_cnt > 1): reads and merges entries across multiple secondary INDX records. */
    @Test
    void parse_multiRecordIndx_readsAllSecondaryRecords() throws Exception {
        List<NcxSpec> entries = List.of(
            new NcxSpec(150, "Ch 1", 0),
            new NcxSpec(300, "Ch 2", 0),
            new NcxSpec(450, "Ch 3", 0),
            new NcxSpec(600, "Ch 4", 0),
            new NcxSpec(750, "Ch 5", 0)
        );
        byte[] pdb = buildSingleFormatPdb(
            "Multi_INDX", 8, 65001, 0,
            "Multi INDX Book", "Multi INDX Book", "Author",
            entries, 3, 1
        );

        MobiBook book = parser.parse(pdb);

        assertEquals(5, book.headings().size());
        assertHeading(book.headings().get(0), "Ch 1", 1, 150, 2);
        assertHeading(book.headings().get(4), "Ch 5", 1, 750, 6);
    }

    /** Multi-record CNCX (cncx_cnt > 1): resolves string offsets >= 0x10000 from subsequent CNCX records. */
    @Test
    void parse_multiRecordCncx_resolvesSecondCncxRecord() throws Exception {
        List<NcxSpec> entries = List.of(
            new NcxSpec(150, "First Record Title", 0),
            new NcxSpec(450, "Second Record Title", 0)
        );
        byte[] pdb = buildSingleFormatPdb(
            "Multi_CNCX", 8, 65001, 0,
            "Multi CNCX Book", "Multi CNCX Book", "Author",
            entries, 1, 2
        );

        MobiBook book = parser.parse(pdb);

        assertEquals(2, book.headings().size());
        assertHeading(book.headings().get(0), "First Record Title", 1, 150, 2);
        assertHeading(book.headings().get(1), "Second Record Title", 1, 450, 4);
    }

    /** Missing NCX (ncx_idx == 0xFFFFFFFF): returns hasNcx=false with empty headings and metadata intact. */
    @Test
    void parse_missingNcx_returnsHasNcxFalse() throws Exception {
        byte[] pdb = buildSingleFormatPdb(
            "No_NCX", 6, 65001, 0,
            "No NCX Book", "No NCX Book", "Author",
            null, 0, 0
        );

        MobiBook book = parser.parse(pdb);

        assertEquals("No NCX Book", book.title());
        assertEquals("Author", book.author());
        assertFalse(book.hasNcx());
        assertTrue(book.headings().isEmpty());
        assertTrue(book.tocEntries().isEmpty());
    }

    /** DRM-encrypted file (encryption_type != 0): fails immediately with DrmEncryptedException. */
    @Test
    void parse_drmEncrypted_throwsDrmEncryptedException() throws Exception {
        byte[] pdb = buildSingleFormatPdb(
            "Encrypted_Book", 8, 65001, 2,
            "DRM Book", "DRM Book", "Author",
            List.of(new NcxSpec(150, "Ch 1", 0)), 1, 1
        );

        DrmEncryptedException ex = assertThrows(DrmEncryptedException.class, () -> parser.parse(pdb));
        assertEquals(2, ex.encryptionType());
        assertTrue(ex.getMessage().contains("DRM-encrypted"));
    }

    /** Acceptance criterion: ground-truth locations in calibration.txt match book.azw3 NCX with 0 error. */
    @Test
    void parse_realBookAzw3_matchesAllGroundTruthLocationsWithZeroError() throws Exception {
        Path azw3 = resourcePath("testing/book.azw3");
        Path calib = resourcePath("testing/calibration.txt");
        assumeTrue(Files.exists(azw3) && Files.exists(calib), "Test fixtures not present — skipping");

        MobiBook book = parser.parse(azw3);

        assertEquals("80,000 Hours", book.title());
        assertEquals("Benjamin Todd", book.author());
        assertEquals(8, book.formatVersion());
        assertTrue(book.hasNcx());
        assertEquals(183, book.headings().size());

        Map<String, Integer> groundTruth = new CalibrationFitter().parseCalibrationFile(calib);
        assertFalse(groundTruth.isEmpty());

        for (Map.Entry<String, Integer> target : groundTruth.entrySet()) {
            Heading match = book.headings().stream()
                .filter(h -> h.title().equals(target.getKey()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Ground-truth heading not found in AZW3 NCX: " + target.getKey()));

            assertEquals(target.getValue().intValue(), match.location(),
                "Expected 0 error for heading '" + target.getKey() + "'");
        }
    }

    // ── assertions & synthetic PDB/MOBI/KF8 builders ──────────────────────────

    private static void assertHeading(Heading h, String title, int level, int pos, int loc) {
        assertEquals(title, h.title());
        assertEquals(level, h.level());
        assertEquals(pos, h.charOffset());
        assertEquals(loc, h.location());
    }

    private record NcxSpec(long pos, String label, int depth) {}

    private static byte[] buildSingleFormatPdb(
        String dbName,
        int formatVersion,
        int encoding,
        int encryptionType,
        String fullName,
        String exthTitle,
        String author,
        List<NcxSpec> ncxEntries,
        int secondaryIndxCount,
        int cncxRecordCount
    ) {
        Charset charset = MobiHeader.resolveCharset(encoding);
        List<byte[]> records = new ArrayList<>();

        long ncxIdx = (ncxEntries == null) ? MobiHeader.NO_INDEX : 2;
        byte[] headerRec = buildMobiHeaderRecord(
            formatVersion, encoding, encryptionType, fullName, exthTitle, author, null, ncxIdx, charset
        );
        records.add(headerRec);                 // record 0: MOBI header
        records.add("dummy text".getBytes());   // record 1: text record (never decompressed)

        if (ncxEntries != null) {
            records.addAll(buildNcxRecords(ncxEntries, encoding, charset, secondaryIndxCount, cncxRecordCount));
        }
        return assemblePdb(dbName, records);
    }

    private static byte[] buildDualFormatPdb(boolean pointAtBoundaryMarker) {
        Charset utf8 = StandardCharsets.UTF_8;
        List<byte[]> records = new ArrayList<>();

        // Record 0: MOBI7 header (points EXTH 121 to record 2 BOUNDARY or record 3 KF8 header)
        int boundaryValue = pointAtBoundaryMarker ? 2 : 3;
        byte[] mobi7Header = buildMobiHeaderRecord(
            6, 65001, 0, "MOBI7 Old Title", "MOBI7 Old Title", "Dual Author", boundaryValue, MobiHeader.NO_INDEX, utf8
        );
        records.add(mobi7Header);                          // 0: MOBI7 header
        records.add("mobi7 text".getBytes());              // 1: MOBI7 text
        records.add("BOUNDARY".getBytes(StandardCharsets.US_ASCII)); // 2: BOUNDARY marker

        // Record 3: KF8 header with ncxIdx = 2 (relative to record 3 -> record 5)
        byte[] kf8Header = buildMobiHeaderRecord(
            8, 65001, 0, "Dual KF8 Title", "Dual KF8 Title", null, null, 2L, utf8
        );
        records.add(kf8Header);                            // 3: KF8 header
        records.add("kf8 text".getBytes());                // 4: KF8 text

        List<NcxSpec> kf8Entries = List.of(
            new NcxSpec(1500, "KF8 Chapter 1", 0),
            new NcxSpec(3000, "KF8 Chapter 2", 0)
        );
        records.addAll(buildNcxRecords(kf8Entries, 65001, utf8, 1, 1)); // 5: INDX hdr, 6: INDX data, 7: CNCX

        return assemblePdb("Dual_Book", records);
    }

    private static byte[] buildMobiHeaderRecord(
        int formatVersion,
        int encoding,
        int encryptionType,
        String fullName,
        String exthTitle,
        String author,
        Integer kf8Boundary,
        long ncxIdx,
        Charset charset
    ) {
        int mobiHeaderLen = 248; // 16 + 248 = 264 -> covers ncx_idx at offset 244..248
        byte[] exthBytes = buildExth(exthTitle, author, kf8Boundary, charset);
        byte[] fullNameBytes = fullName != null ? fullName.getBytes(charset) : new byte[0];

        int exthOffset = 16 + mobiHeaderLen;
        int fullNameOffset = exthOffset + exthBytes.length;
        int totalLen = fullNameOffset + fullNameBytes.length;

        ByteBuffer buf = ByteBuffer.allocate(totalLen).order(ByteOrder.BIG_ENDIAN);
        buf.putShort(0, (short) 2); // PalmDOC compression
        buf.putShort(12, (short) encryptionType);
        buf.position(16);
        buf.put("MOBI".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(20, mobiHeaderLen);
        buf.putInt(24, 2); // mobiType = book
        buf.putInt(28, encoding);
        buf.putInt(36, formatVersion);
        if (fullNameBytes.length > 0) {
            buf.putInt(84, fullNameOffset);
            buf.putInt(88, fullNameBytes.length);
        }
        if (exthBytes.length > 0) {
            buf.putInt(128, 0x40); // EXTH present flag
        }
        buf.putInt(244, (int) ncxIdx);

        if (exthBytes.length > 0) {
            System.arraycopy(exthBytes, 0, buf.array(), exthOffset, exthBytes.length);
        }
        if (fullNameBytes.length > 0) {
            System.arraycopy(fullNameBytes, 0, buf.array(), fullNameOffset, fullNameBytes.length);
        }
        return buf.array();
    }

    private static byte[] buildExth(String title, String author, Integer kf8Boundary, Charset charset) {
        List<int[]> types = new ArrayList<>();
        List<byte[]> payloads = new ArrayList<>();
        if (author != null) {
            types.add(new int[]{MobiHeader.EXTH_AUTHOR});
            payloads.add(author.getBytes(charset));
        }
        if (kf8Boundary != null) {
            types.add(new int[]{MobiHeader.EXTH_KF8_BOUNDARY});
            ByteBuffer b = ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN);
            b.putInt(kf8Boundary);
            payloads.add(b.array());
        }
        if (title != null) {
            types.add(new int[]{MobiHeader.EXTH_UPDATED_TITLE});
            payloads.add(title.getBytes(charset));
        }
        if (types.isEmpty()) {
            return new byte[0];
        }

        int total = 12;
        for (byte[] p : payloads) {
            total += 8 + p.length;
        }
        // Pad to 4-byte boundary as per MOBI spec
        int padded = (total + 3) & ~3;
        ByteBuffer buf = ByteBuffer.allocate(padded).order(ByteOrder.BIG_ENDIAN);
        buf.put("EXTH".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(padded);
        buf.putInt(types.size());
        for (int i = 0; i < types.size(); i++) {
            buf.putInt(types.get(i)[0]);
            buf.putInt(8 + payloads.get(i).length);
            buf.put(payloads.get(i));
        }
        return buf.array();
    }

    private static List<byte[]> buildNcxRecords(
        List<NcxSpec> entries,
        int encoding,
        Charset charset,
        int secondaryIndxCount,
        int cncxRecordCount
    ) {
        // Distribute label strings across cncxRecordCount CNCX records.
        List<ByteArrayOutputStream> cncxStreams = new ArrayList<>();
        for (int i = 0; i < cncxRecordCount; i++) {
            cncxStreams.add(new ByteArrayOutputStream());
        }

        List<Long> cncxOffsets = new ArrayList<>(entries.size());
        for (int i = 0; i < entries.size(); i++) {
            int recIdx = Math.min(i, cncxRecordCount - 1);
            ByteArrayOutputStream stream = cncxStreams.get(recIdx);
            long offset = (long) recIdx * NcxIndexParser.CNCX_RECORD_STRIDE + stream.size();
            byte[] labelBytes = entries.get(i).label().getBytes(charset);
            writeForwardVwi(stream, labelBytes.length);
            stream.writeBytes(labelBytes);
            cncxOffsets.add(offset);
        }

        // Primary INDX header + TAGX (at offset 192):
        // Tags: tag 1 (pos, mask 0x01), tag 3 (label, mask 0x02), tag 4 (depth, mask 0x04), eof marker
        int tagxOffset = 192;
        int tagxLen = 12 + 4 * 4;
        ByteBuffer primary = ByteBuffer.allocate(tagxOffset + tagxLen).order(ByteOrder.BIG_ENDIAN);
        primary.put("INDX".getBytes(StandardCharsets.US_ASCII));
        primary.putInt(4, 192);                  // header len
        primary.putInt(24, secondaryIndxCount);  // idx_cnt
        primary.putInt(28, encoding);            // encoding
        primary.putInt(36, entries.size());      // total_entries
        primary.putInt(52, cncxRecordCount);     // cncx_cnt
        primary.putInt(180, tagxOffset);         // tagx_off

        primary.position(tagxOffset);
        primary.put("TAGX".getBytes(StandardCharsets.US_ASCII));
        primary.putInt(tagxLen);
        primary.putInt(1); // 1 control byte
        primary.put(new byte[]{1, 1, 0x01, 0}); // tag 1: pos
        primary.put(new byte[]{3, 1, 0x02, 0}); // tag 3: label CNCX offset
        primary.put(new byte[]{4, 1, 0x04, 0}); // tag 4: depth
        primary.put(new byte[]{0, 0, 0x00, 1}); // end of control byte

        List<byte[]> result = new ArrayList<>();
        result.add(primary.array());

        // Partition entries across secondaryIndxCount records
        int chunkSize = Math.max(1, (entries.size() + secondaryIndxCount - 1) / secondaryIndxCount);
        for (int s = 0; s < secondaryIndxCount; s++) {
            int from = Math.min(s * chunkSize, entries.size());
            int to = Math.min(from + chunkSize, entries.size());
            result.add(buildSecondaryIndx(entries, cncxOffsets, from, to));
        }

        for (ByteArrayOutputStream s : cncxStreams) {
            result.add(s.toByteArray());
        }
        return result;
    }

    private static byte[] buildSecondaryIndx(List<NcxSpec> entries, List<Long> cncxOffsets, int from, int to) {
        int count = to - from;
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        // Reserve 192 bytes for INDX header
        body.writeBytes(new byte[192]);

        List<Integer> entryOffsets = new ArrayList<>(count);
        for (int i = from; i < to; i++) {
            entryOffsets.add(body.size());
            String key = String.format("%04X", i);
            byte[] keyBytes = key.getBytes(StandardCharsets.US_ASCII);
            body.write(keyBytes.length);
            body.writeBytes(keyBytes);
            body.write(0x07); // control byte: tags 1, 3, 4 all present
            writeForwardVwi(body, entries.get(i).pos());
            writeForwardVwi(body, cncxOffsets.get(i));
            writeForwardVwi(body, entries.get(i).depth());
        }

        int idxtOffset = body.size();
        body.writeBytes("IDXT".getBytes(StandardCharsets.US_ASCII));
        for (int off : entryOffsets) {
            body.write((off >>> 8) & 0xFF);
            body.write(off & 0xFF);
        }

        byte[] rec = body.toByteArray();
        ByteBuffer hdr = ByteBuffer.wrap(rec).order(ByteOrder.BIG_ENDIAN);
        hdr.put("INDX".getBytes(StandardCharsets.US_ASCII));
        hdr.putInt(4, 192);
        hdr.putInt(20, idxtOffset);
        hdr.putInt(24, count);
        return rec;
    }

    private static byte[] assemblePdb(String dbName, List<byte[]> records) {
        int headerAndTable = 78 + records.size() * 8 + 2;
        int totalSize = headerAndTable;
        for (byte[] rec : records) {
            totalSize += rec.length;
        }

        ByteBuffer buf = ByteBuffer.allocate(totalSize).order(ByteOrder.BIG_ENDIAN);
        byte[] nameBytes = dbName.getBytes(StandardCharsets.US_ASCII);
        System.arraycopy(nameBytes, 0, buf.array(), 0, Math.min(31, nameBytes.length));
        buf.putShort(76, (short) records.size());

        int cursor = headerAndTable;
        for (int i = 0; i < records.size(); i++) {
            buf.putInt(78 + i * 8, cursor);
            buf.putInt(78 + i * 8 + 4, i);
            System.arraycopy(records.get(i), 0, buf.array(), cursor, records.get(i).length);
            cursor += records.get(i).length;
        }
        return buf.array();
    }

    private static void writeForwardVwi(ByteArrayOutputStream out, long value) {
        byte[] tmp = new byte[10];
        int n = 0;
        tmp[n++] = (byte) ((value & 0x7F) | 0x80);
        value >>>= 7;
        while (value > 0) {
            tmp[n++] = (byte) (value & 0x7F);
            value >>>= 7;
        }
        for (int i = n - 1; i >= 0; i--) {
            out.write(tmp[i]);
        }
    }

    private static Path resourcePath(String relativePath) {
        URL url = MobiBookParserTest.class.getClassLoader().getResource(relativePath);
        if (url == null) {
            return Path.of("src/test/resources/", relativePath);
        }
        try {
            return Path.of(url.toURI());
        } catch (Exception e) {
            return Path.of(url.getPath());
        }
    }
}
