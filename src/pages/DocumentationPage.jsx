import { useMemo } from "react";
import MarkdownRenderer from "../components/MarkdownRenderer.jsx";
import TableOfContents from "../components/TableOfContents.jsx";
import { extractMarkdownHeadings } from "../utils/markdownHeadings.js";

export default function DocumentationPage({ content }) {
  const headings = useMemo(() => extractMarkdownHeadings(content), [content]);

  return (
    <div className="w-full">
      <div className="mb-8 xl:hidden">
        <TableOfContents collapsible headings={headings} />
      </div>

      <div className="grid min-w-0 gap-12 xl:grid-cols-[minmax(0,1fr)_220px]">
        <article className="min-w-0">
          <MarkdownRenderer content={content} headings={headings} />
        </article>

        <aside className="hidden min-w-0 xl:block">
          <TableOfContents headings={headings} />
        </aside>
      </div>
    </div>
  );
}
