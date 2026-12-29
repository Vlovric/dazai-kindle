import { useRef, useState, type DragEvent } from "react"

export function Dropzone({
    accept,
    hint,
    selectedName,
    selectedBadge,
    uploading,
    onFile,
}: {
    accept: string
    hint: string
    selectedName: string | null
    selectedBadge?: string | null
    uploading: boolean
    onFile: (file: File) => void
}) {
    const inputRef = useRef<HTMLInputElement>(null)
    const [dragActive, setDragActive] = useState(false)

    function handleDrop(e: DragEvent<HTMLDivElement>) {
        // Let multi-file drops bubble up to the page-level multi-file drop handler
        if (e.dataTransfer.files.length > 1) {
            setDragActive(false)
            return
        }
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        const file = e.dataTransfer.files?.[0]
        if (file) {
            onFile(file)
        }
    }

    return (
        <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
                if (e.dataTransfer.items.length <= 1) {
                    e.preventDefault()
                    setDragActive(true)
                }
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-xs border-2 border-dashed rounded-lg py-md px-lg cursor-pointer transition-colors bg-surface-container-lowest ${dragActive
                ? "border-primary bg-secondary-container/40"
                : selectedName
                    ? "border-primary/50 hover:border-primary"
                    : "border-outline-variant hover:border-primary"
                }`}
        >
            <input
                ref={inputRef}
                type="file"
                accept={accept}
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                        onFile(file)
                    }
                    e.target.value = ""
                }}
            />
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                aria-hidden="true"
                className={`w-6 h-6 ${selectedName ? "text-primary" : "text-secondary"}`}
            >
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                />
            </svg>
            {selectedName ? (
                <div className="flex items-center gap-sm flex-wrap justify-center">
                    <p className="font-body text-body-md font-medium text-primary">
                        {uploading ? "Uploading…" : selectedName}
                    </p>
                    {!uploading && selectedBadge && (
                        <span className="px-xs py-0.5 rounded bg-secondary-container text-on-secondary-container text-label-sm font-body uppercase">
                            {selectedBadge.replace(/^\./, "")}
                        </span>
                    )}
                </div>
            ) : (
                <p className="font-body text-body-md text-secondary text-center">
                    {uploading ? "Uploading…" : hint}
                </p>
            )}
        </div>
    )
}
