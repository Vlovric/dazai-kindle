import type { StatsResponse } from "../dto/stats"
import { formatDateTime } from "../utils/formatDate"

function plural(value: number, unit: string): string {
    return `${value} ${unit}${value === 1 ? "" : "s"}`
}

function formatLastRun(iso: string | null): string {
    if (!iso) return "Never"
    const diffMs = Math.max(0, Date.now() - new Date(iso).getTime())
    const totalHours = Math.floor(diffMs / 3_600_000)
    const totalDays = Math.floor(totalHours / 24)

    if (totalDays > 30) {
        const months = Math.floor(totalDays / 30)
        const weeks = Math.floor((totalDays % 30) / 7)
        return weeks > 0
            ? `${plural(months, "Month")}, ${plural(weeks, "Week")} Ago`
            : `${plural(months, "Month")} Ago`
    }

    if (totalDays > 7) {
        const weeks = Math.floor(totalDays / 7)
        const days = totalDays % 7
        return days > 0
            ? `${plural(weeks, "Week")}, ${plural(days, "Day")} Ago`
            : `${plural(weeks, "Week")} Ago`
    }

    if (totalHours > 24) {
        const days = Math.floor(totalHours / 24)
        const hours = totalHours % 24
        return hours > 0
            ? `${plural(days, "Day")}, ${plural(hours, "Hour")} Ago`
            : `${plural(days, "Day")} Ago`
    }

    if (totalHours === 0) {
        const minutes = Math.floor(diffMs / 60_000)
        return minutes < 1 ? "Just now" : `${plural(minutes, "Minute")} Ago`
    }

    return `${plural(totalHours, "Hour")} Ago`
}

function Stat({ label, value, title }: { label: string; value: string; title?: string }) {
    return (
        <div>
            <p className="text-label-sm font-body text-secondary uppercase tracking-wide">{label}</p>
            <p className="text-headline-md font-headline text-primary" title={title}>{value}</p>
        </div>
    )
}

export function StatsBar({ stats }: { stats: StatsResponse }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-xl bg-surface-container-low border border-outline-variant rounded-lg px-xl py-lg">
            <Stat label="Total" value={`${stats.highlightCount} Highlights`} />
            <div className="hidden md:block w-px h-12 bg-outline-variant" />
            <Stat label="Library" value={`${stats.entryCount} entries`} />
            <div className="hidden md:block w-px h-12 bg-outline-variant" />
            <Stat
                label="Last run"
                value={formatLastRun(stats.lastRunTime)}
                title={stats.lastRunTime ? formatDateTime(stats.lastRunTime) : undefined}
            />
        </div>
    )
}
