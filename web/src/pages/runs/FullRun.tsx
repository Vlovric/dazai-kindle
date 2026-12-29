import { useRef, useState, type DragEvent } from "react"
import { useNavigate } from "react-router-dom"
import { RunModeSwitcher } from "../../components/run-form/RunModeSwitcher"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField } from "../../components/run-form/ArtifactField"
import { CalibrationStepField } from "../../components/run-form/CalibrationStepField"
import { ClippingsField, type ClippingsStatus } from "../../components/run-form/ClippingsField"
import { TemplateSelector } from "../../components/run-form/TemplateSelector"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { ErrorBanner } from "../../components/ErrorBanner"
import { Toast } from "../../components/Toast"
import { useRunDraft } from "../../hooks/useRunDraft"
import { executeFull } from "../../api/execute"
import { uploadArtifact, uploadClippings } from "../../api/files"
import type { ApplyCalibrationResponse } from "../../dto/files"
import { setLastUsedTemplate } from "../../utils/templatePreferences"

const BOOK_EXTENSIONS = new Set([".epub", ".azw3", ".mobi"])

function extensionOf(filename: string): string {
    const dot = filename.lastIndexOf(".")
    return dot < 0 ? "" : filename.slice(dot).toLowerCase()
}

function stemOf(filename: string): string {
    const dot = filename.lastIndexOf(".")
    return dot < 0 ? filename : filename.slice(0, dot)
}

interface DroppedBatch {
    bookFile: File | null
    clippingsFile: File | null
    calibrationFile: File | null
    templateFile: File | null
    unsupported: string[]
}

function classifyDroppedFiles(files: File[]): DroppedBatch {
    let bookFile: File | null = null
    let templateFile: File | null = null
    const txtFiles: File[] = []
    const unsupported: string[] = []

    for (const file of files) {
        const ext = extensionOf(file.name)
        if (BOOK_EXTENSIONS.has(ext) && !bookFile) {
            bookFile = file
        } else if (ext === ".txt") {
            txtFiles.push(file)
        } else if (ext === ".ftl" && !stemOf(file.name).endsWith("_h") && !templateFile) {
            templateFile = file
        } else {
            unsupported.push(file.name)
        }
    }

    let clippingsFile: File | null = null
    let calibrationFile: File | null = null
    if (txtFiles.length === 1) {
        clippingsFile = txtFiles[0]
    } else if (txtFiles.length > 1) {
        const clippingsMatch = txtFiles.find((f) => /clipping/i.test(f.name)) ?? txtFiles[0]
        clippingsFile = clippingsMatch
        calibrationFile = txtFiles.find((f) => f !== clippingsMatch) ?? null
    }

    return { bookFile, clippingsFile, calibrationFile, templateFile, unsupported }
}

