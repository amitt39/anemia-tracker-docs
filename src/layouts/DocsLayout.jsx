import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router";
import Navbar from "../components/Navbar.jsx";
import Sidebar from "../components/Sidebar.jsx";

const SIDEBAR_WIDTH = 300;
const SEARCH_HEADING_GAP = 15;

function getHashTargetId(hash) {
  const encodedId = hash.slice(1);

  try {
    return decodeURIComponent(encodedId);
  } catch {
    return encodedId;
  }
}

function ChevronIcon({ direction = "right" }) {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d={direction === "right" ? "m9 5 7 7-7 7" : "m15 5-7 7 7 7"}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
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
        strokeWidth="2"
      />
    </svg>
  );
}

export default function DocsLayout({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const searchNavigationKey =
    navigationType === "PUSH" && location.state?.fromDocumentationSearch
      ? location.key
      : null;
  const mainContentRef = useRef(null);
  const previousRouteRef = useRef(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const routeKey = `${location.pathname}${location.search}`;
    const routeChanged = previousRouteRef.current !== routeKey;

    if (!routeChanged && !searchNavigationKey) {
      return undefined;
    }

    let settleTimerId = null;
    const frameId = window.requestAnimationFrame(() => {
      previousRouteRef.current = routeKey;

      if (location.hash) {
        const targetId = getHashTargetId(location.hash);
        const target = document.getElementById(targetId);
        if (target) {
          function scrollToTarget() {
            if (searchNavigationKey) {
              const navbarHeight =
                document.querySelector(".docs-navbar")?.offsetHeight ?? 0;
              const scrollMargin = Number.parseFloat(
                getComputedStyle(target).scrollMarginTop,
              );
              const offset = Math.max(
                navbarHeight + SEARCH_HEADING_GAP,
                scrollMargin || 0,
              );
              window.scrollTo({
                behavior: "instant",
                top: window.scrollY + target.getBoundingClientRect().top - offset,
              });
              return;
            }

            target.scrollIntoView({
              behavior: "instant",
              block: "start",
            });
          }

          scrollToTarget();
          if (routeChanged) {
            settleTimerId = window.setTimeout(() => {
              if (target.isConnected && window.location.hash === location.hash) {
                scrollToTarget();
              }
            }, 750);
          }
          return;
        }
      }

      const root = document.documentElement;
      const previousScrollBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      if (mainContentRef.current) {
        mainContentRef.current.scrollTop = 0;
      }
      if (document.scrollingElement) {
        document.scrollingElement.scrollTop = 0;
      }
      window.requestAnimationFrame(() => {
        root.style.scrollBehavior = previousScrollBehavior;
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId);
      }
    };
  }, [location.hash, location.pathname, location.search, searchNavigationKey]);

  useEffect(() => {
    if (!isMobileSidebarOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsMobileSidebarOpen(false);
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileSidebarOpen]);

  return (
    <div className="min-h-screen bg-[#fcf9f4] text-[#1c1c19]">
      <Navbar
        isMobileSidebarOpen={isMobileSidebarOpen}
        onMobileMenuToggle={() => setIsMobileSidebarOpen((isOpen) => !isOpen)}
      />

      <div className="flex min-h-[calc(100vh-68px)] w-full lg:pt-[68px]">
        <div
          className="relative hidden shrink-0 transition-[width] duration-300 ease-in-out lg:block lg:h-[calc(100vh-68px)]"
          style={{ width: isSidebarCollapsed ? 0 : SIDEBAR_WIDTH }}
        >
          <aside
            aria-label="Desktop documentation navigation"
            className="fixed left-0 top-[68px] z-40 hidden border-r border-[#d5c2c7] bg-[#fcf9f4] transition-[width] duration-300 ease-in-out lg:block lg:h-[calc(100vh-68px)]"
            style={{ width: isSidebarCollapsed ? 0 : SIDEBAR_WIDTH }}
          >
            <div
              aria-hidden={isSidebarCollapsed}
              className={`grain-surface h-full overflow-hidden transition-opacity duration-200 ${isSidebarCollapsed ? "pointer-events-none opacity-0" : "opacity-100"}`}
              inert={isSidebarCollapsed ? true : undefined}
              id="desktop-documentation-sidebar"
            >
              <Sidebar
                isCollapsed={isSidebarCollapsed}
                searchNavigationKey={searchNavigationKey}
              />
            </div>

            <button
              aria-controls="desktop-documentation-sidebar"
              aria-expanded={!isSidebarCollapsed}
              aria-label={
                isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              className="absolute -right-4 top-6 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#d5c2c7] bg-[#fcf9f4] text-[#59253e] shadow-[0_4px_12px_rgba(89,37,62,0.12)] transition-colors hover:bg-[#ffd9e1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
              onClick={() =>
                setIsSidebarCollapsed((isCollapsed) => !isCollapsed)
              }
              type="button"
            >
              <ChevronIcon direction={isSidebarCollapsed ? "right" : "left"} />
            </button>
          </aside>
        </div>

        <div
          aria-hidden={!isMobileSidebarOpen}
          className={`fixed inset-0 z-[60] lg:hidden ${isMobileSidebarOpen ? "" : "pointer-events-none invisible"}`}
          inert={!isMobileSidebarOpen ? true : undefined}
        >
          <button
            aria-label="Close documentation navigation"
            className="absolute inset-0 cursor-default bg-[#1c1c19]/35 backdrop-blur-[1px]"
            onClick={() => setIsMobileSidebarOpen(false)}
            type="button"
          />

          <aside
            aria-label="Mobile documentation navigation"
            className="grain-surface absolute! inset-y-0 left-0 w-[min(86vw,320px)] border-r border-[#d5c2c7] bg-[#fcf9f4] shadow-[8px_0_30px_rgba(28,28,25,0.16)]"
            id="mobile-documentation-sidebar"
          >
            <div className="relative z-10 flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-[#d5c2c7] px-5 py-4">
                <span className="text-sm font-semibold tracking-[-0.01em] text-[#59253e]">
                  Documentation
                </span>
                <button
                  aria-label="Close documentation navigation"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#59253e] transition-colors hover:bg-[#ffd9e1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d]"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  type="button"
                >
                  <CloseIcon />
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <Sidebar
                  onNavigate={() => setIsMobileSidebarOpen(false)}
                  searchNavigationKey={searchNavigationKey}
                />
              </div>
            </div>
          </aside>
        </div>

        <main
          className="min-w-0 flex-1 px-5 py-10 sm:px-8 sm:py-12 lg:px-12 xl:px-16"
          ref={mainContentRef}
        >
          <div className="mx-auto w-full max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
