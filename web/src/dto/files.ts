export type ArtifactType = "book" | "calibration" | "template" | "headingsTemplate"

export interface UploadedFileResponse {
    name: string
    lastModified: string
    draftId: string | null
    format?: string
}

export interface FileListResponse {
    files: UploadedFileResponse[]
    totalPages: number
    currentPage: number
}

export interface TocHeading {
    title: string
    level: number
}

export interface BookHeadingsResponse {
    bookTitle: string | null
    headings: TocHeading[]
}

export interface ApplyCalibrationRequest {
    bookRef: string
    draftId: string | null
    entries: Record<string, number>
}

export interface ApplyCalibrationResponse {
    name: string
    lastModified: string
    draftId: string
    format: string
    pointsUsed: number
    rmseLocations: number | null
    highRmseWarning: boolean
}

export interface CalibrationEntriesResponse {
    entries: Record<string, number>
}
