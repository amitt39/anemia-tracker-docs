import { useEffect, useRef, useState } from "react";

function getTextContent(node) {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }

  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(getTextContent).join("");
  }

  if (node?.props?.children) {
    return getTextContent(node.props.children);
  }

  return "";
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  textArea.select();

  try {
    if (!document.execCommand("copy")) {
      throw new Error("Copy command failed");
    }
  } finally {
    document.body.removeChild(textArea);
  }
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
      <rect height="13" rx="2" stroke="currentColor" strokeWidth="1.8" width="13" x="8" y="8" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
      <path d="m5 12 4 4L19 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7v5m0 4h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </svg>
  );
}

export default function CopyableCodeBlock({ children }) {
  const [status, setStatus] = useState("idle");
  const resetTimer = useRef(null);
  const codeText = getTextContent(children).replace(/\n$/, "");

  useEffect(
    () => () => {
      if (resetTimer.current) {
        window.clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  async function handleCopy() {
    try {
      await copyText(codeText);
      setStatus("copied");
    } catch {
      setStatus("error");
    }

    if (resetTimer.current) {
      window.clearTimeout(resetTimer.current);
    }

    resetTimer.current = window.setTimeout(() => {
      setStatus("idle");
    }, 1800);
  }

  const buttonLabel =
    status === "copied" ? "Copied" : status === "error" ? "Copy failed" : "Copy code";
  const buttonIcon =
    status === "copied" ? <CheckIcon /> : status === "error" ? <ErrorIcon /> : <CopyIcon />;

  return (
    <div className="relative my-6 max-w-full overflow-hidden rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee]">
      <button
        aria-label={buttonLabel}
        className="absolute right-3 top-3 z-10 inline-flex cursor-pointer items-center justify-center rounded-[6px] border border-[#d5c2c7] bg-[#fcf9f4] p-2 text-[#59253e] transition-colors hover:bg-[#ffd9e1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f3ee]"
        onClick={handleCopy}
        type="button"
      >
        <span className="sr-only">{buttonLabel}</span>
        {buttonIcon}
      </button>
      <pre className="m-0 max-w-full overflow-x-auto p-4 pr-24 text-sm leading-6 text-[#1c1c19]">
        {children}
      </pre>
    </div>
  );
}
