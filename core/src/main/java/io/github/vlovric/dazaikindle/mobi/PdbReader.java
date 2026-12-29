package io.github.vlovric.dazaikindle.mobi;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;

/**
 * Minimal read-only Palm Database (PDB) container reader.
 * Extracts the database name and raw record slices by index without touching
 * or decompressing book text records.
 */
public final class PdbReader {

    private static final int HEADER_SIZE = 78;
    private static final int NAME_LENGTH = 32;
    private static final int RECORD_COUNT_OFFSET = 76;
    private static final int RECORD_ENTRY_SIZE = 8;

    private final byte[] data;
    private final String databaseName;
    private final int[] recordOffsets;

    private PdbReader(byte[] data, String databaseName, int[] recordOffsets) {
        this.data = data;
        this.databaseName = databaseName;
        this.recordOffsets = recordOffsets;
    }

    public static PdbReader open(Path file) throws IOException {
        return fromBytes(Files.readAllBytes(file));
    }

    public static PdbReader fromBytes(byte[] data) throws IOException {
        if (data == null || data.length < HEADER_SIZE) {
            throw new IOException("[DazaiKindle] ❌ Invalid PDB/MOBI file: file is shorter than the 78-byte PDB header.");
        }

        String dbName = readNullTerminatedAscii(data, 0, NAME_LENGTH);
        ByteBuffer buf = ByteBuffer.wrap(data).order(ByteOrder.BIG_ENDIAN);
        int recordCount = Short.toUnsignedInt(buf.getShort(RECORD_COUNT_OFFSET));

        if (recordCount == 0) {
            throw new IOException("[DazaiKindle] ❌ Invalid PDB/MOBI file: contains 0 records.");
        }

        long tableEnd = (long) HEADER_SIZE + (long) recordCount * RECORD_ENTRY_SIZE;
        if (tableEnd > data.length) {
            throw new IOException(
                "[DazaiKindle] ❌ Invalid PDB/MOBI file: record table truncated (declared " + recordCount + " records)."
            );
        }

        int[] offsets = new int[recordCount];
        for (int i = 0; i < recordCount; i++) {
            long offset = Integer.toUnsignedLong(buf.getInt(HEADER_SIZE + i * RECORD_ENTRY_SIZE));
            if (offset > data.length) {
                throw new IOException(
                    "[DazaiKindle] ❌ Invalid PDB/MOBI file: record " + i + " offset " + offset + " exceeds file size " + data.length + "."
                );
            }
            if (i > 0 && offset < offsets[i - 1]) {
                throw new IOException(
                    "[DazaiKindle] ❌ Invalid PDB/MOBI file: non-monotonic record offset at index " + i + "."
                );
            }
            offsets[i] = (int) offset;
        }

        return new PdbReader(data, dbName, offsets);
    }

    public String databaseName() {
        return databaseName;
    }

    public int recordCount() {
        return recordOffsets.length;
    }

    public byte[] record(int index) throws IOException {
        if (index < 0 || index >= recordOffsets.length) {
            throw new IOException(
                "[DazaiKindle] ❌ PDB record index out of bounds: " + index + " (record count: " + recordOffsets.length + ")."
            );
        }
        int start = recordOffsets[index];
        int end = (index + 1 < recordOffsets.length) ? recordOffsets[index + 1] : data.length;
        return Arrays.copyOfRange(data, start, end);
    }

    private static String readNullTerminatedAscii(byte[] bytes, int offset, int maxLen) {
        int end = offset;
        int limit = Math.min(offset + maxLen, bytes.length);
        while (end < limit && bytes[end] != 0) {
            end++;
        }
        return new String(bytes, offset, end - offset, StandardCharsets.US_ASCII).trim();
    }
}
