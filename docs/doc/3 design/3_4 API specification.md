- Use Swagger with the following annotations:
	- @Tag(name, description) - for controllers
	- @Operation(summary, description) - for endpoints
	- @ApiResponse(responseCode, description) - for endpoints

- `descriptions should be high level, the code is the documentation`
# API constraints
- Authorization rules: **all endpoints public**
- Error format: `{ message: string }` - every error response below carries this body, even where a scenario's **Data** column says `—`
- - -
# stats
## GET /stats

| **Purpose:**          | Fetching all statistics for dashboard             |
| --------------------- | ------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                          |
| **Request payload:**  | —                                                 |
| **Response payload:** | highlight number<br>entry number<br>last run time |

### Success response

| **Code:** | 200                                                                             |
| --------- | ------------------------------------------------------------------------------- |
| **Data:** | `{ highlightCount: number, entryCount: number, lastRunTime: timestamp \| null}` |

- - -
# paths
## GET /paths

| **Purpose:**          | Fetching all configured filesystem paths   |
| --------------------- | ------------------------------------------ |
| **Authentication:**   | `PUBLIC`                                   |
| **Request payload:**  | —                                          |
| **Response payload:** | list of folders, for each:<br>- name<br>- path |

### Success response

| **Code:** | 200                      |
| --------- | ------------------------ |
| **Data:** | `[{ name, path }]`       |

- - -
## PUT /paths/{name}

| **Purpose:**          | Updating the filesystem path for a given folder |
| --------------------- | ----------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                        |
| **Request payload:**  | `{ path: string }`                              |
| **Response payload:** | Updated path configuration                      |

### Success response

| **Code:** | 200                |
| --------- | ------------------ |
| **Data:** | `{ name, path }`   |

### Error response

| **Scenario:** | Path name not found |
| ------------- | ------------------- |
| **Code:**     | 404                 |
| **Data:**     | —                   |

- - -
# templates

> **Implementation note (24 - Template library):** `DELETE /templates` and
> `GET /templates/export` take `names` as **repeated** query params
> (`?names=foo&names=bar`), not a single comma-joined value - same fix as
> `DELETE /runs` / `GET /runs/export` (see the "runs" section note below), since
> a template's name is a user-chosen filename that can itself contain a comma.

## GET /templates

| **Purpose:**          | Fetching a paginated, filtered and sorted list of templates           |
| --------------------- | --------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                              |
| **Request payload:**  | `?type=output\|heading&sort=name\|lastModified&order=asc\|desc&page=` |
| **Response payload:** | paginated list of templates                                           |

### Success response

| **Code:** | 200                                                                              |
| --------- | -------------------------------------------------------------------------------- |
| **Data:** | `{ templates: [{ name, type, lastModified }], totalPages, currentPage }`         |

### Error response

| **Scenario:** | Invalid type or sort value |
| ------------- | -------------------------- |
| **Code:**     | 400                        |
| **Data:**     | —                          |

- - -
## POST /templates

| **Purpose:**          | Uploading a new template file to the filesystem |
| --------------------- | ----------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                        |
| **Request payload:**  | `multipart/form-data` — template file           |
| **Response payload:** | Created template metadata                       |

> Per FR09_01-EC_02: a template with the same filename is silently overwritten,
> not rejected — matches `POST /files/template` / `POST /files/headingsTemplate`.

### Success response

| **Code:** | 201                            |
| --------- | ------------------------------ |
| **Data:** | `{ name, type, lastModified }` |

### Error response

| **Scenario:** | Invalid file type                      |
| ------------- | -------------------------------------- |
| **Code:**     | 400                                    |
| **Data:**     | —                                      |

- - -
## DELETE /templates

| **Purpose:**          | Deleting one or more templates from the filesystem |
| --------------------- | -------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                           |
| **Request payload:**  | `?names=foo&names=bar`                             |
| **Response payload:** | —                                                  |

### Success response

| **Code:** | 204 |
| --------- | --- |
| **Data:** | —   |

### Error response

| **Scenario:** | One or more template names not found |
| ------------- | ------------------------------------ |
| **Code:**     | 404                                  |
| **Data:**     | —                                    |

- - -
## GET /templates/export

