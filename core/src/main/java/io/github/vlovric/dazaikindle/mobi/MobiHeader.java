package io.github.vlovric.dazaikindle.mobi;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;

/**
 * Parses the PalmDOC + MOBI/KF8 header and optional EXTH metadata section from a PDB header record.
 */
public final class MobiHeader {

    public static final long NO_INDEX = 0xFFFFFFFFL;

    public static final int EXTH_AUTHOR = 100;
    public static final int EXTH_KF8_BOUNDARY = 121;
    public static final int EXTH_UPDATED_TITLE = 503;

    private static final int PALMDOC_HEADER_SIZE = 16;
    private static final int ENCRYPTION_TYPE_OFFSET = 12;
    private static final int MAGIC_OFFSET = 16;
    private static final int HEADER_LENGTH_OFFSET = 20;
    private static final int ENCODING_OFFSET = 28;
    private static final int FORMAT_VERSION_OFFSET = 36;
    private static final int FULL_NAME_OFFSET_FIELD = 84;
    private static final int FULL_NAME_LENGTH_FIELD = 88;
    private static final int EXTH_FLAGS_OFFSET = 128;
    private static final int NCX_INDEX_OFFSET = 244;

    private static final int EXTH_PRESENT_FLAG = 0x40;
    private static final int ENCODING_CP1252 = 1252;
    private static final int ENCODING_UTF8 = 65001;

    private final int encryptionType;
    private final int formatVersion;
    private final int textEncoding;
    private final Charset charset;
    private final String fullName;
    private final long ncxIndex;
    private final Map<Integer, List<byte[]>> exthRecords;

    private MobiHeader(
        int encryptionType,
        int formatVersion,
        int textEncoding,
        Charset charset,
        String fullName,
        long ncxIndex,
        Map<Integer, List<byte[]>> exthRecords
    ) {
        this.encryptionType = encryptionType;
        this.formatVersion = formatVersion;
        this.textEncoding = textEncoding;
        this.charset = charset;
        this.fullName = fullName;
        this.ncxIndex = ncxIndex;
        this.exthRecords = exthRecords;
    }

    public static MobiHeader parse(byte[] record) throws IOException {
        if (record == null || record.length < 132) {
            throw new IOException("[DazaiKindle] ❌ Invalid MOBI header: record is too short (" + (record == null ? 0 : record.length) + " bytes).");
        }

        ByteBuffer buf = ByteBuffer.wrap(record).order(ByteOrder.BIG_ENDIAN);
        int encryptionType = Short.toUnsignedInt(buf.getShort(ENCRYPTION_TYPE_OFFSET));
        if (encryptionType != 0) {
            throw new DrmEncryptedException(encryptionType);
        }

        if (!hasMagic(record, MAGIC_OFFSET, "MOBI")) {
            throw new IOException("[DazaiKindle] ❌ Invalid MOBI header: missing 'MOBI' magic bytes.");
        }

        long headerLength = Integer.toUnsignedLong(buf.getInt(HEADER_LENGTH_OFFSET));
        int textEncoding = buf.getInt(ENCODING_OFFSET);
        Charset charset = resolveCharset(textEncoding);
        int formatVersion = buf.getInt(FORMAT_VERSION_OFFSET);

        String fullName = readFullName(record, buf, charset);

        long ncxIndex = NO_INDEX;
        long mobiHeaderEnd = PALMDOC_HEADER_SIZE + headerLength;
        if (mobiHeaderEnd >= NCX_INDEX_OFFSET + 4 && record.length >= NCX_INDEX_OFFSET + 4) {
            ncxIndex = Integer.toUnsignedLong(buf.getInt(NCX_INDEX_OFFSET));
        }

        int exthFlags = buf.getInt(EXTH_FLAGS_OFFSET);
        Map<Integer, List<byte[]>> exth = ((exthFlags & EXTH_PRESENT_FLAG) != 0 && mobiHeaderEnd <= record.length)
            ? parseExth(record, (int) mobiHeaderEnd)
            : Collections.emptyMap();

        return new MobiHeader(encryptionType, formatVersion, textEncoding, charset, fullName, ncxIndex, exth);
    }

    public static boolean hasMobiMagic(byte[] record) {
        return record != null && record.length >= MAGIC_OFFSET + 4 && hasMagic(record, MAGIC_OFFSET, "MOBI");
    }

    public static boolean isBoundaryMarker(byte[] record) {
        return record != null && record.length >= 8 && hasMagic(record, 0, "BOUNDARY");
    }

