import { useEffect, useRef } from "react";

const githubUrl = "https://github.com/amitt39/anemia-tracker-app";

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-[18px] w-[18px]"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="m21 21-4.35-4.35m1.35-5.15a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-[18px] w-[18px]"
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.32-3.79-1.32-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.61 1.23 3.25.94.1-.73.39-1.23.71-1.51-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.15a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.15 3.1-1.15.61 1.55.23 2.7.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.33-2.63 5.29-5.14 5.57.4.35.76 1.04.76 2.1v3.12c0 .3.2.65.78.54A11.25 11.25 0 0 0 12 .75Z" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export default function Navbar({ isMobileSidebarOpen, onMobileMenuToggle }) {
  const searchInputRef = useRef(null);

  useEffect(() => {
    function handleKeyboardShortcut(event) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      if (
        event.key === "Escape" &&
        document.activeElement === searchInputRef.current
      ) {
        searchInputRef.current.blur();
      }
    }

    window.addEventListener("keydown", handleKeyboardShortcut);
    return () => window.removeEventListener("keydown", handleKeyboardShortcut);
  }, []);

  return (
    <nav
      aria-label="Main navigation"
      className="grain-surface docs-navbar z-50 w-full border-b border-[#743b55] bg-[#59253e] text-[#fcf9f4]"
    >
      <div className="relative z-10 mx-auto grid min-h-[68px] w-full max-w-[1440px] grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 px-5 py-3 sm:px-8 lg:grid-cols-[minmax(180px,1fr)_minmax(320px,520px)_minmax(180px,1fr)] lg:gap-8 lg:px-10 lg:py-0">
        <button
          aria-controls="mobile-documentation-sidebar"
          aria-expanded={isMobileSidebarOpen}
          aria-label={
            isMobileSidebarOpen
              ? "Close documentation navigation"
              : "Open documentation navigation"
          }
          className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[#fcf9f4] transition-colors hover:bg-[#743b55] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd9e1]/70 lg:hidden"
          onClick={onMobileMenuToggle}
          type="button"
        >
          {isMobileSidebarOpen ? <CloseIcon /> : <MenuIcon />}
        </button>

        <a
          className="col-start-2 justify-self-start font-sans text-[1.08rem] font-semibold tracking-[-0.02em] text-[#fcf9f4] transition-colors duration-200 hover:text-[#ffd9e1] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd9e1]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#59253e] lg:col-start-1"
          href="/"
        >
          Anemia Tracker
        </a>

        <div className="col-span-3 row-start-2 w-full lg:col-span-1 lg:col-start-2 lg:row-start-1">
          <label className="sr-only" htmlFor="documentation-search">
            Search documentation
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#514348]/75">
              <SearchIcon />
            </span>
            <input
              ref={searchInputRef}
              aria-keyshortcuts="Control+K"
              className="h-11 w-full rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] pl-11 pr-[78px] font-sans text-[15px] text-[#1c1c19] outline-none transition duration-200 placeholder:text-[#514348]/70 hover:border-[#97425d]/55 focus:border-[#97425d] focus:ring-2 focus:ring-[#97425d]/20"
              id="documentation-search"
              name="documentation-search"
              placeholder="Search documentation..."
              type="search"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-[5px] border border-[#d5c2c7] bg-[#ebe8e3] px-2 py-1 font-sans text-[11px] font-medium tracking-[0.04em] text-[#514348]">
              Ctrl + K
            </kbd>
          </div>
        </div>

        <a
          aria-label="Open Anemia Tracker on GitHub in a new tab"
          className="col-start-3 group inline-flex items-center gap-2 justify-self-end rounded-sm font-sans text-sm font-medium text-[#fcf9f4] transition-colors duration-200 hover:text-[#ffd9e1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd9e1]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#59253e] lg:col-start-3"
          href={githubUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          <GitHubIcon />
          <span className="hidden sm:inline">GitHub</span>
        </a>
      </div>
    </nav>
  );
}
