import { useEffect, useId, useRef, useState } from "react";
import ApplicationWorkflowDiagram from "./ApplicationWorkflowDiagram.jsx";

let mermaidModulePromise;

const mermaidConfig = {
  startOnLoad: false,
  securityLevel: "strict",
  theme: "base",
  themeVariables: {
    background: "#f6f3ee",
    primaryColor: "#f6f3ee",
    primaryTextColor: "#1c1c19",
    primaryBorderColor: "#59253e",
    lineColor: "#97425d",
    secondaryColor: "#fcf9f4",
    secondaryTextColor: "#1c1c19",
    secondaryBorderColor: "#1d3d33",
    tertiaryColor: "#fcf9f4",
    tertiaryTextColor: "#1c1c19",
    tertiaryBorderColor: "#d5c2c7",
    edgeLabelBackground: "#fcf9f4",
    clusterBkg: "#f6f3ee",
    clusterBorder: "#d5c2c7",
    fontFamily: "Atkinson Hyperlegible Next, sans-serif",
  },
};

function loadMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize(mermaidConfig);
      return mermaid;
    });
  }

  return mermaidModulePromise;
}

function getDiagramId(id) {
  return `mermaid-diagram-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : "Unknown Mermaid error";
}

function RenderedMermaidDiagram({ chart }) {
  const reactId = useId();
  const diagramId = getDiagramId(reactId);
  const containerRef = useRef(null);
  const [renderState, setRenderState] = useState(() => ({
    chart,
    error: null,
    status: "loading",
  }));
  const status = renderState.chart === chart ? renderState.status : "loading";
  const error = renderState.chart === chart ? renderState.error : null;

  useEffect(() => {
    let isCancelled = false;
    const container = containerRef.current;

    async function renderDiagram() {
      try {
        const mermaid = await loadMermaid();

        if (isCancelled || !container) {
          return;
        }

        const { svg, bindFunctions } = await mermaid.render(
          diagramId,
          chart,
        );

        if (isCancelled || !container) {
          return;
        }

        container.innerHTML = svg;
        bindFunctions?.(container);
        setRenderState({ chart, error: null, status: "ready" });
      } catch (renderError) {
        if (isCancelled) {
          return;
        }

        setRenderState({
          chart,
          error: getErrorMessage(renderError),
          status: "error",
        });
      }
    }

    renderDiagram();

    return () => {
      isCancelled = true;

      if (container) {
        container.innerHTML = "";
      }
    };
  }, [chart, diagramId]);

  return (
    <div
      aria-busy={status === "loading"}
      className="my-6 w-full max-w-full overflow-x-auto rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] p-4"
    >
      {status === "loading" ? (
        <p className="text-sm leading-6 text-[#514348]">Rendering diagram…</p>
      ) : null}

      <div
        aria-label="Rendered Mermaid diagram"
        className="min-w-max [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-none"
        ref={containerRef}
      />

      {status === "error" ? (
        <div className="mt-4">
          <p className="mb-3 text-sm leading-6 text-[#59253e]">
            This diagram could not be rendered. The original source is shown
            below.
          </p>
          <pre className="max-w-full overflow-x-auto rounded-[10px] border border-[#d5c2c7] bg-[#fcf9f4] p-4 text-sm leading-6 text-[#1c1c19]">
            <code>{chart}</code>
          </pre>
          {error ? (
            <p className="mt-3 text-xs leading-5 text-[#514348]">
              Mermaid error: {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function MermaidDiagram({ chart }) {
  if (ApplicationWorkflowDiagram.supportsChart(chart)) {
    return <ApplicationWorkflowDiagram chart={chart} />;
  }

  return <RenderedMermaidDiagram chart={chart} />;
}