| **Purpose:**          | Downloading one or more templates; returns .zip if multiple |
| --------------------- | ----------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                    |
| **Request payload:**  | `?names=foo&names=bar`                                      |
| **Response payload:** | File or .zip download                                       |

### Success response

| **Code:** | 200                                               |
| --------- | ------------------------------------------------- |
| **Data:** | File download (`Content-Disposition: attachment`) |

### Error response

| **Scenario:** | One or more template names not found |
| ------------- | ------------------------------------ |
| **Code:**     | 404                                  |
| **Data:**     | —                                    |

- - -
## GET /templates/{name}

| **Purpose:**          | Fetching the raw content of a single template |
| --------------------- | --------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                      |
| **Request payload:**  | —                                             |
| **Response payload:** | Template name and content                     |

### Success response

| **Code:** | 200                 |
| --------- | ------------------- |
| **Data:** | `{ name, content }` |

### Error response

| **Scenario:** | Template not found |
| ------------- | ------------------ |
| **Code:**     | 404                |
| **Data:**     | —                  |

- - -
## POST /templates/preview

> **Implementation note (24 - Template library, second screen):** the request
> doesn't say whether `content` is an output or a heading template, so the
> example context exposes **both** view-models every render - `title`/`groups`
> (what an output template references) and `title`/`headings` (what a heading
> template references) - built from one fixed hardcoded example entry. A
> template only ever reads the variables it cares about, so the unused ones
> are harmless. Rendered with a `freemarker.cache.StringTemplateLoader`
> (in-memory), reusing the same `TemplateGroup`/`TemplateClipping`/
> `TemplateHeading` view-model classes core's `TemplateRenderer` already
> builds from parsed clippings - this is the only place a template is rendered
> from a content string rather than a file on disk.

| **Purpose:**          | Rendering template content using example entries |
| --------------------- | ------------------------------------------------ |
| **Authentication:**   | `PUBLIC`                                         |
| **Request payload:**  | `{ content: string }`                            |
| **Response payload:** | Rendered output or error                         |

### Success response

| **Code:** | 200                    |
| --------- | ---------------------- |
| **Data:** | `{ rendered: string }` |

### Error response

| **Scenario:** | Template content could not be rendered |
| ------------- | -------------------------------------- |
| **Code:**     | 422                                    |
| **Data:**     | Error message                          |

- - -
# runs

> **Implementation note (23 - Book library):** `DELETE /runs` and `GET /runs/export`
> take `names` as **repeated** query params (`?names=Dazai&names=Kafka`), not a single
> comma-joined value. A run's name is a book title, which can itself contain a comma
> (e.g. "80,000 Hours") - comma-joining would make that indistinguishable from the
> delimiter. `?names=book,calibration`-style params elsewhere (artifact base names on
> `/runs/{name}/*`) are unaffected, since those values are a fixed, comma-free set.

## GET /runs

| **Purpose:**          | Fetching a paginated, sorted and searchable list of past runs                        |
| --------------------- | ------------------------------------------------------------------------------------ |
| **Authentication:**   | `PUBLIC`                                                                             |
| **Request payload:**  | `?search=&sort=name\|author\|highlights\|lastModified&order=asc\|desc&page=`         |
| **Response payload:** | Paginated list of runs                                                               |

### Success response

| **Code:** | 200                                                                                   |
| --------- | ------------------------------------------------------------------------------------- |
| **Data:** | `{ runs: [{ name, author, highlightCount, lastModified }], totalPages, currentPage }` |

### Error response

| **Scenario:** | Invalid sort value |
| ------------- | ------------------ |
| **Code:**     | 400                |
| **Data:**     | —                  |

- - -
## DELETE /runs

| **Purpose:**          | Deleting one or more runs and all their artifacts from the filesystem |
| --------------------- | --------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                              |
| **Request payload:**  | `?names=Dazai&names=Kafka`                                            |
| **Response payload:** | —                                                                     |

### Success response

| **Code:** | 204 |
| --------- | --- |
| **Data:** | —   |

### Error response

| **Scenario:** | One or more run names not found |
| ------------- | ------------------------------- |
| **Code:**     | 404                             |
| **Data:**     | —                               |

- - -
## GET /runs/export

