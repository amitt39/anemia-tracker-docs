import { Children, isValidElement } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router";
import remarkGfm from "remark-gfm";
import CopyableCodeBlock from "./CopyableCodeBlock.jsx";
import MermaidDiagram from "./MermaidDiagram.jsx";
import RoleWorkflowDiagram from "./RoleWorkflowDiagram.jsx";
import { resolveMarkdownLink } from "../utils/markdownLinks.js";

function containsRenderedDiagram(node) {
  if (!isValidElement(node)) {
    return false;
  }

  if (
    node.type === MermaidDiagram ||
    node.type === RoleWorkflowDiagram
  ) {
    return true;
  }

  return Children.toArray(node.props?.children).some(containsRenderedDiagram);
}

function containsDiagramLanguage(node) {
  if (!node) {
    return false;
  }

  const classNames = node.properties?.className;
  const normalizedClassNames = Array.isArray(classNames)
    ? classNames
    : typeof classNames === "string"
      ? classNames.split(/\s+/)
      : [];

  if (
    normalizedClassNames.includes("language-mermaid") ||
    normalizedClassNames.includes("language-role-workflow")
  ) {
    return true;
  }

  return Array.isArray(node.children)
    ? node.children.some(containsDiagramLanguage)
    : false;
}

function getHeadingText(children) {
  return Children.toArray(children)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") {
        return String(child);
      }

      if (isValidElement(child)) {
        return getHeadingText(child.props.children);
      }

      return "";
    })
    .join("");
}

function createHeadingId(children, headingCounts) {
  const baseId =
    getHeadingText(children)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section";
  const occurrence = headingCounts.get(baseId) ?? 0;
  headingCounts.set(baseId, occurrence + 1);

  return occurrence === 0 ? baseId : `${baseId}-${occurrence + 1}`;
}

function createMarkdownComponents() {
  const headingCounts = new Map();
  const headingProps = (children) => ({
    id: createHeadingId(children, headingCounts),
  });

  return {
    h1: ({ children }) => (
      <h1
        {...headingProps(children)}
        className="mb-6 text-4xl font-semibold tracking-[-0.03em] text-[#59253e]"
      >
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2
        {...headingProps(children)}
        className="mb-4 mt-12 text-2xl font-semibold tracking-[-0.02em] text-[#59253e] first:mt-0"
      >
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3
        {...headingProps(children)}
        className="mb-3 mt-8 text-xl font-semibold text-[#59253e]"
      >
        {children}
      </h3>
    ),
    h4: ({ children }) => (
      <h4
        {...headingProps(children)}
        className="mb-2 mt-6 text-lg font-semibold text-[#59253e]"
      >
        {children}
      </h4>
    ),
    p: ({ children }) => (
      <p className="my-5 text-base leading-8 text-[#1c1c19]">{children}</p>
    ),
    ul: ({ children }) => (
      <ul className="my-5 list-disc space-y-2 pl-6 text-base leading-7 text-[#1c1c19]">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="my-5 list-decimal space-y-2 pl-6 text-base leading-7 text-[#1c1c19]">
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="pl-1">{children}</li>,
    a: ({ href, children }) => {
      const isExternal = /^https?:\/\//i.test(href ?? "");
      const internalRoute = resolveMarkdownLink(href);
      const className =
        "font-medium text-[#59253e] underline decoration-[#97425d] underline-offset-4 transition-colors hover:text-[#743b55]";

      if (internalRoute) {
        return (
          <Link className={className} to={internalRoute}>
            {children}
          </Link>
        );
      }

      return (
        <a
          className={className}
          href={href}
          rel={isExternal ? "noopener noreferrer" : undefined}
          target={isExternal ? "_blank" : undefined}
        >
          {children}
        </a>
      );
    },
    blockquote: ({ children }) => (
      <blockquote className="my-6 border-l-4 border-[#97425d] bg-[#f6f3ee] px-5 py-3 text-[#514348]">
        {children}
      </blockquote>
    ),
    table: ({ children }) => (
      <div className="my-6 w-full max-w-full overflow-x-auto rounded-[10px] border border-[#d5c2c7]">
        <table className="w-max min-w-full border-collapse text-left text-sm text-[#1c1c19]">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-[#f6f3ee] text-[#59253e]">{children}</thead>
    ),
    th: ({ children }) => (
      <th className="whitespace-normal break-words [overflow-wrap:anywhere] border-b border-[#d5c2c7] px-4 py-3 font-semibold">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="whitespace-normal break-words [overflow-wrap:anywhere] border-b border-[#d5c2c7] px-4 py-3 align-top">
        {children}
      </td>
    ),
    tr: ({ children }) => (
      <tr className="even:bg-[#fcf9f4] [&:last-child>td]:border-b-0">
        {children}
      </tr>
    ),
    pre: ({ children, node }) => {
      if (containsDiagramLanguage(node) || containsRenderedDiagram(children)) {
        return children;
      }

      return <CopyableCodeBlock>{children}</CopyableCodeBlock>;
    },
    code: ({ className, children, ...props }) => {
      const isMermaid = className
        ?.split(/\s+/)
        .includes("language-mermaid");
      const isRoleWorkflow = className
        ?.split(/\s+/)
        .includes("language-role-workflow");

      if (isRoleWorkflow) {
        return <RoleWorkflowDiagram />;
      }

      if (isMermaid) {
        return <MermaidDiagram chart={String(children).replace(/\n$/, "")} />;
      }

      return (
        <code
          className={`rounded-[4px] bg-[#f6f3ee] px-1.5 py-0.5 text-[0.92em] text-[#59253e] ${className ?? ""}`}
          {...props}
        >
          {children}
        </code>
      );
    },
    input: ({ checked, type, ...props }) => (
      <input
        {...props}
        checked={checked}
        className="mr-2 accent-[#59253e]"
        disabled={type === "checkbox"}
        readOnly={type === "checkbox"}
        type={type}
      />
    ),
    hr: () => <hr className="my-10 border-0 border-t border-[#d5c2c7]" />,
  };
}

export default function MarkdownRenderer({ content }) {
  return (
    <div className="font-sans [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[#1c1c19] [&_pre_code]:whitespace-pre">
      <ReactMarkdown
        components={createMarkdownComponents()}
        remarkPlugins={[remarkGfm]}
        skipHtml
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
