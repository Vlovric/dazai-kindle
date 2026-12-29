package io.github.vlovric.dazaikindle;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import io.github.vlovric.dazaikindle.models.Clipping;

/**
 * Orders Kindle clippings in reading order while keeping each Note attached immediately
 * after its owning Highlight.
 *
 * <p>Kindle writes a Note <em>before</em> its Highlight in {@code My Clippings.txt}.
 * Sorting solely by start location ({@link Clipping#location()}) only happens to move the
 * Highlight first when {@code highlight.start < note.location}; whenever a Note starts at
 * the exact same location as its Highlight (e.g. Note 1006 + Highlight 1006-1007, or
 * Note 809 + Highlight 809-809), a stable sort leaves the Note before its Highlight, causing
 * downstream templates to either drop the Note or attach it to the previous Highlight.
 * Conversely, naively tie-breaking "Highlight before Note" breaks adjacent highlights that
 * touch at a shared boundary (e.g. Highlight 1401-1402 + Note 1402 followed by Highlight
 * 1402-1403).
 *
 * <p>This class resolves ownership explicitly by matching each Note to the Highlight whose
 * {@code [start, end]} range covers the Note's location, disambiguating boundary ties via:
 * <ol>
 *   <li>Exact {@link Clipping#addedTimestamp()} match</li>
 *   <li>Closest original file proximity ({@code |highlightIndex - noteIndex|})</li>
 *   <li>Preferring a Highlight whose {@link Clipping#endLocation()} equals the Note's location</li>
 *   <li>Earlier Highlight start location and file index</li>
 * </ol>
 */
public final class ClippingOrderer {

    /**
     * A clipping paired with the effective anchor location to use for heading assignment.
     * Attached notes inherit their owning highlight's start location so a highlight/note pair
     * is never split across a heading boundary.
     */
    public record AnchoredClipping(Clipping clipping, int anchorLocation) {}

    private record IndexedClipping(int index, Clipping clipping) {}

    private ClippingOrderer() {}

    /**
     * Returns the clippings sorted in reading order with every matched Note immediately
     * following its owning Highlight.
     */
    public static List<Clipping> order(List<Clipping> clippings) {
        return orderWithAnchors(clippings).stream()
            .map(AnchoredClipping::clipping)
            .toList();
    }

    /**
     * Returns the ordered clippings together with each entry's effective anchor location
     * for {@link Grouper}.
     */
    public static List<AnchoredClipping> orderWithAnchors(List<Clipping> clippings) {
        if (clippings == null || clippings.isEmpty()) {
            return List.of();
        }

        List<IndexedClipping> highlights = new ArrayList<>();
        for (int i = 0; i < clippings.size(); i++) {
            Clipping c = clippings.get(i);
            if (c.isHighlight()) {
                highlights.add(new IndexedClipping(i, c));
            }
        }

        Map<Integer, List<IndexedClipping>> attachedNotes = new HashMap<>();
        List<IndexedClipping> primaryEntries = new ArrayList<>();

        for (int i = 0; i < clippings.size(); i++) {
            Clipping c = clippings.get(i);
            IndexedClipping indexed = new IndexedClipping(i, c);

            if (!c.isNote() || c.location() == null) {
                primaryEntries.add(indexed);
                continue;
            }

            IndexedClipping owner = findOwningHighlight(indexed, highlights);
            if (owner != null) {
                attachedNotes.computeIfAbsent(owner.index(), k -> new ArrayList<>()).add(indexed);
            } else {
                primaryEntries.add(indexed);
            }
        }

        primaryEntries.sort(
            Comparator.comparingInt((IndexedClipping ic) -> safeLocation(ic.clipping()))
                .thenComparingInt(ic -> typeRank(ic.clipping()))
                .thenComparingInt(IndexedClipping::index)
        );

        List<AnchoredClipping> result = new ArrayList<>(clippings.size());
        for (IndexedClipping primary : primaryEntries) {
            int anchor = safeLocation(primary.clipping());
            result.add(new AnchoredClipping(primary.clipping(), anchor));

            if (primary.clipping().isHighlight()) {
                List<IndexedClipping> notes = attachedNotes.get(primary.index());
                if (notes != null) {
                    notes.sort(
                        Comparator.comparingInt((IndexedClipping ic) -> safeLocation(ic.clipping()))
                            .thenComparingInt(IndexedClipping::index)
                    );
                    for (IndexedClipping note : notes) {
                        result.add(new AnchoredClipping(note.clipping(), anchor));
                    }
                }
            }
        }
        return result;
    }

    private static IndexedClipping findOwningHighlight(IndexedClipping note, List<IndexedClipping> highlights) {
        int noteLoc = note.clipping().location();
        String noteTimestamp = note.clipping().addedTimestamp();

        IndexedClipping best = null;
        for (IndexedClipping hl : highlights) {
            if (!hl.clipping().coversLocation(noteLoc)) {
                continue;
            }
            if (best == null || isBetterMatch(hl, best, note, noteLoc, noteTimestamp)) {
                best = hl;
            }
        }
        return best;
    }

    private static boolean isBetterMatch(
        IndexedClipping candidate,
        IndexedClipping currentBest,
        IndexedClipping note,
        int noteLoc,
        String noteTimestamp
    ) {
        int cmp;

        // 1. Exact timestamp match (Kindle writes identical timestamps when creating highlight + note together)
        boolean candSameTime = noteTimestamp != null && Objects.equals(noteTimestamp, candidate.clipping().addedTimestamp());
        boolean bestSameTime = noteTimestamp != null && Objects.equals(noteTimestamp, currentBest.clipping().addedTimestamp());
        cmp = Boolean.compare(!candSameTime, !bestSameTime);
        if (cmp != 0) return cmp < 0;

        // 2. Closest original index in My Clippings.txt (handles notes added seconds after a highlight)
        int candDist = Math.abs(candidate.index() - note.index());
        int bestDist = Math.abs(currentBest.index() - note.index());
        cmp = Integer.compare(candDist, bestDist);
        if (cmp != 0) return cmp < 0;

        // 3. Prefer highlight ending at the note's location (Kindle's default placement at highlight end)
        boolean candAtEnd = Objects.equals(candidate.clipping().endLocation(), noteLoc);
        boolean bestAtEnd = Objects.equals(currentBest.clipping().endLocation(), noteLoc);
        cmp = Boolean.compare(!candAtEnd, !bestAtEnd);
        if (cmp != 0) return cmp < 0;

        // 4. Deterministic fallback: earlier start location, then earlier original index
        cmp = Integer.compare(safeLocation(candidate.clipping()), safeLocation(currentBest.clipping()));
        if (cmp != 0) return cmp < 0;

        return candidate.index() < currentBest.index();
    }

    private static int safeLocation(Clipping c) {
        Integer loc = c.location();
        return loc != null ? loc : 0;
    }

    private static int typeRank(Clipping c) {
        if (c.isHighlight()) return 0;
        if (c.isNote()) return 1;
        return 2;
    }
}
