import { useEffect, useMemo, useRef, useState, type DragEvent } from "react"
import { listFiles, uploadArtifact } from "../../api/files"
import { ErrorBanner } from "../ErrorBanner"
import {
    getLastUsedTemplate,
    setLastUsedTemplate,
    type TemplateKind,
} from "../../utils/templatePreferences"

const CHIP_THRESHOLD = 5

async function fetchAllTemplateNames(type: TemplateKind): Promise<string[]> {
    const first = await listFiles(type, "", 0)
    const names = first.files.map((f) => f.name)
    for (let page = 1; page < first.totalPages; page++) {
        const next = await listFiles(type, "", page)
        names.push(...next.files.map((f) => f.name))
    }
    return names
}

/**
 * Compact inline template selector (chips for small libraries, dropdown for
 * larger ones) + "+ Upload" button. Automatically selects the last-used
 * template (persisted per template kind in localStorage) or the sole template
 * when only one exists, eliminating the ModeToggle -> Modal -> Confirm flow.
 */
export function TemplateSelector({
    type,
    value,
    onChange,
    externalTemplateName,
}: {
    type: TemplateKind
    value: string | null
    onChange: (name: string | null) => void
    externalTemplateName?: string | null
}) {
    const inputRef = useRef<HTMLInputElement>(null)

    const [templates, setTemplates] = useState<string[]>([])
    const [loadedType, setLoadedType] = useState<TemplateKind | null>(null)
    const [uploading, setUploading] = useState(false)
    const [dragActive, setDragActive] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const loading = loadedType !== type

    useEffect(() => {
        let cancelled = false

        fetchAllTemplateNames(type)
            .then((names) => {
                if (cancelled) return
                setTemplates(names)
                setError(null)

                const lastUsed = getLastUsedTemplate(type)
                if (lastUsed && names.includes(lastUsed)) {
                    onChange(lastUsed)
                } else if (names.length === 1) {
                    setLastUsedTemplate(type, names[0])
                    onChange(names[0])
                } else {
                    onChange(null)
                }
            })
            .catch((e) => {
                if (cancelled) return
                setError(e instanceof Error ? e.message : "Failed to load templates")
            })
            .finally(() => {
                if (!cancelled) setLoadedType(type)
            })

        return () => {
            cancelled = true
        }
    }, [type, onChange])

    const displayedTemplates = useMemo(() => {
        if (externalTemplateName && !templates.includes(externalTemplateName)) {
            return [externalTemplateName, ...templates]
        }
        return templates
    }, [templates, externalTemplateName])

    function selectTemplate(name: string) {
        setError(null)
        setLastUsedTemplate(type, name)
        onChange(name)
    }

    async function handleUploadFile(file: File) {
        setUploading(true)
        setError(null)
        try {
            const response = await uploadArtifact(type, file)
            setTemplates((prev) =>
                prev.includes(response.name) ? prev : [response.name, ...prev]
            )
            setLastUsedTemplate(type, response.name)
            onChange(response.name)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Template upload failed")
        } finally {
            setUploading(false)
        }
    }

    function handleDrop(e: DragEvent<HTMLDivElement>) {
        // Let multi-file drops bubble up to the page-level handler (e.g. book + clippings)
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

    const emptyLabel =
        type === "headingsTemplate"
            ? "No headings templates saved yet (filename must end in \"_h.ftl\")"
            : "No output templates saved yet (.ftl)"

    const uploadButton = (
        <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-xs px-md py-xs rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
        >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
            </svg>
            <span>{uploading ? "Uploading…" : "Upload"}</span>
        </button>
    )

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
            className={`rounded-lg transition-colors ${dragActive ? "ring-2 ring-primary bg-secondary-container/30 p-xs -m-xs" : ""}`}
        >
            <input
                ref={inputRef}
                type="file"
                accept=".ftl"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                        void handleUploadFile(file)
                    }
                    e.target.value = ""
                }}
            />

            {loading ? (
                <div className="flex items-center justify-between gap-md bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm">
                    <span className="font-body text-body-md text-secondary">Loading templates…</span>
                </div>
            ) : displayedTemplates.length === 0 ? (
                <div className="flex items-center justify-between gap-md bg-surface-container-lowest border border-dashed border-outline-variant rounded-lg px-md py-sm">
                    <span className="font-body text-body-md text-secondary">{emptyLabel}</span>
                    {uploadButton}
                </div>
            ) : displayedTemplates.length <= CHIP_THRESHOLD ? (
                <div className="flex flex-wrap items-center gap-sm" role="radiogroup" aria-label="Template selection">
                    {displayedTemplates.map((name) => {
                        const selected = value === name
                        return (
                            <button
                                key={name}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => selectTemplate(name)}
                                className={`inline-flex items-center gap-xs px-md py-xs rounded-lg border text-label-md font-body transition-colors cursor-pointer ${selected
                                    ? "bg-primary text-on-primary border-primary"
                                    : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary"
                                    }`}
                            >
                                {selected && (
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 shrink-0">
                                        <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
                                    </svg>
                                )}
                                <span>{name}</span>
                            </button>
                        )
                    })}
                    {uploadButton}
                </div>
            ) : (
                <div className="flex items-center gap-sm">
                    <select
                        aria-label="Select template"
                        value={value ?? ""}
                        onChange={(e) => {
                            if (e.target.value) {
                                selectTemplate(e.target.value)
                            }
                        }}
                        className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-body-md font-body text-on-surface focus:outline-none focus:border-primary"
                    >
                        {!value && <option value="" disabled>Select a template…</option>}
                        {displayedTemplates.map((name) => (
                            <option key={name} value={name}>{name}</option>
                        ))}
                    </select>
                    {uploadButton}
                </div>
            )}

            {error && (
                <ErrorBanner
                    title="Template error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="mt-sm"
                />
            )}
        </div>
    )
}
