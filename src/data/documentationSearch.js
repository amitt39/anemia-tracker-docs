import { docsRegistry } from "./docsRegistry.js";
import { navigationGroups } from "./navigation.js";
import { extractHeadings } from "../utils/markdownHeadings.js";
import { resolveLegacyDocumentationHref } from "../utils/legacyDocumentationLinks.js";

function flattenNavigationItems(items, labels) {
  items.forEach((item) => {
    labels.set(item.path, item.label);

    if (item.children?.length) {
      flattenNavigationItems(item.children, labels);
    }
  });
}

function getPageLabels() {
  const labels = new Map();

  navigationGroups.forEach((group) => {
    flattenNavigationItems(group.items, labels);
  });

  return labels;
}

function toSearchText(value) {
  return value
    .replace(/```[^\n]*\n?/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s{0,3}[-+*]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[|#*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getSectionEndLine(headings, heading) {
  return headings.find(
    (candidate) =>
      candidate.line > heading.line && candidate.level <= heading.level,
  )?.line;
}

function getSearchSections(content, headings) {
  const lines = content.split("\n");
  const firstSectionLine = headings.find((heading) => heading.level >= 2)?.line;
  const sections = [];

  if (firstSectionLine && firstSectionLine > 1) {
    const overviewText = toSearchText(
      lines.slice(0, firstSectionLine - 1).join("\n"),
    );

    if (overviewText) {
      sections.push({
        headingId: null,
        sectionName: "Overview",
        text: overviewText,
      });
    }
  }

  headings
    .filter((heading) => heading.level >= 2)
    .forEach((heading) => {
      const endLine = getSectionEndLine(headings, heading);
      const sectionText = toSearchText(
        lines.slice(heading.line, endLine ? endLine - 1 : lines.length).join("\n"),
      );

      sections.push({
        headingId: heading.id,
        sectionName: heading.text,
        text: sectionText,
      });
    });

  return sections;
}

function createSearchDocuments(documents) {
  const pageLabels = getPageLabels();

  return documents.map(({ path, content }) => {
    const headings = extractHeadings(content);
    const title = pageLabels.get(path) ?? headings[0]?.text ?? "Documentation";
    const sections = getSearchSections(content, headings);
    const fullText = toSearchText(content);

    return {
      path,
      title,
      fullText,
      sections,
    };
  });
}

let searchDocuments = null;
let searchDocumentsPromise = null;

export function loadSearchDocuments() {
  if (searchDocuments) {
    return Promise.resolve(searchDocuments);
  }

  if (!searchDocumentsPromise) {
    const documentImports = [
      import("../content/introduction.md?raw").then((module) => ({
        path: "/",
        content: module.default,
      })),
      ...Object.entries(docsRegistry).map(async ([path, loadContent]) => ({
        path,
        content: await loadContent(),
      })),
    ];

    searchDocumentsPromise = Promise.all(documentImports)
      .then((documents) => {
        searchDocuments = createSearchDocuments(documents);
        return searchDocuments;
      })
      .catch((error) => {
        searchDocumentsPromise = null;
        throw error;
      });
  }

  return searchDocumentsPromise;
}

export function getSearchResultHref({ path, headingId }) {
  return headingId ? `${path}#${headingId}` : path;
}

export function resolveSearchResult(href) {
  if (typeof href !== "string") {
    return null;
  }

  const resolvedHref = resolveLegacyDocumentationHref(href);
  const [path, headingId = null] = resolvedHref.split("#");
  const document = searchDocuments?.find((entry) => entry.path === path);
  const section = document?.sections.find((entry) => entry.headingId === headingId);
  if (!document || resolvedHref !== getSearchResultHref({ path, headingId }) || (headingId && !section)) {
    return null;
  }

  return {
    path,
    headingId,
    pageTitle: document.title,
    sectionName: section?.sectionName ?? "Overview",
  };
}

function normalizeQuery(query) {
  return query.trim().toLocaleLowerCase();
}

function getQueryTerms(query) {
  return normalizeQuery(query)
    .split(/\s+/)
    .filter((term) => /[\p{L}\p{N}]/u.test(term));
}

function isOneEditAway(term, word) {
  if (Math.abs(term.length - word.length) > 1) {
    return false;
  }

  let index = 0;
  while (index < Math.min(term.length, word.length) && term[index] === word[index]) {
    index += 1;
  }

  if (term.length === word.length) {
    return term.slice(index + 1) === word.slice(index + 1) || (
      term[index] === word[index + 1] &&
      term[index + 1] === word[index] &&
      term.slice(index + 2) === word.slice(index + 2)
    );
  }

  const [shorter, longer] = term.length < word.length ? [term, word] : [word, term];
  return shorter.slice(index) === longer.slice(index + 1);
}

function findMatchingTerms(value, terms, allowTypos) {
  const text = value.toLocaleLowerCase();
  if (terms.every((term) => text.includes(term))) {
    return terms;
  }
  if (!allowTypos) {
    return null;
  }

  const words = text.match(/\p{L}+/gu) ?? [];
  const matchedTerms = terms.map((term) => {
    if (text.includes(term)) {
      return term;
    }
    if (term.length >= 4 && /^\p{L}+$/u.test(term)) {
      return words.find((word) => isOneEditAway(term, word));
    }
    return undefined;
  });
  return matchedTerms.every(Boolean) ? matchedTerms : null;
}

function getFirstMatchIndex(value, terms) {
  const normalizedValue = value.toLocaleLowerCase();
  return terms.reduce((firstIndex, term) => {
    const index = normalizedValue.indexOf(term);
    return index >= 0 ? Math.min(firstIndex, index) : firstIndex;
  }, Number.POSITIVE_INFINITY);
}

function createSnippet(value, terms) {
  if (!value) {
    return "";
  }

  const matchIndex = getFirstMatchIndex(value, terms);
  if (!Number.isFinite(matchIndex)) {
    return value.slice(0, 160);
  }

  const contextBefore = 72;
  const contextAfter = 128;
  const start = Math.max(0, matchIndex - contextBefore);
  const end = Math.min(value.length, matchIndex + contextAfter);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < value.length ? "…" : "";

  return `${prefix}${value.slice(start, end).trim()}${suffix}`;
}

function scoreResult(document, section, query, terms) {
  const normalizedQuery = normalizeQuery(query);
  const title = document.title.toLocaleLowerCase();
  const sectionName = section.sectionName.toLocaleLowerCase();
  const sectionText = section.text.toLocaleLowerCase();
  let score = 0;

  if (title === normalizedQuery) {
    score += 1000;
  } else if (title.includes(normalizedQuery)) {
    score += 500;
  }

  if (sectionName === normalizedQuery) {
    score += 400;
  } else if (sectionName.includes(normalizedQuery)) {
    score += 200;
  }

  terms.forEach((term) => {
    if (title.includes(term)) score += 60;
    if (sectionName.includes(term)) score += 40;
    if (sectionText.includes(term)) score += 10;
  });

  return score;
}

function collectSearchResults(query, terms, allowTypos) {
  const results = [];

  searchDocuments.forEach((document) => {
    const beforeSections = results.length;
    document.sections.forEach((section) => {
      const match = findMatchingTerms(section.sectionName + " " + section.text, terms, allowTypos);
      if (!match) {
        return;
      }

      results.push({
        pageTitle: document.title,
        path: document.path,
        sectionName: section.sectionName,
        headingId: section.headingId,
        snippet: createSnippet(section.text || section.sectionName, match),
        matchedTerms: allowTypos ? match : undefined,
        score: scoreResult(document, section, allowTypos ? match.join(" ") : query, match),
      });
    });
    if (results.length > beforeSections) {
      return;
    }

    const match = findMatchingTerms(document.title + " " + document.fullText, terms, allowTypos);
    if (match) {
      const overviewSection = document.sections[0];

      results.push({
        pageTitle: document.title,
        path: document.path,
        sectionName: overviewSection?.sectionName ?? "Page overview",
        headingId: overviewSection?.headingId ?? null,
        snippet: createSnippet(document.fullText, match),
        matchedTerms: allowTypos ? match : undefined,
        score: document.title.toLocaleLowerCase().includes(allowTypos ? match.join(" ") : query)
          ? 300
          : 1,
      });
    }
  });

  return results;
}

export function searchDocumentation(query, limit = 12) {
  if (!searchDocuments) {
    return [];
  }

  const normalizedQuery = normalizeQuery(query);
  const terms = getQueryTerms(normalizedQuery);
  if (!terms.length) {
    return [];
  }

  const exactResults = collectSearchResults(normalizedQuery, terms, false);
  const results = exactResults.length
    ? exactResults
    : collectSearchResults(normalizedQuery, terms, true);
  return results
    .sort((first, second) => second.score - first.score)
    .slice(0, limit);
}
