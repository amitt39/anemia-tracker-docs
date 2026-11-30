function TocLinks({ headings }) {
  return (
    <ol className="space-y-1 border-l border-[#d5c2c7] pl-4">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.depth === 3 ? "ml-4" : undefined}>
          <a
            className="block py-1 text-sm leading-6 text-[#514348] transition-colors hover:text-[#59253e]"
            href={`#${heading.id}`}
          >
            {heading.label}
          </a>
        </li>
      ))}
    </ol>
  );
}

export default function TableOfContents({ headings, collapsible = false }) {
  if (!headings.length) {
    return null;
  }

  if (collapsible) {
    return (
      <details className="rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee]">
        <summary className="cursor-pointer list-none px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#59253e] [&::-webkit-details-marker]:hidden">
          On this page
        </summary>
        <div className="px-4 pb-4 pt-1">
          <TocLinks headings={headings} />
        </div>
      </details>
    );
  }

  return (
    <nav
      aria-label="On this page"
      className="sticky top-[92px] max-h-[calc(100vh-120px)] overflow-y-auto"
    >
      <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#59253e]">
        On this page
      </p>
      <TocLinks headings={headings} />
    </nav>
  );
}
