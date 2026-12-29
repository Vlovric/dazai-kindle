export function ErrorBanner({
    title,
    message,
    onDismiss,
    className = "",
}: {
    title?: string
    message: string
    onDismiss?: () => void
    className?: string
}) {
    return (
        <div
            role="alert"
            className={`flex items-start gap-sm bg-error-container border border-error/40 text-on-error-container rounded-lg px-md py-sm ${className}`}
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                className="w-5 h-5 text-error shrink-0 mt-0.5"
            >
                <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
                    clipRule="evenodd"
                />
            </svg>
            <div className="flex-1 min-w-0">
                {title && (
                    <p className="font-body text-label-md font-semibold text-on-error-container">
                        {title}
                    </p>
                )}
                <p className="font-body text-label-md text-on-error-container break-words">
                    {message}
                </p>
            </div>
            {onDismiss && (
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss error"
                    className="text-on-error-container/70 hover:text-on-error-container text-label-md font-body px-xs shrink-0 cursor-pointer"
                >
                    ✕
                </button>
            )}
        </div>
    )
}
