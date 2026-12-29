import { useState } from "react"
import { ModeToggle } from "./ModeToggle"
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
    book: "Drag & drop your book file, or click to upload",
    calibration: "Drag & drop your calibration file, or click to upload",
    template: "Drag & drop your output template (filename must not end in \"_h\"), or click to upload",
    headingsTemplate: "Drag & drop your headings template (filename must end in \"_h\"), or click to upload",
}

type Mode = "upload" | "library"

/**
 * One "select an artifact" step, shared across all three run screens
 * (full run, calibration generation, headings-only): book/calibration/
 * template/headingsTemplate all upload the same way and resolve to either
 * a freshly uploaded draft or a reused artifact from a completed run
 * (picked via the LibraryPickerModal popup).
 */
export function ArtifactField({ type, draftId, onDraftIdResolved, onRefChange, onFormatChange, optional = false }: {
    type: ArtifactType
    draftId: string | null
    onDraftIdResolved: (draftId: string) => void
    onRefChange: (ref: string | null) => void
    onFormatChange?: (format: string | null) => void
    optional?: boolean
}) {
    const [mode, setMode] = useState<Mode>("upload")
    const [selectedName, setSelectedName] = useState<string | null>(null)
    const [uploading, setUploading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)

    function handleModeChange(next: Mode) {
        setMode(next)
        setError(null)
        if (next === "library") {
            setModalOpen(true)
        } else {
            setSelectedName(null)
            onRefChange(null)
            onFormatChange?.(null)
        }
    }

    async function handleFile(file: File) {
        setUploading(true)
        setError(null)
        try {
            const response = await uploadArtifact(type, file, draftId)
            setSelectedName(response.name)
            if (response.draftId) {
                onDraftIdResolved(response.draftId)
            }
            // Templates aren't draft-scoped - their upload response has no
            // draftId, so the ref is just the template's own filename.
            onRefChange(response.draftId ?? response.name)
            onFormatChange?.(response.format ?? null)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Upload failed")
        } finally {
            setUploading(false)
        }
    }

    function handleConfirmSelection(name: string, format: string | null) {
        setSelectedName(name)
        onRefChange(name)
        onFormatChange?.(format)
        setModalOpen(false)
    }

    function handleClear() {
        setSelectedName(null)
        setError(null)
        onRefChange(null)
        onFormatChange?.(null)
    }

    return (
        <div>
            <ModeToggle
                value={mode}
                onChange={handleModeChange}
                options={[
                    { value: "upload", label: "Upload New File" },
                    { value: "library", label: "Choose from Library" },
                ]}
            />
            {mode === "upload" ? (
                <Dropzone
                    accept={ACCEPT[type]}
                    hint={HINT[type]}
                    selectedName={selectedName}
                    uploading={uploading}
                    onFile={handleFile}
                />
            ) : (
                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="w-full text-left bg-surface border border-outline-variant rounded-lg px-md py-sm text-body-md font-body text-on-surface hover:border-primary transition-colors"
                >
                    {selectedName ?? "Choose from Library"}
                </button>
            )}
            {optional && selectedName && (
                <button
                    type="button"
                    onClick={handleClear}
                    className="mt-sm text-label-md font-body text-secondary hover:text-primary transition-colors"
                >
                    Clear selection
                </button>
            )}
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
