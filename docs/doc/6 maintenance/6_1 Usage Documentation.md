# DazaiKindle – Usage Guide

DazaiKindle extracts highlights, notes, and bookmarks from a Kindle clippings file, matches them to the correct sections of an eBook, and renders a report using a custom FreeMarker template.

---

## Prerequisites

- **Java 21+** on PATH
- [**Calibre**](https://calibre-ebook.com/download) (`ebook-convert`) on PATH — optional; only needed as a fallback if a legacy `.azw3`/`.mobi` book has no embedded NCX index
- [**Fyodor**](https://github.com/rc2dev/fyodor) Ruby gem (`fyodor`) on PATH — required for parsing Kindle clippings
- A configured `~/.config/fyodor/fyodor.toml` with an `[output]` section

```toml
[output]
filename = "%{author} - %{title}.json"
```

---

## Three Operating Modes

The tool has three modes. Which mode is active depends on the flags you provide.

| Mode | Required flags | When to use |
|------|---------------|-------------|
| **Generate calibration template** | `--book`, `--print-calibration-template` | Optional first run on a new book to produce the calibration file you fill in |
| **Headings only** | `--book`, `--headings-only` | Inspect all TOC headings with their computed Kindle locations |
| **Normal run** | `--book`, `--clippings`, `--template` | Full extraction: clippings grouped under headings and rendered to a file |

`--calibrate` is **not required** for DRM-free `.azw3`/`.mobi` books with an embedded NCX index — exact Kindle locations are read directly from the binary headers without Calibre or calibration (if `--calibrate` is passed anyway, it is ignored).

For `.epub` books, `--calibrate` is **optional** for modes 2 and 3. Providing a calibration file is recommended for accurate chapter locations; when omitted, the tool falls back to default uncalibrated parameters (`128` bytes/location, bias `0`) and prints a warning. Books with no TOC headings can still complete a normal run without calibration (all clippings are placed under `(Before first heading)`).

---

## Typical First-Time Workflow

**For `.azw3` / `.mobi` (DRM-free, with embedded NCX):**
```
1. Run normal mode directly (no calibration or Calibre needed)  →  produce the final output file
```

**For `.epub`:**
```
1. (Optional) Run --print-calibration-template  →  get calib.txt with all TOC headings
2. (Optional) Open calib.txt, fill in Kindle locations for 2+ headings you can verify
3. (Optional) Run --headings-only               →  verify all heading locations look correct
4. Run normal mode                              →  produce the final output file
```

---

## Mode 1 — Generate Calibration Template

Parses the book TOC and writes a pre-filled template with blank location fields. You fill in at least 2 known Kindle locations and save the file as your calibration file.

### Minimal
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --print-calibration-template calib.txt
```
Writes `calib.txt` with all TOC headings, then exits.

### With debug artifacts
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --print-calibration-template calib.txt \
  --debug
```
Also writes `./debug-runs/run-<timestamp>/01_epub_metadata.json`, `02_toc_entries.json`, and `03_calibration_template_preview.txt`.

### With AZW3/MOBI input
```bash
java -jar kindle-parser.jar \
  --book "80000 Hours - Benjamin Todd.azw3" \
  --print-calibration-template calib.txt
```
Outputs the headings from the embedded NCX index (without invoking Calibre) and prints a note that calibration is not required for `.azw3`/`.mobi` files. If the file has no embedded NCX index, falls back to Calibre `ebook-convert` → `.epub`.

---

## Mode 2 — Headings Only

Resolves all TOC headings with their computed Kindle locations (using `--calibrate` if provided, or default uncalibrated parameters otherwise) and writes them to a file. Does **not** require a clippings file or output template.

### Minimal (uncalibrated, default template, derived output path)
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --headings-only
```
Output file: `<BookTitle>_headings.md` (sanitised title, written to current directory). Uses the bundled default template: `## Title  *(Location: N)*`. Pass `--calibrate calib.txt` for calibrated locations.

### With explicit output path
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --headings-only \
  --output headings.md
```

### With custom headings template
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --headings-only \
  --headings-template my-headings.ftl
```
Renders headings using your FreeMarker template. Exposed variables: `title` (String), `headings` (List of `TemplateHeading`). See [Headings Template](#headings-template-freemarker).

### With custom headings template and explicit output
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --headings-only \
  --headings-template my-headings.ftl \
  --output headings.txt
```

### With debug artifacts
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --headings-only \
  --debug
```
Saves `01_epub_metadata.json`, `02_toc_entries.json`, `03_resolved_headings.json` to `./debug-runs/run-<timestamp>/`.

### Full headings-only (all options)
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --headings-only \
  --headings-template my-headings.ftl \
  --output headings.txt \
  --debug
```

---

## Mode 3 — Normal Run

Parses clippings via Fyodor, matches them to TOC headings (using the calibration fit if `--calibrate` is provided, or default uncalibrated parameters otherwise), groups them, and renders the result through your FreeMarker template. If the EPUB has no TOC headings, a warning is logged and all clippings are grouped under `(Before first heading)`.

### Minimal (uncalibrated, derived output path)
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --clippings "My Clippings.txt" \
  --template template.ftl
```
Output file: `<BookTitle>.md` (sanitised title, written to current directory). Pass `--calibrate calib.txt` for calibrated heading locations.

### With explicit output path
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --output "80000 Hours.md"
```

### With title filter (multiple books in clippings file)
`My Clippings.txt` often contains highlights from many books. Use `--title` to select the one you want if the default title matching mechanism fails. The match is case-insensitive substring.

```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --title "80,000 Hours"
```
Without `--title`, Fyodor is invoked with the EPUB's embedded title as the filter. In other words, the title is derived from the provided EPUB itself.

### With title filter and explicit output
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --title "80,000 Hours" \
  --output notes.md
```

### With debug artifacts
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --debug
```
Writes all intermediate artifacts to `./debug-runs/run-<timestamp>/`. See [Debug Artifacts](#debug-artifacts).

### With Fyodor template overwrite
The tool installs its required ERB template to `~/.config/fyodor/template.erb` on every run. If that file already has different content, the tool exits with an error unless you pass this flag.

```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --overwrite-fyodor-template
```

### Full normal run (all options)
```bash
java -jar kindle-parser.jar \
  --book book.epub \
  --calibrate calib.txt \
  --clippings "My Clippings.txt" \
  --template template.ftl \
  --title "80,000 Hours" \
  --output notes.md \
  --debug \
  --overwrite-fyodor-template
```

---

## Flag Reference

| Flag | Required | Mode(s) | Description |
|------|----------|---------|-------------|
| `--book <path>` | **Always** | All | Path to `.epub`, `.azw3`, or `.mobi`. DRM-free `.azw3`/`.mobi` files with an embedded NCX index are parsed directly for exact Kindle locations without Calibre; files missing NCX fall back to Calibre `ebook-convert`. |
| `--calibrate <path>` | No | 2, 3 | Optional path to a filled-in calibration file for `.epub` books (ignored for `.azw3`/`.mobi` files with embedded NCX). When provided for `.epub`, must exist and contain at least 2 valid heading–location pairs; when omitted, defaults to 128 bytes/location with bias 0. |
| `--clippings <path>` | **Yes** (mode 3 only) | 3 | Path to `My Clippings.txt` (or any Kindle clippings file). Passed to Fyodor for parsing. |
| `--template <path>` | **Yes** (mode 3 only) | 3 | Path to a FreeMarker `.ftl` template for the clippings output. |
| `--print-calibration-template <path>` | — | 1 | **Activates mode 1.** Path where the calibration template is written. Skips `--calibrate`, `--clippings`, and `--template`. |
| `--headings-only` | — | 2 | **Activates mode 2.** Skips `--clippings` and `--template`. |
| `--output <path>` | No | 2, 3 | Output file path. Default for mode 2: `<BookTitle>_headings.md`. Default for mode 3: `<BookTitle>.md`. Characters illegal in filenames (`\ / : * ? " < > \|`) are replaced with `_`. |
| `--title <string>` | No | 3 | Case-insensitive substring filter passed to Fyodor for book selection. If omitted, the EPUB's embedded title is used. |
| `--headings-template <path>` | No | 2 | FreeMarker template for headings-only output. If omitted, the bundled default is used (`## Title  *(Location: N)*`). |
| `--debug` | No | 1, 2, 3 | Write intermediate artifacts to `./debug-runs/run-<timestamp>/`. |
| `--overwrite-fyodor-template` | No | 3 | Overwrite `~/.config/fyodor/template.erb` if it already differs from the required template. Without this flag the tool exits with an error on mismatch. |

---

## Calibration File Format

Plain text, UTF-8. Each mapping line: `Heading title - 123` or `Heading title: 123`.  
Blank lines and lines starting with `#` are ignored. Lines without a location value (e.g. `Chapter 1 -`) are ignored and can be left blank.

Delimiters supported: ` - `, ` – ` (en-dash), ` — ` (em-dash), `: `.

Title matching is normalised (lowercase, non-alphanumeric → spaces) and tries exact → prefix → contains.

```
# DazaiKindle calibration template
# Fill in at least 2 locations, keep the rest blank.
# Format: Title - 123

About the authors - 24

Introduction -

  How to use this guide -

Chapter 1 What makes for a dream job? - 356
Chapter 2 Can one person make a difference? - 631
```

---

## Output Template (FreeMarker)

Used by mode 3 (`--template`).

| Variable | Type | Description |
|----------|------|-------------|
| `title` | `String` | Book title (matched from Fyodor output, or falls back to `--title` filter or EPUB title) |
| `groups` | `List<TemplateGroup>` | All heading groups in reading order. Groups with no clippings are included. |

**`TemplateGroup`**

| Field | Type | Description |
|-------|------|-------------|
| `heading` | `TemplateHeading` | The TOC heading this group belongs to |
| `clippings` | `List<TemplateClipping>` | All clippings under this heading, ordered by location |

**`TemplateHeading`**

| Field | Type | Description |
|-------|------|-------------|
| `title` | `String` | Heading text from TOC |
| `level` | `int` | Hierarchy depth (1 = top level) |
| `location` | `int` | Computed Kindle location |
| `charOffset` | `int` | Byte offset within the EPUB spine file |
| `file` | `String` | EPUB spine file containing this heading |
| `anchor` | `String` | HTML anchor ID (may be null) |

**`TemplateClipping`**

| Field | Type | Description |
|-------|------|-------------|
| `content` | `String` | The highlighted or noted text |
| `type` | `String` | `"highlight"`, `"note"`, `"bookmark"`, or `"clip"` |
| `location` | `int` | Parsed Kindle location (0 if missing) |
| `rawLocation` | `String` | Raw location string from Fyodor (e.g. `"356-358"`) |
| `page` | `String` | Page number if present (may be null) |
| `date` | `String` | Date string from the clipping |
| `bookTitle` | `String` | Book title as stored in the clipping |
| `author` | `String` | Author as stored in the clipping |

### Minimal example template

```ftl
# ${title}
<#list groups as g><#if g.clippings?has_content>
## ${g.heading.title} (loc ${g.heading.location})
<#list g.clippings as c>
- ${c.content}
</#list>
</#if></#list>
```

---

## Headings Template (FreeMarker)

Used by mode 2 (`--headings-only --headings-template`). If `--headings-template` is omitted, the bundled default renders:

```markdown
## Heading Title  *(Location: 123)*
### Sub-heading   *(Location: 456)*
```

| Variable | Type | Description |
|----------|------|-------------|
| `title` | `String` | Book title from the EPUB metadata |
| `headings` | `List<TemplateHeading>` | All resolved headings in reading order |

`TemplateHeading` fields are the same as in the output template above.

### Minimal example headings template

```ftl
${title}
<#list headings as h>${"  "?repeat(h.level - 1)}${h.title} - ${h.location}
</#list>
```

---

## Debug Artifacts

When `--debug` is set, a timestamped directory `./debug-runs/run-<timestamp>/` is created containing:

| File | Written by | Contents |
|------|-----------|----------|
| `01_epub_metadata.json` | LoadEpubStep *(EPUB / fallback)* | Title, author, and basic EPUB info |
| `01_mobi_metadata.json` | LoadMobiStep *(direct AZW3/MOBI)* | Title, author, format version, dual-format flag |
| `02_toc_entries.json` | ParseTocStep | All raw TOC entries (title, file, anchor, level) |
| `03_calibration_template_preview.txt` | PrintCalibrationTemplateStep *(mode 1 only)* | Preview of the calibration template |
| `03_resolved_headings.json` | ResolveHeadingsStep | TOC entries with computed locations and byte offsets |
| `04_fyodor_stdout.txt` | ParseClippingsStep | Raw stdout from the Fyodor subprocess |
| `04_selected_book.json` | ParseClippingsStep | The matched clippings JSON file content |
| `05_clippings_stats.json` | ParseClippingsStep | Count, type breakdown, and location range of parsed clippings |
| `06_grouping_summary.json` | GroupClippingsStep | How many clippings fell under each heading |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `FYODOR_BIN` | `fyodor` | Path to the `fyodor` executable. Set this if `fyodor` is not on your system PATH or you want to use a specific version. |

---

## Web UI Usage

DazaiKindle also provides a Web UI (Spring Boot server + React SPA) covering all three run modes (**Full Run**, **Headings Only**, **Calibrate**) alongside the **Library**, **Templates**, and **Paths** screens.

### Streamlined Run Forms

- **1–2 action standard run:** With an existing clippings file and saved template, running a `.azw3`/`.mobi` Full Run takes at most 2 actions (drop/select the book → click **Extract**) with no scrolling required.
- **Smart template defaults:** Output and headings templates are selected inline via clickable chips (or a dropdown when more than 5 templates are saved) with an inline **`+ Upload`** button (and drag-and-drop support for `.ftl` files). The last-used template is remembered automatically per run type, and a single saved template is auto-selected.
- **Inline clippings freshness:** The Clippings step displays the stored filename and relative upload age (e.g. `clippings.txt · uploaded 2 days ago`, with the exact timestamp on hover) alongside a 1-click **Replace** button.
- **Multi-file drag & drop (Full Run):** Drop a book (`.epub`, `.azw3`, `.mobi`) and `My Clippings.txt` together anywhere on the Full Run screen to automatically assign and upload each file by extension. Dropping an output `.ftl` template or a second `.txt` calibration file in the same batch is also assigned automatically.
- **Collapsible Advanced options:** *Title override*, *Debug Mode*, and *Overwrite Fyodor template* are grouped inside a collapsible **Advanced options** panel (collapsed by default; shows an active count badge such as `2 active` when collapsed with options enabled).

### In-Browser EPUB Calibration

For `.azw3`/`.mobi` books with an embedded NCX index, Step 2 automatically skips calibration because exact Kindle locations are read directly from the book.

For `.epub` books, you can calibrate entirely in the browser without downloading, editing externally, and re-uploading a `.txt` file:

1. **Inline from Full Run or Headings Only:** After selecting an `.epub`, click **Calibrate now** in Step 2 to open the slide-over calibration drawer.
2. **Or standalone on `/new-run/calibration`:** Select an `.epub` to open the same editor directly on the page, then click **Apply & Full Run** or **Apply & Headings Only** to carry both the book and applied calibration straight into the run screen.
3. **Enter locations:** Use the search box or **Chapters only** filter to find headings, then type Kindle location numbers for **at least 2 headings** (ideally near the start and end of the book).
4. **Apply & validation:** Clicking **Apply** validates and fits the calibration on the backend and writes `calibration.txt` directly into the active draft run:
   - **Hard fit errors** (e.g. fewer than 2 matched points or reversed/non-increasing locations) are displayed immediately inside the editor so you can correct them before closing.
   - **High RMSE (`> 5.0` locations)** still saves the calibration (matching CLI behavior) and displays a warning banner in Step 2 so you can click **Edit** to review or add more points before running **Extract**.
5. **Persisted on disk:** Once **Extract** finishes, the generated `calibration.txt` is stored permanently on disk inside the completed run's library folder alongside the book and rendered markdown output.
6. **`.txt` import/export (CLI parity & backup):** Both the editor toolbar and Step 2 retain **Upload `.txt`**, **Download `.txt`** (downloads either a blank template or your currently entered locations), and **Library** selection as secondary options.

### Post-Run Results, Re-Runs & Mode Switching

- **Direct landing on results:** Completing a **Full Run** or **Headings Only** run navigates directly to that book's detail page (`/library/:name`) with a completion confirmation banner and quick-action buttons: **Copy Markdown**, **Download**, and **Open Folder**.
- **1-click Re-run:** Click **Re-run** on any book detail page in the Library to open `/new-run/full` pre-filled with that book, its existing calibration (if `.epub`), the current server clippings file, and your default/last-used template.
- **Shared mode switcher:** Switch freely between **Full Run | Headings Only | Calibrate** using the mode switcher at the top of any run screen — your selected book, active draft, and applied calibration stay intact without re-uploading.

### Error Reporting

All screens and async actions (file uploads, library/template listing, template previews, pipeline runs, opening folders, exporting, deleting, and updating filesystem paths) display prominent, dismissible error banners detailing the exact server or pipeline failure cause (such as DRM-encrypted books, invalid template naming/syntax, missing files, or Fyodor mismatches).

### Dark Mode

Use the **Dark mode / Light mode** toggle in the sidebar footer to switch themes across all pages. By default the Web UI follows your operating system's `prefers-color-scheme` setting; toggling manually persists your choice across reloads in `localStorage`.
