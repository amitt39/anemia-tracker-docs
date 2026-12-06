import { Children, isValidElement, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router";
import remarkGfm from "remark-gfm";
import CopyableCodeBlock from "./CopyableCodeBlock.jsx";
import DemoAccountCards from "./DemoAccountCards.jsx";
import DemoStatsGrid from "./DemoStatsGrid.jsx";
import MermaidDiagram from "./MermaidDiagram.jsx";
import RoleWorkflowDiagram from "./RoleWorkflowDiagram.jsx";
import { resolveMarkdownLink } from "../utils/markdownLinks.js";
import {
  createHeadingIdMap,
  createHeadingId,
  normalizeHeadingText,
} from "../utils/markdownHeadings.js";

function findFirstTableRow(children) {
  for (const child of Children.toArray(children)) {
    if (!isValidElement(child)) {
      continue;
    }

    const typeName =
      typeof child.type === "string" ? child.type : child.type?.name;
    if (typeName === "tr") {
      return child;
    }

    const nestedRow = findFirstTableRow(child.props?.children);
    if (nestedRow) {
      return nestedRow;
    }
  }

  return null;
}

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

function containsSpecialBlockLanguage(node) {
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
    normalizedClassNames.includes("language-role-workflow") ||
    normalizedClassNames.includes("language-demo-accounts") ||
    normalizedClassNames.includes("language-demo-stats")
  ) {
    return true;
  }

  return Array.isArray(node.children)
    ? node.children.some(containsSpecialBlockLanguage)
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

function createMarkdownComponents(headingIdsByLine) {
  const fallbackHeadingCounts = new Map();
  const headingProps = (children, node) => ({
    id:
      headingIdsByLine.get(node?.position?.start?.line) ??
      createHeadingId(
        normalizeHeadingText(getHeadingText(children)),
        fallbackHeadingCounts,
      ),
  });

  return {
    h1: ({ children, node }) => (
      <h1
        {...headingProps(children, node)}
        className="mb-6 scroll-mt-[84px] text-4xl font-semibold tracking-[-0.03em] text-[#59253e]"
      >
        {children}
      </h1>
    ),
    h2: ({ children, node }) => (
      <h2
        {...headingProps(children, node)}
        className="mb-4 mt-12 scroll-mt-[84px] text-2xl font-semibold tracking-[-0.02em] text-[#59253e] first:mt-0"
      >
        {children}
      </h2>
    ),
    h3: ({ children, node }) => (
      <h3
        {...headingProps(children, node)}
        className="mb-3 mt-8 scroll-mt-[84px] text-xl font-semibold text-[#59253e]"
      >
        {children}
      </h3>
    ),
    h4: ({ children, node }) => (
      <h4
        {...headingProps(children, node)}
        className="mb-2 mt-6 scroll-mt-[84px] text-lg font-semibold text-[#59253e]"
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
      const isApkDownload =
        href ===
        "https://github.com/amitt39/anemia-tracker-app/releases/download/v1.0.0-preview/anemia-tracker-v1.0.0.apk";
      const className =
        isApkDownload
          ? "my-3 inline-flex min-h-12 items-center justify-center rounded-[9px] bg-[#59253e] px-6 py-3 text-base font-semibold text-[#fcf9f4] no-underline shadow-sm transition-colors hover:bg-[#743b55] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf9f4]"
          : "font-medium text-[#59253e] underline decoration-[#97425d] underline-offset-4 transition-colors hover:text-[#743b55]";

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
          download={isApkDownload ? "anemia-tracker-v1.0.0.apk" : undefined}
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
    table: ({ children }) => {
      const firstRow = findFirstTableRow(children);
      const columnCount = Children.count(firstRow?.props?.children);
      const needsHorizontalScroll = columnCount >= 4;

      return (
        <div className="my-6 w-full max-w-full overflow-x-auto overscroll-x-contain rounded-[10px] border border-[#d5c2c7]">
          <table
            className="w-full table-auto border-collapse text-left text-xs text-[#1c1c19] sm:w-max sm:min-w-full sm:text-sm"
            style={
              needsHorizontalScroll
                ? { minWidth: "max(100%, 560px)" }
                : undefined
            }
          >
            {children}
          </table>
        </div>
      );
    },
    thead: ({ children }) => (
      <thead className="bg-[#f6f3ee] text-[#59253e]">{children}</thead>
    ),
    th: ({ children }) => (
      <th className="whitespace-normal break-words [overflow-wrap:anywhere] border-b border-[#d5c2c7] px-2.5 py-2 font-semibold sm:px-4 sm:py-3">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="whitespace-normal break-words [overflow-wrap:anywhere] border-b border-[#d5c2c7] px-2.5 py-2 align-top sm:px-4 sm:py-3">
        {children}
      </td>
    ),
    tr: ({ children }) => (
      <tr className="even:bg-[#fcf9f4] [&:last-child>td]:border-b-0">
        {children}
      </tr>
    ),
    pre: ({ children, node }) => {
      if (containsSpecialBlockLanguage(node) || containsRenderedDiagram(children)) {
        return children;
      }

      return <CopyableCodeBlock>{children}</CopyableCodeBlock>;
    },
    code: ({ className, children, ...props }) => {
      const language = className?.split(/\s+/);
      const isMermaid = className
        ?.split(/\s+/)
        .includes("language-mermaid");
      const isRoleWorkflow = className
        ?.split(/\s+/)
        .includes("language-role-workflow");

      if (isRoleWorkflow) {
        return <RoleWorkflowDiagram />;
      }

      if (language?.includes("language-demo-accounts")) {
        try {
          return <DemoAccountCards accounts={JSON.parse(String(children))} />;
        } catch {
          return <code>{children}</code>;
        }
      }

      if (language?.includes("language-demo-stats")) {
        try {
          return <DemoStatsGrid items={JSON.parse(String(children))} />;
        } catch {
          return <code>{children}</code>;
        }
      }

      if (isMermaid) {
        return <MermaidDiagram chart={String(children).replace(/\n$/, "")} />;
      }

      return (
        <code
          className={`[overflow-wrap:anywhere] rounded-[4px] bg-[#f6f3ee] px-1.5 py-0.5 text-[0.92em] text-[#59253e] ${className ?? ""}`}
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
  const headingIdsByLine = useMemo(
    () => createHeadingIdMap(content),
    [content],
  );
  const markdownComponents = useMemo(
    () => createMarkdownComponents(headingIdsByLine),
    [headingIdsByLine],
  );

  return (
    <div className="font-sans [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[#1c1c19] [&_pre_code]:whitespace-pre">
      <ReactMarkdown
        components={markdownComponents}
        remarkPlugins={[remarkGfm]}
        skipHtml
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
