function decodeHeadingEntities(value) {
  return value.replace(
    /&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity) => {
      const namedEntities = {
        amp: "&",
        apos: "'",
        gt: ">",
        lt: "<",
        nbsp: " ",
        quot: '"',
      };

      if (namedEntities[entity.toLowerCase()]) {
        return namedEntities[entity.toLowerCase()];
      }

      const codePoint = entity[1].toLowerCase() === "x"
        ? Number.parseInt(entity.slice(2), 16)
        : Number.parseInt(entity.slice(1), 10);

      try {
        return Number.isNaN(codePoint)
          ? match
          : String.fromCodePoint(codePoint);
      } catch {
        return match;
      }
    },
  );
}

export function normalizeHeadingText(value) {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\\(.)/g, "$1")
    .replace(/\s+#+\s*$/, "")
    .trim();
}

export function createHeadingId(text, headingCounts) {
  const normalizedText = decodeHeadingEntities(normalizeHeadingText(text));
  const baseId =
    normalizedText
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section";
  const occurrence = headingCounts.get(baseId) ?? 0;
  headingCounts.set(baseId, occurrence + 1);

  return occurrence === 0 ? baseId : `${baseId}-${occurrence + 1}`;
}

export function extractHeadings(markdown) {
  const headings = [];
  const headingCounts = new Map();
  let fencedBlock = false;

  for (const [lineIndex, line] of markdown.split("\n").entries()) {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      fencedBlock = !fencedBlock;
      continue;
    }

    if (fencedBlock) {
      continue;
    }

    const match = /^( {0,3})(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (!match) {
      continue;
    }

    const text = decodeHeadingEntities(normalizeHeadingText(match[3]));
    const level = match[2].length;
    const id = createHeadingId(text, headingCounts);

    headings.push({ id, level, line: lineIndex + 1, text });
  }

  return headings;
}

export function extractTableOfContents(markdown) {
  return extractHeadings(markdown).filter(
    (heading) => heading.level === 2 || heading.level === 3,
  );
}

export function createHeadingIdMap(markdown) {
  return new Map(
    extractHeadings(markdown).map((heading) => [heading.line, heading.id]),
  );
}
