package io.github.vlovric.dazaikindle.unit.pipeline.steps;

import io.github.vlovric.dazaikindle.EpubLoader;
import io.github.vlovric.dazaikindle.toc.TocParserResolver;
import io.github.vlovric.dazaikindle.pipeline.PipelineContext;
import io.github.vlovric.dazaikindle.pipeline.StepResult;
import io.github.vlovric.dazaikindle.pipeline.steps.ParseTocStep;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ParseTocStepTest {

    @Mock
    EpubLoader mockLoader;

    /** FR02_02-EC_01: empty TOC → logs warning, sets empty tocEntries, returns CONTINUE. */
    @Test
    void execute_emptyToc_warnsAndContinuesWithEmptyList() throws Exception {
        try (var mocked = mockConstruction(TocParserResolver.class, (mock, ctx) ->
                when(mock.parse()).thenReturn(List.of()))) {

            PipelineContext ctx = buildCtx();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            PrintStream original = System.out;
            System.setOut(new PrintStream(out));
            StepResult result;
            try {
                result = new ParseTocStep().execute(ctx);
            } finally {
                System.setOut(original);
            }

            assertEquals(StepResult.CONTINUE, result);
            assertNotNull(ctx.tocEntries);
            assertTrue(ctx.tocEntries.isEmpty());
            String output = out.toString(StandardCharsets.UTF_8);
            assertTrue(output.contains("No TOC entries found"),
                "Expected empty-TOC warning in stdout, got: " + output);
        }
    }

    /** FR02_02-HP_01: non-empty TOC → populated in context, returns CONTINUE. */
    @Test
    void execute_validToc_populatesContextAndContinues() throws Exception {
        var entry = new io.github.vlovric.dazaikindle.models.TocEntry("Chapter One", "ch1.xhtml", null, 1);

        try (var mocked = mockConstruction(TocParserResolver.class, (mock, ctx) ->
                when(mock.parse()).thenReturn(List.of(entry)))) {

            PipelineContext ctx = buildCtx();
            StepResult result = new ParseTocStep().execute(ctx);

            assertEquals(StepResult.CONTINUE, result);
            assertNotNull(ctx.tocEntries);
            assertEquals(1, ctx.tocEntries.size());
            assertEquals("Chapter One", ctx.tocEntries.get(0).title());
        }
    }

    private PipelineContext buildCtx() {
        PipelineContext ctx = new PipelineContext(null);
        ctx.epubLoader = mockLoader;
        return ctx;
    }
}
