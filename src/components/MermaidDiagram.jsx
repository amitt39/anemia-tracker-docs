import { useEffect, useId, useRef, useState } from "react";
import ApplicationWorkflowDiagram from "./ApplicationWorkflowDiagram.jsx";
import DiagramFrame from "./DiagramFrame.jsx";
import {
  DIAGRAM_TOKENS,
  getDiagramRole,
} from "./diagramSystem.js";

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
    nodeBorder: "#97425d",
    edgeLabelBackground: "#fcf9f4",
    clusterBkg: "#f6f3ee",
    clusterBorder: "#d5c2c7",
    fontFamily: "Atkinson Hyperlegible Next, sans-serif",
  },
  flowchart: {
    curve: "basis",
    htmlLabels: true,
    nodeSpacing: DIAGRAM_TOKENS.spacing.node,
    padding: DIAGRAM_TOKENS.node.padding,
    rankSpacing: DIAGRAM_TOKENS.spacing.rank,
    useMaxWidth: false,
  },
  sequence: {
    actorMargin: DIAGRAM_TOKENS.spacing.node,
    boxMargin: DIAGRAM_TOKENS.node.padding,
    diagramMarginX: DIAGRAM_TOKENS.node.padding,
    diagramMarginY: DIAGRAM_TOKENS.node.padding,
    messageMargin: DIAGRAM_TOKENS.spacing.node,
    noteMargin: DIAGRAM_TOKENS.node.padding,
    useMaxWidth: false,
  },
  state: {
    nodeSpacing: DIAGRAM_TOKENS.spacing.node,
    rankSpacing: DIAGRAM_TOKENS.spacing.rank,
    useMaxWidth: false,
  },
  er: {
    diagramPadding: DIAGRAM_TOKENS.node.padding,
    entityPadding: DIAGRAM_TOKENS.node.padding,
    minEntityHeight: DIAGRAM_TOKENS.node.height,
    minEntityWidth: DIAGRAM_TOKENS.node.width,
    useMaxWidth: false,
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

const svgNamespace = "http://www.w3.org/2000/svg";

function getConnectorPath(element) {
  if (element.tagName.toLowerCase() === "line") {
    const x1 = element.getAttribute("x1");
    const y1 = element.getAttribute("y1");
    const x2 = element.getAttribute("x2");
    const y2 = element.getAttribute("y2");

    if ([x1, y1, x2, y2].some((value) => value === null)) {
      return null;
    }

    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }

  return element.getAttribute("d");
}

function enhanceRenderedMermaidSvg(container) {
  const svg = container.querySelector("svg");

  if (!svg) {
    return;
  }

  const nodeElements = svg.querySelectorAll(
    ".node, .actor, .entityBox, .stateGroup",
  );

  nodeElements.forEach((element) => {
    const role = getDiagramRole(
      element.textContent || element.parentElement?.textContent || "",
    );
    element.classList.add(`diagram-node-${role}`);
  });

  const connectorElements = svg.querySelectorAll(
    ".edgePath path, path.flowchart-link, path.transition, path.relationshipLine, .messageLine0, .messageLine1",
  );
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  connectorElements.forEach((element, index) => {
    const path = getConnectorPath(element);

    if (!path) {
      return;
    }

    element.classList.add("diagram-connector-base");

    if (prefersReducedMotion) {
      return;
    }

    const particle = document.createElementNS(svgNamespace, "circle");
    particle.classList.add("diagram-particle");
    particle.setAttribute("aria-hidden", "true");
    particle.setAttribute("fill", DIAGRAM_TOKENS.colors.connector);
    particle.setAttribute("opacity", "0.95");
    particle.setAttribute("pointer-events", "none");
    particle.setAttribute("r", String(DIAGRAM_TOKENS.connector.particleSize));

    const motion = document.createElementNS(svgNamespace, "animateMotion");
    motion.setAttribute("begin", `${(index * 0.16).toFixed(2)}s`);
    motion.setAttribute(
      "dur",
      `${DIAGRAM_TOKENS.connector.animationSeconds}s`,
    );
    motion.setAttribute("path", path);
    motion.setAttribute("repeatCount", "indefinite");
    particle.appendChild(motion);

    element.parentNode?.appendChild(particle);
  });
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
        enhanceRenderedMermaidSvg(container);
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
    <DiagramFrame
      className="mermaid-diagram-frame"
      label="Rendered Mermaid diagram"
    >
      <div aria-busy={status === "loading"} className="diagram-mermaid">
        {status === "loading" ? (
          <p className="text-sm leading-6 text-[#514348]">Rendering diagram…</p>
        ) : null}

        <div aria-label="Rendered Mermaid diagram" ref={containerRef} />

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
    </DiagramFrame>
  );
}

export default function MermaidDiagram({ chart }) {
  if (ApplicationWorkflowDiagram.supportsChart(chart)) {
    return <ApplicationWorkflowDiagram chart={chart} />;
  }

  return <RenderedMermaidDiagram chart={chart} />;
}
