import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { RunModeSwitcher } from "../../components/run-form/RunModeSwitcher"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField } from "../../components/run-form/ArtifactField"
import { CalibrationEditor } from "../../components/run-form/CalibrationEditor"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { ErrorBanner } from "../../components/ErrorBanner"
import { useRunDraft } from "../../hooks/useRunDraft"
import { executeCalibration } from "../../api/execute"
import type { ApplyCalibrationResponse } from "../../dto/files"
import { saveFile } from "../../utils/saveFile"

export function CalibrationRun() {
    const navigate = useNavigate()
    const { draft, setDraftId, setBook, setCalibration } = useRunDraft()

    const [debugMode, setDebugMode] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [saved, setSaved] = useState(false)

    const isKindleBinary = draft.bookFormat === ".azw3" || draft.bookFormat === ".mobi"

    function handleAppliedAndContinue(result: ApplyCalibrationResponse, target: "full" | "headings") {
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
        navigate(target === "full" ? "/new-run/full" : "/new-run/headings")
    }

    async function handleGenerateTemplate() {
        if (!draft.bookRef) return
        setSubmitting(true)
        setError(null)
        setSaved(false)
        try {
            const { blob, filename } = await executeCalibration({ bookRef: draft.bookRef, debugMode })
            await saveFile(blob, filename)
            setSaved(true)
        } catch (e) {
            setError(e instanceof Error ? e.message : "Run failed")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main className="max-w-[800px] mx-auto px-lg py-lg">
            <div className="flex flex-wrap items-center justify-between gap-md mb-md">
                <h2 className="font-headline text-headline-md text-primary">Calibrate Book (EPUB)</h2>
                <RunModeSwitcher />
            </div>

            {error && (
                <ErrorBanner
                    title="Calibration error"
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
                        setBook(sel)
                        setSaved(false)
                        setError(null)
                    }}
                    onClear={() => {
                        setBook({ ref: null, name: null, format: null })
                        setSaved(false)
                    }}
                />
                {isKindleBinary && (
                    <div className="mt-sm bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm">
                        <p className="font-body text-label-md text-secondary">
                            Note: Calibration is not required for AZW3/MOBI files — exact Kindle locations are read directly during Full Run and Headings Only runs. You can still inspect headings or download a `.txt` template below.
                        </p>
                    </div>
                )}
            </RunStep>

            {draft.bookRef && (
                <RunStep step={2} label="Enter Kindle Locations">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-md">
                        <CalibrationEditor
                            bookRef={draft.bookRef}
                            draftId={draft.draftId}
                            calibrationRef={draft.calibrationRef}
                            mode="standalone"
                            onDraftIdResolved={setDraftId}
                            onAppliedAndContinue={handleAppliedAndContinue}
                        />
                    </div>
                </RunStep>
            )}

            <AdvancedOptions summary="CLI template export & Debug Mode" activeCount={debugMode ? 1 : 0}>
                <div className="flex items-center justify-between gap-md">
                    <div>
                        <p className="font-body text-label-md text-on-surface">Debug Mode</p>
                        <p className="font-body text-label-sm text-secondary">
                            Include diagnostic details when generating a blank calibration template
                        </p>
                    </div>
                    <ToggleSwitch checked={debugMode} onChange={setDebugMode} />
                </div>
                {draft.bookRef && (
                    <div className="pt-xs border-t border-outline-variant flex items-center justify-between gap-md">
                        <p className="font-body text-label-sm text-secondary">
                            Need a blank `.txt` template generated via the full CLI pipeline?
                        </p>
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={handleGenerateTemplate}
                            className="px-md py-xs rounded-md border border-outline-variant text-label-md font-body text-primary hover:border-primary hover:bg-surface-container-low transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                            {submitting ? "Generating…" : "Generate blank .txt"}
                        </button>
                    </div>
                )}
            </AdvancedOptions>

            {saved && (
                <div className="mt-md bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm">
                    <p className="font-body text-label-md text-on-surface">
                        Calibration template downloaded.
                    </p>
                </div>
            )}
        </main>
    )
}
