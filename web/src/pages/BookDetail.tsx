import { useEffect, useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { deleteArtifacts, exportArtifacts, getRunDetail, openArtifact } from "../api/runs"
import type { ArtifactKey, RunDetail } from "../dto/runs"
import { ArtifactRow } from "../components/ArtifactRow"
import { SelectionActionBar } from "../components/SelectionActionBar"
import { ConfirmDialog } from "../components/ConfirmDialog"
import { ErrorBanner } from "../components/ErrorBanner"
import { Toast } from "../components/Toast"
import { useRunDraft } from "../hooks/useRunDraft"
import { saveFile } from "../utils/saveFile"
import { formatDateTime } from "../utils/formatDate"

const ARTIFACT_ORDER: ArtifactKey[] = ["book", "calibration", "output", "headingsOutput", "debugRun"]

const ARTIFACT_LABELS: Record<ArtifactKey, string> = {
    book: "Book",
    calibration: "Calibration file",
    output: "Output",
    headingsOutput: "Headings only output",
    debugRun: "Debug run",
}

interface BookDetailLocationState {
    justCompleted?: "full" | "headings"
}

export function BookDetail() {
    const { name } = useParams<{ name: string }>()
    const navigate = useNavigate()
    const location = useLocation()
    const { prefillDraft } = useRunDraft()
    const justCompleted = (location.state as BookDetailLocationState | null)?.justCompleted ?? null

    const [run, setRun] = useState<RunDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState<string | null>(null)

    const [selected, setSelected] = useState<Set<ArtifactKey>>(new Set())
    const [confirmingDelete, setConfirmingDelete] = useState(false)
    const [busy, setBusy] = useState(false)
    const [quickActionBusy, setQuickActionBusy] = useState<"copy" | "download" | "open" | null>(null)
    const [actionError, setActionError] = useState<string | null>(null)
    const [toastMessage, setToastMessage] = useState<string | null>(null)

    useEffect(() => {
        if (!name) {
            return
        }
        getRunDetail(name)
            .then((res) => {
                setRun(res)
                setSelected(new Set())
                setLoadError(null)
            })
            .catch((e) => setLoadError(e instanceof Error ? e.message : "Failed to load run"))
            .finally(() => setLoading(false))
    }, [name])

    function toggleSelected(key: ArtifactKey) {
        setSelected((prev) => {
            const next = new Set(prev)
            if (next.has(key)) {
                next.delete(key)
            } else {
                next.add(key)
            }
            return next
        })
    }

    function primaryMarkdownKey(): ArtifactKey | null {
        if (!run) return null
        if (justCompleted === "headings" && run.artifacts.headingsOutput) {
            return "headingsOutput"
        }
        if (run.artifacts.output) return "output"
        if (run.artifacts.headingsOutput) return "headingsOutput"
        return null
    }

    async function handleCopyMarkdown() {
        const key = primaryMarkdownKey()
        if (!name || !key) return
        setQuickActionBusy("copy")
        setActionError(null)
        try {
            const { blob } = await exportArtifacts(name, [key])
            const text = await blob.text()
            await navigator.clipboard.writeText(text)
            setToastMessage("Copied Markdown to clipboard")
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to copy Markdown")
        } finally {
            setQuickActionBusy(null)
        }
    }

    async function handleDownloadMarkdown() {
        const key = primaryMarkdownKey()
        if (!name || !key) return
        setQuickActionBusy("download")
        setActionError(null)
        try {
            const { blob, filename } = await exportArtifacts(name, [key])
            await saveFile(blob, filename)
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to download Markdown")
        } finally {
            setQuickActionBusy(null)
        }
    }

    async function handleOpenFolder() {
        if (!name || !run) return
        const targetKey = primaryMarkdownKey() ?? ARTIFACT_ORDER.find((k) => run.artifacts[k])
        if (!targetKey) return
        setQuickActionBusy("open")
        setActionError(null)
        try {
            await openArtifact(name, targetKey)
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to open folder")
        } finally {
            setQuickActionBusy(null)
        }
    }

    function handleRerun() {
        if (!run || !run.artifacts.book) return
        const bookFormat = run.artifacts.book.format.toLowerCase()
        const isEpub = bookFormat === ".epub"
        const hasCalibration = isEpub && Boolean(run.artifacts.calibration)

        prefillDraft({
            draftId: null,
            bookRef: run.name,
            bookName: run.name,
            bookFormat,
            calibrationRef: hasCalibration ? run.name : null,
            calibrationName: hasCalibration ? run.artifacts.calibration!.name : null,
            calibrationMeta: null,
        })
        navigate("/new-run/full")
    }

    async function handleOpen(key: ArtifactKey) {
        if (!name) {
            return
        }
        setActionError(null)
        try {
            await openArtifact(name, key)
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to open artifact")
        }
    }

    async function handleDelete() {
        if (!name || !run) {
            return
        }
        const keys = Array.from(selected)
        setBusy(true)
        setActionError(null)
        try {
            await deleteArtifacts(name, keys)
            setConfirmingDelete(false)
            setRun((prev) => {
                if (!prev) {
                    return prev
                }
                const artifacts = { ...prev.artifacts }
                keys.forEach((key) => delete artifacts[key])
                return { ...prev, artifacts }
            })
            setSelected(new Set())
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to delete artifacts")
        } finally {
            setBusy(false)
        }
    }

    async function handleExport() {
        if (!name) {
            return
        }
        const keys = Array.from(selected)
        setBusy(true)
        setActionError(null)
        try {
            const { blob, filename } = await exportArtifacts(name, keys)
            await saveFile(blob, filename)
        } catch (e) {
            setActionError(e instanceof Error ? e.message : "Failed to export artifacts")
        } finally {
            setBusy(false)
        }
    }

    if (loading) {
        return (
            <main className="max-w-[800px] mx-auto px-lg py-xl">
                <p className="font-body text-body-md text-secondary">Loading…</p>
            </main>
        )
    }

    if (loadError || !run) {
        return (
            <main className="max-w-[800px] mx-auto px-lg py-xl">
                <Link to="/library" className="font-body text-label-md text-secondary hover:text-primary transition-colors">
                    &larr; Back to Library
                </Link>
                <ErrorBanner
                    title="Failed to load run"
                    message={loadError ?? "Run not found"}
                    className="mt-md"
                />
            </main>
        )
    }

    const presentArtifacts = ARTIFACT_ORDER.filter((key) => run.artifacts[key])
    const markdownKey = primaryMarkdownKey()

    return (
        <main className="max-w-[800px] mx-auto px-lg py-xl">
            <Link to="/library" className="font-body text-label-md text-secondary hover:text-primary transition-colors">
                &larr; Back to Library
            </Link>

            {justCompleted && (
                <div className="mt-md bg-success/10 border border-success/40 text-on-surface rounded-lg px-md py-sm flex items-center gap-sm">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-5 h-5 text-success shrink-0">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                    </svg>
                    <p className="font-body text-label-md text-on-surface">
                        {justCompleted === "headings"
                            ? "Headings extraction complete. Your output is ready below."
                            : `Extraction complete — ${run.highlightCount} highlight${run.highlightCount === 1 ? "" : "s"} exported.`}
                    </p>
                </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-md mt-md">
                <div className="min-w-0">
                    <h2 className="font-headline text-headline-md text-primary break-words">{run.name}</h2>
                    <p className="font-body text-body-md text-secondary">{run.author}</p>
                    <div className="flex items-center gap-lg mt-sm">
                        <span className="font-body text-label-md text-secondary">{formatDateTime(run.lastModified)}</span>
                        <span className="font-body text-label-md text-secondary">{run.highlightCount} highlights</span>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-xs shrink-0">
                    {markdownKey && (
                        <>
                            <button
                                type="button"
                                disabled={quickActionBusy !== null}
                                onClick={handleCopyMarkdown}
                                className="bg-primary text-on-primary rounded-lg px-md py-sm text-label-md font-body hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                            >
                                {quickActionBusy === "copy" ? "Copying…" : "Copy Markdown"}
                            </button>
                            <button
                                type="button"
                                disabled={quickActionBusy !== null}
                                onClick={handleDownloadMarkdown}
                                className="bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                {quickActionBusy === "download" ? "Downloading…" : "Download"}
                            </button>
                        </>
                    )}
                    {presentArtifacts.length > 0 && (
                        <button
                            type="button"
                            disabled={quickActionBusy !== null}
                            onClick={handleOpenFolder}
                            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {quickActionBusy === "open" ? "Opening…" : "Open Folder"}
                        </button>
                    )}
                    {run.artifacts.book && (
                        <button
                            type="button"
                            onClick={handleRerun}
                            className="bg-secondary-container text-on-secondary-container border border-primary/20 rounded-lg px-md py-sm text-label-md font-body hover:border-primary transition-colors cursor-pointer"
                        >
                            Re-run
                        </button>
                    )}
                </div>
            </div>

            {actionError && (
                <ErrorBanner
                    title="Action failed"
                    message={actionError}
                    onDismiss={() => setActionError(null)}
                    className="mt-md"
                />
            )}

            <div className="mt-lg">
                {presentArtifacts.length === 0 && (
                    <p className="font-body text-body-md text-secondary">This run has no artifacts left.</p>
                )}

                <div className="flex flex-col gap-sm">
                    {presentArtifacts.map((key) => (
                        <ArtifactRow
                            key={key}
                            label={ARTIFACT_LABELS[key]}
                            artifact={run.artifacts[key]!}
                            selected={selected.has(key)}
                            onToggleSelect={() => toggleSelected(key)}
                            onOpen={() => handleOpen(key)}
                        />
                    ))}
                </div>
            </div>

            {selected.size > 0 && (
                <SelectionActionBar
                    count={selected.size}
                    busy={busy}
                    onClear={() => setSelected(new Set())}
                    onDelete={() => setConfirmingDelete(true)}
                    onExport={handleExport}
                />
            )}

            {confirmingDelete && (
                <ConfirmDialog
                    title="Delete artifacts"
                    message={`Delete ${selected.size} selected ${selected.size === 1 ? "artifact" : "artifacts"} from this run? This cannot be undone.`}
                    busy={busy}
                    onConfirm={handleDelete}
                    onCancel={() => setConfirmingDelete(false)}
                />
            )}

            {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
        </main>
    )
}
