import { useCallback, useMemo, useState, type ReactNode } from "react"
import {
    EMPTY_RUN_DRAFT,
    RunDraftContext,
    type RunDraftContextValue,
    type RunDraftState,
} from "./runDraftContext"

/**
 * Preserves the currently selected book, active draftId, and calibration across
 * Full Run, Headings Only, and Calibrate screens so switching modes never forces
 * the user to re-upload the same book. Also allows BookDetail's 1-click "Re-run"
 * to pre-fill the run form cleanly.
 */
export function RunDraftProvider({ children }: { children: ReactNode }) {
    const [draft, setDraft] = useState<RunDraftState>(EMPTY_RUN_DRAFT)

    const setDraftId = useCallback((draftId: string | null) => {
        setDraft((prev) => (prev.draftId === draftId ? prev : { ...prev, draftId }))
    }, [])

    const setBook: RunDraftContextValue["setBook"] = useCallback((book) => {
        setDraft((prev) => {
            const isKindleBinary = book.format === ".azw3" || book.format === ".mobi"
            const changedBook = book.ref !== prev.bookRef
            const shouldClearCalib = isKindleBinary || (changedBook && !book.keepCalibration)
            return {
                ...prev,
                draftId: book.draftId !== undefined ? book.draftId : prev.draftId,
                bookRef: book.ref,
                bookName: book.name,
                bookFormat: book.format,
                calibrationRef: shouldClearCalib ? null : prev.calibrationRef,
                calibrationName: shouldClearCalib ? null : prev.calibrationName,
                calibrationMeta: shouldClearCalib ? null : prev.calibrationMeta,
                version: prev.version + 1,
            }
        })
    }, [])

    const setCalibration: RunDraftContextValue["setCalibration"] = useCallback((calibration) => {
        setDraft((prev) => ({
            ...prev,
            draftId: calibration.draftId !== undefined ? calibration.draftId : prev.draftId,
            calibrationRef: calibration.ref,
            calibrationName: calibration.name,
            calibrationMeta: calibration.meta ?? null,
            version: prev.version + 1,
        }))
    }, [])

    const prefillDraft: RunDraftContextValue["prefillDraft"] = useCallback((next) => {
        setDraft((prev) => ({
            ...next,
            version: prev.version + 1,
        }))
    }, [])

    const clearDraft = useCallback(() => {
        setDraft((prev) => ({
            ...EMPTY_RUN_DRAFT,
            version: prev.version + 1,
        }))
    }, [])

    const value = useMemo<RunDraftContextValue>(
        () => ({ draft, setDraftId, setBook, setCalibration, prefillDraft, clearDraft }),
        [draft, setDraftId, setBook, setCalibration, prefillDraft, clearDraft]
    )

    return <RunDraftContext.Provider value={value}>{children}</RunDraftContext.Provider>
}
