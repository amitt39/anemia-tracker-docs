import MarkdownRenderer from "../components/MarkdownRenderer.jsx";

export default function DocumentationPage({ content }) {
  return (
    <div className="w-full">
      <article className="min-w-0">
        <MarkdownRenderer content={content} />
      </article>
    </div>
  );
}
