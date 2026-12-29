import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { RunModeSwitcher } from "../../components/run-form/RunModeSwitcher"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField } from "../../components/run-form/ArtifactField"
import { CalibrationStepField } from "../../components/run-form/CalibrationStepField"
import { TemplateSelector } from "../../components/run-form/TemplateSelector"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { ErrorBanner } from "../../components/ErrorBanner"
import { Toast } from "../../components/Toast"
import { useRunDraft } from "../../hooks/useRunDraft"
import { executeHeadings } from "../../api/execute"
import type { ApplyCalibrationResponse } from "../../dto/files"
import { setLastUsedTemplate } from "../../utils/templatePreferences"

export function HeadingsRun() {
    const navigate = useNavigate()
    const { draft, setDraftId, setBook, setCalibration, clearDraft } = useRunDraft()

    const [headingsTemplateRef, setHeadingsTemplateRef] = useState<string | null>(null)
    const [debugMode, setDebugMode] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [toastMessage, setToastMessage] = useState<string | null>(null)

    const isKindleBinary = draft.bookFormat === ".azw3" || draft.bookFormat === ".mobi"
    const canExtract = Boolean(draft.bookRef && headingsTemplateRef) && !submitting

    function handleCalibrationApplied(result: ApplyCalibrationResponse) {
        setCalibration({
            ref: result.draftId,
            name: result.name,
            draftId: result.draftId,
            meta: {
                pointsUsed: result.pointsUsed,
                rmseLocations: result.rmseLocations,
                highRmseWarning: result.highRmseWarning,
            },
        })
        setToastMessage(`Calibration applied (${result.pointsUsed} locations)`)
    }

    async function handleExtract() {
        if (!draft.bookRef || !headingsTemplateRef) {
            return
        }
        setSubmitting(true)
        setError(null)
        try {
            setLastUsedTemplate("headingsTemplate", headingsTemplateRef)
            const res = await executeHeadings({
                bookRef: draft.bookRef,
                calibrationRef: isKindleBinary ? undefined : (draft.calibrationRef ?? undefined),
                headingsTemplateRef,
                debugMode,
            })
            clearDraft()
            navigate(`/library/${encodeURIComponent(res.runName)}`, {
                state: { justCompleted: "headings" },
            })
        } catch (e) {
            setError(e instanceof Error ? e.message : "Run failed")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main className="max-w-[800px] mx-auto px-lg py-lg">
            <div className="flex flex-wrap items-center justify-between gap-md mb-md">
                <h2 className="font-headline text-headline-md text-primary">Configure New Headings Only Run</h2>
                <RunModeSwitcher />
            </div>

            {error && (
                <ErrorBanner
                    title="Headings run error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="mb-md"
                />
            )}

            <RunStep step={1} label="Select Book">
                <ArtifactField
                    type="book"
                    draftId={draft.draftId}
                    selectedName={draft.bookName}
                    selectedFormat={draft.bookFormat}
                    onSelected={(sel) => {
                        setError(null)
                        setBook(sel)
                    }}
                    onClear={() => setBook({ ref: null, name: null, format: null })}
                />
            </RunStep>

            <RunStep step={2} label="Calibration File (Optional)">
                <CalibrationStepField
                    bookRef={draft.bookRef}
                    bookName={draft.bookName}
                    bookFormat={draft.bookFormat}
                    draftId={draft.draftId}
                    calibrationRef={draft.calibrationRef}
                    calibrationName={draft.calibrationName}
                    calibrationMeta={draft.calibrationMeta}
                    onDraftIdResolved={setDraftId}
                    onCalibrationSelected={(sel) => setCalibration(sel)}
                    onCalibrationApplied={handleCalibrationApplied}
                    onCalibrationCleared={() => setCalibration({ ref: null, name: null, meta: null })}
                />
            </RunStep>

            <RunStep step={3} label="Headings Output Template">
                <TemplateSelector
                    type="headingsTemplate"
                    value={headingsTemplateRef}
                    onChange={setHeadingsTemplateRef}
                />
            </RunStep>

            <AdvancedOptions summary="Debug Mode" activeCount={debugMode ? 1 : 0}>
                <div className="flex items-center justify-between gap-md">
                    <div>
                        <p className="font-body text-label-md text-on-surface">Debug Mode</p>
                        <p className="font-body text-label-sm text-secondary">
                            Include diagnostic details in the run output
                        </p>
                    </div>
                    <ToggleSwitch checked={debugMode} onChange={setDebugMode} />
                </div>
            </AdvancedOptions>

            <button
                onClick={handleExtract}
                disabled={!canExtract}
                className="w-full bg-primary text-on-primary rounded-lg py-sm px-md text-label-md font-body transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
                {submitting ? "Extracting…" : "Extract"}
            </button>

            {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
        </main>
    )
}
