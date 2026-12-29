import { useEffect, useRef, useState, type DragEvent } from "react"
import { ApiError } from "../../api/client"
import { getClippings } from "../../api/clippings"
import { uploadClippings } from "../../api/files"
import { ErrorBanner } from "../ErrorBanner"
import { formatDateTime, formatRelativeTime } from "../../utils/formatDate"

export interface ClippingsStatus {
    name: string
    uploadedAt: string
    version?: number
}

/**
 * Clippings are full-run specific and not draft-scoped: there's a single fixed
 * clippings file on the server, always overwritten by upload. Displays the
 * currently stored filename and relative upload age inline with a 1-click
 * Replace action instead of a generic status block.
 */
export function ClippingsField({
    onRefChange,
    externalClippings,
    uploadingExternal = false,
}: {
    onRefChange: (ref: string | null) => void
    externalClippings?: ClippingsStatus | null
    uploadingExternal?: boolean
}) {
    const inputRef = useRef<HTMLInputElement>(null)

    const [fetchedInfo, setFetchedInfo] = useState<ClippingsStatus | null>(null)
    const [localUpload, setLocalUpload] = useState<{
        status: ClippingsStatus
        externalVersion: number
    } | null>(null)
    const [loading, setLoading] = useState(true)
    const [uploading, setUploading] = useState(false)
    const [dragActive, setDragActive] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        getClippings()
            .then((res) => {
                if (cancelled) return
                setFetchedInfo({ name: res.name, uploadedAt: res.uploadedAt })
                setError(null)
                onRefChange("current")
            })
            .catch((e) => {
                if (cancelled) return
                setFetchedInfo(null)
                onRefChange(null)
                if (!(e instanceof ApiError && e.status === 404)) {
                    setError(e instanceof Error ? e.message : "Failed to check clippings file")
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [onRefChange])

    const externalVersion = externalClippings?.version ?? 0
    const info: ClippingsStatus | null =
        externalClippings && (!localUpload || localUpload.externalVersion < externalVersion)
            ? externalClippings
            : (localUpload?.status ?? fetchedInfo)

    async function handleFile(file: File) {
        setUploading(true)
        setError(null)
        try {
            const response = await uploadClippings(file)
            setLocalUpload({
                status: { name: response.name, uploadedAt: response.lastModified },
                externalVersion,
            })
            onRefChange("current")
        } catch (e) {
            setError(e instanceof Error ? e.message : "Upload failed")
        } finally {
            setUploading(false)
        }
    }

    function handleDrop(e: DragEvent<HTMLDivElement>) {
        // Let multi-file drops bubble up to the Full Run page handler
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

    return (
        <div
            onDragOver={(e) => {
                if (e.dataTransfer.items.length <= 1) {
                    e.preventDefault()
                    setDragActive(true)
                }
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
        >
            <input
                ref={inputRef}
                type="file"
                accept=".txt"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                        void handleFile(file)
                    }
                    e.target.value = ""
                }}
            />

            {loading && !info ? (
                <div className="flex items-center justify-between gap-md bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm">
                    <span className="font-body text-body-md text-secondary">Checking clippings file…</span>
                </div>
            ) : info ? (
                <div
                    className={`flex items-center justify-between gap-md bg-surface-container-lowest border rounded-lg px-md py-sm transition-colors ${dragActive ? "border-primary bg-secondary-container/30" : "border-outline-variant"
                        }`}
                >
                    <div className="flex items-center gap-sm min-w-0">
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            aria-hidden="true"
                            className="w-4 h-4 text-primary shrink-0"
                        >
                            <path
                                fillRule="evenodd"
                                d="M4.5 2A1.5 1.5 0 003 3.5v13A1.5 1.5 0 004.5 18h11a1.5 1.5 0 001.5-1.5V7.621a1.5 1.5 0 00-.44-1.06l-4.12-4.122A1.5 1.5 0 0011.378 2H4.5zm2.25 8.5a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-6.5zm0 3a.75.75 0 000 1.5h6.5a.75.75 0 000-1.5h-6.5z"
                                clipRule="evenodd"
                            />
                        </svg>
                        <p className="font-body text-body-md text-on-surface truncate">
                            <span className="font-medium text-primary">{info.name}</span>
                            <span className="text-secondary mx-sm" aria-hidden="true">·</span>
                            <span
                                className="text-secondary"
                                title={formatDateTime(info.uploadedAt)}
                            >
                                {isBusy ? "Uploading…" : `uploaded ${formatRelativeTime(info.uploadedAt)}`}
                            </span>
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => inputRef.current?.click()}
                        className="px-sm py-xs rounded-md border border-outline-variant text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                        {isBusy ? "Uploading…" : "Replace"}
                    </button>
                </div>
            ) : (
                <div
                    onClick={() => inputRef.current?.click()}
                    className={`flex items-center justify-between gap-md border-2 border-dashed rounded-lg px-md py-sm cursor-pointer transition-colors ${dragActive ? "border-primary bg-secondary-container/40" : "border-outline-variant hover:border-primary"
                        }`}
                >
                    <p className="font-body text-body-md text-secondary">
                        {isBusy ? "Uploading…" : "No clippings file uploaded yet — drop My Clippings.txt here or click to upload"}
                    </p>
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                            e.stopPropagation()
                            inputRef.current?.click()
                        }}
                        className="px-md py-xs rounded-md bg-primary text-on-primary text-label-md font-body hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                        {isBusy ? "Uploading…" : "Upload"}
                    </button>
                </div>
            )}

            {error && (
                <ErrorBanner
                    title="Clippings error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="mt-sm"
                />
            )}
        </div>
    )
}
