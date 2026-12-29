import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField, type ExternalArtifactSelection } from "../../components/run-form/ArtifactField"
import { CalibrationStepField, type CalibrationMeta } from "../../components/run-form/CalibrationStepField"
import { TemplateSelector } from "../../components/run-form/TemplateSelector"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { Toast } from "../../components/Toast"
import { executeHeadings } from "../../api/execute"
import type { ApplyCalibrationResponse } from "../../dto/files"
import type { RunPrefillState } from "./FullRun"
import { setLastUsedTemplate } from "../../utils/templatePreferences"

export function HeadingsRun() {
    const navigate = useNavigate()
    const location = useLocation()
    const prefill = (location.state as RunPrefillState | null) ?? null

    const [draftId, setDraftId] = useState<string | null>(prefill?.draftId ?? null)
    const [bookRef, setBookRef] = useState<string | null>(prefill?.bookRef ?? null)
    const [bookName, setBookName] = useState<string | null>(prefill?.bookName ?? null)
    const [bookFormat, setBookFormat] = useState<string | null>(prefill?.bookFormat ?? null)
    const [calibrationRef, setCalibrationRef] = useState<string | null>(prefill?.calibrationRef ?? null)
    const [calibrationMeta, setCalibrationMeta] = useState<CalibrationMeta | null>(prefill?.calibrationMeta ?? null)
    const [headingsTemplateRef, setHeadingsTemplateRef] = useState<string | null>(null)
    const [debugMode, setDebugMode] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [toastMessage, setToastMessage] = useState<string | null>(null)

    const externalBook: ExternalArtifactSelection | null = prefill?.bookName
        ? { name: prefill.bookName, format: prefill.bookFormat ?? null, version: 1 }
        : null
    const externalCalibration: ExternalArtifactSelection | null = prefill?.calibrationRef
        ? { name: "calibration.txt", format: ".txt", version: 1 }
        : null

    const isKindleBinary = bookFormat === ".azw3" || bookFormat === ".mobi"
    const canExtract = Boolean(bookRef && headingsTemplateRef) && !submitting

    function handleBookRefChange(nextRef: string | null) {
        if (nextRef !== bookRef) {
            setCalibrationRef(null)
            setCalibrationMeta(null)
        }
        setBookRef(nextRef)
    }

    function handleBookFormatChange(format: string | null) {
        setBookFormat(format)
        if (format === ".azw3" || format === ".mobi") {
            setCalibrationRef(null)
            setCalibrationMeta(null)
        }
    }

    function handleCalibrationApplied(result: ApplyCalibrationResponse) {
        setDraftId(result.draftId)
        setCalibrationRef(result.draftId)
        setCalibrationMeta({
            pointsUsed: result.pointsUsed,
            rmseLocations: result.rmseLocations,
            highRmseWarning: result.highRmseWarning,
        })
        setToastMessage(`Calibration applied (${result.pointsUsed} locations)`)
    }

    async function handleExtract() {
        if (!bookRef || !headingsTemplateRef) {
            return
        }
        setSubmitting(true)
        setError(null)
        try {
            setLastUsedTemplate("headingsTemplate", headingsTemplateRef)
            await executeHeadings({
                bookRef,
                calibrationRef: isKindleBinary ? undefined : (calibrationRef ?? undefined),
                headingsTemplateRef,
                debugMode,
            })
            navigate("/library")
        } catch (e) {
            setError(e instanceof Error ? e.message : "Run failed")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main className="max-w-[800px] mx-auto px-lg py-lg">
            <h2 className="font-headline text-headline-md text-primary mb-lg">Configure New Headings Only Run</h2>

            <RunStep step={1} label="Select Book">
                <ArtifactField
                    type="book"
                    draftId={draftId}
                    onDraftIdResolved={setDraftId}
                    onRefChange={handleBookRefChange}
                    onFormatChange={handleBookFormatChange}
                    onNameChange={setBookName}
                    externalSelection={externalBook}
                />
            </RunStep>

            <RunStep step={2} label="Calibration File (Optional)">
                <CalibrationStepField
                    bookRef={bookRef}
                    bookName={bookName}
                    bookFormat={bookFormat}
                    draftId={draftId}
                    calibrationRef={calibrationRef}
                    calibrationMeta={calibrationMeta}
                    externalSelection={externalCalibration}
                    onDraftIdResolved={setDraftId}
                    onCalibrationRefChange={(ref) => {
                        setCalibrationRef(ref)
                        setCalibrationMeta(null)
                    }}
                    onCalibrationApplied={handleCalibrationApplied}
                    onCalibrationCleared={() => {
                        setCalibrationRef(null)
                        setCalibrationMeta(null)
                    }}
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

            {error && <p className="font-body text-body-md text-error mt-md">{error}</p>}
            {toastMessage && <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />}
        </main>
    )
}
