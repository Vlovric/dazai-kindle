import { useEffect, useState } from "react"
import { ApiError } from "../api/client"
import { getClippings, openClippings } from "../api/clippings"
import { ErrorBanner } from "../components/ErrorBanner"
import { formatDateTime } from "../utils/formatDate"

export function ClippingsFile() {
    const [name, setName] = useState<string | null>(null)
    const [uploadedAt, setUploadedAt] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [opening, setOpening] = useState(false)
    const [openError, setOpenError] = useState<string | null>(null)

    useEffect(() => {
        getClippings()
            .then((res) => {
                setName(res.name)
                setUploadedAt(res.uploadedAt)
                setLoadError(null)
            })
            .catch((e) => {
                setName(null)
                setUploadedAt(null)
                if (!(e instanceof ApiError && e.status === 404)) {
                    setLoadError(e instanceof Error ? e.message : "Failed to load clippings info")
                }
            })
            .finally(() => setLoading(false))
    }, [])

    async function handleOpen() {
        setOpening(true)
        setOpenError(null)
        try {
            await openClippings()
        } catch (e) {
            setOpenError(e instanceof Error ? e.message : "Failed to open folder")
        } finally {
            setOpening(false)
        }
    }

    return (
        <main className="max-w-[600px] mx-auto px-lg py-xl">
            <h2 className="font-headline text-headline-md text-primary mb-lg">Clippings file</h2>

            {loading && <p className="font-body text-body-md text-secondary">Loading…</p>}

            {!loading && loadError && (
                <ErrorBanner
                    title="Failed to load clippings file"
                    message={loadError}
                />
            )}

            {!loading && !loadError && !uploadedAt && (
                <p className="font-body text-body-md text-secondary">No clippings file has been uploaded yet.</p>
            )}

            {!loading && !loadError && uploadedAt && (
                <>
                    <p className="font-body text-body-md text-on-surface mb-lg">
                        <span className="font-medium text-primary">{name}</span> · Uploaded {formatDateTime(uploadedAt)}
                    </p>
                    <button
                        type="button"
                        onClick={handleOpen}
                        disabled={opening}
                        className="bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-label-md font-body text-primary hover:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                        {opening ? "Opening…" : "Open in filesystem"}
                    </button>
                    {openError && (
                        <ErrorBanner
                            title="Failed to open folder"
                            message={openError}
                            onDismiss={() => setOpenError(null)}
                            className="mt-md"
                        />
                    )}
                </>
            )}
        </main>
    )
}
