import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { navigationGroups } from "../data/navigation.js";

const SIDEBAR_GROUP_STORAGE_KEY = "anemia-tracker-sidebar-group";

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

function getGroupId(title) {
  return `sidebar-group-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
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

function getGroupForPath(pathname) {
  return navigationGroups.find((group) =>
    group.items.some((item) => itemMatchesPath(item, pathname)),
  )?.title;
}

function getInitialOpenItems(pathname) {
  return navigationGroups.reduce((openItems, group) => {
    group.items.forEach((item) => {
      if (item.children?.length && itemMatchesPath(item, pathname)) {
        openItems[item.path] = true;
      }
    });

    return openItems;
  }, {});
}

function getStoredGroup() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const storedGroup = window.localStorage.getItem(
      SIDEBAR_GROUP_STORAGE_KEY,
    );

    return navigationGroups.some((group) => group.title === storedGroup)
      ? storedGroup
      : null;
  } catch {
    return null;
  }
}

function SidebarItem({ item, onNavigate, openItems, setOpenItems }) {
  const hasChildren = Boolean(item.children?.length);
  const isOpen = hasChildren && openItems[item.path];
  const itemListId = getItemId(item.path);

  return (
    <li>
      <div className="flex items-stretch">
        <NavLink
          end={item.path === "/" || hasChildren}
          onClick={onNavigate}
          to={item.path}
          className={({ isActive }) =>
            isActive
              ? "relative flex min-h-10 min-w-0 flex-1 items-center rounded-[8px] bg-[#ffd9e1] px-3 pl-4 text-sm font-semibold text-[#59253e] before:absolute before:left-0 before:top-2.5 before:h-5 before:w-[3px] before:rounded-r-[2px] before:bg-[#59253e]"
              : "flex min-h-10 min-w-0 flex-1 items-center rounded-[8px] px-3 text-sm text-[#514348] transition-colors duration-200 hover:bg-[#f6f3ee] hover:text-[#59253e]"
          }
        >
          {item.label}
        </NavLink>

        {hasChildren ? (
          <button
            aria-controls={itemListId}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${item.label}`}
            className="inline-flex min-h-10 w-9 shrink-0 items-center justify-center rounded-[8px] text-[#59253e] transition-colors hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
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
              onNavigate={onNavigate}
              openItems={openItems}
              setOpenItems={setOpenItems}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function Sidebar({ onNavigate }) {
  const location = useLocation();
  const activeGroup = getGroupForPath(location.pathname);
  const [openGroup, setOpenGroup] = useState(
    () => activeGroup ?? getStoredGroup(),
  );
  const [openItems, setOpenItems] = useState(() =>
    getInitialOpenItems(location.pathname),
  );

  useEffect(() => {
    try {
      if (openGroup) {
        window.localStorage.setItem(SIDEBAR_GROUP_STORAGE_KEY, openGroup);
      } else {
        window.localStorage.removeItem(SIDEBAR_GROUP_STORAGE_KEY);
      }
    } catch {
      // Local storage can be unavailable in private browsing contexts.
    }
  }, [openGroup]);

  return (
    <nav
      aria-label="Documentation navigation"
      className="scrollbar-styled relative z-10 h-full overflow-y-auto px-5 py-7"
    >
      <div className="space-y-5">
        {navigationGroups.map((group) => (
          <section key={group.title}>
            <button
              aria-controls={getGroupId(group.title)}
              aria-expanded={openGroup === group.title}
              className="flex w-full items-center justify-between rounded-[8px] px-3 py-1 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[#514348]/75 transition-colors duration-200 hover:bg-[#f6f3ee] hover:text-[#59253e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
              onClick={() =>
                setOpenGroup((currentGroup) =>
                  currentGroup === group.title ? null : group.title,
                )
              }
              type="button"
            >
              <span>{group.title}</span>
              <ChevronIcon isOpen={openGroup === group.title} />
            </button>

            {openGroup === group.title ? (
              <ul
                className="mt-3 space-y-1"
                id={getGroupId(group.title)}
              >
                {group.items.map((item) => (
                  <SidebarItem
                    item={item}
                    key={item.path}
                    onNavigate={onNavigate}
                    openItems={openItems}
                    setOpenItems={setOpenItems}
                  />
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>
    </nav>
  );
}
