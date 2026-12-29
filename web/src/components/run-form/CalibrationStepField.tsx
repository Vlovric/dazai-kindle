import { useRef, useState, type DragEvent } from "react"
import { LibraryPickerModal } from "./LibraryPickerModal"
import { CalibrationDrawer } from "./CalibrationDrawer"
import { uploadArtifact } from "../../api/files"
import type { ApplyCalibrationResponse } from "../../dto/files"
import type { ExternalArtifactSelection } from "./ArtifactField"

export interface CalibrationMeta {
    pointsUsed: number
    rmseLocations: number | null
    highRmseWarning: boolean
}

/**
 * Step 2 calibration field shared by FullRun and HeadingsRun.
 * - For AZW3/MOBI: shows the auto-skip notice.
 * - For EPUB: offers primary "Calibrate now" / "Edit" opening the in-browser
 *   CalibrationDrawer alongside secondary Upload .txt / Library options, plus
 *   any RMSE feedback returned by the backend on Apply.
 */
export function CalibrationStepField({
    bookRef,
    bookName,
    bookFormat,
    draftId,
    calibrationRef,
    calibrationMeta,
    externalSelection,
    uploadingExternal = false,
    onDraftIdResolved,
    onCalibrationRefChange,
    onCalibrationApplied,
    onCalibrationCleared,
}: {
    bookRef: string | null
    bookName: string | null
    bookFormat: string | null
    draftId: string | null
    calibrationRef: string | null
    calibrationMeta: CalibrationMeta | null
    externalSelection?: ExternalArtifactSelection | null
    uploadingExternal?: boolean
    onDraftIdResolved: (draftId: string) => void
    onCalibrationRefChange: (ref: string | null) => void
    onCalibrationApplied: (result: ApplyCalibrationResponse) => void
    onCalibrationCleared: () => void
}) {
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [modalOpen, setModalOpen] = useState(false)
    const [localOverride, setLocalOverride] = useState<{
        name: string | null
        externalVersion: number
    } | null>(null)
    const [uploading, setUploading] = useState(false)
    const [dragActive, setDragActive] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isKindleBinary = bookFormat === ".azw3" || bookFormat === ".mobi"
    const isEpub = Boolean(bookRef) && bookFormat === ".epub"

    const externalVersion = externalSelection?.version ?? 0
    const useExternal = Boolean(externalSelection) && (!localOverride || localOverride.externalVersion < externalVersion)
    const selectedName = calibrationRef
        ? (useExternal ? externalSelection!.name : (localOverride?.name ?? "calibration.txt"))
        : null

    if (isKindleBinary) {
        return (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm">
                <p className="font-body text-label-md text-secondary">
                    Calibration is not required for AZW3/MOBI files — exact Kindle locations are read directly from the book.
                </p>
            </div>
        )
    }

    async function handleUploadFile(file: File) {
        setUploading(true)
        setError(null)
        try {
            const response = await uploadArtifact("calibration", file, draftId)
            setLocalOverride({ name: response.name, externalVersion })
            if (response.draftId) {
                onDraftIdResolved(response.draftId)
            }
            onCalibrationRefChange(response.draftId ?? response.name)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Upload failed")
        } finally {
            setUploading(false)
        }
    }

    function handleConfirmLibrary(name: string) {
        setLocalOverride({ name, externalVersion })
        setError(null)
        onCalibrationRefChange(name)
        setModalOpen(false)
    }

    function handleClear() {
        setLocalOverride({ name: null, externalVersion })
        setError(null)
        onCalibrationCleared()
    }

    function handleApplied(result: ApplyCalibrationResponse) {
        setLocalOverride({ name: result.name, externalVersion })
        setError(null)
        onCalibrationApplied(result)
        setDrawerOpen(false)
    }

    function handleDrop(e: DragEvent<HTMLDivElement>) {
        if (e.dataTransfer.files.length > 1) {
            setDragActive(false)
            return
        }
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        const file = e.dataTransfer.files?.[0]
        if (file) {
            void handleUploadFile(file)
        }
    }

    const isBusy = uploading || uploadingExternal

    return (
        <div>
            <div
                onDragOver={(e) => {
                    if (e.dataTransfer.items.length <= 1) {
                        e.preventDefault()
                        setDragActive(true)
                    }
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex items-center justify-between gap-md bg-surface-container-lowest border rounded-lg px-md py-sm transition-colors ${dragActive
                    ? "border-primary bg-secondary-container/30"
                    : "border-outline-variant"
                    }`}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt"
                    className="hidden"
                    onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                            void handleUploadFile(file)
                        }
                        e.target.value = ""
                    }}
                />

                <div className="min-w-0 flex items-center gap-sm flex-wrap">
                    {isBusy ? (
                        <span className="font-body text-body-md text-secondary">Uploading…</span>
                    ) : selectedName ? (
                        <>
                            <span className="font-body text-body-md font-medium text-primary truncate">
                                {selectedName}
                            </span>
                            {calibrationMeta && (
                                <span
                                    className={`px-sm py-0.5 rounded-full text-label-sm font-body ${calibrationMeta.highRmseWarning
                                        ? "bg-error-container text-on-error-container"
                                        : "bg-secondary-container text-on-secondary-container"
                                        }`}
                                >
                                    {calibrationMeta.pointsUsed} pts
                                    {calibrationMeta.rmseLocations !== null
                                        ? ` · RMSE ${calibrationMeta.rmseLocations.toFixed(1)}`
                                        : ""}
                                </span>
                            )}
                        </>
                    ) : (
                        <span className="font-body text-body-md text-secondary truncate">
                            {isEpub
                                ? "Optional — calibrate in-browser or upload a .txt file"
                                : "Optional — drop a calibration .txt file (EPUB only)"}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-xs shrink-0">
                    {isEpub && (
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDrawerOpen(true)}
                            className="px-md py-xs rounded-md bg-primary text-on-primary text-label-md font-body hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                        >
                            {selectedName ? "Edit" : "Calibrate now"}
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {selectedName ? "Replace .txt" : "Upload .txt"}
                    </button>
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setModalOpen(true)}
                        className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-secondary hover:text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        Library
                    </button>
                    {selectedName && (
                        <button
                            type="button"
                            onClick={handleClear}
                            className="px-sm py-xs rounded-md text-label-md font-body text-secondary hover:text-error transition-colors cursor-pointer"
                        >
                            Clear
                        </button>
                    )}
                </div>
            </div>

            {calibrationMeta?.highRmseWarning && calibrationMeta.rmseLocations !== null && (
                <div className="mt-xs bg-error-container/70 text-on-error-container rounded-lg px-md py-xs font-body text-label-md">
                    High calibration RMSE ({calibrationMeta.rmseLocations.toFixed(1)} locations &gt; 5.0) — results may be inaccurate. Click <strong>Edit</strong> to double-check locations or add more points.
                </div>
            )}

            {error && <p className="font-body text-label-md text-error mt-sm">{error}</p>}

            {modalOpen && (
                <LibraryPickerModal
                    type="calibration"
                    initialSelected={selectedName}
                    onCancel={() => setModalOpen(false)}
                    onConfirm={handleConfirmLibrary}
                />
            )}

            {drawerOpen && bookRef && (
                <CalibrationDrawer
                    bookRef={bookRef}
                    bookName={bookName}
                    draftId={draftId}
                    calibrationRef={calibrationRef}
                    onDraftIdResolved={onDraftIdResolved}
                    onApplied={handleApplied}
                    onClose={() => setDrawerOpen(false)}
                />
            )}
        </div>
    )
}
