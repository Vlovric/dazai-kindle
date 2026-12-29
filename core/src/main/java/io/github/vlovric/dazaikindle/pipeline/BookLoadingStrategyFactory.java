package io.github.vlovric.dazaikindle.pipeline;

import io.github.vlovric.dazaikindle.BookFormat;

/**
 * Selects the {@link BookLoadingStrategy} corresponding to an input {@link BookFormat}.
 */
public final class BookLoadingStrategyFactory {

    private BookLoadingStrategyFactory() {}

    public static BookLoadingStrategy forFormat(BookFormat format) {
        return switch (format) {
            case EPUB -> new EpubLoadingStrategy();
            case AZW3, MOBI -> new MobiLoadingStrategy(new EpubLoadingStrategy());
        };
    }
}