| **Purpose:**          | Downloading one or more runs as a .zip            |
| --------------------- | ------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                          |
| **Request payload:**  | `?names=Dazai&names=Kafka`                        |
| **Response payload:** | .zip file download                                |

### Success response

| **Code:** | 200                                               |
| --------- | ------------------------------------------------- |
| **Data:** | .zip download (`Content-Disposition: attachment`) |

### Error response

| **Scenario:** | One or more run names not found |
| ------------- | ------------------------------- |
| **Code:**     | 404                             |
| **Data:**     | —                               |

- - -
## GET /runs/{name}

> **Implementation note (23 - Book library):** `artifacts` only contains the keys
> a run actually has - e.g. a full run with nothing merged in from a prior
> headings run has no `headingsOutput` entry at all, rather than a null one.
> `book`/`calibration` are matched by their fixed on-disk base name; `output`/
> `headingsOutput` aren't (their filename is derived from the book's title), so
> those are matched by extension convention (`*_headings.md` vs any other
> `*.md`) instead. `debugRun`'s `format` is the literal string `"folder"` (it's
> the run's `debug/` directory, not a single typed file).

| **Purpose:**          | Fetching metadata and artifact list for a single run |
| --------------------- | ---------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                             |
| **Request payload:**  | —                                                    |
| **Response payload:** | Run detail with all artifacts                        |

### Success response

| **Code:** | 200 |
| --------- | --- |
| **Data:** | `{ name, author, highlightCount, lastModified, artifacts: { book, calibration, output, headingsOutput, debugRun } }` each artifact: `{ name, format, location }` |

### Error response

| **Scenario:** | Run not found |
| ------------- | ------------- |
| **Code:**     | 404           |
| **Data:**     | —             |

- - -
## DELETE /runs/{name}/artifacts

| **Purpose:**          | Deleting one or more artifacts from a run |
| --------------------- | ----------------------------------------- |
| **Authentication:**   | `PUBLIC`                                  |
| **Request payload:**  | `?names=book,calibration`                 |
| **Response payload:** | —                                         |

### Success response

| **Code:** | 204 |
| --------- | --- |
| **Data:** | —   |

### Error response

| **Scenario:** | Run not found |
| ------------- | ------------- |
| **Code:**     | 404           |
| **Data:**     | —             |

| **Scenario:** | One or more artifact names not found |
| ------------- | ------------------------------------ |
| **Code:**     | 404                                  |
| **Data:**     | —                                    |

- - -
## GET /runs/{name}/export

| **Purpose:**          | Downloading one or more artifacts from a run; single file or .zip |
| --------------------- | ----------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                          |
| **Request payload:**  | `?artifacts=book,calibration`                                     |
| **Response payload:** | File or .zip download                                             |

### Success response

| **Code:** | 200                                               |
| --------- | ------------------------------------------------- |
| **Data:** | File download (`Content-Disposition: attachment`) |

### Error response

| **Scenario:** | Run not found |
| ------------- | ------------- |
| **Code:**     | 404           |
| **Data:**     | —             |

| **Scenario:** | One or more artifact names not found |
| ------------- | ------------------------------------ |
| **Code:**     | 404                                  |
| **Data:**     | —                                    |

- - -
## POST /runs/{name}/artifacts/{artifact}/open

> **Implementation note (23 - Book library):** not in the original design - added
> because "open in filesystem" (per the Book detail wireframe/screen flow) can only
> be carried out by the server, since the browser has no access to the local
> filesystem. The server (same machine as the browser, for this tool) shells out via
> `java.awt.Desktop` to open the artifact's **containing folder** in the OS's native
> file browser - not the artifact itself in its default application. For `debugRun`
> (already a directory, `debug/`) that folder is opened directly rather than its
> parent (the run folder). Requires `java.awt.headless=false` at JVM startup -
> Spring Boot's own default (`true`) is set before `application.properties` is even
> read, so it has to be forced via `System.setProperty(...)` at the top of `main()`
> instead of `spring.main.headless` in properties.

| **Purpose:**          | Opening a run artifact's containing folder in the OS filesystem |
| --------------------- | ----------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                          |
| **Request payload:**  | —                                                                 |
| **Response payload:** | —                                                                 |

### Success response

| **Code:** | 204 |
| --------- | --- |
| **Data:** | —   |

