# DazaiKindle – Agent Insights (Gotchas & Lessons)

**Always keep these in mind when modifying the code.**

## 1. Byte offsets ≠ character offsets

- **Mistake:** Used `text.length()` (characters) from a DOM‑stripped version of XHTML. Kindle locations are based on **raw UTF‑8 bytes** including all markup, scripts, and CSS.
- **Consequence:** Headings appeared hundreds of locations too early, especially in front matter (cover, TOC page) which has heavy markup but little visible text.
- **Solution:** `LocationResolver` now sums `Files.readAllBytes().length` for each spine file in reading order. For anchors, it searches the raw HTML string for `id`/`name`/`xml:id` and counts bytes to that position.

## 2. The “128 bytes per location” rule is not a constant

- **Observed:** For `80,000 Hours`, the implied bytes/location ranged from ~122 to ~134 across the book. For `Thinking in Systems`, it was ~143. Drift can exceed 100 locations.
- **Lesson:** Calibration is strongly recommended for accurate output, but it is **optional** because some books have no TOC headings (or fewer than 2 headings) and cannot be calibrated. When `--calibrate` is omitted, `FitCalibrationStep` logs a warning and falls back to `LocationResolver.DEFAULT_BYTES_PER_LOCATION` (`128.0`) and `DEFAULT_LOCATION_BIAS` (`0.0`). The old JVM system properties remain removed.

## 3. Fyodor’s `entry.loc` can be a range (e.g. `"1847-1852"`)

- **Current handling:** `Clipping.location()` splits on `-` and takes the first number. This is the start location, which is correct for grouping (the highlight begins at that location).
- **Note:** The raw range is preserved in `rawLocation` field in case templates want the end location.

## 4. Highlight + Note pairing in templates

- **Template logic:** The example `template.ftl` assumes a note immediately follows its owning highlight in the same group and uses `skipNext` to pair them.
- **Kindle quirk (Issue 33):** Kindle writes a Note *before* its Highlight in `My Clippings.txt`. Sorting only by `Clipping.location()` (range start) fails whenever a Note starts at the exact same location as its Highlight (e.g. Note `1006` + Highlight `1006-1007`, or Note `809` + Highlight `809-809`), leaving the Note before its Highlight so templates drop it or misattribute it to the preceding Highlight.
- **Solution:** `ClippingOrderer` explicitly matches each Note to the Highlight whose `[location(), endLocation()]` covers it (disambiguating shared boundaries via exact `addedTimestamp()`, file proximity, and `endLocation == noteLoc`), emits each Note immediately after its owning Highlight, and anchors attached Notes to their Highlight's start location in `Grouper` so a pair is never split across a heading boundary. Both `FyodorClippingsParser` and `Grouper` apply `ClippingOrderer`.

## 5. Empty groups are not dropped

## 6. Calibration title matching is fuzzy

- **Algorithm:** Normalise (lowercase, replace non‑alphanumeric with spaces, collapse spaces). Try exact match, then prefix, then contains.
- **Risk:** Over‑matching – e.g. “Introduction” might match “Introduction to …” unintentionally. Solution: print matched titles in the log; user can refine calibration file.

## 7. Fyodor output file selection

- **Heuristic:** Score each JSON file by: exact expected title (1000 pts), contains expected (500), contains `--title` filter (200). Tie‑breaker: larger file (more clippings). This works because Fyodor writes one file per book in the clippings file. Ensure `fyodor.toml` uses a unique filename pattern (e.g. include author).

## 8. Debug mode keeps extracted EPUB and intermediate JSON

- **Important:** When `--debug` is used, the unzipped EPUB is **not deleted** (it is saved in the run directory). This allows manual inspection but can consume disk space. The run directory also includes a copy of the original EPUB if conversion happened.

## 9. Calibration must be applied per run – not persisted

- **Reason:** Different devices, different conversion pipelines, even different firmware versions change the mapping. Persisting calibration would be misleading. The `--calibrate` file is re‑fitted every run.

## 11. Calibration is optional in both `--headings-only` and normal runs

- **History:** Calibration used to be mandatory for both `--headings-only` and normal runs (`ArgsParser.validate()` previously threw when `--calibrate` was null, and `FitCalibrationStep` assumed a non-null file).
- **Current behavior (Issue 30):** `--calibrate` / `calibrationRef` is optional for both modes. When omitted, `FitCalibrationStep` populates `ctx.bytesPerLocation = 128.0` and `ctx.locationBias = 0.0` and logs a warning so `ResolveHeadingsStep` and `HeadingsOnlyStep` continue seamlessly. Similarly, `ParseTocStep` logs a warning and continues with an empty list on books with no TOC headings so full runs still succeed (clippings fall into `(Before first heading)`), while `HeadingsOnlyStep` still throws if `resolvedHeadings` is empty.

## 12. `Grouper` Javadoc says empty groups are excluded — they are not

