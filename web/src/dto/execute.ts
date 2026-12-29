export interface FullRunRequest {
    bookRef: string
    calibrationRef?: string
    clippingsRef: string
    templateRef: string
    title?: string
    debugMode: boolean
    overwriteFyodorTemplate: boolean
}

export interface ExecuteResponse {
    runId: string
    runName: string
}

export interface CalibrationRunRequest {
    bookRef: string
    debugMode: boolean
}

export interface HeadingsRunRequest {
    bookRef: string
    calibrationRef?: string
    headingsTemplateRef: string
    debugMode: boolean
}
