package io.github.vlovric.dazaikindle.mobi;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import io.github.vlovric.dazaikindle.models.Heading;
import io.github.vlovric.dazaikindle.models.TocEntry;

/**
 * Parses a MOBI/KF8 NCX INDX structure (header INDX + TAGX, one or more secondary INDX/IDXT
 * records, and zero or more CNCX string records) into ordered {@link Heading}s with exact
 * Kindle locations ({@code floor(pos / 150) + 1}).
 */
public final class NcxIndexParser {

    /** Exact Kindle byte-to-location divisor for uncompressed MOBI/KF8 markup positions. */
    public static final int KINDLE_BYTES_PER_LOCATION = 150;

    /** Maximum byte size of a single CNCX record before spilling into the next CNCX record. */
    public static final int CNCX_RECORD_STRIDE = 0x10000;

    private static final int TAG_POSITION = 1;
    private static final int TAG_LABEL_CNCX = 3;
    private static final int TAG_DEPTH = 4;

    private static final int INDX_IDXT_OFFSET_FIELD = 20;
    private static final int INDX_COUNT_FIELD = 24;
    private static final int INDX_ENCODING_FIELD = 28;
    private static final int INDX_CNCX_COUNT_FIELD = 52;
    private static final int INDX_TAGX_OFFSET_FIELD = 180;

    private record TagDef(int tag, int numValues, int bitmask, boolean endOfControlByte) {}

    private record PendingTag(int tag, int numValues, long count, boolean byteLengthDelimited) {}

    private record RawEntry(int originalIndex, long pos, String title, int depth) {}

    /**
     * Parses all NCX entries starting at the primary INDX record {@code ncxRecordIndex}.
     * Entries are returned sorted in reading order (by markup position, then nesting depth),
     * matching the ascending location invariant required by {@link io.github.vlovric.dazaikindle.Grouper}.
     */
    public List<Heading> parse(PdbReader pdb, int ncxRecordIndex, Charset fallbackCharset) throws IOException {
        byte[] headerRec = pdb.record(ncxRecordIndex);
        if (headerRec.length < 184 || !MobiHeader.hasMagic(headerRec, 0, "INDX")) {
            throw new IOException(
                "[DazaiKindle] ❌ Invalid NCX INDX header at PDB record " + ncxRecordIndex + "."
            );
        }

        ByteBuffer hdrBuf = ByteBuffer.wrap(headerRec).order(ByteOrder.BIG_ENDIAN);
        int indexCount = hdrBuf.getInt(INDX_COUNT_FIELD);
        int encodingCode = hdrBuf.getInt(INDX_ENCODING_FIELD);
        int cncxCount = hdrBuf.getInt(INDX_CNCX_COUNT_FIELD);
        int tagxOffset = hdrBuf.getInt(INDX_TAGX_OFFSET_FIELD);

        if (indexCount < 0 || cncxCount < 0) {
            throw new IOException("[DazaiKindle] ❌ Invalid NCX INDX header counts (indexCount=" + indexCount + ", cncxCount=" + cncxCount + ").");
        }

        Charset charset = (encodingCode == 65001 || encodingCode == 1252)
            ? MobiHeader.resolveCharset(encodingCode)
            : fallbackCharset;

        TagxTable tagx = parseTagx(headerRec, tagxOffset);

        List<byte[]> cncxRecords = new ArrayList<>(cncxCount);
        int firstCncxRecord = ncxRecordIndex + indexCount + 1;
        for (int i = 0; i < cncxCount; i++) {
            cncxRecords.add(pdb.record(firstCncxRecord + i));
        }

        List<RawEntry> rawEntries = new ArrayList<>();
        int ordinal = 0;
        for (int i = 0; i < indexCount; i++) {
            byte[] dataRec = pdb.record(ncxRecordIndex + 1 + i);
            ordinal = parseSecondaryIndxRecord(dataRec, tagx, cncxRecords, charset, rawEntries, ordinal);
        }

        // MOBI/KF8 NCX INDX stores entries breadth-first by level; sort into reading order
        // so both display order and Grouper's binary search over ascending locations hold.
        rawEntries.sort(
            Comparator.comparingLong(RawEntry::pos)
                .thenComparingInt(RawEntry::depth)
                .thenComparingInt(RawEntry::originalIndex)
        );

        List<Heading> headings = new ArrayList<>(rawEntries.size());
        for (RawEntry entry : rawEntries) {
            int level = Math.max(1, entry.depth() + 1);
            int location = toKindleLocation(entry.pos());
            TocEntry tocEntry = new TocEntry(entry.title(), "", null, level);
            headings.add(new Heading(tocEntry, (int) entry.pos(), location));
        }
        return headings;
    }

