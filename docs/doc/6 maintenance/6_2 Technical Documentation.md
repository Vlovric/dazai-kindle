# DazaiKindle – Technical Documentation

## High-Level Flow
```mermaid
flowchart TD
    A[Start] --> B{Book format}
    B -->|.azw3 / .mobi| C["Calibre:<br>ebook-convert to .epub"]
    B -->|.epub| D["EpubLoader:<br>extract EPUB"]

    C --> D
    D --> E["Parse META-INF/container.xml<br>-> OPF path"]
    E --> F["Parse content.opf:<br>manifest, spine, metadata"]
    F --> G["TocParserResolver:<br>detect TOC type"]
    G --> H{Extension}
    H -->|.ncx| I["NcxTocParser:<br>walk navMap"]
    H -->|.xhtml/.html| J["XhtmlTocParser:<br>walk nav element"]
    I --> K["List of<br>TocEntry"]
    J --> K

    K --> L{Calibration<br>provided?}
    L -->|Yes| M["LocationResolver (uncalibrated)<br>-> byte offsets"]
    M --> N["Fit linear regression:<br>location vs byte offset"]
    N --> O["Calibrated<br>bytesPerLocation & bias"]
    L -->|No| P["Default parameters:<br>128 bytes/loc, bias = 0"]

    O --> Q["LocationResolver<br>with fitted/default parameters"]
    P --> Q
    K --> Q
    Q --> R["List of Heading<br>with resolved Kindle locations"]

    S["My Clippings.txt"] --> T["Fyodor subprocess"]
    T --> U["Read JSON lines<br>-> Clipping records"]
    U --> V["Filter by --title /<br>expected book title"]

    R --> W["Grouper:<br>binary search per clipping"]
    V --> W
    W --> X["List of<br>HeadingGroup"]

    X --> Y["TemplateRenderer:<br>FreeMarker"]
    Y --> Z["Output .md file"]

    subgraph Debug["Debug Mode"]
        D2["Debug artifacts"]
        Q2["Write JSON/text<br>to debug-runs/"]
    end

    Q -.-> Q2
    T -.-> Q2
    W -.-> Q2

    style N fill:#f9f,stroke:#333,stroke-width:2px
    style Q fill:#bbf,stroke:#333,stroke-width:2px
    style T fill:#bfb,stroke:#333,stroke-width:2px

    linkStyle default stroke:#FF6B6B,stroke-width:2px
```

## Core Classes

| Class | Responsibility |
|-------|----------------|
| `Main` | Thin entrypoint: parses CLI args via `ArgsParser`, starts `Pipeline`, exits non-zero on error. |
| `ArgsParser` | Holds args4j annotations, validates cross-argument constraints (missing flags, file existence), builds `AppArgs`. |
| `AppArgs` | Immutable record of all parsed CLI arguments passed through the pipeline. |
| `Pipeline` | Composes and runs the ordered list of `PipelineStep` instances; builds `PipelineContext` including `DebugArtifacts`. |
| `DebugArtifacts` | Writes JSON/text intermediate files into a timestamped `debug-runs/run-<ts>/` directory when `--debug` is used. |
| `BookPreprocessor` | Calls `ebook-convert` for `.azw3`/`.mobi` → `.epub`. Skips conversion if sibling `.epub` already exists. |
| `EpubLoader` | Unzips EPUB, reads `META-INF/container.xml` to locate `content.opf`, parses metadata, manifest, spine ordering. Keeps extracted files for debugging if requested. |
| `TocParserResolver` | Chooses parser based on file extension (`.ncx` → `NcxTocParser`, `.xhtml`/`.html` → `XhtmlTocParser`). Resolves relative paths to absolute within EPUB. |
| `NcxTocParser` | Parses EPUB2 `toc.ncx`: walks `<navMap>` → `<navPoint>` recursively, extracts title, `src` (file + anchor), level. |
| `XhtmlTocParser` | Parses EPUB3 `nav.xhtml`: finds `<nav epub:type="toc">`, walks `<ol>` → `<li>` → `<a>`, extracts `href` (file + anchor), level. |
| `CalibrationFitter` | Parses the calibration file (supports `-`, `:`, `—`, `–` delimiters), fuzzy-matches titles to TOC entries, fits OLS linear model (byte offset → Kindle location). |
| `LocationResolver` | **Critical** – maps each TOC entry to a Kindle location using raw byte offsets across spine files. Supports linear calibration `location = floor(byteOffset / bpl + bias) + 1`. |
| `FyodorClippingsParser` | Installs ERB template to `~/.config/fyodor/template.erb` (errors if different template exists unless `--overwrite-fyodor-template`), launches `fyodor` subprocess, reads newline‑delimited JSON output, selects best file by title scoring, deserialises to `Clipping` records. |
| `Grouper` | Assigns each clipping to the last heading whose location ≤ clipping’s location (binary search). All heading groups including empty ones are returned. |
| `TemplateRenderer` | Loads user‑provided FreeMarker template, exposes `title` and `groups` (converted to `Template*` POJOs). |