    public static Charset resolveCharset(int encodingCode) {
        if (encodingCode == ENCODING_CP1252) {
            return Charset.forName("windows-1252");
        }
        if (encodingCode == ENCODING_UTF8) {
            return StandardCharsets.UTF_8;
        }
        return StandardCharsets.UTF_8;
    }

    public int encryptionType() {
        return encryptionType;
    }

    public int formatVersion() {
        return formatVersion;
    }

    public int textEncoding() {
        return textEncoding;
    }

    public Charset charset() {
        return charset;
    }

    public boolean hasNcx() {
        return ncxIndex != NO_INDEX;
    }

    public long ncxIndex() {
        return ncxIndex;
    }

    /**
     * Returns EXTH tag 121 (KF8 boundary record index) if present and valid (not 0xFFFFFFFF).
     */
    public OptionalInt kf8BoundaryRecord() {
        List<byte[]> values = exthRecords.get(EXTH_KF8_BOUNDARY);
        if (values == null || values.isEmpty() || values.get(0).length < 4) {
            return OptionalInt.empty();
        }
        long boundary = Integer.toUnsignedLong(
            ByteBuffer.wrap(values.get(0)).order(ByteOrder.BIG_ENDIAN).getInt(0)
        );
        if (boundary == NO_INDEX || boundary > Integer.MAX_VALUE) {
            return OptionalInt.empty();
        }
        return OptionalInt.of((int) boundary);
    }

    /**
     * Resolves the book title with priority: EXTH tag 503 (updated title) → MOBI full name → null.
     */
    public String resolvedTitle() {
        String exthTitle = firstExthString(EXTH_UPDATED_TITLE);
        if (exthTitle != null && !exthTitle.isBlank()) {
            return exthTitle;
        }
        return (fullName != null && !fullName.isBlank()) ? fullName : null;
    }

    /**
     * Resolves the book author(s) from EXTH tag 100, joining multiple authors with ", ", or null if absent.
     */
    public String resolvedAuthor() {
        List<byte[]> values = exthRecords.get(EXTH_AUTHOR);
        if (values == null || values.isEmpty()) {
            return null;
        }
        List<String> authors = new ArrayList<>();
        for (byte[] raw : values) {
            String decoded = new String(raw, charset).trim();
            if (!decoded.isEmpty()) {
                authors.add(decoded);
            }
        }
        return authors.isEmpty() ? null : String.join(", ", authors);
    }

    private String firstExthString(int tag) {
        List<byte[]> values = exthRecords.get(tag);
        if (values == null || values.isEmpty()) {
            return null;
        }
        return new String(values.get(0), charset).trim();
    }

    private static String readFullName(byte[] record, ByteBuffer buf, Charset charset) {
        long offset = Integer.toUnsignedLong(buf.getInt(FULL_NAME_OFFSET_FIELD));
        long length = Integer.toUnsignedLong(buf.getInt(FULL_NAME_LENGTH_FIELD));
        if (offset == 0 || length == 0 || offset + length > record.length) {
            return null;
        }
        return new String(record, (int) offset, (int) length, charset).trim();
    }

    private static Map<Integer, List<byte[]>> parseExth(byte[] record, int exthOffset) throws IOException {
        if (exthOffset + 12 > record.length || !hasMagic(record, exthOffset, "EXTH")) {
            return Collections.emptyMap();
        }
        ByteBuffer buf = ByteBuffer.wrap(record).order(ByteOrder.BIG_ENDIAN);
        long recordCount = Integer.toUnsignedLong(buf.getInt(exthOffset + 8));

        Map<Integer, List<byte[]>> result = new LinkedHashMap<>();
        int pos = exthOffset + 12;
        for (long i = 0; i < recordCount; i++) {
            if (pos + 8 > record.length) {
                break;
            }
            int type = buf.getInt(pos);
            long length = Integer.toUnsignedLong(buf.getInt(pos + 4));
            if (length < 8 || pos + length > record.length) {
                throw new IOException("[DazaiKindle] ❌ Corrupted EXTH record (type=" + type + ", length=" + length + ").");
            }
            int dataLen = (int) (length - 8);
            byte[] value = new byte[dataLen];
            System.arraycopy(record, pos + 8, value, 0, dataLen);
            result.computeIfAbsent(type, k -> new ArrayList<>()).add(value);
            pos += (int) length;
        }
        return result;
    }

    static boolean hasMagic(byte[] bytes, int offset, String ascii) {
        if (offset < 0 || offset + ascii.length() > bytes.length) {
            return false;
        }
        for (int i = 0; i < ascii.length(); i++) {
            if (bytes[offset + i] != (byte) ascii.charAt(i)) {
                return false;
            }
        }
        return true;
    }
}
