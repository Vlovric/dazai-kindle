# DazaiKindle – Technical Documentation

## High-Level Flow
```mermaid
flowchart TD
    A[Start] --> B{BookFormat}
    B -->|.azw3 / .mobi| M1["MobiLoadingStrategy:<br>MobiBookParser (PDB/MOBI/KF8)"]
    M1 --> M2{Embedded NCX<br>present?}
    M2 -->|Yes| M3["NcxIndexParser:<br>location = floor(pos / 150) + 1"]
    M3 --> R["List of Heading<br>with Kindle locations"]
    M2 -->|No / 0xFFFFFFFF| C["Fallback: Calibre<br>ebook-convert to .epub"]

    B -->|.epub| D["EpubLoadingStrategy:<br>EpubLoader extract EPUB"]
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
    Q --> R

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

    M3 -.-> Q2
    Q -.-> Q2
    T -.-> Q2
    W -.-> Q2

    style M3 fill:#ffd,stroke:#333,stroke-width:2px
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
| `Pipeline` | Composes the format-specific leading steps from `BookLoadingStrategyFactory` with the shared downstream steps (`HeadingsOnlyStep`, `ParseClippingsStep`, `GroupClippingsStep`, `RenderOutputStep`); builds `PipelineContext` including `DebugArtifacts`. |
| `BookFormat` | Enum (`EPUB`, `AZW3`, `MOBI`) encapsulating case-insensitive extension detection and format capabilities. |
| `BookLoadingStrategy` / `BookLoadingStrategyFactory` | Strategy interface & factory selecting `EpubLoadingStrategy` (for `.epub`) or `MobiLoadingStrategy` (for `.azw3`/`.mobi`, with `EpubLoadingStrategy` as missing-NCX fallback). |
| `PdbReader` | Read-only Palm Database container reader slicing raw PDB records by index without decompressing text records. |
| `MobiHeader` | Parses PalmDOC + MOBI/KF8 headers and EXTH metadata (title tag 503, author tag 100, KF8 boundary tag 121, `ncx_idx` at offset 244, DRM `encryptionType` check). |
| `NcxIndexParser` | Parses primary/secondary NCX `INDX`/`TAGX`/`IDXT` records and multi-record `CNCX` string tables into reading-order `Heading`s with exact locations `floor(pos / 150) + 1`. |
| `MobiBookParser` / `MobiBook` | Coordinates standalone KF8, legacy MOBI6/7, and dual MOBI7+KF8 parsing; throws `DrmEncryptedException` when `encryptionType != 0`. |
| `LoadMobiStep` | Pipeline step executing `MobiBookParser`; populates context directly when NCX is present (bypassing Calibre & calibration) or delegates to `EpubLoadingStrategy` if `ncx_idx == 0xFFFFFFFF`. |
| `DebugArtifacts` | Writes JSON/text intermediate files into a timestamped `debug-runs/run-<ts>/` directory when `--debug` is used. |
| `BookPreprocessor` | Calls `ebook-convert` for `.azw3`/`.mobi` → `.epub` when used as fallback for NCX-less files. Skips conversion if sibling `.epub` already exists. |
| `EpubLoader` | Unzips EPUB, reads `META-INF/container.xml` to locate `content.opf`, parses metadata, manifest, spine ordering. Keeps extracted files for debugging if requested. |
| `TocParserResolver` | Chooses parser based on file extension (`.ncx` → `NcxTocParser`, `.xhtml`/`.html` → `XhtmlTocParser`). Resolves relative paths to absolute within EPUB. |
| `NcxTocParser` | Parses EPUB2 `toc.ncx`: walks `<navMap>` → `<navPoint>` recursively, extracts title, `src` (file + anchor), level. |
| `XhtmlTocParser` | Parses EPUB3 `nav.xhtml`: finds `<nav epub:type="toc">`, walks `<ol>` → `<li>` → `<a>`, extracts `href` (file + anchor), level. |
| `CalibrationFitter` | Parses the calibration file (supports `-`, `:`, `—`, `–` delimiters), fuzzy-matches titles to TOC entries, fits OLS linear model (byte offset → Kindle location). |
| `PrintCalibrationTemplateStep` | Pipeline step that writes a calibration template file; exposes `buildCalibrationTemplate(List<TocEntry>, Map<String, Integer>)` as the shared `.txt` formatter for both CLI and server. |
| `FitCalibrationStep` | Pipeline step that runs optional OLS calibration fit (falling back to `128.0` bytes/location, bias `0.0`); defines `RMSE_WARNING_THRESHOLD` (`5.0` locations). |
| `LocationResolver` | **Critical** – maps each TOC entry to a Kindle location using raw byte offsets across spine files. Supports linear calibration `location = floor(byteOffset / bpl + bias) + 1`. |
| `FyodorClippingsParser` | Installs ERB template to `~/.config/fyodor/template.erb` (errors if different template exists unless `--overwrite-fyodor-template`), launches `fyodor` subprocess, reads newline‑delimited JSON output, selects best file by title scoring, deserialises to `Clipping` records. |
| `Grouper` | Assigns each clipping to the last heading whose location ≤ clipping’s location (binary search). All heading groups including empty ones are returned. |
| `TemplateRenderer` | Loads user‑provided FreeMarker template, exposes `title` and `groups` (converted to `Template*` POJOs). |

## Important Technical Decisions

### 1. Byte‑Based Location Calculation (not character‑based)

**Why:** Kindle locations are derived from the byte stream of the internal book representation, not from visible text characters.  
**Implementation:** `LocationResolver.buildFileOffsets()` sums the raw UTF‑8 byte length of each spine XHTML file in reading order.  
**Anchor offset:** For headings with an `#anchor`, the resolver scans the raw HTML bytes to find the `id`/`name`/`xml:id` attribute and counts bytes up to the element start.

