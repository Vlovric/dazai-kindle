import { NavLink } from "react-router-dom"

const MODES = [
    { to: "/new-run/full", label: "Full Run" },
    { to: "/new-run/headings", label: "Headings Only" },
    { to: "/new-run/calibration", label: "Calibrate" },
]

/**
 * Shared segmented mode switcher shown at the top of Full Run, Headings Only,
 * and Calibrate screens. Switching tabs preserves the selected book/draft via
 * RunDraftContext so the user never has to re-upload the same book.
 */
export function RunModeSwitcher() {
    return (
        <nav
            aria-label="Run mode"
            className="inline-flex bg-surface-container-high rounded-lg p-xs mb-md"
        >
            {MODES.map((mode) => (
                <NavLink
                    key={mode.to}
                    to={mode.to}
                    className={({ isActive }) =>
                        `px-md py-xs rounded-md text-label-md font-body transition-colors ${isActive
                            ? "bg-surface-container-lowest border border-outline-variant text-primary font-medium"
                            : "text-secondary hover:text-primary"
                        }`
                    }
                >
                    {mode.label}
                </NavLink>
            ))}
        </nav>
    )
}
