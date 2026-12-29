import { useState, type ReactNode } from "react"

export function AdvancedOptions({
    summary,
    activeCount = 0,
    children,
}: {
    summary?: string
    activeCount?: number
    children: ReactNode
}) {
    const [open, setOpen] = useState(false)

    return (
        <div className="mb-lg bg-surface-container-lowest border border-outline-variant rounded-lg">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-md px-md py-sm text-left hover:bg-surface-container-low/60 rounded-lg transition-colors cursor-pointer"
            >
                <div className="flex items-center gap-sm min-w-0">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden="true"
                        className={`w-4 h-4 text-secondary transition-transform shrink-0 ${open ? "rotate-90" : ""}`}
                    >
                        <path
                            fillRule="evenodd"
                            d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                            clipRule="evenodd"
                        />
                    </svg>
                    <span className="font-body text-label-md text-on-surface">Advanced options</span>
                    {!open && activeCount > 0 && (
                        <span className="px-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-label-sm font-body">
                            {activeCount} active
                        </span>
                    )}
                </div>
                {!open && summary && (
                    <span className="font-body text-label-sm text-secondary truncate">
                        {summary}
                    </span>
                )}
            </button>

            {open && (
                <div className="border-t border-outline-variant px-md py-md flex flex-col gap-md">
                    {children}
                </div>
            )}
        </div>
    )
}
