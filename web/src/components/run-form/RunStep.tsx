import type { ReactNode } from "react"

export function RunStep({ step, label, action, children }: {
    step: number
    label: string
    action?: ReactNode
    children: ReactNode
}) {
    return (
        <div className="mb-lg">
            <div className="flex items-center justify-between gap-md mb-sm">
                <div className="flex items-center gap-sm min-w-0">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full border border-outline text-label-sm font-body text-primary shrink-0">
                        {step}
                    </span>
                    <h3 className="font-body text-body-lg text-on-surface">{label}</h3>
                </div>
                {action && <div className="shrink-0">{action}</div>}
            </div>
            {children}
        </div>
    )
}
