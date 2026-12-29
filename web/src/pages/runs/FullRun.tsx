import { useRef, useState, type DragEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField, type ExternalArtifactSelection } from "../../components/run-form/ArtifactField"
import { CalibrationStepField, type CalibrationMeta } from "../../components/run-form/CalibrationStepField"
import { ClippingsField, type ClippingsStatus } from "../../components/run-form/ClippingsField"
import { TemplateSelector } from "../../components/run-form/TemplateSelector"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { Toast } from "../../components/Toast"
import { executeFull } from "../../api/execute"
import { uploadArtifact, uploadClippings } from "../../api/files"
import type { ApplyCalibrationResponse } from "../../dto/files"
import { setLastUsedTemplate } from "../../utils/templatePreferences"

export interface RunPrefillState {
    draftId?: string | null
    bookRef?: string | null
    bookName?: string | null
    bookFormat?: string | null
    calibrationRef?: string | null
    calibrationMeta?: CalibrationMeta | null
}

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
    const location = useLocation()
    const prefill = (location.state as RunPrefillState | null) ?? null
    const dragDepthRef = useRef(0)
    const dropVersionRef = useRef(prefill?.bookName ? 1 : 0)

    const [draftId, setDraftId] = useState<string | null>(prefill?.draftId ?? null)
    const [bookRef, setBookRef] = useState<string | null>(prefill?.bookRef ?? null)
    const [bookName, setBookName] = useState<string | null>(prefill?.bookName ?? null)
    const [bookFormat, setBookFormat] = useState<string | null>(prefill?.bookFormat ?? null)
    const [calibrationRef, setCalibrationRef] = useState<string | null>(prefill?.calibrationRef ?? null)
    const [calibrationMeta, setCalibrationMeta] = useState<CalibrationMeta | null>(prefill?.calibrationMeta ?? null)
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
    const [externalBook, setExternalBook] = useState<ExternalArtifactSelection | null>(
        prefill?.bookName
            ? { name: prefill.bookName, format: prefill.bookFormat ?? null, version: 1 }
            : null
    )
    const [externalCalibration, setExternalCalibration] = useState<ExternalArtifactSelection | null>(
        prefill?.calibrationRef
            ? { name: "calibration.txt", format: ".txt", version: 1 }
            : null
    )
    const [externalClippings, setExternalClippings] = useState<ClippingsStatus | null>(null)
    const [externalTemplateName, setExternalTemplateName] = useState<string | null>(null)
    const [toastMessage, setToastMessage] = useState<string | null>(null)

    const isKindleBinary = bookFormat === ".azw3" || bookFormat === ".mobi"
    const isUploadingAny = uploadingBook || uploadingClippings || uploadingCalibration
    const canExtract = Boolean(bookRef && clippingsRef && templateRef) && !submitting && !isUploadingAny
    const advancedActiveCount = [title.trim().length > 0, debugMode, overwriteFyodorTemplate].filter(Boolean).length

    function handleBookRefChange(nextRef: string | null) {
        if (nextRef !== bookRef) {
            setCalibrationRef(null)
            setCalibrationMeta(null)
        }
        setBookRef(nextRef)
    }

    function handleBookFormatChange(format: string | null) {
        setBookFormat(format)
        if (format === ".azw3" || format === ".mobi") {
            setCalibrationRef(null)
            setCalibrationMeta(null)
        }
    }

    function handleCalibrationApplied(result: ApplyCalibrationResponse) {
        setDraftId(result.draftId)
        setCalibrationRef(result.draftId)
        setCalibrationMeta({
            pointsUsed: result.pointsUsed,
            rmseLocations: result.rmseLocations,
            highRmseWarning: result.highRmseWarning,
        })
        setToastMessage(`Calibration applied (${result.pointsUsed} locations)`)
    }

    function handleCalibrationRefManualChange(ref: string | null) {
        setCalibrationRef(ref)
        setCalibrationMeta(null)
    }

    function handleCalibrationCleared() {
        setCalibrationRef(null)
        setCalibrationMeta(null)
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

        let resolvedDraftId = draftId
        let resolvedFormat = bookFormat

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
                    setDraftId(res.draftId)
                }
                resolvedFormat = res.format ?? null
                setBookRef(res.draftId ?? res.name)
                setBookName(res.name)
                handleBookFormatChange(resolvedFormat)
                setCalibrationRef(null)
                setCalibrationMeta(null)
                dropVersionRef.current += 1
                setExternalBook({
                    name: res.name,
                    format: resolvedFormat,
                    version: dropVersionRef.current,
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
                if (res.draftId) {
                    setDraftId(res.draftId)
                }
                setCalibrationRef(res.draftId ?? res.name)
                setCalibrationMeta(null)
                dropVersionRef.current += 1
                setExternalCalibration({
                    name: res.name,
                    format: res.format ?? null,
                    version: dropVersionRef.current,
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
        if (!bookRef || !clippingsRef || !templateRef) {
            return
        }
        setSubmitting(true)
        setError(null)
        try {
            setLastUsedTemplate("template", templateRef)
            await executeFull({
                bookRef,
                calibrationRef: isKindleBinary ? undefined : (calibrationRef ?? undefined),
                clippingsRef,
                templateRef,
                title: title.trim() ? title.trim() : undefined,
                debugMode,
                overwriteFyodorTemplate,
            })
            navigate("/library")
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
            <div className="flex items-baseline justify-between gap-md mb-lg">
                <h2 className="font-headline text-headline-md text-primary">Configure New Full Run</h2>
                {pageDragActive && (
                    <span className="font-body text-label-md text-primary bg-secondary-container px-sm py-xs rounded-md">
                        Drop book &amp; clippings to auto-assign
                    </span>
                )}
            </div>

            <RunStep step={1} label="Select Book">
                <ArtifactField
                    type="book"
                    draftId={draftId}
                    onDraftIdResolved={setDraftId}
                    onRefChange={handleBookRefChange}
                    onFormatChange={handleBookFormatChange}
                    onNameChange={setBookName}
                    hint="Drag & drop a book (.epub, .azw3, .mobi) — or drop book + My Clippings.txt together"
                    externalSelection={externalBook}
                    uploadingExternal={uploadingBook}
                />
            </RunStep>

            <RunStep step={2} label="Calibration File (Optional)">
                <CalibrationStepField
                    bookRef={bookRef}
                    bookName={bookName}
                    bookFormat={bookFormat}
                    draftId={draftId}
                    calibrationRef={calibrationRef}
                    calibrationMeta={calibrationMeta}
                    externalSelection={externalCalibration}
                    uploadingExternal={uploadingCalibration}
                    onDraftIdResolved={setDraftId}
                    onCalibrationRefChange={handleCalibrationRefManualChange}
                    onCalibrationApplied={handleCalibrationApplied}
                    onCalibrationCleared={handleCalibrationCleared}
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

            {error && <p className="font-body text-body-md text-error mt-md">{error}</p>}
            {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
        </main>
    )
}
