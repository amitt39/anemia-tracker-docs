import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { revealInScrollContainer } from "../utils/revealInScrollContainer.js";

const HISTORY_KEY = "anemia-tracker:recent-searches";
const HISTORY_LIMIT = 8;
const DIALOG_ID = "documentation-search-dialog";
const RESULTS_ID = "documentation-search-results";

function readRecentHrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(saved)
      ? [...new Set(saved.filter((href) => typeof href === "string"))].slice(0, HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" className="size-[18px] shrink-0" fill="none" viewBox="0 0 24 24">
      <path
        d="m21 21-4.35-4.35m1.35-5.15a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24">
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

function createHighlightPattern(query) {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    return null;
  }

  const escapedTerms = terms
    .sort((first, second) => second.length - first.length)
    .map((term) => term.replace(/[.*+?^{}()|[\]\\$]/g, "\\$&"));
  return new RegExp("(" + escapedTerms.join("|") + ")", "gi");
}

function HighlightedText({ pattern, text }) {
  if (!pattern) {
    return text;
  }

  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      <mark className="rounded-[3px] bg-[#ffd9e1] px-0.5 text-[#59253e]" key={index}>
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

const keyHintClass =
  "rounded-[4px] border border-[#d5c2c7] bg-[#ebe8e3] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#514348]";

export default function SearchDialog({ onNavigate }) {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const resultsViewportRef = useRef(null);
  const backdropPressedRef = useRef(false);
  const searchLoadPromiseRef = useRef(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentHrefs, setRecentHrefs] = useState(readRecentHrefs);
  const [searchApi, setSearchApi] = useState(null);
  const [searchLoadStatus, setSearchLoadStatus] = useState("idle");
  const isHistory = query.trim() === "";
  const recentResults = useMemo(
    () =>
      searchApi
        ? recentHrefs.map(searchApi.resolveSearchResult).filter(Boolean)
        : [],
    [recentHrefs, searchApi],
  );
  const searchResults = useMemo(
    () => searchApi?.searchDocumentation(query) ?? [],
    [query, searchApi],
  );
  const results = isHistory ? recentResults : searchResults;
  const highlightPattern = useMemo(() => createHighlightPattern(query), [query]);

  const loadSearchIndex = useCallback(() => {
    if (searchApi) {
      return Promise.resolve(searchApi);
    }

    if (searchLoadPromiseRef.current) {
      return searchLoadPromiseRef.current;
    }

    setSearchLoadStatus("loading");
    const loadPromise = import("../data/documentationSearch.js")
      .then(async (module) => {
        await module.loadSearchDocuments();
        setSearchApi(module);
        setSearchLoadStatus("ready");
        return module;
      })
      .catch(() => {
        setSearchLoadStatus("error");
        return null;
      })
      .finally(() => {
        searchLoadPromiseRef.current = null;
      });

    searchLoadPromiseRef.current = loadPromise;
    return loadPromise;
  }, [searchApi]);

  const openDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) {
      dialog.showModal();
      resultsViewportRef.current.scrollTop = 0;
    }
    inputRef.current.focus({ preventScroll: true });
    void loadSearchIndex();
  }, [loadSearchIndex]);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openDialog();
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [openDialog]);

  useLayoutEffect(() => {
    const viewport = resultsViewportRef.current;
    const row = viewport.querySelector('[aria-selected="true"]');
    if (dialogRef.current.open && row) {
      revealInScrollContainer(viewport, row);
    }
  }, [activeIndex, results]);

  function closeDialog() {
    dialogRef.current.close();
    setQuery("");
    setActiveIndex(0);
  }

  function saveHistory(nextResults) {
    if (!searchApi) {
      return;
    }

    const nextHrefs = nextResults.map(searchApi.getSearchResultHref);
    setRecentHrefs(nextHrefs);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHrefs));
    } catch {
      // History remains available for the current session if storage is blocked.
    }
  }

  function selectResult(result) {
    if (!searchApi) {
      return;
    }

    const href = searchApi.getSearchResultHref(result);
    saveHistory([
      result,
      ...recentResults.filter((recent) => searchApi.getSearchResultHref(recent) !== href),
    ].slice(0, HISTORY_LIMIT));
    closeDialog();
    onNavigate?.();
    navigate(href, { state: { fromDocumentationSearch: true } });
  }

  function removeRecentResult(href) {
    const nextResults = recentResults.filter(
      (recent) => searchApi.getSearchResultHref(recent) !== href,
    );
    saveHistory(nextResults);
    setActiveIndex((index) => Math.min(index, Math.max(0, nextResults.length - 1)));
    inputRef.current.focus({ preventScroll: true });
  }

  function handleInputKeyDown(event) {
    if (!results.length || event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectResult(results[activeIndex]);
    }
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-controls={DIALOG_ID}
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-11 w-full items-center gap-3 rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] px-3.5 text-left font-sans text-[15px] text-[#514348]/75 transition duration-200 hover:border-[#97425d]/55 focus-visible:border-[#97425d] focus-visible:ring-2 focus-visible:ring-[#ffd9e1]/60 focus-visible:outline-none"
        onClick={openDialog}
        type="button"
      >
        <SearchIcon />
        <span className="min-w-0 flex-1 truncate">Search documentation...</span>
        <kbd aria-hidden="true" className={keyHintClass + " shrink-0 tracking-[0.04em]"}>Ctrl + K</kbd>
      </button>

      <dialog
        aria-labelledby="documentation-search-title"
        className="fixed inset-0 m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100%-2rem)] max-w-[40rem] overflow-hidden rounded-[12px] border border-[#d5c2c7] bg-[#fcf9f4] p-0 font-sans text-[#1c1c19] shadow-[0_18px_64px_rgba(28,28,25,0.3)] backdrop:bg-[#1c1c19]/55"
        id={DIALOG_ID}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClick={(event) => {
          if (backdropPressedRef.current && event.target === event.currentTarget) {
            closeDialog();
          }
          backdropPressedRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeDialog();
          }
        }}
        onPointerDown={(event) => {
          backdropPressedRef.current = event.target === event.currentTarget;
        }}
        ref={dialogRef}
      >
        <div className="flex h-full flex-col">
          <h2 className="sr-only" id="documentation-search-title">Documentation search</h2>
          <div className="flex shrink-0 items-center gap-2 border-b border-[#d5c2c7] p-3 sm:p-4">
            <label className="flex min-w-0 flex-1 items-center gap-3 rounded-[8px] border border-[#d5c2c7] bg-[#f6f3ee] px-3 text-[#59253e] focus-within:border-[#97425d] focus-within:ring-2 focus-within:ring-[#97425d]/20">
              <SearchIcon />
              <span className="sr-only">Search documentation</span>
              <input
                aria-activedescendant={results.length ? RESULTS_ID + "-" + activeIndex : undefined}
                aria-autocomplete="list"
                aria-controls={results.length ? RESULTS_ID : undefined}
                aria-expanded={results.length > 0}
                aria-haspopup="grid"
                autoComplete="off"
                className="h-11 w-full min-w-0 bg-transparent text-base text-[#1c1c19] outline-none placeholder:text-[#514348]/70"
                id="documentation-search"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search page titles, sections, and content."
                ref={inputRef}
                role="combobox"
                type="search"
                value={query}
              />
            </label>
            <button
              aria-label="Close search"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-[7px] text-[#59253e] hover:bg-[#f6f3ee] focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:outline-none"
              onClick={closeDialog}
              type="button"
            >
              <CloseIcon />
            </button>
          </div>

          <div
            className="min-h-0 flex-1 overscroll-contain overflow-y-auto touch-pan-y p-2 sm:p-3"
            ref={resultsViewportRef}
          >
            {isHistory && results.length > 0 && (
              <h3 className="px-3 pt-1 pb-2 text-xs font-semibold text-[#743b55]">Recent searches</h3>
            )}
            {results.length > 0 ? (
              <div aria-label={isHistory ? "Recent searches" : "Search results"} id={RESULTS_ID} role="grid">
                {results.map((result, index) => {
                  const href = searchApi.getSearchResultHref(result);
                  const isActive = index === activeIndex;
                  const pattern = !isHistory && result.matchedTerms
                    ? createHighlightPattern(result.matchedTerms.join(" "))
                    : highlightPattern;

                  return (
                    <div
                      aria-selected={isActive}
                      className={"flex min-w-0 items-center rounded-[7px] " + (isActive ? "bg-[#f5e1e6]" : "hover:bg-[#f6f3ee]")}
                      id={RESULTS_ID + "-" + index}
                      key={href}
                      role="row"
                    >
                      <div className="min-w-0 flex-1" role="gridcell">
                        <button
                          className="block w-full px-3 py-2.5 text-left wrap-anywhere"
                          onClick={() => selectResult(result)}
                          onMouseDown={(event) => event.preventDefault()}
                          tabIndex={-1}
                          type="button"
                        >
                          <span className="block text-sm font-semibold text-[#59253e]">
                            <HighlightedText pattern={pattern} text={result.pageTitle} />
                          </span>
                          <span className="mt-0.5 block text-xs font-medium text-[#743b55]">
                            <HighlightedText pattern={pattern} text={result.sectionName} />
                          </span>
                          {!isHistory && result.snippet && (
                            <span className="mt-1 block text-xs leading-5 text-[#514348]">
                              <HighlightedText pattern={pattern} text={result.snippet} />
                            </span>
                          )}
                        </button>
                      </div>
                      {isHistory && (
                        <div className="mr-2" role="gridcell">
                          <button
                            aria-label={"Remove " + result.pageTitle + " – " + result.sectionName + " from recent searches"}
                            className="inline-flex size-9 items-center justify-center rounded-[6px] text-[#743b55] hover:bg-[#ffd9e1] focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:outline-none"
                            onClick={() => removeRecentResult(href)}
                            type="button"
                          >
                            <CloseIcon />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p
                className={"px-3 py-5 text-sm text-[#514348] wrap-anywhere" + (isHistory ? " text-center" : "")}
                role="status"
              >
                {searchLoadStatus === "loading" || searchLoadStatus === "idle"
                  ? "Loading documentation search…"
                  : searchLoadStatus === "error"
                    ? "Search could not load. Close and reopen the dialog to retry."
                    : isHistory
                      ? "No recent searches"
                      : <>No documentation results for “{query.trim()}”.</>}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#d5c2c7] bg-[#f6f3ee] px-3 py-2.5 text-xs text-[#514348] sm:px-4">
            <span><kbd className={keyHintClass}>↑</kbd> <kbd className={keyHintClass}>↓</kbd> Navigate</span>
            <span><kbd className={keyHintClass}>Enter</kbd> Open</span>
            <span><kbd className={keyHintClass}>Esc</kbd> Close</span>
          </div>
        </div>
      </dialog>
    </>
  );
}