### 2. Direct AZW3/MOBI Binary NCX Parsing & Strategy Architecture

**Why:** Converting `.azw3`/`.mobi` to `.epub` via Calibre rewrites the internal XHTML and discards the original markup byte offsets, forcing approximate location calculation and manual calibration. Kindle's binary NCX INDX records already store exact uncompressed markup byte offsets (`pos`) for every TOC entry, where Kindle firmware computes locations directly as `floor(pos / 150) + 1`.  
**Implementation:** `Pipeline` dispatches format-specific loading through `BookLoadingStrategyFactory` (`EpubLoadingStrategy` vs `MobiLoadingStrategy`) so downstream steps remain completely format-agnostic with no conditional skipping inside steps. `MobiBookParser` handles standalone KF8, legacy MOBI6/7, and dual MOBI7+KF8 (resolving EXTH tag `121` and relative `ncx_idx`), multi-record `INDX`/`CNCX`, breadth-first-to-reading-order sorting, and immediate `DrmEncryptedException` failure if `encryptionType != 0`. If `ncx_idx == 0xFFFFFFFF`, `LoadMobiStep` cleanly falls back to `EpubLoadingStrategy` (Calibre → EPUB + optional calibration).

### 3. Optional Calibration (EPUB)

**Why:** For `.epub` files, the rule‑of‑thumb `128 bytes/location` is not universal; it varies by device, conversion pipeline, and internal Kindle metadata, so uncalibrated locations can drift by hundreds of locations. However, some books have no TOC headings (or fewer than 2 headings) and therefore cannot be calibrated.  
**Implementation:** When a calibration file is provided for an `.epub` run, a linear least‑squares fit is performed on user‑provided `(byteOffset, kindleLocation-1)` pairs and the fitted `bytesPerLocation` and `bias` are used for the entire run. When omitted, `FitCalibrationStep` logs a warning and falls back to the default uncalibrated parameters (`128.0` bytes/location, `0.0` bias). Similarly, `ParseTocStep` logs a warning instead of failing when an EPUB has an empty TOC so full runs still succeed (grouping all clippings under `(Before first heading)`), while `--headings-only` still fails when no headings are resolved.

### 4. Fyodor Integration Without Reinventing Parsing

**Why:** Fyodor already handles Kindle clipping deduplication, locale parsing, and date normalisation.  
**Implementation:** `FyodorClippingsParser` injects a custom ERB template that outputs JSON lines (one object per clipping). The Java side only deserialises and filters. The template is written to `~/.config/fyodor/template.erb` at runtime.

### 5. Debug Artifacts

**Why:** The pipeline is complex; debugging requires visibility into intermediate states.  
**Implementation:** `DebugArtifacts` writes JSON/text files into timestamped `debug-runs/run-<timestamp>/` when `--debug` is used. Files include: extracted EPUB copy or `01_mobi_metadata.json`, TOC entries, resolved headings, file offsets (EPUB), Fyodor stdout, selected book, clipping stats, grouping summary.

### 6. Grouping Heuristic

**Why:** Clippings must be placed under the correct heading.  
**Implementation:** Each clipping’s `location` (start of range) is compared against the sorted list of heading locations using binary search. The last heading with location ≤ clipping location wins. Clippings with `location=null` go to the “(Before first heading)” group.