    /**
     * Exact Kindle location formula for uncompressed MOBI/KF8 byte offsets:
     * {@code floor(pos / 150) + 1}.
     */
    public static int toKindleLocation(long bytePosition) {
        return (int) (Math.max(0L, bytePosition) / KINDLE_BYTES_PER_LOCATION) + 1;
    }

    private record TagxTable(int controlByteCount, List<TagDef> tags) {}

    private static TagxTable parseTagx(byte[] headerRec, int tagxOffset) throws IOException {
        if (tagxOffset <= 0 || tagxOffset + 12 > headerRec.length || !MobiHeader.hasMagic(headerRec, tagxOffset, "TAGX")) {
            throw new IOException("[DazaiKindle] ❌ Invalid or missing TAGX section in NCX INDX header.");
        }
        ByteBuffer buf = ByteBuffer.wrap(headerRec).order(ByteOrder.BIG_ENDIAN);
        int tagxLength = buf.getInt(tagxOffset + 4);
        int controlByteCount = buf.getInt(tagxOffset + 8);
        if (tagxLength < 12 || tagxOffset + tagxLength > headerRec.length) {
            throw new IOException("[DazaiKindle] ❌ Corrupted TAGX section length: " + tagxLength + ".");
        }

        List<TagDef> tags = new ArrayList<>();
        for (int p = tagxOffset + 12; p + 4 <= tagxOffset + tagxLength; p += 4) {
            int tag = headerRec[p] & 0xFF;
            int numValues = headerRec[p + 1] & 0xFF;
            int bitmask = headerRec[p + 2] & 0xFF;
            boolean eof = (headerRec[p + 3] & 0xFF) == 1;
            tags.add(new TagDef(tag, numValues, bitmask, eof));
        }
        return new TagxTable(controlByteCount, tags);
    }

    private static int parseSecondaryIndxRecord(
        byte[] rec,
        TagxTable tagx,
        List<byte[]> cncxRecords,
        Charset charset,
        List<RawEntry> out,
        int startOrdinal
    ) throws IOException {
        if (rec.length < 28 || !MobiHeader.hasMagic(rec, 0, "INDX")) {
            throw new IOException("[DazaiKindle] ❌ Invalid secondary NCX INDX record.");
        }

        ByteBuffer buf = ByteBuffer.wrap(rec).order(ByteOrder.BIG_ENDIAN);
        int idxtOffset = buf.getInt(INDX_IDXT_OFFSET_FIELD);
        int entryCount = buf.getInt(INDX_COUNT_FIELD);

        if (idxtOffset < 0 || idxtOffset + 4 + entryCount * 2 > rec.length
                || !MobiHeader.hasMagic(rec, idxtOffset, "IDXT")) {
            throw new IOException("[DazaiKindle] ❌ Invalid or missing IDXT table in secondary NCX INDX record.");
        }

        int ordinal = startOrdinal;
        for (int i = 0; i < entryCount; i++) {
            int entryOffset = Short.toUnsignedInt(buf.getShort(idxtOffset + 4 + i * 2));
            if (entryOffset >= idxtOffset) {
                throw new IOException("[DazaiKindle] ❌ IDXT entry offset out of bounds: " + entryOffset + ".");
            }

            Map<Integer, List<Long>> tagValues = parseEntryTags(rec, entryOffset, tagx);
            List<Long> posValues = tagValues.get(TAG_POSITION);
            if (posValues == null || posValues.isEmpty()) {
                continue;
            }
            long pos = posValues.get(0);

            String title = "";
            List<Long> labelValues = tagValues.get(TAG_LABEL_CNCX);
            if (labelValues != null && !labelValues.isEmpty()) {
                title = readCncxString(cncxRecords, labelValues.get(0), charset);
            }

            int depth = 0;
            List<Long> depthValues = tagValues.get(TAG_DEPTH);
            if (depthValues != null && !depthValues.isEmpty()) {
                depth = depthValues.get(0).intValue();
            }

            if (!title.isBlank()) {
                out.add(new RawEntry(ordinal++, pos, title.trim(), depth));
            }
        }
        return ordinal;
    }

