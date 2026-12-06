import { Link, useLocation } from "react-router";
import { docsRegistry } from "../data/docsRegistry.js";
import { navigationGroups } from "../data/navigation.js";

const availablePaths = new Set(["/", ...Object.keys(docsRegistry)]);

function flattenNavigationItems(items) {
  return items.flatMap((item) => {
    const currentPage = availablePaths.has(item.path)
      ? [{ label: item.label, path: item.path }]
      : [];

    return [
      ...currentPage,
      ...flattenNavigationItems(item.children ?? []),
    ];
  });
}

const documentationPages = navigationGroups.flatMap((group) =>
  flattenNavigationItems(group.items),
);

function ArrowIcon({ direction }) {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d={direction === "left" ? "M19 12H5m0 0 7-7m-7 7 7 7" : "M5 12h14m0 0-7-7m7 7-7 7"}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function PageCard({ direction, page }) {
  const isPrevious = direction === "previous";
  const directionLabel = isPrevious ? "Previous" : "Next";

  return (
    <Link
      aria-label={`${directionLabel} page: ${page.label}`}
      className={`group flex min-h-20 min-w-0 items-center gap-3 rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] p-4 text-[#59253e] transition-colors duration-200 hover:border-[#97425d]/55 hover:bg-[#fcf9f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4] sm:min-h-24 sm:p-5 ${isPrevious ? "justify-start" : "justify-end text-right"}`}
      to={page.path}
    >
      {isPrevious ? <ArrowIcon direction="left" /> : null}
      <span className="min-w-0">
        <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#514348]/75">
          {directionLabel}
        </span>
        <span className="mt-1 block break-words text-sm font-semibold leading-6 text-[#59253e] sm:text-base">
          {page.label}
        </span>
      </span>
      {!isPrevious ? <ArrowIcon direction="right" /> : null}
    </Link>
  );
}

export default function PageNavigation() {
  const { pathname } = useLocation();
  const currentIndex = documentationPages.findIndex(
    (page) => page.path === pathname,
  );

  if (currentIndex < 0) {
    return null;
  }

  const previousPage = documentationPages[currentIndex - 1];
  const nextPage = documentationPages[currentIndex + 1];

  return (
    <nav
      aria-label="Page navigation"
      className="mt-14 grid grid-cols-1 gap-3 border-t border-[#d5c2c7] pt-6 sm:grid-cols-2 sm:gap-4"
    >
      {previousPage ? (
        <PageCard direction="previous" page={previousPage} />
      ) : (
        <span aria-hidden="true" className="hidden sm:block" />
      )}
      {nextPage ? (
        <PageCard direction="next" page={nextPage} />
      ) : null}
    </nav>
  );
}
