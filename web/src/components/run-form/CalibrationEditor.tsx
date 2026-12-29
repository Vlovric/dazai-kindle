import { useEffect, useMemo, useRef, useState } from "react"
import {
    applyCalibration,
    downloadCalibration,
    getBookHeadings,
    getCalibrationEntries,
    uploadArtifact,
} from "../../api/files"
import type { ApplyCalibrationResponse, TocHeading } from "../../dto/files"
import { ErrorBanner } from "../ErrorBanner"
import { saveFile } from "../../utils/saveFile"

function collectEntries(values: Record<string, string>): Record<string, number> {
    const entries: Record<string, number> = {}
    for (const [title, raw] of Object.entries(values)) {
        const trimmed = raw.trim()
        if (!trimmed) continue
        const parsed = Number(trimmed)
        if (Number.isInteger(parsed)) {
            entries[title] = parsed
        }
    }
    return entries
}

/**
 * Pure presentation in-browser calibration editor shared between the
 * slide-over "Calibrate now" drawer (Full Run / Headings Only) and the
 * standalone /new-run/calibration page. All TOC parsing, fit validation,
 * RMSE calculation, and .txt formatting/parsing live on the backend.
 */
export function CalibrationEditor({
    bookRef,
    draftId,
    calibrationRef,
    mode,
    onDraftIdResolved,
    onApplied,
    onAppliedAndContinue,
    onCancel,
}: {
    bookRef: string
    draftId: string | null
    calibrationRef?: string | null
    mode: "drawer" | "standalone"
    onDraftIdResolved?: (draftId: string) => void
    onApplied?: (result: ApplyCalibrationResponse) => void
    onAppliedAndContinue?: (result: ApplyCalibrationResponse, target: "full" | "headings") => void
    onCancel?: () => void
}) {
    const uploadInputRef = useRef<HTMLInputElement>(null)

    const [headings, setHeadings] = useState<TocHeading[]>([])
    const [loadedBookRef, setLoadedBookRef] = useState<string | null>(null)
    const [values, setValues] = useState<Record<string, string>>({})
    const [search, setSearch] = useState("")
    const [topLevelOnly, setTopLevelOnly] = useState(false)
    const [applyingTarget, setApplyingTarget] = useState<"apply" | "full" | "headings" | null>(null)
    const [downloading, setDownloading] = useState(false)
    const [uploadingTxt, setUploadingTxt] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [statusNote, setStatusNote] = useState<string | null>(null)

    const loading = loadedBookRef !== bookRef

    useEffect(() => {
        let cancelled = false

        const headingsPromise = getBookHeadings(bookRef)
        const existingPromise = calibrationRef
            ? getCalibrationEntries(calibrationRef).catch(() => ({ entries: {} as Record<string, number> }))
            : Promise.resolve({ entries: {} as Record<string, number> })

        Promise.all([headingsPromise, existingPromise])
            .then(([bookData, existing]) => {
                if (cancelled) return
                setHeadings(bookData.headings)
                const initial: Record<string, string> = {}
                for (const [title, loc] of Object.entries(existing.entries)) {
                    initial[title] = String(loc)
                }
                setValues(initial)
                setError(null)
                setStatusNote(null)
            })
            .catch((e) => {
                if (cancelled) return
                setHeadings([])
                setError(e instanceof Error ? e.message : "Failed to load book headings")
            })
            .finally(() => {
                if (!cancelled) setLoadedBookRef(bookRef)
            })

        return () => {
            cancelled = true
        }
    }, [bookRef, calibrationRef])

    const enteredEntries = useMemo(() => collectEntries(values), [values])
    const enteredCount = Object.keys(enteredEntries).length

    const hasSubheadings = useMemo(
        () => headings.some((h) => h.level > 1),
        [headings]
    )

    const filteredHeadings = useMemo(() => {
        const q = search.trim().toLowerCase()
        const seenTitles = new Set<string>()
        const rows: { heading: TocHeading, index: number, duplicate: boolean }[] = []
        headings.forEach((heading, index) => {
            const duplicate = seenTitles.has(heading.title)
            seenTitles.add(heading.title)
            if (topLevelOnly && heading.level > 1) return
            if (q && !heading.title.toLowerCase().includes(q)) return
            rows.push({ heading, index, duplicate })
        })
        return rows
    }, [headings, search, topLevelOnly])

    async function handleApply(target: "apply" | "full" | "headings") {
        setApplyingTarget(target)
        setError(null)
        setStatusNote(null)
        try {
            const result = await applyCalibration({
                bookRef,
                draftId,
                entries: enteredEntries,
            })
            onDraftIdResolved?.(result.draftId)
            if (target === "apply") {
                onApplied?.(result)
            } else {
                onAppliedAndContinue?.(result, target)
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to apply calibration")
        } finally {
            setApplyingTarget(null)
        }
    }

    async function handleDownloadTxt() {
        setDownloading(true)
        setError(null)
        setStatusNote(null)
        try {
            const { blob, filename } = await downloadCalibration(bookRef, enteredEntries)
            await saveFile(blob, filename)
            setStatusNote(
                enteredCount > 0
                    ? `Downloaded ${filename} with ${enteredCount} calibration point${enteredCount === 1 ? "" : "s"}.`
                    : `Downloaded blank ${filename} template.`
            )
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to download calibration file")
        } finally {
            setDownloading(false)
        }
    }

    async function handleUploadTxt(file: File) {
        setUploadingTxt(true)
        setError(null)
        setStatusNote(null)
        try {
            const uploaded = await uploadArtifact("calibration", file, draftId)
            if (uploaded.draftId) {
                onDraftIdResolved?.(uploaded.draftId)
            }
            const ref = uploaded.draftId ?? uploaded.name
            const parsed = await getCalibrationEntries(ref)
            const nextValues: Record<string, string> = {}
            for (const [title, loc] of Object.entries(parsed.entries)) {
                nextValues[title] = String(loc)
            }
            setValues(nextValues)
            const count = Object.keys(nextValues).length
            setStatusNote(`Loaded ${count} calibration point${count === 1 ? "" : "s"} from ${uploaded.name}. Click Apply to validate and save.`)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Failed to load calibration file")
        } finally {
            setUploadingTxt(false)
        }
    }

    const busy = applyingTarget !== null || downloading || uploadingTxt
    const canApply = enteredCount >= 2 && !busy && !loading

    return (
        <div className="flex flex-col h-full min-h-0">
            <input
                ref={uploadInputRef}
                type="file"
                accept=".txt"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                        void handleUploadTxt(file)
                    }
                    e.target.value = ""
                }}
            />

            {/* Guidance & secondary .txt actions */}
            <div className="flex flex-wrap items-center justify-between gap-sm pb-md border-b border-outline-variant">
                <p className="font-body text-label-md text-secondary">
                    Type Kindle location numbers for <span className="text-on-surface font-medium">at least 2 headings</span> (e.g. near the start and end of the book).
                </p>
                <div className="flex items-center gap-xs shrink-0">
                    <button
                        type="button"
                        disabled={busy || loading}
                        onClick={() => uploadInputRef.current?.click()}
                        className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-secondary hover:text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {uploadingTxt ? "Loading…" : "Upload .txt"}
                    </button>
                    <button
                        type="button"
                        disabled={busy || loading}
                        onClick={handleDownloadTxt}
                        className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-secondary hover:text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {downloading ? "Downloading…" : "Download .txt"}
                    </button>
                </div>
            </div>

            {/* Filter controls */}
            {!loading && headings.length > 0 && (
                <div className="flex items-center gap-sm py-sm">
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={`Filter ${headings.length} headings…`}
                        className="flex-1 bg-surface border border-outline-variant rounded-lg px-md py-xs text-body-md font-body text-on-surface placeholder:text-secondary focus:outline-none focus:border-primary"
                    />
                    {hasSubheadings && (
                        <button
                            type="button"
                            onClick={() => setTopLevelOnly((v) => !v)}
                            className={`px-sm py-xs rounded-lg border text-label-md font-body transition-colors shrink-0 cursor-pointer ${topLevelOnly
                                ? "bg-secondary-container text-on-secondary-container border-primary"
                                : "bg-surface-container-lowest text-secondary border-outline-variant hover:border-primary"
                                }`}
                        >
                            Chapters only
                        </button>
                    )}
                    {enteredCount > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setValues({})
                                setError(null)
                            }}
                            className="px-sm py-xs text-label-md font-body text-secondary hover:text-error transition-colors shrink-0 cursor-pointer"
                        >
                            Clear all
                        </button>
                    )}
                </div>
            )}

            {error && (
                <ErrorBanner
                    title="Calibration error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="mb-sm"
                />
            )}

            {statusNote && (
                <div className="mb-sm bg-surface-container-low border border-outline-variant text-on-surface rounded-lg px-md py-sm font-body text-label-md">
                    {statusNote}
                </div>
            )}

            {/* Headings table */}
            <div className={`flex-1 overflow-y-auto border border-outline-variant rounded-lg bg-surface-container-lowest ${mode === "standalone" ? "max-h-[460px]" : ""}`}>
                {loading ? (
                    <div className="px-md py-xl text-center font-body text-body-md text-secondary">
                        Parsing table of contents…
                    </div>
                ) : headings.length === 0 ? (
                    <div className="px-md py-xl text-center font-body text-body-md text-secondary">
                        No table of contents headings were found in this book.
                    </div>
                ) : filteredHeadings.length === 0 ? (
                    <div className="px-md py-lg text-center font-body text-body-md text-secondary">
                        No headings match &ldquo;{search}&rdquo;.
                    </div>
                ) : (
                    <div className="divide-y divide-outline-variant/50">
                        {filteredHeadings.map(({ heading, index, duplicate }) => {
                            const val = duplicate ? "" : (values[heading.title] ?? "")
                            const indentPx = Math.min(Math.max(0, heading.level - 1), 4) * 16
                            return (
                                <div
                                    key={`${index}-${heading.title}`}
                                    className={`flex items-center justify-between gap-md px-md py-xs hover:bg-surface-container-low/50 transition-colors ${val.trim() ? "bg-secondary-container/20" : ""}`}
                                >
                                    <span
                                        style={{ paddingLeft: `${indentPx}px` }}
                                        className={`font-body truncate ${heading.level === 1 ? "text-body-md text-on-surface font-medium" : "text-label-md text-secondary"}`}
                                        title={heading.title}
                                    >
                                        {heading.title}
                                    </span>
                                    {duplicate ? (
                                        <span className="text-label-sm font-body text-secondary shrink-0">
                                            duplicate title
                                        </span>
                                    ) : (
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            aria-label={`Kindle location for ${heading.title}`}
                                            value={val}
                                            onChange={(e) => {
                                                const digitsOnly = e.target.value.replace(/[^\d]/g, "")
                                                setValues((prev) => ({ ...prev, [heading.title]: digitsOnly }))
                                            }}
                                            placeholder="Loc #"
                                            className="w-24 shrink-0 bg-surface border border-outline-variant rounded-md px-sm py-xs text-right font-body text-label-md text-on-surface placeholder:text-secondary/60 focus:outline-none focus:border-primary"
                                        />
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-md pt-md mt-md border-t border-outline-variant">
                <span className="font-body text-label-md text-secondary">
                    {enteredCount === 0
                        ? "0 / 2+ locations entered"
                        : enteredCount === 1
                            ? "1 / 2+ locations entered (add 1 more)"
                            : `${enteredCount} locations entered`}
                </span>

                {mode === "drawer" ? (
                    <div className="flex items-center gap-sm">
                        {onCancel && (
                            <button
                                type="button"
                                onClick={onCancel}
                                className="px-md py-sm text-label-md font-body text-secondary hover:text-primary transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={!canApply}
                            onClick={() => void handleApply("apply")}
                            className="bg-primary text-on-primary rounded-lg px-lg py-sm text-label-md font-body transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {applyingTarget === "apply" ? "Applying…" : "Apply"}
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-wrap items-center gap-sm">
                        <button
                            type="button"
                            disabled={!canApply}
                            onClick={() => void handleApply("headings")}
                            className="px-md py-sm rounded-lg border border-outline-variant bg-surface-container-lowest text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {applyingTarget === "headings" ? "Applying…" : "Apply & Headings Only"}
                        </button>
                        <button
                            type="button"
                            disabled={!canApply}
                            onClick={() => void handleApply("full")}
                            className="bg-primary text-on-primary rounded-lg px-lg py-sm text-label-md font-body transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {applyingTarget === "full" ? "Applying…" : "Apply & Full Run"}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
