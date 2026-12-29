import { createContext } from "react"
import type { CalibrationMeta } from "../components/run-form/CalibrationStepField"

export interface RunDraftState {
    draftId: string | null
    bookRef: string | null
    bookName: string | null
    bookFormat: string | null
    calibrationRef: string | null
    calibrationName: string | null
    calibrationMeta: CalibrationMeta | null
    version: number
}

export interface RunDraftContextValue {
    draft: RunDraftState
    setDraftId: (draftId: string | null) => void
    setBook: (book: {
        ref: string | null
        name: string | null
        format: string | null
        draftId?: string | null
        keepCalibration?: boolean
    }) => void
    setCalibration: (calibration: {
        ref: string | null
        name: string | null
        meta?: CalibrationMeta | null
        draftId?: string | null
    }) => void
    prefillDraft: (next: Omit<RunDraftState, "version">) => void
    clearDraft: () => void
}

export const EMPTY_RUN_DRAFT: RunDraftState = {
    draftId: null,
    bookRef: null,
    bookName: null,
    bookFormat: null,
    calibrationRef: null,
    calibrationName: null,
    calibrationMeta: null,
    version: 0,
}

export const RunDraftContext = createContext<RunDraftContextValue | null>(null)
