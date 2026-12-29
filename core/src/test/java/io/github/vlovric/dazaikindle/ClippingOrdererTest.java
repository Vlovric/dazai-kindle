package io.github.vlovric.dazaikindle;

import io.github.vlovric.dazaikindle.models.Clipping;
import io.github.vlovric.dazaikindle.models.Heading;
import io.github.vlovric.dazaikindle.models.HeadingGroup;
import io.github.vlovric.dazaikindle.models.TocEntry;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ClippingOrdererTest {

    @TempDir
    Path tempDir;

    /**
     * Issue 33 (Abroad in Japan, loc 1006): Note precedes Highlight in My Clippings.txt and both
     * start at 1006 (Note=1006, Highlight=1006-1007). Highlight must come before its Note.
     */
    @Test
    void order_noteAtSameStartLocationAsHighlight_placesHighlightBeforeNote() {
        Clipping note = note("1006", "Your Note on page 66 | Location 1006 | Added on Saturday, June 13, 2026 3:08:54 PM",
            "JET lik koji je lone wolf");
        Clipping highlight = highlight("1006-1007", "Your Highlight on page 66 | Location 1006-1007 | Added on Saturday, June 13, 2026 3:08:54 PM",
            "His roguish demeanour masked a man who was good at his job");

        List<Clipping> ordered = ClippingOrderer.order(List.of(note, highlight));

        assertEquals(List.of(highlight, note), ordered);
    }

    /**
     * Issue 33 (Deep Work, loc 809): Highlight 803-805 followed by Note 809 and Highlight 809-809.
     * Note 809 belongs to Highlight 809-809 and must follow it, NOT Highlight 803-805.
     */
    @Test
    void order_noteAtSameExactLocationAsSecondHighlight_attachesToSecondHighlightNotFirst() {
        Clipping hl1 = highlight("803-805", "Your Highlight on page 53 | Location 803-805 | Added on Thursday, July 23, 2026 12:44:46 AM",
            "We no longer see Internet tools as products");
        Clipping note2 = note("809", "Your Note on page 53 | Location 809 | Added on Thursday, July 23, 2026 9:50:59 AM",
            "Zato se gura social media presence");
        Clipping hl2 = highlight("809-809", "Your Highlight on page 53 | Location 809-809 | Added on Thursday, July 23, 2026 9:50:59 AM",
            "The alternative, to not embrace all things Internet");

        List<Clipping> ordered = ClippingOrderer.order(List.of(hl1, note2, hl2));

        assertEquals(List.of(hl1, hl2, note2), ordered);
    }

    /** Standard Kindle case: Note at end of Highlight (1094 vs 1093-1094) follows its Highlight. */
    @Test
    void order_noteAtEndOfHighlight_placesHighlightBeforeNote() {
        Clipping note = note("1094", "Your Note on page 72 | Location 1094 | Added on Saturday, June 13, 2026 3:18:45 PM",
            "Prvi sake experience");
        Clipping highlight = highlight("1093-1094", "Your Highlight on page 72 | Location 1093-1094 | Added on Saturday, June 13, 2026 3:18:45 PM",
            "Game over. I think it's time we left, mate.");

        List<Clipping> ordered = ClippingOrderer.order(List.of(note, highlight));

        assertEquals(List.of(highlight, note), ordered);
    }

    /**
     * Adjacent highlights touching at a shared boundary (Deep Work, loc 1711-1714 & 1714-1716):
     * Note 1714 shares exact timestamp with Highlight 1711-1714 and must NOT jump to Highlight 1714-1716.
     */
    @Test
    void order_adjacentHighlightsTouchingAtBoundary_disambiguatesByTimestamp() {
        Clipping note1 = note("1714", "Your Note on page 112 | Location 1714 | Added on Saturday, August 22, 2026 6:14:17 PM",
            "UTT theory");
        Clipping hl1 = highlight("1711-1714", "Your Highlight on page 112 | Location 1711-1714 | Added on Saturday, August 22, 2026 6:14:17 PM",
            "At a high level, this theory proposes...");
        Clipping note2 = note("1716", "Your Note on page 112 | Location 1716 | Added on Saturday, August 22, 2026 6:15:37 PM",
            "Zato je bolje imati i downtime");
        Clipping hl2 = highlight("1714-1716", "Your Highlight on page 112 | Location 1714-1716 | Added on Saturday, August 22, 2026 6:15:37 PM",
            "UTT hypothesizes...");

        List<Clipping> ordered = ClippingOrderer.order(List.of(note1, hl1, note2, hl2));

        assertEquals(List.of(hl1, note1, hl2, note2), ordered);
    }

    /**
     * Adjacent highlights touching at a shared boundary where Note 1 was added seconds AFTER Highlight 1
     * (Deep Work, loc 1401-1402 & 1402-1403): proximity + endLocation keep Note 1402 attached to Highlight 1401-1402.
     */
    @Test
    void order_adjacentHighlightsTouchingAtBoundary_disambiguatesByProximityAndEndLocation() {
        Clipping hl1 = highlight("1401-1402", "Your Highlight on page 92 | Location 1401-1402 | Added on Saturday, August 22, 2026 1:02:03 AM",
            "But there are some general questions...");
        Clipping note1 = note("1402", "Your Note on page 92 | Location 1402 | Added on Saturday, August 22, 2026 1:02:09 AM",
            "Popis");
        Clipping note2 = note("1403", "Your Note on page 92 | Location 1403 | Added on Saturday, August 22, 2026 1:03:56 AM",
            "Specificna lokacija");
        Clipping hl2 = highlight("1402-1403", "Your Highlight on page 92 | Location 1402-1403 | Added on Saturday, August 22, 2026 1:03:56 AM",
            "Where you'll work and for how long");

        List<Clipping> ordered = ClippingOrderer.order(List.of(hl1, note1, note2, hl2));

        assertEquals(List.of(hl1, note1, hl2, note2), ordered);
    }

    /** Standalone note with no covering highlight stays at its own location. */
    @Test
    void order_standaloneNoteWithoutCoveringHighlight_preservedAtOwnLocation() {
        Clipping hl = highlight("100-105", "Added on Day 1", "Highlight text");
        Clipping standalone = note("450", "Added on Day 1", "Standalone thought");

        List<Clipping> ordered = ClippingOrderer.order(List.of(standalone, hl));

        assertEquals(List.of(hl, standalone), ordered);
    }

    /** Value-equal (e.g. redacted) highlights do not collide when attaching notes. */
    @Test
    void order_valueEqualHighlights_preservesAllEntries() {
        Clipping hl1 = highlight("100-102", "Added on T1", "[redacted]");
        Clipping hl2 = highlight("100-102", "Added on T1", "[redacted]");
        Clipping note = note("101", "Added on T1", "[redacted]");

        List<Clipping> ordered = ClippingOrderer.order(List.of(note, hl1, hl2));

        assertEquals(3, ordered.size());
        assertTrue(ordered.get(0).isHighlight());
        assertTrue(ordered.get(1).isNote());
        assertTrue(ordered.get(2).isHighlight());
    }

    /** End-to-end template rendering verifies skipNext pairing works for both Issue 33 bugs. */
    @Test
    void render_obsidianTemplateWithSkipNext_pairsBothIssue33CasesCorrectly() throws Exception {
        Path ftl = tempDir.resolve("obsidian.ftl");
        Files.writeString(ftl, """
            <#list groups as g><#if g.clippings?size gt 0>
            <#assign skipNext = false>
            <#list 0..(g.clippings?size - 1) as i>
            <#if skipNext><#assign skipNext = false><#else>
            <#assign entry = g.clippings[i]>
            <#assign hasNext = (i + 1 < g.clippings?size)>
            <#if entry.type?lower_case == "highlight">
            Q: ${entry.content}
            <#if hasNext && g.clippings[i + 1].type?lower_case == "note">
            N: ${g.clippings[i + 1].content}
            <#assign skipNext = true>
            <#else>
            N: <none>
            </#if>
            </#if>
            </#if>
            </#list>
            </#if></#list>
            """, StandardCharsets.UTF_8);

        List<Clipping> clippings = List.of(
            highlight("803-805", "Your Highlight | Location 803-805 | Added on T1", "HL1"),
            note("809", "Your Note | Location 809 | Added on T2", "NOTE2"),
            highlight("809-809", "Your Highlight | Location 809-809 | Added on T2", "HL2"),
            note("1006", "Your Note | Location 1006 | Added on T3", "NOTE3"),
            highlight("1006-1007", "Your Highlight | Location 1006-1007 | Added on T3", "HL3")
        );

        List<Heading> headings = List.of(new Heading(new TocEntry("Ch 1", "", null, 1), 0, 800));
        List<HeadingGroup> groups = new Grouper().group(clippings, headings);

        StringWriter out = new StringWriter();
        new TemplateRenderer(ftl).render(groups, "Test", out);
        String rendered = out.toString();

        assertTrue(rendered.contains("Q: HL1\nN: <none>"), "HL1 should have no note; got:\n" + rendered);
        assertTrue(rendered.contains("Q: HL2\nN: NOTE2"), "HL2 should own NOTE2; got:\n" + rendered);
        assertTrue(rendered.contains("Q: HL3\nN: NOTE3"), "HL3 should own NOTE3; got:\n" + rendered);
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private static Clipping highlight(String loc, String date, String text) {
        return new Clipping("Book", "Author", "highlight", loc, 1, date, text);
    }

    private static Clipping note(String loc, String date, String text) {
        return new Clipping("Book", "Author", "note", loc, 1, date, text);
    }
}
