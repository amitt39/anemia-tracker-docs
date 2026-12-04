import { useEffect, useRef, useState } from "react";

const STICKY_NAV_OFFSET = 84;
const ACTIVE_HEADING_TOLERANCE = 2;

function getActiveHeadingId(headings) {
  const elements = headings
    .map((heading) => document.getElementById(heading.id))
    .filter(Boolean);

  if (elements.length === 0) {
    return null;
  }

  const scrollRoot = document.scrollingElement;
  const isAtDocumentEnd = scrollRoot
    ? scrollRoot.scrollTop + scrollRoot.clientHeight >=
      scrollRoot.scrollHeight - ACTIVE_HEADING_TOLERANCE
    : false;

  if (isAtDocumentEnd) {
    return elements.at(-1).id;
  }

  let activeId = elements[0].id;
  for (const element of elements) {
    if (
      element.getBoundingClientRect().top <=
      STICKY_NAV_OFFSET + ACTIVE_HEADING_TOLERANCE
    ) {
      activeId = element.id;
    } else {
      break;
    }
  }

  return activeId;
}

export default function TableOfContents({ headings }) {
  const tocRef = useRef(null);
  const selectedHeadingRef = useRef(null);
  const [activeId, setActiveId] = useState(headings[0]?.id ?? null);

  useEffect(() => {
    selectedHeadingRef.current = null;
    tocRef.current?.scrollTo({ behavior: "auto", top: 0 });
  }, [headings]);

  useEffect(() => {
    let frameId = null;

    function updateActiveHeading() {
      frameId = null;

      if (selectedHeadingRef.current) {
        setActiveId((currentId) =>
          currentId === selectedHeadingRef.current
            ? currentId
            : selectedHeadingRef.current,
        );
        return;
      }

      const nextId = getActiveHeadingId(headings);
      setActiveId((currentId) => (currentId === nextId ? currentId : nextId));
    }

    function scheduleUpdate() {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateActiveHeading);
      }
    }

    updateActiveHeading();
    window.addEventListener("scroll", scheduleUpdate, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", scheduleUpdate);

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      window.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [headings]);

  useEffect(() => {
    function clearClickedHeading(event) {
      if (
        event.target instanceof Element &&
        event.target.closest('aside[aria-label="Table of contents"]')
      ) {
        return;
      }

      if (!selectedHeadingRef.current) {
        return;
      }

      selectedHeadingRef.current = null;
      const nextId = getActiveHeadingId(headings);
      setActiveId((currentId) => (currentId === nextId ? currentId : nextId));
    }

    window.addEventListener("wheel", clearClickedHeading, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", clearClickedHeading, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", clearClickedHeading, true);

    return () => {
      window.removeEventListener("wheel", clearClickedHeading, true);
      window.removeEventListener("touchstart", clearClickedHeading, true);
      window.removeEventListener("keydown", clearClickedHeading, true);
    };
  }, [headings]);

  if (headings.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label="Table of contents"
      className="hidden min-w-0 xl:-mt-6 xl:block"
    >
      <nav
        className="sticky top-[92px] max-h-[calc(100vh-112px)] overscroll-contain overflow-y-auto border-l border-[#d5c2c7] pl-5 pr-2"
        ref={tocRef}
      >
        <p className="mb-4 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-[#514348]/60">
          On this page
        </p>
        <ol className="space-y-1 text-sm leading-6">
          {headings.map((heading) => {
            const isActive = heading.id === activeId;

            return (
              <li key={heading.id}>
                <a
                  aria-current={isActive ? "location" : undefined}
                  className={`block rounded-r-[6px] py-1.5 pr-2 transition-colors ${heading.level === 3 ? "ml-3 pl-3" : "pl-2"} ${isActive ? "bg-[#f6f3ee] font-semibold text-[#59253e]" : "text-[#514348] hover:bg-[#f6f3ee] hover:text-[#59253e]"}`}
                  href={`#${heading.id}`}
                  onClick={() => {
                    selectedHeadingRef.current = heading.id;
                    setActiveId(heading.id);
                  }}
                >
                  {heading.text}
                </a>
              </li>
            );
          })}
        </ol>
      </nav>
    </aside>
  );
}
