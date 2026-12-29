import { useRef, useState, type DragEvent } from "react"
import { Dropzone } from "./Dropzone"
import { LibraryPickerModal } from "./LibraryPickerModal"
import { uploadArtifact } from "../../api/files"
import type { ArtifactType } from "../../dto/files"

const ACCEPT: Record<ArtifactType, string> = {
    book: ".epub,.azw3,.mobi",
    calibration: ".txt",
    template: ".ftl",
    headingsTemplate: ".ftl",
}

const HINT: Record<ArtifactType, string> = {
    book: "Drag & drop your book (.epub, .azw3, .mobi), or click to upload",
    calibration: "Optional — drop a calibration .txt file (EPUB only)",
    template: "Drag & drop your output template (filename must not end in \"_h\"), or click to upload",
    headingsTemplate: "Drag & drop your headings template (filename must end in \"_h\"), or click to upload",
}

export interface ExternalArtifactSelection {
    name: string
    format: string | null
    version: number
}

/**
 * One "select an artifact" control, shared across run screens for books and
 * calibration files. Supports direct drag-and-drop / upload as well as 1-click
 * "Choose from Library" without a separate ModeToggle step.
 */
export function ArtifactField({
    type,
    draftId,
    onDraftIdResolved,
    onRefChange,
    onFormatChange,
    onNameChange,
    optional = false,
    compact = false,
    hint,
    externalSelection,
    uploadingExternal = false,
}: {
    type: ArtifactType
    draftId: string | null
    onDraftIdResolved: (draftId: string) => void
    onRefChange: (ref: string | null) => void
    onFormatChange?: (format: string | null) => void
    onNameChange?: (name: string | null) => void
    optional?: boolean
    compact?: boolean
    hint?: string
    externalSelection?: ExternalArtifactSelection | null
    uploadingExternal?: boolean
}) {
    const compactInputRef = useRef<HTMLInputElement>(null)
    const [localOverride, setLocalOverride] = useState<{
        name: string | null
        format: string | null
        externalVersion: number
    } | null>(null)
    const [uploading, setUploading] = useState(false)
    const [dragActive, setDragActive] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)

    const externalVersion = externalSelection?.version ?? 0
    const useExternal = Boolean(externalSelection) && (!localOverride || localOverride.externalVersion < externalVersion)
    const selectedName = useExternal ? externalSelection!.name : (localOverride?.name ?? null)
    const selectedFormat = useExternal ? externalSelection!.format : (localOverride?.format ?? null)

    async function handleFile(file: File) {
        setUploading(true)
        setError(null)
        try {
            const response = await uploadArtifact(type, file, draftId)
            setLocalOverride({
                name: response.name,
                format: response.format ?? null,
                externalVersion,
            })
            if (response.draftId) {
                onDraftIdResolved(response.draftId)
            }
            onRefChange(response.draftId ?? response.name)
            onFormatChange?.(response.format ?? null)
            onNameChange?.(response.name)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Upload failed")
        } finally {
            setUploading(false)
        }
    }

    function handleConfirmSelection(name: string, format: string | null) {
        setLocalOverride({ name, format, externalVersion })
        setError(null)
        onRefChange(name)
        onFormatChange?.(format)
        onNameChange?.(name)
        setModalOpen(false)
    }

    function handleClear() {
        setLocalOverride({ name: null, format: null, externalVersion })
        setError(null)
        onRefChange(null)
        onFormatChange?.(null)
        onNameChange?.(null)
    }

    function handleCompactDrop(e: DragEvent<HTMLDivElement>) {
        if (e.dataTransfer.files.length > 1) {
            setDragActive(false)
            return
        }
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        const file = e.dataTransfer.files?.[0]
        if (file) {
            void handleFile(file)
        }
    }

    const isBusy = uploading || uploadingExternal

    if (compact) {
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
                    onDrop={handleCompactDrop}
                    className={`flex items-center justify-between gap-md bg-surface-container-lowest border rounded-lg px-md py-sm transition-colors ${dragActive
                        ? "border-primary bg-secondary-container/30"
                        : "border-outline-variant"
                        }`}
                >
                    <input
                        ref={compactInputRef}
                        type="file"
                        accept={ACCEPT[type]}
                        className="hidden"
                        onChange={(e) => {
                            const file = e.target.files?.[0]
                            if (file) {
                                void handleFile(file)
                            }
                            e.target.value = ""
                        }}
                    />
                    <p className={`font-body text-body-md truncate ${selectedName ? "font-medium text-primary" : "text-secondary"}`}>
                        {isBusy ? "Uploading…" : (selectedName ?? hint ?? HINT[type])}
                    </p>
                    <div className="flex items-center gap-xs shrink-0">
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => compactInputRef.current?.click()}
                            className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {selectedName ? "Replace" : "Upload"}
                        </button>
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setModalOpen(true)}
                            className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-secondary hover:text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            Library
                        </button>
                        {optional && selectedName && (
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
                {error && <p className="font-body text-label-md text-error mt-sm">{error}</p>}
                {modalOpen && (
                    <LibraryPickerModal
                        type={type}
                        initialSelected={selectedName}
                        onCancel={() => setModalOpen(false)}
                        onConfirm={handleConfirmSelection}
                    />
                )}
            </div>
        )
    }

    return (
        <div>
            <Dropzone
                accept={ACCEPT[type]}
                hint={hint ?? HINT[type]}
                selectedName={selectedName}
                selectedBadge={selectedFormat}
                uploading={isBusy}
                onFile={handleFile}
            />
            <div className="flex items-center justify-between gap-md mt-xs">
                <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setModalOpen(true)}
                    className="text-label-md font-body text-secondary hover:text-primary transition-colors cursor-pointer"
                >
                    Or choose from Library →
                </button>
                {selectedName && (
                    <button
                        type="button"
                        onClick={handleClear}
                        className="text-label-md font-body text-secondary hover:text-error transition-colors cursor-pointer"
                    >
                        Clear selection
                    </button>
                )}
            </div>
            {error && <p className="font-body text-label-md text-error mt-sm">{error}</p>}
            {modalOpen && (
                <LibraryPickerModal
                    type={type}
                    initialSelected={selectedName}
                    onCancel={() => setModalOpen(false)}
                    onConfirm={handleConfirmSelection}
                />
            )}
        </div>
    )
}