- **Pitfall:** The `Grouper.group()` Javadoc states *"Empty groups (headings with no clippings) are excluded from the output."* The actual code returns **all** groups unconditionally, including empty ones. Templates and downstream code must handle groups with an empty `clippings` list.
- **Why it matters:** A future agent may see the Javadoc and "fix" the code to filter empty groups, silently breaking templates that expect every TOC heading to appear in the output.

## 10. Anchor detection in raw HTML is naive

- **Method:** Regex `\b(?:id|name|xml:id)\s*=\s*(["']?)anchor\1`. This works for well‑formed EPUBs but may fail if the attribute is split across lines or uses unusual quoting. No fallback to DOM parsing (because we need byte offsets). Future improvements could use a streaming parser to locate the exact byte position of the element start.

## 13. Direct AZW3/MOBI NCX parsing (Issue 31)

- **Exact location formula:** Unlike EPUB byte offsets (which drift and benefit from calibration), MOBI/KF8 NCX INDX entries store the exact uncompressed markup byte offset (`tag 1 = pos`), where Kindle locations are `floor(pos / 150) + 1` with 0 error on sideloaded DRM-free `.azw3`/`.mobi` files.
- **Breadth-first INDX order:** Real KindleGen/Calibre NCX INDX records store all `depth=0` entries before `depth=1` entries. `NcxIndexParser` sorts entries by `(pos, depth, originalIndex)` so both display order and `Grouper`'s ascending-location binary search hold.
- **Dual-format MOBI7+KF8:** EXTH tag `121` identifies the KF8 boundary record (either the `"BOUNDARY"` marker or the KF8 header record right after it), and KF8's `ncx_idx` is relative to the KF8 header record.
- **Missing NCX fallback:** When `ncx_idx == 0xFFFFFFFF`, `LoadMobiStep` delegates cleanly to `EpubLoadingStrategy` (Calibre → EPUB) since legacy MOBI files without an NCX index can still have inline HTML TOCs/headings recoverable by Calibre. DRM-encrypted files (`encryptionType != 0`) fail immediately with `DrmEncryptedException`.

## 14. Strict module boundaries for Web UI calibration (Issue 32)

- **No business logic or math in the frontend:** Do not duplicate OLS fitting, RMSE calculation, `.txt` formatting, or `.txt` parsing in TypeScript. `web` is strictly a presentation layer; all calibration logic lives in `core` (`CalibrationFitter`, `PrintCalibrationTemplateStep.buildCalibrationTemplate`, `FitCalibrationStep.RMSE_WARNING_THRESHOLD`) and is exposed through thin `server` endpoints.
- **Keep `core` CLI/server-agnostic:** Never add HTTP, draft-folder, or Web UI concepts to `core`. Only expose pure domain helpers (like `buildCalibrationTemplate(tocEntries, locations)` and `RMSE_WARNING_THRESHOLD`) that are equally valid for CLI and server.
- **Validate-on-Apply surfaces RMSE warnings:** `FitCalibrationStep` logs high RMSE (`> 5.0`) to stdout rather than throwing. Running `CalibrationFitter.fit(...)` once inside `POST /api/files/calibration/apply` catches hard fit errors (`400`) before the user clicks **Extract** and returns `rmseLocations` + `highRmseWarning` to the UI without needing per-keystroke preview requests or frontend math.

## 15. Draft preservation & multi-file drag-and-drop gotchas (Web UI)

- **Read/download calibration endpoints must not delete drafts:** Legacy `POST /api/execute/generate` deletes a fresh book's scratch draft folder in its `finally` block. The interactive endpoints (`GET /api/files/book/headings` and `POST /api/files/calibration/download`) intentionally leave the active draft untouched so the user can apply calibration and run **Extract** against the same draft.
- **Finalized runs retain in-browser `calibration.txt` on disk:** `POST /api/files/calibration/apply` writes `calibration.txt` into `<library>/<draftId>/calibration.txt`, so `RunRepository.finalize()` moves it into `<library>/<book-title>/calibration.txt` identically to an uploaded file.
- **Multi-file drag-and-drop ordering & highlight cleanup:** On `FullRun`, child dropzones (`Dropzone`, `ClippingsField`, `TemplateSelector`, `CalibrationStepField`) only call `e.stopPropagation()` on single-file drops so multi-file drops bubble to `<main>`. `<main>` uses `onDropCapture` to always reset drag-depth/highlight state even when a child handles a single-file drop, and uploads any dropped book before a dropped calibration `.txt` so both share the same `draftId`.
- **Return exact finalized folder name from `ExecuteResponse`:** `ExecuteService` returns `finalized.getFileName().toString()` as `runName` so the frontend navigates directly to `/library/:name` without re-implementing `RunRepository.sanitizeTitle()` in TypeScript.
- **Distinguish `404` empty states from server errors:** `ClippingsField` and `ClippingsFile` check `e instanceof ApiError && e.status === 404` before treating a failed `GET /api/clippings` call as "no clippings uploaded yet"; any other status (500, network failure) surfaces a prominent `ErrorBanner`.