### Error response

| **Scenario:** | Run or artifact not found |
| ------------- | -------------------------- |
| **Code:**     | 404                        |
| **Data:**     | —                          |

| **Scenario:** | No desktop environment available, or the OS refused to open it |
| ------------- | ---------------------------------------------------------------- |
| **Code:**     | 500                                                               |
| **Data:**     | Error message                                                     |

- - -
# clippings
## GET /clippings

| **Purpose:**          | Fetching metadata of the current clippings file |
| --------------------- | ----------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                        |
| **Request payload:**  | —                                               |
| **Response payload:** | Clippings file metadata                         |

### Success response

| **Code:** | 200                          |
| --------- | ---------------------------- |
| **Data:** | `{ name, uploadedAt, path }` |

### Error response

| **Scenario:** | No clippings file uploaded yet |
| ------------- | ------------------------------ |
| **Code:**     | 404                            |
| **Data:**     | —                              |

- - -
## POST /clippings/open

> **Implementation note (22 - Clippings library):** not in the original design -
> added for the same reason as `POST /runs/{name}/artifacts/{artifact}/open` (see
> that endpoint's note): the browser can't reach the local filesystem, so the
> server opens the clippings file's **containing folder** in the OS's native file
> browser via `java.awt.Desktop`, rather than the file itself.

| **Purpose:**          | Opening the clippings file's containing folder in the OS filesystem |
| --------------------- | --------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                              |
| **Request payload:**  | —                                                                     |
| **Response payload:** | —                                                                     |

### Success response

| **Code:** | 204 |
| --------- | --- |
| **Data:** | —   |

### Error response

| **Scenario:** | No clippings file uploaded yet |
| ------------- | ------------------------------- |
| **Code:**     | 404                              |
| **Data:**     | —                                |

| **Scenario:** | No desktop environment available, or the OS refused to open it |
| ------------- | ---------------------------------------------------------------- |
| **Code:**     | 500                                                               |
| **Data:**     | Error message                                                     |

- - -
# files

> **Implementation note (25 - Full run):** book/calibration uploads are no longer a
> flat file pool. The first upload of a new-run session creates a **draft run
> folder**, named by an opaque, server-minted `draftId`, under the library path.
> Every upload response for these two types now includes that `draftId`; the client
> must pass it back (`draftId` multipart field) on later uploads in the same session
> so they land in the same folder. If a run is never executed, the draft folder is
> deleted by a scheduled cleanup sweep once it's past a TTL (currently 24h) — there
> is no separate "delete an orphaned upload" affordance, since nothing is ever
> orphaned outside a run folder. `POST /files/clippings` is unaffected by any of
> this — see its note below.
>
> `POST /files/template` and `POST /files/headingsTemplate` are **not** part of this
> draft-run scheme: templates live flatly in the Templates storage path (see FR09),
> named by their own filename, independent of any run's lifecycle. They take no
> `draftId` and their response's `draftId` is always `null` - the ref a client passes
> back for `templateRef` is simply the template's filename.

## POST /files/book

| **Purpose:**          | Uploading a book file into a draft run, for use once that run executes |
| --------------------- | ------------------------------------------------------------------------ |
| **Authentication:**   | `PUBLIC`                                                                |
| **Request payload:**  | `multipart/form-data` — book file, plus optional `draftId` field to target an existing draft (omit to start a new one) |
| **Response payload:** | Uploaded file reference, including the draft's id                       |

### Success response

| **Code:** | 201                                         |
| --------- | ------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId, format }`   |

### Error response

| **Scenario:** | Invalid file type |
| ------------- | ----------------- |
| **Code:**     | 400               |
| **Data:**     | —                 |

- - -
## POST /files/clippings

| **Purpose:**          | Uploading a clippings file, replacing the single current clippings file |
| --------------------- | ------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                  |
| **Request payload:**  | `multipart/form-data` — clippings file                                    |
| **Response payload:** | Uploaded file reference                                                   |

> Clippings are not run-scoped: there is one fixed clippings file on disk, and this
> endpoint always overwrites it. It takes no `draftId` and its response's `draftId`
> is always `null`.

### Success response

| **Code:** | 201                                            |
| --------- | ---------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId: null, format }` |