    private static Map<Integer, List<Long>> parseEntryTags(byte[] rec, int entryOffset, TagxTable tagx) throws IOException {
        int keyLen = rec[entryOffset] & 0xFF;
        int ctrlStart = entryOffset + 1 + keyLen;
        int[] cursor = { ctrlStart + tagx.controlByteCount() };

        if (cursor[0] > rec.length) {
            throw new IOException("[DazaiKindle] ❌ NCX entry truncated before control bytes.");
        }

        // Pass 1: evaluate control bytes and collect any trailing byte-length VWIs in tag order.
        List<PendingTag> pending = new ArrayList<>();
        int cbIndex = 0;
        for (TagDef def : tagx.tags()) {
            if (def.endOfControlByte()) {
                cbIndex++;
                continue;
            }
            if (cbIndex >= tagx.controlByteCount()) {
                break;
            }
            int ctrlByte = rec[ctrlStart + cbIndex] & 0xFF;
            int masked = ctrlByte & def.bitmask();
            if (masked == 0) {
                continue;
            }

            int shift = Integer.numberOfTrailingZeros(def.bitmask());
            int value = masked >>> shift;
            int maxValue = def.bitmask() >>> shift;

            if (value == maxValue) {
                if (Integer.bitCount(def.bitmask()) > 1) {
                    long byteLen = readForwardVwi(rec, cursor);
                    pending.add(new PendingTag(def.tag(), def.numValues(), byteLen, true));
                } else {
                    pending.add(new PendingTag(def.tag(), def.numValues(), 1, false));
                }
            } else {
                pending.add(new PendingTag(def.tag(), def.numValues(), value, false));
            }
        }

        // Pass 2: decode VWI values for each present tag.
        Map<Integer, List<Long>> parsed = new HashMap<>();
        for (PendingTag p : pending) {
            List<Long> values = new ArrayList<>();
            if (p.byteLengthDelimited()) {
                int stop = cursor[0] + (int) p.count();
                if (stop > rec.length) {
                    throw new IOException("[DazaiKindle] ❌ NCX tag payload exceeds record bounds.");
                }
                while (cursor[0] < stop) {
                    values.add(readForwardVwi(rec, cursor));
                }
            } else {
                long totalValues = p.count() * p.numValues();
                for (long v = 0; v < totalValues; v++) {
                    values.add(readForwardVwi(rec, cursor));
                }
            }
            parsed.put(p.tag(), values);
        }
        return parsed;
    }

    /**
     * Reads a length-prefixed string from the CNCX record array using multi-record addressing:
     * {@code recordIndex = offset / 0x10000}, {@code localOffset = offset % 0x10000}.
     */
    static String readCncxString(List<byte[]> cncxRecords, long cncxOffset, Charset charset) throws IOException {
        if (cncxOffset < 0) {
            throw new IOException("[DazaiKindle] ❌ Negative CNCX offset: " + cncxOffset);
        }
        int recIdx = (int) (cncxOffset / CNCX_RECORD_STRIDE);
        int localOffset = (int) (cncxOffset % CNCX_RECORD_STRIDE);

        if (recIdx >= cncxRecords.size()) {
            throw new IOException(
                "[DazaiKindle] ❌ CNCX record index out of bounds: " + recIdx + " (available: " + cncxRecords.size() + ")."
            );
        }

        byte[] buf = cncxRecords.get(recIdx);
        int[] cursor = { localOffset };
        int strLen = (int) readForwardVwi(buf, cursor);
        if (strLen < 0 || cursor[0] + strLen > buf.length) {
            throw new IOException(
                "[DazaiKindle] ❌ CNCX string exceeds record bounds (offset=" + cncxOffset + ", length=" + strLen + ")."
            );
        }
        return new String(buf, cursor[0], strLen, charset);
    }

    /**
     * Reads a forward-encoded MOBI variable-width integer (7 data bits per byte, MSB 0x80 marks the final byte).
     */
    static long readForwardVwi(byte[] data, int[] cursor) throws IOException {
        long value = 0;
        int bytesRead = 0;
        while (true) {
            if (cursor[0] >= data.length) {
                throw new IOException("[DazaiKindle] ❌ Unexpected end of record while reading variable-width integer.");
            }
            int b = data[cursor[0]++] & 0xFF;
            value = (value << 7) | (b & 0x7F);
            bytesRead++;
            if ((b & 0x80) != 0) {
                return value;
            }
            if (bytesRead > 9) {
                throw new IOException("[DazaiKindle] ❌ Variable-width integer overflow.");
            }
        }
    }
}
