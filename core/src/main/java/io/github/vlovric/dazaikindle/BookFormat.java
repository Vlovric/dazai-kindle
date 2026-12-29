package io.github.vlovric.dazaikindle;

import java.nio.file.Path;
import java.util.Locale;

/**
 * Supported input eBook formats and their format-level capabilities.
 */
public enum BookFormat {
    EPUB(".epub"),
    AZW3(".azw3"),
    MOBI(".mobi");

    private final String extension;

    BookFormat(String extension) {
        this.extension = extension;
    }

    public String extension() {
        return extension;
    }

    /**
     * @return true if this format is a binary Kindle format (AZW3/KF8 or MOBI) that supports
     *         direct NCX parsing for exact Kindle locations without Calibre or calibration
     */
    public boolean isKindleBinary() {
        return this == AZW3 || this == MOBI;
    }

    /**
     * Detects the book format from the file extension (case-insensitive).
     *
     * @throws IllegalArgumentException if the file has no extension or an unsupported extension
     */
    public static BookFormat fromPath(Path file) {
        if (file == null || file.getFileName() == null) {
            throw new IllegalArgumentException(
                "[DazaiKindle] ❌ Unsupported file format: ''. Supported formats: .epub, .azw3, .mobi"
            );
        }
        String name = file.getFileName().toString().toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        String ext = dot == -1 ? "" : name.substring(dot);

        for (BookFormat format : values()) {
            if (format.extension.equals(ext)) {
                return format;
            }
        }
        throw new IllegalArgumentException(
            "[DazaiKindle] ❌ Unsupported file format: '" + ext + "'. Supported formats: .epub, .azw3, .mobi"
        );
    }
}