export function FullRun() {
    const navigate = useNavigate()
    const { draft, setDraftId, setBook, setCalibration, clearDraft } = useRunDraft()
    const dragDepthRef = useRef(0)
    const dropVersionRef = useRef(0)

    const [clippingsRef, setClippingsRef] = useState<string | null>(null)
    const [templateRef, setTemplateRef] = useState<string | null>(null)
    const [title, setTitle] = useState("")
    const [debugMode, setDebugMode] = useState(false)
    const [overwriteFyodorTemplate, setOverwriteFyodorTemplate] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [pageDragActive, setPageDragActive] = useState(false)
    const [uploadingBook, setUploadingBook] = useState(false)
    const [uploadingClippings, setUploadingClippings] = useState(false)
    const [uploadingCalibration, setUploadingCalibration] = useState(false)
    const [externalClippings, setExternalClippings] = useState<ClippingsStatus | null>(null)
    const [externalTemplateName, setExternalTemplateName] = useState<string | null>(null)
    const [toastMessage, setToastMessage] = useState<string | null>(null)

    const isKindleBinary = draft.bookFormat === ".azw3" || draft.bookFormat === ".mobi"
    const isUploadingAny = uploadingBook || uploadingClippings || uploadingCalibration
    const canExtract = Boolean(draft.bookRef && clippingsRef && templateRef) && !submitting && !isUploadingAny
    const advancedActiveCount = [title.trim().length > 0, debugMode, overwriteFyodorTemplate].filter(Boolean).length

    function handleCalibrationApplied(result: ApplyCalibrationResponse) {
        setCalibration({
            ref: result.draftId,
            name: result.name,
            draftId: result.draftId,
            meta: {
                pointsUsed: result.pointsUsed,
                rmseLocations: result.rmseLocations,
                highRmseWarning: result.highRmseWarning,
            },
        })
        setToastMessage(`Calibration applied (${result.pointsUsed} locations)`)
    }

    function handlePageDragEnter(e: DragEvent<HTMLElement>) {
        if (!e.dataTransfer.types.includes("Files")) return
        dragDepthRef.current += 1
        setPageDragActive(true)
    }

    function handlePageDragOver(e: DragEvent<HTMLElement>) {
        if (!e.dataTransfer.types.includes("Files")) return
        e.preventDefault()
    }

    function handlePageDragLeave() {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
        if (dragDepthRef.current === 0) {
            setPageDragActive(false)
        }
    }

    function handlePageDropCapture() {
        dragDepthRef.current = 0
        setPageDragActive(false)
    }

    async function handlePageDrop(e: DragEvent<HTMLElement>) {
        e.preventDefault()
        dragDepthRef.current = 0
        setPageDragActive(false)

        const files = Array.from(e.dataTransfer.files ?? [])
        if (files.length === 0) return

        const { bookFile, clippingsFile, calibrationFile, templateFile, unsupported } = classifyDroppedFiles(files)
        setError(null)

        const assigned: string[] = []
        const errors: string[] = []
        if (unsupported.length > 0) {
            errors.push(`Unsupported file(s) skipped: ${unsupported.join(", ")}`)
        }

        let resolvedDraftId = draft.draftId
        let resolvedFormat = draft.bookFormat

        const independentTasks: Promise<void>[] = []

        if (clippingsFile) {
            setUploadingClippings(true)
            independentTasks.push(
                uploadClippings(clippingsFile)
                    .then((res) => {
                        dropVersionRef.current += 1
                        setExternalClippings({
                            name: res.name,
                            uploadedAt: res.lastModified,
                            version: dropVersionRef.current,
                        })
                        setClippingsRef("current")
                        assigned.push(`clippings (${res.name})`)
                    })
                    .catch((err) => {
                        errors.push(err instanceof Error ? err.message : `Failed to upload ${clippingsFile.name}`)
                    })
                    .finally(() => setUploadingClippings(false))
            )
        }

        if (templateFile) {
            independentTasks.push(
                uploadArtifact("template", templateFile)
                    .then((res) => {
                        setExternalTemplateName(res.name)
                        setLastUsedTemplate("template", res.name)
                        setTemplateRef(res.name)
                        assigned.push(`template (${res.name})`)
                    })
                    .catch((err) => {
                        errors.push(err instanceof Error ? err.message : `Failed to upload ${templateFile.name}`)
                    })
            )
        }

        if (bookFile) {
            setUploadingBook(true)
            try {
                const res = await uploadArtifact("book", bookFile, resolvedDraftId)
                if (res.draftId) {
                    resolvedDraftId = res.draftId
                }
                resolvedFormat = res.format ?? null
                setBook({
                    ref: res.draftId ?? res.name,
                    name: res.name,
                    format: resolvedFormat,
                    draftId: resolvedDraftId,
                })
                assigned.push(`book (${res.name})`)
            } catch (err) {
                errors.push(err instanceof Error ? err.message : `Failed to upload ${bookFile.name}`)
            } finally {
                setUploadingBook(false)
            }
        }

        const droppedBookIsKindleBinary = resolvedFormat === ".azw3" || resolvedFormat === ".mobi"
        if (calibrationFile && !droppedBookIsKindleBinary) {
            setUploadingCalibration(true)
            try {
                const res = await uploadArtifact("calibration", calibrationFile, resolvedDraftId)
                setCalibration({
                    ref: res.draftId ?? res.name,
                    name: res.name,
                    draftId: res.draftId ?? resolvedDraftId,
                })
                assigned.push(`calibration (${res.name})`)
            } catch (err) {
                errors.push(err instanceof Error ? err.message : `Failed to upload ${calibrationFile.name}`)
            } finally {
                setUploadingCalibration(false)
            }
        }

        await Promise.all(independentTasks)

        if (assigned.length > 0) {
            setToastMessage(`Assigned ${assigned.join(" and ")}`)
        }
        if (errors.length > 0) {
            setError(errors.join(" · "))
        }
    }

    async function handleExtract() {
        if (!draft.bookRef || !clippingsRef || !templateRef) {
            return
        }
        setSubmitting(true)
        setError(null)
        try {
            setLastUsedTemplate("template", templateRef)
            const res = await executeFull({
                bookRef: draft.bookRef,
                calibrationRef: isKindleBinary ? undefined : (draft.calibrationRef ?? undefined),
                clippingsRef,
                templateRef,
                title: title.trim() ? title.trim() : undefined,
                debugMode,
                overwriteFyodorTemplate,
            })
            clearDraft()
            navigate(`/library/${encodeURIComponent(res.runName)}`, {
                state: { justCompleted: "full" },
            })
        } catch (e) {
            setError(e instanceof Error ? e.message : "Run failed")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main
            onDragEnter={handlePageDragEnter}
            onDragOver={handlePageDragOver}
            onDragLeave={handlePageDragLeave}
            onDropCapture={handlePageDropCapture}
            onDrop={handlePageDrop}
            className={`max-w-[800px] mx-auto px-lg py-lg transition-colors rounded-xl ${pageDragActive ? "ring-2 ring-dashed ring-primary bg-secondary-container/20" : ""}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-md mb-md">
                <h2 className="font-headline text-headline-md text-primary">Configure New Full Run</h2>
                <RunModeSwitcher />
            </div>

            {pageDragActive && (
                <div className="mb-md font-body text-label-md text-primary bg-secondary-container px-md py-xs rounded-lg">
                    Drop book (.epub, .azw3, .mobi) and My Clippings.txt to auto-assign
                </div>
            )}

            {error && (
                <ErrorBanner
                    title="Full run error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="mb-md"
                />
            )}

            <RunStep step={1} label="Select Book">
                <ArtifactField
                    type="book"
                    draftId={draft.draftId}
                    selectedName={draft.bookName}
                    selectedFormat={draft.bookFormat}
                    onSelected={(sel) => {
                        setError(null)
                        setBook(sel)
                    }}
                    onClear={() => setBook({ ref: null, name: null, format: null })}
                    hint="Drag & drop a book (.epub, .azw3, .mobi) — or drop book + My Clippings.txt together"
                    uploadingExternal={uploadingBook}
                />
            </RunStep>

            <RunStep step={2} label="Calibration File (Optional)">
                <CalibrationStepField
                    bookRef={draft.bookRef}
                    bookName={draft.bookName}
                    bookFormat={draft.bookFormat}
                    draftId={draft.draftId}
                    calibrationRef={draft.calibrationRef}
                    calibrationName={draft.calibrationName}
                    calibrationMeta={draft.calibrationMeta}
                    uploadingExternal={uploadingCalibration}
                    onDraftIdResolved={setDraftId}
                    onCalibrationSelected={(sel) => setCalibration(sel)}
                    onCalibrationApplied={handleCalibrationApplied}
                    onCalibrationCleared={() => setCalibration({ ref: null, name: null, meta: null })}
                />
            </RunStep>

            <RunStep step={3} label="Clippings File">
                <ClippingsField
                    onRefChange={setClippingsRef}
                    externalClippings={externalClippings}
                    uploadingExternal={uploadingClippings}
                />
            </RunStep>

            <RunStep step={4} label="Output Template">
                <TemplateSelector
                    type="template"
                    value={templateRef}
                    onChange={setTemplateRef}
                    externalTemplateName={externalTemplateName}
                />
            </RunStep>

            <AdvancedOptions
                summary="Title override, Debug Mode, Overwrite Fyodor template"
                activeCount={advancedActiveCount}
            >
                <div>
                    <label
                        htmlFor="full-run-title"
                        className="block font-body text-label-md text-on-surface mb-xs"
                    >
                        Title override (Optional)
                    </label>
                    <input
                        id="full-run-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Leave blank to use the book's own metadata"
                        className="w-full bg-surface border border-outline-variant rounded-lg px-md py-sm text-body-md font-body text-on-surface focus:outline-none focus:border-primary"
                    />
                </div>

                <div className="flex items-center justify-between gap-md">
                    <div>
                        <p className="font-body text-label-md text-on-surface">Debug Mode</p>
                        <p className="font-body text-label-sm text-secondary">
                            Include diagnostic details in the run output
                        </p>
                    </div>
                    <ToggleSwitch checked={debugMode} onChange={setDebugMode} />
                </div>

                <div className="flex items-center justify-between gap-md">
                    <div>
                        <p className="font-body text-label-md text-on-surface">Overwrite Fyodor template</p>
                        <p className="font-body text-label-sm text-secondary">
                            Force-replace existing Fyodor template output if present
                        </p>
                    </div>
                    <ToggleSwitch checked={overwriteFyodorTemplate} onChange={setOverwriteFyodorTemplate} />
                </div>
            </AdvancedOptions>

            <button
                onClick={handleExtract}
                disabled={!canExtract}
                className="w-full bg-primary text-on-primary rounded-lg py-sm px-md text-label-md font-body transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
                {submitting ? "Extracting…" : "Extract"}
            </button>

            {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
        </main>
    )
}
