import { Link, useLocation } from "react-router";
import { navigationGroups } from "../data/navigation.js";

function findItemTrail(items, pathname, ancestors = []) {
  for (const item of items) {
    if (item.path === pathname) return [...ancestors, item];
    const nestedTrail = findItemTrail(
      item.children ?? [],
      pathname,
      [...ancestors, item],
    );
    if (nestedTrail) return nestedTrail;
  }
  return null;
}

function findBreadcrumbItems(pathname) {
  for (const group of navigationGroups) {
    const trail = findItemTrail(group.items, pathname);
    if (trail) {
      return [
        { label: group.title },
        ...trail.map((item, index) => ({
          label: item.label,
          path: index < trail.length - 1 ? item.path : undefined,
          current: index === trail.length - 1,
        })),
      ];
    }
  }

  return [];
}

function ChevronSeparator() {
  return (
    <svg
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0 text-[#b29aa4]"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="m9 5 7 7-7 7"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

export default function Breadcrumb() {
  const { pathname } = useLocation();
  const items = findBreadcrumbItems(pathname);

  if (!items.length) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className="mb-3 min-w-0">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm leading-6 text-[#8f7a83]">
        {items.map((item, index) => (
          <li
            className="flex min-w-0 max-w-full items-center gap-x-1.5"
            key={`${item.label}-${index}`}
          >
            {index > 0 ? <ChevronSeparator /> : null}
            {item.current ? (
              <span
                aria-current="page"
                className="min-w-0 break-words font-medium text-[#59253e]"
              >
                {item.label}
              </span>
            ) : item.path ? (
              <Link
                className="min-w-0 break-words transition-colors hover:text-[#59253e] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
                to={item.path}
              >
                {item.label}
              </Link>
            ) : (
              <span className="min-w-0 break-words">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