### Error response

| **Scenario:** | Invalid file type |
| ------------- | ----------------- |
| **Code:**     | 400               |
| **Data:**     | —                 |

- - -
## POST /files/calibration

| **Purpose:**          | Uploading a calibration file into a draft run, for use once that run executes |
| --------------------- | --------------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                          |
| **Request payload:**  | `multipart/form-data` — calibration file, plus optional `draftId` field           |
| **Response payload:** | Uploaded file reference, including the draft's id                                 |

### Success response

| **Code:** | 201                                         |
| --------- | ------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId, format }`   |

### Error response

| **Scenario:** | Invalid file type |
| ------------- | ----------------- |
| **Code:**     | 400               |
| **Data:**     | —                 |

- - -
## POST /files/template

| **Purpose:**          | Uploading an output template file to the Templates storage path |
| --------------------- | ----------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                          |
| **Request payload:**  | `multipart/form-data` — template file                             |
| **Response payload:** | Uploaded file reference                                           |

> Not run-scoped - always saved directly under the Templates storage path by its
> own filename, silently overwriting a same-named template. Takes no `draftId`;
> its response's `draftId` is always `null`. Since `GET /files` tells output and
> heading templates apart purely by whether the filename (before its extension)
> ends in `_h` (see FR09), this endpoint rejects filenames that end in `_h` - use
> `POST /files/headingsTemplate` for those instead.

### Success response

| **Code:** | 201                                            |
| --------- | ---------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId: null, format }` |

### Error response

| **Scenario:** | Invalid file type, or filename ends in `_h` |
| ------------- | -------------------------------------------- |
| **Code:**     | 400                                           |
| **Data:**     | —                                             |

- - -
## POST /files/headingsTemplate

| **Purpose:**          | Uploading a headings template file to the Templates storage path |
| --------------------- | -------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                              |
| **Request payload:**  | `multipart/form-data` — headings template file                       |
| **Response payload:** | Uploaded file reference                                              |

> Not run-scoped - always saved directly under the Templates storage path by its
> own filename, silently overwriting a same-named template. Takes no `draftId`;
> its response's `draftId` is always `null`. Since `GET /files` tells output and
> heading templates apart purely by whether the filename (before its extension)
> ends in `_h` (see FR09), this endpoint rejects filenames that don't end in `_h` -
> use `POST /files/template` for those instead.

### Success response