## Data Flow (Step‑by‑Step)

**Branch A — `.azw3` / `.mobi` (`MobiLoadingStrategy`):**
1. **Read PDB & MOBI/KF8 headers** – `PdbReader` + `MobiHeader` check DRM (`encryptionType == 0`), follow EXTH tag `121` for dual-format KF8, and extract title/author/ncx index.
2. **Parse NCX INDX** – if `ncx_idx != 0xFFFFFFFF`, `NcxIndexParser` parses `TAGX`, secondary `INDX`/`IDXT`, and `CNCX` records, sorts into reading order, and computes exact locations `floor(pos / 150) + 1`. (If `ncx_idx == 0xFFFFFFFF`, delegates to Branch B via Calibre.)

**Branch B — `.epub` (`EpubLoadingStrategy`):**
1. **Preprocess book** – validates file (or converts NCX-less `.azw3`/`.mobi` via Calibre when invoked as fallback).  
2. **Extract EPUB** – unzip to temp directory (or debug dir).  
3. **Locate OPF & parse manifest/spine** – parse `META-INF/container.xml` and `content.opf`.  
4. **Parse TOC** – read `toc.ncx` or `nav.xhtml` → `List<TocEntry>` (logs a warning and continues with an empty list if none are found).  
5. **Calibration (optional)** – if a calibration file is provided, fit `location = floor(offset/bpl + bias) + 1`; otherwise default to `bytesPerLocation = 128.0`, `bias = 0.0`.  
6. **Resolve headings** – compute byte offset for each TOC entry and convert to Kindle location.

**Shared downstream steps:**
7. **Headings-only exit** – if `--headings-only`, render headings and finish.  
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
The RMSE (in locations) is reported to help users assess fit quality (warnings are raised above `FitCalibrationStep.RMSE_WARNING_THRESHOLD = 5.0`).

---

## Web UI & Server Architecture

### Module Boundaries
- **`core`**: Pure domain library (ebook parsing, TOC resolution, OLS calibration fitting, `.txt` calibration template formatting, Fyodor parsing, clipping grouping, FreeMarker rendering). Contains zero HTTP, Spring, or Web UI concepts.
- **`server` (Spring Boot)**: Owns filesystem storage (`StorageConfig`, `RunRepository`, `TemplateRepository`, `ClippingsRepository`), REST endpoints, draft lifecycle management, and delegates all parsing, validation, fitting, and formatting to `core`.
- **`web` (React + TypeScript + Tailwind)**: Thin presentation layer. Performs no calibration math, `.txt` parsing, or `.txt` formatting — all validation and file generation happen on the backend.

### Draft & Artifact Persistence
Uploaded or in-browser-applied run artifacts (`book.*`, `calibration.txt`) are staged inside UUID draft folders under `<library>/<draftId>/` managed by `RunRepository`. When `ExecuteService` finishes a Full Run or Headings Only run, `RunRepository.finalize(draft, title)` merges any non-conflicting artifacts from an existing run for that book and atomically renames the draft to `<library>/<sanitizedTitle>/`. Consequently, calibrations applied in-browser are written as `calibration.txt` into the draft and remain persisted on disk inside the finalized run directory after execution.

### In-Browser EPUB Calibration Endpoints (`FilesController` / `FilesService`)

| Endpoint | Purpose | Core Delegation |
|----------|---------|-----------------|
| `GET /api/files/book/headings?bookRef=...` | Returns `{ bookTitle, headings: [{ title, level }] }` for a draft or library book without deleting the draft. | `EpubLoader` + `TocParserResolver` (or `MobiBookParser` for `.azw3`/`.mobi`). |
| `POST /api/files/calibration/apply` | Accepts `{ bookRef, draftId?, entries }`, validates & fits calibration, writes `calibration.txt` into the active draft folder, and returns `{ name, lastModified, draftId, format, pointsUsed, rmseLocations, highRmseWarning }`. Returns `400` (`InvalidCalibrationException`) on hard fit errors (`< 2` points, non-positive locations, zero variance, non-positive slope). | `CalibrationFitter.fit(...)`, `PrintCalibrationTemplateStep.buildCalibrationTemplate(...)`, `FitCalibrationStep.RMSE_WARNING_THRESHOLD`. |
| `POST /api/files/calibration/download` | Accepts `{ bookRef, entries? }` and streams `calibration.txt` (blank template when `entries` is empty, or pre-filled) without deleting the draft. | `PrintCalibrationTemplateStep.buildCalibrationTemplate(...)`. |
| `GET /api/files/calibration/entries?calibrationRef=...` | Parses a stored draft or library `calibration.txt` and returns `{ entries }` so the editor can pre-populate existing points. | `CalibrationFitter.parseCalibrationFile(...)`. |

