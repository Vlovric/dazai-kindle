import { useEffect, useState } from "react"

export type Theme = "light" | "dark"

const STORAGE_KEY = "dazaikindle.theme"

function readStoredTheme(): Theme | null {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY)
        return stored === "light" || stored === "dark" ? stored : null
    } catch {
        return null
    }
}

function systemTheme(): Theme {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return "light"
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(() => readStoredTheme() ?? systemTheme())

    useEffect(() => {
        document.documentElement.classList.toggle("dark", theme === "dark")
    }, [theme])

    useEffect(() => {
        if (typeof window.matchMedia !== "function") return
        const media = window.matchMedia("(prefers-color-scheme: dark)")
        function handleSystemChange(e: MediaQueryListEvent) {
            if (!readStoredTheme()) {
                setTheme(e.matches ? "dark" : "light")
            }
        }
        media.addEventListener("change", handleSystemChange)
        return () => media.removeEventListener("change", handleSystemChange)
    }, [])

    function toggleTheme() {
        setTheme((prev) => {
            const next: Theme = prev === "dark" ? "light" : "dark"
            try {
                window.localStorage.setItem(STORAGE_KEY, next)
            } catch {
                // Ignore storage errors (e.g. private browsing)
            }
            return next
        })
    }

    return { theme, toggleTheme }
}