## Important Technical Decisions

### 1. Byte‑Based Location Calculation (not character‑based)

**Why:** Kindle locations are derived from the byte stream of the internal book representation, not from visible text characters.  
**Implementation:** `LocationResolver.buildFileOffsets()` sums the raw UTF‑8 byte length of each spine XHTML file in reading order.  
**Anchor offset:** For headings with an `#anchor`, the resolver scans the raw HTML bytes to find the `id`/`name`/`xml:id` attribute and counts bytes up to the element start.

### 2. Optional Calibration

**Why:** The rule‑of‑thumb `128 bytes/location` is not universal; it varies by device, conversion pipeline, and internal Kindle metadata, so uncalibrated locations can drift by hundreds of locations. However, some books have no TOC headings (or fewer than 2 headings) and therefore cannot be calibrated.  
**Implementation:** When a calibration file is provided, a linear least‑squares fit is performed on user‑provided `(byteOffset, kindleLocation-1)` pairs and the fitted `bytesPerLocation` and `bias` are used for the entire run. When omitted, `FitCalibrationStep` logs a warning and falls back to the default uncalibrated parameters (`128.0` bytes/location, `0.0` bias). Similarly, `ParseTocStep` logs a warning instead of failing when an EPUB has an empty TOC so full runs still succeed (grouping all clippings under `(Before first heading)`), while `--headings-only` still fails when no headings are resolved.

### 3. Fyodor Integration Without Reinventing Parsing

**Why:** Fyodor already handles Kindle clipping deduplication, locale parsing, and date normalisation.  
**Implementation:** `FyodorClippingsParser` injects a custom ERB template that outputs JSON lines (one object per clipping). The Java side only deserialises and filters. The template is written to `~/.config/fyodor/template.erb` at runtime.

### 4. Debug Artifacts

**Why:** The pipeline is complex; debugging requires visibility into intermediate states.  
**Implementation:** `DebugArtifacts` writes JSON/text files into timestamped `debug-runs/run-<timestamp>/` when `--debug` is used. Files include: extracted EPUB copy, TOC entries, resolved headings, file offsets, Fyodor stdout, selected book, clipping stats, grouping summary.

### 5. Grouping Heuristic

**Why:** Clippings must be placed under the correct heading.  
**Implementation:** Each clipping’s `location` (start of range) is compared against the sorted list of heading locations using binary search. The last heading with location ≤ clipping location wins. Clippings with `location=null` go to the “(Before first heading)” group.

## Data Flow (Step‑by‑Step)

1. **Preprocess book** – convert to EPUB if needed.  
2. **Extract EPUB** – unzip to temp directory (or debug dir).  
3. **Locate OPF** – parse `META-INF/container.xml` → `rootfile full-path`.  
4. **Parse manifest & spine** – build map of ID → href, spine item order.  
5. **Parse TOC** – read `toc.ncx` or `nav.xhtml` → `List<TocEntry>` (logs a warning and continues with an empty list if none are found).  
6. **Calibration (optional)** – if a calibration file is provided, compute raw byte offsets for each calibration point using an **uncalibrated** resolver, then fit `location = floor(offset/bpl + bias) + 1`. If omitted, log a warning and fall back to default `bytesPerLocation = 128.0`, `bias = 0.0`.  
7. **Resolve headings** – build file offsets, compute byte offset for each TOC entry, convert to location using fitted or default parameters.  
8. **Run Fyodor** – subprocess writes JSON lines; select best file (by expected title + filter); deserialise to `Clipping` objects.  
9. **Group** – binary search to assign clippings to headings.  
10. **Render** – FreeMarker template with `title` and `groups`.  

## Calibration Math

Given `n` points `(byteOffset_i, kindleLocation_i)`, compute `y_i = location_i - 1`.  
Fit `y = m * x + c` via ordinary least squares.  
Then:
```
bytesPerLocation = 1 / m
bias = c
```
Final location for any byte offset `x`:
```
location = floor(x / bytesPerLocation + bias) + 1
```
The RMSE (in locations) is reported to help users assess fit quality.