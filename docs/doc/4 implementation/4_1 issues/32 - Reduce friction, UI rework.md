# Reduce Friction & UI Rework

## Problem
Running a book export through the Web UI currently requires too many clicks, modals, and manual file transfers (typically 8–12 clicks, 2–3 modals, and multiple disk round-trips for EPUB calibration or output retrieval). Every run treats all inputs as equally cold and equally frequent, creating enough friction that using the UI feels tedious.

## Goals
- Reduce a typical run to **1–2 actions** while preserving the modular, per-need architecture (Full Run, Headings Only, Calibration, Library, Templates, Paths).
- Eliminate unnecessary file transfers and disk round-trips.
- Surface clear, actionable errors across all steps.
- Add dark mode support.

---

## Proposed Changes

### 1. Smart Defaults & Streamlined Run Forms
- [x] **Remember default / last-used templates**
  - [x] Auto-select the last-used output template and headings template (or auto-select when only one exists).
  - [x] Replace the `ModeToggle → LibraryPickerModal → Confirm` flow for templates with a compact inline selector (dropdown or chips) + `+ Upload` button.
- [x] **Inline clippings freshness:** Show the currently stored clippings filename and relative upload age directly in the Clippings step (e.g. `My Clippings.txt · uploaded 2 days ago · [Replace]`) instead of a generic status message.
- [x] **Collapse rare/advanced options:** Group *Title override*, *Debug Mode*, and *Overwrite Fyodor template* inside a single collapsible **"Advanced options"** section so the primary flow and **Extract** button fit above the fold.
- [x] **Multi-file drag & drop:** Dropping a book and `My Clippings.txt` together onto the Full Run screen automatically assigns each file by extension.

### 2. In-Browser EPUB Calibration (No Disk Round-Trip)
Keep calibration modular and optional, while removing the `Generate → save .txt → edit externally → save → switch screens → re-upload` loop:
- [ ] **TOC headings endpoint:** Expose an endpoint returning parsed TOC headings as JSON for a book.
- [ ] **In-browser calibration editor**
  - [ ] Provide an in-browser calibration editor where the user types 2+ Kindle location numbers directly next to headings (with live RMSE feedback).
  - [ ] Support using the editor on `/new-run/calibration`.
  - [ ] Support using the editor inline via a **"Calibrate now"** drawer in Full Run / Headings Only when an `.epub` is selected.
- [ ] **Apply directly to draft run:** Clicking **Apply** writes the calibration directly into the active draft run without downloading/re-uploading a `.txt` file.
- [ ] **Secondary `.txt` import/export:** Retain **Download `.txt` / Upload `.txt`** as secondary options for CLI parity and backup.

### 3. Faster Post-Run & Re-Run Loops
- [ ] **Land directly on the result:** After `Extract` completes, navigate straight to `/library/:name` (or show a completion summary with **Copy Markdown**, **Open Folder**, and **Download**) instead of redirecting to the full `/library` grid.
- [ ] **1-click "Re-run" from Book Detail:** Add a **Re-run** action on `/library/:name` that opens `/new-run/full` pre-filled with that book, its existing calibration (if `.epub`), and the default template.
- [ ] **Shared mode switcher across run screens:** Allow switching between `Full Run | Headings Only | Calibrate` at the top of the run page while preserving the currently selected book/draft so users never have to re-upload the same book when switching modes.

### 4. Error Presentation Across All Steps
- [ ] **Prominent structured error UI:** Present server, upload, and pipeline errors prominently in every step and screen (structured error banner / toast with clear failure cause, e.g. DRM-encrypted book, Fyodor mismatch, invalid template, missing file) instead of easy-to-miss small inline text below submit buttons.
- [ ] **Consistent async error handling:** Ensure every async action (upload, list, preview, execute, open, export, delete) consistently reports errors cleanly to the user.

### 5. Dark Mode
- [ ] **Dark theme palette:** Define a dark theme palette using the existing semantic CSS design tokens (`surface`, `on-surface`, `primary`, `secondary`, `outline-variant`, etc.).
- [ ] **Theme toggle & persistence:** Add a theme toggle in the sidebar footer (defaulting to system `prefers-color-scheme`, persisted in `localStorage`).

---

## Acceptance Criteria
- [x] A standard `.azw3`/`.mobi` full run with an existing clippings file and saved template takes at most **2 actions** (select/drop book → click Extract) with no scrolling required.
- [ ] Calibrating an `.epub` can be completed entirely in-browser without saving or re-uploading a `.txt` file, while `.txt` import/export still works.
- [ ] Completing a run lands directly on the run's output/detail view; re-running an existing book from Library pre-fills its book and calibration.
- [ ] Optional Kindle clippings pull path and auto-export output directory are configurable in `Paths`.
- [ ] All upload, listing, and pipeline errors are clearly displayed on every screen.
- [ ] Dark mode toggles cleanly across all pages and persists across reloads.
- [ ] Relevant documentation and tests are updated:
  - [ ] API spec
  - [ ] Usage/technical docs
  - [ ] README
  - [ ] Tests
