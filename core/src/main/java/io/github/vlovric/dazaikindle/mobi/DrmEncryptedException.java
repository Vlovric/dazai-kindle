package io.github.vlovric.dazaikindle.mobi;

import java.io.IOException;

/**
 * Thrown when a MOBI or AZW3 file is DRM-encrypted ({@code encryptionType != 0})
 * and therefore cannot be parsed directly.
 */
public class DrmEncryptedException extends IOException {

    private final int encryptionType;

    public DrmEncryptedException(int encryptionType) {
        super(
            "[DazaiKindle] ❌ Book is DRM-encrypted (encryptionType=" + encryptionType
                + ") and cannot be parsed directly. Only DRM-free .azw3/.mobi files are supported."
        );
        this.encryptionType = encryptionType;
    }

    public int encryptionType() {
        return encryptionType;
    }
}
