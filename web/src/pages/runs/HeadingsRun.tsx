import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { RunStep } from "../../components/run-form/RunStep"
import { ArtifactField } from "../../components/run-form/ArtifactField"
import { TemplateSelector } from "../../components/run-form/TemplateSelector"
import { AdvancedOptions } from "../../components/run-form/AdvancedOptions"
import { ToggleSwitch } from "../../components/run-form/ToggleSwitch"
import { executeHeadings } from "../../api/execute"
import { setLastUsedTemplate } from "../../utils/templatePreferences"

export function HeadingsRun() {
    const navigate = useNavigate()

    const [draftId, setDraftId] = useState<string | null>(null)
    const [bookRef, setBookRef] = useState<string | null>(null)
    const [bookFormat, setBookFormat] = useState<string | null>(null)
    const [calibrationRef, setCalibrationRef] = useState<string | null>(null)
    const [headingsTemplateRef, setHeadingsTemplateRef] = useState<string | null>(null)
    const [debugMode, setDebugMode] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isKindleBinary = bookFormat === ".azw3" || bookFormat === ".mobi"
    const canExtract = Boolean(bookRef && headingsTemplateRef) && !submitting

    function handleBookFormatChange(format: string | null) {
        setBookFormat(format)
        if (format === ".azw3" || format === ".mobi") {
            setCalibrationRef(null)
        }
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
                    onRefChange={setBookRef}
                    onFormatChange={handleBookFormatChange}
                />
            </RunStep>

            <RunStep step={2} label="Calibration File (Optional)">
                {isKindleBinary ? (
                    <div className="bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm">
                        <p className="font-body text-label-md text-secondary">
                            Calibration is not required for AZW3/MOBI files — exact Kindle locations are read directly from the book.
                        </p>
                    </div>
                ) : (
                    <ArtifactField
                        type="calibration"
                        draftId={draftId}
                        onDraftIdResolved={setDraftId}
                        onRefChange={setCalibrationRef}
                        optional
                        compact
                    />
                )}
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
        </main>
    )
}
