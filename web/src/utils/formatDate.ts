// European/Croatian format: day/month/year, 24h clock, no leading zeros on
// the date (e.g. 8/7/2026 10:37) - independent of the browser's own locale.
export function formatDateTime(iso: string): string {
    const date = new Date(iso)
    const day = date.getDate()
    const month = date.getMonth() + 1
    const year = date.getFullYear()
    const hours = String(date.getHours()).padStart(2, "0")
    const minutes = String(date.getMinutes()).padStart(2, "0")
    return `${day}/${month}/${year} ${hours}:${minutes}`
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
    const timestamp = new Date(iso).getTime()
    if (Number.isNaN(timestamp)) {
        return ""
    }
    const seconds = Math.max(0, Math.floor((now.getTime() - timestamp) / 1000))
    if (seconds < 60) {
        return "just now"
    }
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) {
        return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`
    }
    const hours = Math.floor(minutes / 60)
    if (hours < 24) {
        return hours === 1 ? "1 hour ago" : `${hours} hours ago`
    }
    const days = Math.floor(hours / 24)
    if (days < 30) {
        return days === 1 ? "1 day ago" : `${days} days ago`
    }
    const months = Math.floor(days / 30)
    if (months < 12) {
        return months === 1 ? "1 month ago" : `${months} months ago`
    }
    const years = Math.floor(months / 12)
    return years === 1 ? "1 year ago" : `${years} years ago`
}
