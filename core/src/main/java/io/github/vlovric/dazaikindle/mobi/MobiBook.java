package io.github.vlovric.dazaikindle.mobi;

import java.util.List;

import io.github.vlovric.dazaikindle.models.Heading;
import io.github.vlovric.dazaikindle.models.TocEntry;

/**
 * Immutable result of directly parsing a binary MOBI or KF8 (.azw3/.mobi) file.
 * When {@link #hasNcx()} is false, {@link #tocEntries()} and {@link #headings()} are empty
 * and callers may fall back to Calibre → EPUB conversion if desired.
 */
public record MobiBook(
    String title,
    String author,
    int formatVersion,
    boolean dualFormat,
    boolean hasNcx,
    List<TocEntry> tocEntries,
    List<Heading> headings
) {}
