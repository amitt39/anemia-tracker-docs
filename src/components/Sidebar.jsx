import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { navigationGroups } from "../data/navigation.js";
import { revealInScrollContainer } from "../utils/revealInScrollContainer.js";

function ChevronIcon({ isOpen }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-4 w-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="m6 9 6 6 6-6"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function getItemId(path) {
  return `sidebar-item-${path.replace(/[^a-z0-9]+/gi, "-")}`;
}

function itemMatchesPath(item, pathname) {
  return (
    item.path === pathname ||
    item.children?.some((child) => itemMatchesPath(child, pathname))
  );
}

function getInitialOpenItems(pathname) {
  const openItems = {};

  function collectOpenItems(items) {
    items.forEach((item) => {
      if (item.children?.length) {
        if (itemMatchesPath(item, pathname)) {
          openItems[item.path] = true;
        }

        collectOpenItems(item.children);
      }
    });
  }

  navigationGroups.forEach((group) => collectOpenItems(group.items));

  return openItems;
}

function SidebarItem({
  onItemNavigate,
  item,
  onNavigate,
  openItems,
  pathname,
  setOpenItems,
}) {
  const hasChildren = Boolean(item.children?.length);
  const isOpen = hasChildren ? Boolean(openItems[item.path]) : false;
  const isActive = item.path === pathname;
  const itemListId = getItemId(item.path);

  return (
    <li>
      <div
        className={`group flex items-stretch rounded-[8px] transition-colors duration-200 ${isActive ? "bg-[#ffd9e1]" : "hover:bg-[#f6f3ee]"}`}
      >
        <NavLink
          end={item.path === "/" || hasChildren}
          onClick={() => {
            onItemNavigate(item.path);
            onNavigate?.();
          }}
          to={item.path}
          className={({ isActive }) =>
            isActive
              ? "relative flex min-h-11 min-w-0 flex-1 items-center rounded-l-[8px] px-3 py-2 pl-4 text-[0.95rem] font-semibold leading-6 text-[#59253e] before:absolute before:left-0 before:top-2.5 before:h-5 before:w-[3px] before:rounded-r-[2px] before:bg-[#59253e]"
              : "flex min-h-11 min-w-0 flex-1 items-center rounded-[8px] px-3 py-2 text-[0.95rem] font-medium leading-6 text-[#514348] transition-colors duration-200 hover:text-[#59253e]"
          }
        >
          {item.label}
        </NavLink>

        {hasChildren ? (
          <button
            aria-controls={itemListId}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${item.label}`}
            className="inline-flex min-h-10 w-9 shrink-0 items-center justify-center rounded-r-[8px] text-[#59253e] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
            onClick={() =>
              setOpenItems((currentItems) => ({
                ...currentItems,
                [item.path]: !isOpen,
              }))
            }
            type="button"
          >
            <ChevronIcon isOpen={isOpen} />
          </button>
        ) : null}
      </div>

      {hasChildren && isOpen ? (
        <ul
          className="ml-3 mt-1 space-y-1 border-l border-[#d5c2c7] pl-2"
          id={itemListId}
        >
          {item.children.map((child) => (
            <SidebarItem
              item={child}
              key={child.path}
              onItemNavigate={onItemNavigate}
              onNavigate={onNavigate}
              openItems={openItems}
              pathname={pathname}
              setOpenItems={setOpenItems}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function Sidebar({ isCollapsed, onNavigate, searchNavigationKey }) {
  const { pathname } = useLocation();
  const sidebarRef = useRef(null);
  const revealedSearchKeyRef = useRef(null);
  const [lastSearchNavigationKey, setLastSearchNavigationKey] = useState(null);
  const [openItemsByPath, setOpenItemsByPath] = useState({});
  const activeOpenItems = useMemo(() => getInitialOpenItems(pathname), [pathname]);
  const openItems = {
    ...activeOpenItems,
    ...openItemsByPath[pathname],
  };

  // A search can revisit a page whose parent group was manually collapsed.
  if (searchNavigationKey && lastSearchNavigationKey !== searchNavigationKey) {
    setLastSearchNavigationKey(searchNavigationKey);

    if (Object.keys(activeOpenItems).some((path) => !openItems[path])) {
      setOpenItemsByPath({
        ...openItemsByPath,
        [pathname]: { ...openItemsByPath[pathname], ...activeOpenItems },
      });
    }
  }

  useLayoutEffect(() => {
    if (
      !searchNavigationKey ||
      revealedSearchKeyRef.current === searchNavigationKey
    ) {
      return;
    }

    const sidebar = sidebarRef.current;
    if (isCollapsed || !sidebar?.clientHeight) {
      return;
    }

    function revealActiveLink() {
      const activeLink = sidebar.querySelector('a[aria-current="page"]');
      if (activeLink) {
        revealInScrollContainer(sidebar, activeLink);
        revealedSearchKeyRef.current = searchNavigationKey;
      }
    }

    // Reopening the desktop sidebar wraps link text until it reaches full width.
    const widthTransition = sidebar.closest("aside")?.getAnimations().find(
      (animation) => animation.transitionProperty === "width",
    );
    if (!widthTransition) {
      revealActiveLink();
      return;
    }

    let cancelled = false;
    widthTransition.finished.then(() => {
      if (!cancelled) {
        revealActiveLink();
      }
    }, () => {});

    return () => {
      cancelled = true;
    };
  }, [isCollapsed, searchNavigationKey]);

  function setOpenItems(updater) {
    setOpenItemsByPath((currentItemsByPath) => {
      const currentItems = {
        ...activeOpenItems,
        ...currentItemsByPath[pathname],
      };
      const nextItems =
        typeof updater === "function" ? updater(currentItems) : updater;

      return {
        ...currentItemsByPath,
        [pathname]: nextItems,
      };
    });
  }

  function openAncestorsForPath(targetPath) {
    const ancestors = getInitialOpenItems(targetPath);
    setOpenItemsByPath((currentItemsByPath) => ({
      ...currentItemsByPath,
      [targetPath]: {
        ...currentItemsByPath[targetPath],
        ...ancestors,
      },
    }));
  }

  return (
    <nav
      aria-label="Documentation navigation"
      className="scrollbar-styled relative z-10 h-full overscroll-contain overflow-y-auto px-5 py-7"
      ref={sidebarRef}
    >
      <div className="space-y-6">
        {navigationGroups.map((group, index) => (
          <section
            className={
              index === 0
                ? ""
                : "mt-6 border-t border-[#d5c2c7]/70 pt-6"
            }
            key={group.title}
          >
            <h2 className="mb-4 px-3 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-[#514348]/60">
              {group.title}
            </h2>

            <ul className="space-y-1">
              {group.items.map((item) => (
                <SidebarItem
                  item={item}
                  key={item.path}
                  onItemNavigate={openAncestorsForPath}
                  onNavigate={onNavigate}
                  openItems={openItems}
                  pathname={pathname}
                  setOpenItems={setOpenItems}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
