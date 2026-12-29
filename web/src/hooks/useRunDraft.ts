import { useContext } from "react"
import { RunDraftContext, type RunDraftContextValue } from "../context/runDraftContext"

export function useRunDraft(): RunDraftContextValue {
    const ctx = useContext(RunDraftContext)
    if (!ctx) {
        throw new Error("useRunDraft must be used within RunDraftProvider")
    }
    return ctx
}
