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
