import { Link, NavLink } from "react-router-dom"
import { useTheme } from "../hooks/useTheme"

const NAV_ITEMS = [
    { to: "/", label: "New Run", end: true },
    { to: "/library", label: "Library" },
    { to: "/templates", label: "Templates" },
    { to: "/paths", label: "Paths" },
]

export function Sidebar() {
    const { theme, toggleTheme } = useTheme()
    const isDark = theme === "dark"

    return (
        <aside className="fixed left-0 top-0 h-full w-64 bg-surface-container-lowest border-r border-outline-variant flex flex-col">
            <div className="px-lg py-xl">
                <h1 className="font-headline text-headline-md text-primary">
                    <Link to="/" className="hover:opacity-80 transition-opacity">
                        Dazai Kindle
                    </Link>
                </h1>
            </div>
            <nav className="flex-1 px-md flex flex-col gap-sm">
                {NAV_ITEMS.map((item) => (
                    <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                            `px-md py-sm rounded-lg text-label-md font-body transition-colors ${isActive
                                ? "bg-secondary-container text-on-secondary-container"
                                : "text-secondary hover:bg-surface-container-high"
                            }`
                        }
                    >
                        {item.label}
                    </NavLink>
                ))}
            </nav>
            <div className="p-md border-t border-outline-variant">
                <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                    aria-pressed={isDark}
                    className="w-full flex items-center justify-between gap-sm px-md py-sm rounded-lg border border-outline-variant bg-surface text-label-md font-body text-secondary hover:text-primary hover:border-primary transition-colors cursor-pointer"
                >
                    <span className="flex items-center gap-sm">
                        {isDark ? (
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-4 h-4 text-primary">
                                <path d="M10 2a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 2zM10 15a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 0110 15zM10 7a3 3 0 100 6 3 3 0 000-6zM15.657 5.404a.75.75 0 10-1.06-1.06l-1.061 1.06a.75.75 0 001.06 1.06l1.06-1.06zM6.464 14.596a.75.75 0 10-1.06-1.06l-1.06 1.06a.75.75 0 001.06 1.06l1.06-1.06zM18 10a.75.75 0 01-.75.75h-1.5a.75.75 0 010-1.5h1.5A.75.75 0 0118 10zM5 10a.75.75 0 01-.75.75h-1.5a.75.75 0 010-1.5h1.5A.75.75 0 015 10zM14.596 15.657a.75.75 0 001.06-1.06l-1.06-1.061a.75.75 0 10-1.06 1.06l1.06 1.06zM5.404 6.464a.75.75 0 001.06-1.06l-1.06-1.06a.75.75 0 10-1.061 1.06l1.06 1.06z" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-4 h-4 text-primary">
                                <path fillRule="evenodd" d="M7.455 2.004a.75.75 0 01.26.77 7 7 0 009.958 7.967.75.75 0 011.067.853A8.5 8.5 0 116.647 1.921a.75.75 0 01.808.083z" clipRule="evenodd" />
                            </svg>
                        )}
                        <span>{isDark ? "Light mode" : "Dark mode"}</span>
                    </span>
                    <span className="text-label-sm text-secondary/80">{isDark ? "Dark" : "Light"}</span>
                </button>
            </div>
        </aside>
    )
}
