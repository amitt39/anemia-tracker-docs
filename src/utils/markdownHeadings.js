function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_~]/g, "")
    .trim();
}

function stripSectionNumber(text) {
  return text.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, "").trim();
}

function slugifyHeading(text) {
  return text
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function addUniqueId(baseId, usedIds) {
  const count = (usedIds.get(baseId) ?? 0) + 1;
  usedIds.set(baseId, count);
  return count === 1 ? baseId : `${baseId}-${count}`;
}

export function extractMarkdownHeadings(markdown) {
  const headings = [];
  const usedIds = new Map();
  const lines = markdown.split(/\r?\n/);
  let insideFence = false;

  lines.forEach((line, index) => {
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      insideFence = !insideFence;
      return;
    }

    if (insideFence) {
      return;
    }

    const atxMatch = line.match(/^ {0,3}(#{2,3})[ \t]+(.+?)[ \t]*#*[ \t]*$/);
    const setextMatch = lines[index + 1]?.match(/^ {0,3}(=+|-+)[ \t]*$/);

    let depth;
    let sourceText;

    if (atxMatch) {
      depth = atxMatch[1].length;
      sourceText = atxMatch[2];
    } else if (setextMatch && line.trim()) {
      depth = setextMatch[1][0] === "=" ? 2 : undefined;
      sourceText = line.trim();
    }

    if (!depth || !sourceText) {
      return;
    }

    const text = stripInlineMarkdown(sourceText.replace(/[ \t]+#+[ \t]*$/, ""));
    const label = stripSectionNumber(text) || text;
    const baseId = slugifyHeading(label) || `section-${headings.length + 1}`;

    headings.push({
      depth,
      id: addUniqueId(baseId, usedIds),
      label,
      line: index + 1,
    });
  });

  return headings;
}
