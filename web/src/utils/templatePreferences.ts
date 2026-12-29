export type TemplateKind = "template" | "headingsTemplate"

const STORAGE_KEY: Record<TemplateKind, string> = {
    template: "dazaikindle.lastTemplate.output",
    headingsTemplate: "dazaikindle.lastTemplate.heading",
}

export function getLastUsedTemplate(kind: TemplateKind): string | null {
    try {
        return window.localStorage.getItem(STORAGE_KEY[kind])
    } catch {
        return null
    }
}

export function setLastUsedTemplate(kind: TemplateKind, name: string): void {
    try {
        window.localStorage.setItem(STORAGE_KEY[kind], name)
    } catch {
        // Ignore storage errors (e.g. private browsing / quota exceeded)
    }
}