*(Existing `POST /api/files/calibration` and `POST /api/execute/generate` remain intact for `.txt` upload and CLI parity.)*

### Streamlined Run Forms (`web/src/`)
- **`TemplateSelector` + `templatePreferences.ts`**: Compact inline chip picker (switches to `<select>` when more than 5 templates exist) paired with an inline `+ Upload` button. Persists last-used selections per kind in `localStorage` (`dazaikindle.lastTemplate.output`, `dazaikindle.lastTemplate.heading`) and auto-selects when only one template exists.
- **`ClippingsField` + `formatRelativeTime`**: Queries `GET /api/clippings` on mount and renders `{filename} · uploaded {relative age}` (exact timestamp in tooltip) with a 1-click `Replace` action and single-file drop support.
- **`AdvancedOptions`**: Collapsible container (collapsed by default with an active-count badge when options are enabled) grouping *Title override*, *Debug Mode*, and *Overwrite Fyodor template* so primary steps and the **Extract** button fit above the fold.
- **Multi-file drag & drop (`FullRun`)**: Page-level drag/drop handler classifies dropped files by extension (`.epub`/`.azw3`/`.mobi` → book, `.txt` → clippings and optional calibration, non-`_h` `.ftl` → output template) and sequences book upload before calibration upload so both share one `draftId`.
- **`CalibrationEditor`, `CalibrationDrawer`, `CalibrationStepField`**: Pure presentation editor embedded on `/new-run/calibration` (with **Apply & Full Run** / **Apply & Headings Only** handoff) and opened inline via **"Calibrate now"** / **"Edit"** on `FullRun` and `HeadingsRun` when an `.epub` is selected. Surfaces backend fit errors inline on Apply and shows a non-blocking high-RMSE warning banner (`> 5.0` locations) in Step 2 when flagged.
- **Post-Run Landing, Re-Run & Mode Switching**:
  - `ExecuteResponse` returns `{ runId, runName }` where `runName` is `RunRepository.finalize(draft, title).getFileName().toString()` — the exact sanitized Library folder name. After `Extract` finishes, `FullRun` and `HeadingsRun` clear the active draft context and navigate straight to `/library/:name` (`BookDetail`), which displays a completion banner plus 1-click **Copy Markdown**, **Download**, **Open Folder**, and **Re-run** actions.
  - `RunDraftContext` (`RunDraftProvider` / `useRunDraft`) holds the active `{ draftId, bookRef, bookName, bookFormat, calibrationRef, calibrationName, calibrationMeta }` across `FullRun`, `HeadingsRun`, and `CalibrationRun` so switching modes via `RunModeSwitcher` (`Full Run | Headings Only | Calibrate`) preserves the selected book/draft without re-uploading, and `BookDetail`'s **Re-run** pre-fills the book (and existing `.epub` calibration) into `/new-run/full`.
- **Unified Error Presentation**:
  - `web/src/api/client.ts` throws a typed `ApiError(message, status)` (including network-unreachable status `0`) so screens cleanly distinguish expected `404` empty states (e.g. no clippings file uploaded yet) from real server/network failures.
  - `PipelineExecutionException` strips CLI `[DazaiKindle] ❌` prefixes before returning structured `{ message }` error payloads.
  - `ErrorBanner` (`role="alert"`) renders prominent, dismissible structured error banners consistently across every screen and async action (upload, list, preview, execute, copy, open, export, delete, path update).
- **Dark Mode (`web/src/index.css`, `web/index.html`, `useTheme.ts`, `Sidebar.tsx`)**:
  - Semantic CSS custom properties defined under `@theme` (light) are overridden under `:root.dark` (with `color-scheme: dark`, plus dedicated `--color-scrim` and `--color-control-thumb` tokens) so all pages and components theme automatically without hardcoded colors.
  - A tiny inline bootstrap script in `web/index.html` applies `class="dark"` on `<html>` before first paint using `localStorage` (`dazaikindle.theme`) with fallback to `prefers-color-scheme: dark` to prevent theme flash on reload.
  - `useTheme` keeps `<html>` synced, listens for OS theme changes when no manual override is saved, and exposes a toggle rendered in the `Sidebar` footer.