| **Code:** | 201                                            |
| --------- | ---------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId: null, format }` |

### Error response

| **Scenario:** | Invalid file type, or filename doesn't end in `_h` |
| ------------- | ----------------------------------------------------- |
| **Code:**     | 400                                                     |
| **Data:**     | —                                                       |

- - -
## GET /files

| **Purpose:**          | Fetching a paginated, searchable list of files of the given type, for reuse in a new run |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                                                          |
| **Request payload:**  | `?type=book\|calibration\|template\|headingTemplate&search=&page=`                                                |
| **Response payload:** | Paginated list of matching files                                                                                  |

> For `type=book\|calibration`, "Choose from Library" reuses an artifact from an
> existing **completed** run (draft/in-progress runs are excluded), not a separate
> flat upload pool — the library is a collection of runs, one per book (see FR07 /
> issue 23). Each entry's `name` is that run's (book's) title, and `lastModified`
> reflects that specific artifact file, not the whole run folder.
>
> For `type=template\|headingTemplate`, entries are files listed directly from the
> Templates storage path (not runs) — `name` is the template's own filename, and
> `headingTemplate` vs `template` is decided by whether the filename (before its
> extension) ends in `_h`, per FR09. `draftId` in every entry is always `null`.

### Success response

| **Code:** | 200                                                                                   |
| --------- | ------------------------------------------------------------------------------------- |
| **Data:** | `{ files: [{ name, lastModified, draftId: null, format }], totalPages, currentPage }` |

### Error response

| **Scenario:** | Invalid or missing type |
| ------------- | ----------------------- |
| **Code:**     | 400                     |
| **Data:**     | —                       |

- - -
## GET /files/book/headings

> **Implementation note (32 - Reduce friction, UI rework):** parses the book's
> Table of Contents via `core` (`EpubLoader` + `TocParserResolver`, or
> `MobiBookParser` for `.azw3`/`.mobi`) to power the in-browser EPUB calibration
> editor. Unlike `POST /execute/generate`, this is a pure read and **never**
> deletes the book's active draft folder.

| **Purpose:**          | Parsing and returning TOC headings for a book |
| --------------------- | --------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                      |
| **Request payload:**  | `?bookRef=` (draftId or completed run title)  |
| **Response payload:** | Book title and list of TOC headings           |

### Success response

| **Code:** | 200                                                            |
| --------- | -------------------------------------------------------------- |
| **Data:** | `{ bookTitle: string \| null, headings: [{ title, level }] }`  |

### Error response

| **Scenario:** | Missing or blank `bookRef` |
| ------------- | -------------------------- |
| **Code:**     | 400                        |
| **Data:**     | —                          |

| **Scenario:** | Book reference not found |
| ------------- | ------------------------ |
| **Code:**     | 404                      |
| **Data:**     | —                        |

- - -
## POST /files/calibration/apply

> **Implementation note (32 - Reduce friction, UI rework):** validates and fits
> user-entered Kindle locations on the backend via `core`'s `CalibrationFitter`
> (for EPUBs), formats `calibration.txt` via `PrintCalibrationTemplateStep`, and
> writes `calibration.txt` directly into the active draft folder (`draftId`, or
> a newly created draft when `bookRef` refers to an existing Library book). Once
> `/execute/full` or `/execute/headings` runs, `RunRepository.finalize()` moves
> `calibration.txt` into the finalized run folder on disk.

| **Purpose:**          | Validating and saving an in-browser calibration into the active draft run |
| --------------------- | ------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                  |
| **Request payload:**  | `{ bookRef, draftId?, entries: { [headingTitle]: number } }`              |
| **Response payload:** | Stored calibration file reference plus fit summary                        |

### Success response

| **Code:** | 201                                                                                         |
| --------- | ------------------------------------------------------------------------------------------- |
| **Data:** | `{ name, lastModified, draftId, format, pointsUsed, rmseLocations, highRmseWarning }`       |

### Error response

| **Scenario:** | Missing `bookRef`, fewer than 2 valid entries, non-positive location, or fit error (zero variance, non-positive slope) |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Code:**     | 400                                                                                                                    |
| **Data:**     | Error message                                                                                                          |

| **Scenario:** | Book or draft reference not found |
| ------------- | --------------------------------- |
| **Code:**     | 404                               |
| **Data:**     | —                                 |

- - -
## POST /files/calibration/download

> **Implementation note (32 - Reduce friction, UI rework):** formats a
> `calibration.txt` file via `PrintCalibrationTemplateStep` (blank template when
> `entries` is empty/omitted, or pre-filled with entered locations) and streams
> it as a download without deleting the book's draft folder.

| **Purpose:**          | Downloading a blank or filled `calibration.txt` without deleting the active draft |
| --------------------- | --------------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                          |
| **Request payload:**  | `{ bookRef, entries?: { [headingTitle]: number } }`                               |
| **Response payload:** | `text/plain` file download                                                        |

### Success response

| **Code:** | 200                                               |
| --------- | ------------------------------------------------- |
| **Data:** | File download (`Content-Disposition: attachment`) |

### Error response

| **Scenario:** | Missing `bookRef` or non-positive location |
| ------------- | ------------------------------------------ |
| **Code:**     | 400                                        |
| **Data:**     | —                                          |

| **Scenario:** | Book reference not found |
| ------------- | ------------------------ |
| **Code:**     | 404                      |
| **Data:**     | —                        |

- - -
## GET /files/calibration/entries

> **Implementation note (32 - Reduce friction, UI rework):** parses an existing
> stored `calibration.txt` (from an active draft or completed run) via `core`'s
> `CalibrationFitter.parseCalibrationFile(...)` so the in-browser editor can
> pre-populate existing points without duplicating parsing logic in the frontend.

| **Purpose:**          | Parsing and returning entries from a stored calibration file |
| --------------------- | ------------------------------------------------------------ |
| **Authentication:**   | `PUBLIC`                                                     |
| **Request payload:**  | `?calibrationRef=` (draftId or completed run title)          |
| **Response payload:** | Map of heading title to Kindle location                      |

### Success response

| **Code:** | 200                                        |
| --------- | ------------------------------------------ |
| **Data:** | `{ entries: { [headingTitle]: number } }`  |

### Error response

| **Scenario:** | Missing `calibrationRef` or invalid calibration file |
| ------------- | ---------------------------------------------------- |
| **Code:**     | 400                                                  |
| **Data:**     | —                                                    |

| **Scenario:** | Calibration reference not found |
| ------------- | ------------------------------- |
| **Code:**     | 404                             |
| **Data:**     | —                               |

- - -
# execute

> **Implementation note (25 - Full run, 26 - Calibration run, 27 - Headings run, 32 - Reduce friction, UI rework):**
> `POST /execute/full`, `POST /execute/generate`, and `POST /execute/headings` are
> all implemented, and all three run **synchronously** — the request blocks until
> the pipeline finishes, then returns its result directly (202 + `{ runId, runName }` for
> full/headings, 200 + file download for generate). `GET /execute/{runId}/logs`
> (SSE log streaming) is not implemented yet; the `runId` in the full/headings
> response is already forward-compatible with it though (see below), so wiring up
> async execution + SSE later shouldn't need another contract change. `runName` is
> the exact finalized sanitized Library folder name so the client can navigate
> directly to `/library/:name` without duplicating title sanitization.

## POST /execute/full

| **Purpose:**          | Starting a full parsing run                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                                                                       |
| **Request payload:**  | `{ bookRef, calibrationRef?, clippingsRef, templateRef, title?, debugMode, overwriteFyodorTemplate }`         |
| **Response payload:** | Run ID for log streaming                                                                                       |

> `bookRef` and the optional `calibrationRef` are each resolved as *either* an existing run's title
> (reusing that artifact from a completed run in the library — what "Choose from
> Library" passes) *or* a `draftId` returned from a prior `POST /files/*` upload (a
> freshly uploaded artifact still sitting in its draft folder). For `.azw3`/`.mobi`
> books with an embedded NCX index, exact Kindle heading locations are parsed
> directly without Calibre or calibration (`calibrationRef` is not needed and is
> ignored if present). For `.epub` books, when `calibrationRef` is omitted, `null`,
> or blank, the pipeline runs without calibration (falling back to default
> uncalibrated parameters; any calibration file previously uploaded into the same
> draft is removed so it is not persisted). `templateRef` is
> resolved differently: it's simply the template's filename in the Templates
> storage path (see the `POST /files/template` note above) - never a run title or a
> `draftId`, since templates aren't run/draft-scoped. `clippingsRef` is only checked
> for presence — the actual file used is always the single fixed clippings file (see
> `POST /files/clippings` above), not resolved from the ref's value.
>
> On success, the draft folder backing the run (whichever ref resolved to one, or
> a newly minted one if every ref pointed at existing library runs) is finalized:
> `run.json` is written and the folder is renamed to the book's title, overwriting
> any prior run for that same book. `runId` in the response is that draft's
> **opaque id**, not the final title-based folder name — it stays stable across the
> whole flow (the client already has it from the upload responses) and won't need
> to change meaning once the run needs to be addressable *before* its title is known
> (i.e. once async execution + SSE streaming are added).

### Success response

| **Code:** | 202                  |
| --------- | -------------------- |
| **Data:** | `{ runId, runName }` |

### Error response

| **Scenario:** | Missing required fields  |
| ------------- | ------------------------ |
| **Code:**     | 400                      |
| **Data:**     | —                        |

| **Scenario:** | File reference not found |
| ------------- | ------------------------ |
| **Code:**     | 404                      |
| **Data:**     | —                        |

- - -
## POST /execute/generate

| **Purpose:**          | Starting a calibration file generation run                |
| --------------------- | ----------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                    |
| **Request payload:**  | `{ bookRef, debugMode }`                                    |
| **Response payload:** | The generated calibration file itself (download)            |

> `bookRef` resolves the same way as in `POST /execute/full` (either an existing
> run's title or a draftId from a prior `POST /files/book` upload). Unlike a full
> run, this endpoint never creates or finalizes a library entry: the freshly
> generated `calibration.txt` (a template with blank Kindle location fields the user
> fills in by hand) is streamed straight back as the response body
> (`Content-Disposition: attachment`) and is never written anywhere under the
> DazaiKindle folder. If `bookRef` pointed at a fresh upload rather than an existing
> completed run, that upload's scratch draft folder is deleted once the response is
> built, so nothing is left behind either way. It's on the user to save the
> downloaded file wherever they like and re-upload it (filled in) as the
> `calibrationRef` of a later `POST /execute/full` call.

### Success response

| **Code:** | 200                                                |
| --------- | --------------------------------------------------- |
| **Data:** | File download (`Content-Disposition: attachment`)   |

### Error response

| **Scenario:** | Missing required fields  |
| ------------- | ------------------------ |
| **Code:**     | 400                      |
| **Data:**     | —                        |

| **Scenario:** | File reference not found |
| ------------- | ------------------------ |
| **Code:**     | 404                      |
| **Data:**     | —                        |

- - -
## POST /execute/headings

> **Implementation note (27 - Headings run):** runs synchronously like
> `/execute/full`, and finalizes into a library run folder the same way (no
> download semantics, unlike `/execute/generate`). `bookRef`/`calibrationRef`
> resolve exactly as in `POST /execute/full`; `headingsTemplateRef` resolves
> like `templateRef` does there (a filename in the Templates storage path).
> `PipelineResult.highlightCount()` is always 0, since `HeadingsOnlyStep` exits
> the pipeline before clippings are ever parsed - `run.json` is still written
> so the run appears in the library like any other.
>
> `RunRepository.finalize()` (formerly `DraftRunService.finalize()`, since folded
> into a server-wide repository layer replacing all direct filesystem access in
> Service classes) was extended (for this issue, also benefiting `/execute/full`)
> to merge any artifact from an existing same-titled run
> folder that the new draft doesn't already have of its own - e.g. running a
> full run on a book previously used for a headings-only run keeps that run's
> `*_headings.md` (and vice versa), while an artifact the new draft already
> produced/copied (a freshly uploaded book, this run's own output) is never
> overwritten by the old one.
>
> If the book's EPUB has no usable title (no `matchedBookTitle` from clippings
> matching - always the case here - and no `epubTitle` metadata either), the run
> folder falls back to `Untitled_<runId>` rather than the bare `runId`: the
> latter is the draft folder's own current name, so resolving it as the target
> title would make `finalize()` try to move the draft onto itself.
> `finalize()` itself now also guards against target-equals-draft as a
> second line of defense, returning the draft unchanged instead of corrupting it.

| **Purpose:**          | Starting a headings-only parsing run                                  |
| --------------------- | --------------------------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                                              |
| **Request payload:**  | `{ bookRef, calibrationRef?, headingsTemplateRef, debugMode }`        |
| **Response payload:** | Run ID for log streaming                                              |

> `calibrationRef` is optional (same semantics as `POST /execute/full`): when
> omitted, `null`, or blank, headings are resolved using default uncalibrated
> parameters (`128` bytes/location, bias `0`) and no calibration artifact is
> persisted.

### Success response

| **Code:** | 202                  |
| --------- | -------------------- |
| **Data:** | `{ runId, runName }` |

### Error response

| **Scenario:** | Missing required fields  |
| ------------- | ------------------------ |
| **Code:**     | 400                      |
| **Data:**     | —                        |

| **Scenario:** | File reference not found |
| ------------- | ------------------------ |
| **Code:**     | 404                      |
| **Data:**     | —                        |

- - -
## GET /execute/{runId}/logs

> **Not yet implemented.** `/execute/full` runs synchronously for now (see note
> above); this endpoint will matter once execution becomes asynchronous.

| **Purpose:**          | SSE stream of log output for an active run         |
| --------------------- | -------------------------------------------------- |
| **Authentication:**   | `PUBLIC`                                           |
| **Request payload:**  | —                                                  |
| **Response payload:** | `text/event-stream` — log lines until run completes |

### Success response

| **Code:** | 200                                         |
| --------- | ------------------------------------------- |
| **Data:** | SSE stream of log lines until run completes |

### Error response

| **Scenario:** | Run ID not found |
| ------------- | ---------------- |
| **Code:**     | 404              |
| **Data:**     | —                |
