import { useMemo } from "react";
import Breadcrumb from "../components/Breadcrumb.jsx";
import MarkdownRenderer from "../components/MarkdownRenderer.jsx";
import PageNavigation from "../components/PageNavigation.jsx";
import TableOfContents from "../components/TableOfContents.jsx";
import { extractTableOfContents } from "../utils/markdownHeadings.js";

export default function DocumentationPage({ content }) {
  const headings = useMemo(() => extractTableOfContents(content), [content]);

  return (
    <div className="w-full">
      <div className="grid min-w-0 gap-12 xl:grid-cols-[minmax(0,1fr)_240px]">
        <article className="min-w-0">
          <Breadcrumb />
          <MarkdownRenderer content={content} />
          <PageNavigation />
        </article>
        <TableOfContents headings={headings} />
      </div>
    </div>
  );
}
