import { useEffect } from "react"
import { CalibrationEditor } from "./CalibrationEditor"
import type { ApplyCalibrationResponse } from "../../dto/files"

export function CalibrationDrawer({
    bookRef,
    bookName,
    draftId,
    calibrationRef,
    onDraftIdResolved,
    onApplied,
    onClose,
}: {
    bookRef: string
    bookName?: string | null
    draftId: string | null
    calibrationRef: string | null
    onDraftIdResolved: (draftId: string) => void
    onApplied: (result: ApplyCalibrationResponse) => void
    onClose: () => void
}) {
    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") {
                onClose()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [onClose])

    return (
        <div
            className="fixed inset-0 z-50 flex justify-end bg-inverse-surface/40"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="In-browser EPUB calibration"
        >
            <div
                className="w-full max-w-[680px] h-full bg-surface-container-lowest border-l border-outline-variant shadow-xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between gap-md px-lg py-md border-b border-outline-variant">
                    <div className="min-w-0">
                        <h3 className="font-headline text-headline-md text-primary">Calibrate EPUB</h3>
                        {bookName && (
                            <p className="font-body text-label-md text-secondary truncate">{bookName}</p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close calibration drawer"
                        className="text-secondary hover:text-primary text-body-lg font-body px-sm py-xs cursor-pointer"
                    >
                        ✕
                    </button>
                </div>
                <div className="flex-1 min-h-0 px-lg py-md">
                    <CalibrationEditor
                        bookRef={bookRef}
                        draftId={draftId}
                        calibrationRef={calibrationRef}
                        mode="drawer"
                        onDraftIdResolved={onDraftIdResolved}
                        onApplied={onApplied}
                        onCancel={onClose}
                    />
                </div>
            </div>
        </div>
    )
}
