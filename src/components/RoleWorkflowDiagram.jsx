import { useId } from "react";
import DiagramFrame from "./DiagramFrame.jsx";
import {
  DIAGRAM_TOKENS,
  getDiagramIdPrefix,
  usePrefersReducedMotion,
} from "./diagramSystem.js";

const nodes = [
  {
    category: "Setup & enrollment",
    description: "School setup · Student enrollment",
    fill: "#59253e",
    fillOpacity: 0.08,
    title: "School Admin",
    text: "#59253e",
    x: 32,
  },
  {
    category: "Screening & scheduling",
    description: "Hb testing · Tablet scheduling",
    fill: "#ffd9e1",
    fillOpacity: 0.7,
    title: "Teacher",
    text: "#59253e",
    x: 274,
  },
  {
    category: "Family access",
    description: "Health records · Dose reporting",
    fill: "#c7eadc",
    fillOpacity: 0.72,
    title: "Parent",
    text: "#1d3d33",
    x: 516,
  },
  {
    category: "Progress review",
    description: "School Admin · Teacher",
    fill: "#1d3d33",
    fillOpacity: 0.08,
    title: "Monitoring & Follow-up",
    titleLines: ["Monitoring &", "Follow-up"],
    text: "#1d3d33",
    x: 758,
  },
];

const nodeWidth = DIAGRAM_TOKENS.node.width;
const nodeHeight = DIAGRAM_TOKENS.node.height;
const nodeY = 90;
const pathY = nodeY + nodeHeight / 2;

function WorkflowNode({
  category,
  description,
  fill,
  fillOpacity,
  title,
  titleLines,
  text,
  x,
}) {
  const titleY = nodeY + 53;
  const descriptionY = nodeY + 93;
  const visibleTitleLines = titleLines ?? [title];

  return (
    <g aria-label={`${title}: ${description}`} role="group">
      <rect
        fill={fill}
        fillOpacity={fillOpacity}
        height={nodeHeight}
        rx={DIAGRAM_TOKENS.node.radius}
        ry={DIAGRAM_TOKENS.node.radius}
        stroke={text}
        strokeDasharray={DIAGRAM_TOKENS.node.borderDash}
        strokeLinecap="round"
        strokeWidth={DIAGRAM_TOKENS.node.borderWidth}
        width={nodeWidth}
        x={x}
        y={nodeY}
      />
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.categorySize}
        fontWeight={DIAGRAM_TOKENS.type.categoryWeight}
        letterSpacing={DIAGRAM_TOKENS.type.categoryTracking}
        style={{ textTransform: "uppercase" }}
        x={x + DIAGRAM_TOKENS.node.padding}
        y={nodeY + 24}
      >
        {category.toUpperCase()}
      </text>
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.titleSize}
        fontWeight={DIAGRAM_TOKENS.type.titleWeight}
        x={x + DIAGRAM_TOKENS.node.padding}
        y={titleY}
      >
        {visibleTitleLines.map((line, index) => (
          <tspan
            key={line}
            dy={index === 0 ? 0 : 20}
            x={x + DIAGRAM_TOKENS.node.padding}
          >
            {line}
          </tspan>
        ))}
      </text>
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.descriptionSize}
        fontWeight={DIAGRAM_TOKENS.type.descriptionWeight}
        x={x + DIAGRAM_TOKENS.node.padding}
        y={descriptionY}
      >
        {description.split(" · ").map((item, index) => (
          <tspan
            key={item}
            dy={index === 0 ? 0 : 17}
            x={x + DIAGRAM_TOKENS.node.padding}
          >
            {item}
            {index === 0 ? " ·" : ""}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function WorkflowConnection({
  fromX,
  index,
  markerId,
  prefersReducedMotion,
  toX,
}) {
  const path = `M ${fromX} ${pathY} C ${fromX + 20} ${pathY}, ${toX - 20} ${pathY}, ${toX} ${pathY}`;

  return (
    <g aria-hidden="true">
      <path
        d={path}
        fill="none"
        markerEnd={`url(#${markerId})`}
        className="diagram-connector-base"
        opacity="0.3"
        stroke={DIAGRAM_TOKENS.colors.connector}
        strokeLinecap="round"
        strokeWidth={DIAGRAM_TOKENS.connector.width}
      />
      {!prefersReducedMotion ? (
        <circle
          className="diagram-particle"
          fill={DIAGRAM_TOKENS.colors.connector}
          opacity="0.95"
          pointerEvents="none"
          r={DIAGRAM_TOKENS.connector.particleSize}
        >
          <animateMotion
            begin={`${index * 0.18}s`}
            dur={`${DIAGRAM_TOKENS.connector.animationSeconds}s`}
            path={path}
            repeatCount="indefinite"
          />
        </circle>
      ) : null}
    </g>
  );
}

export default function RoleWorkflowDiagram() {
  const reactId = useId();
  const prefersReducedMotion = usePrefersReducedMotion();
  const idPrefix = getDiagramIdPrefix("role-workflow", reactId);
  const markerId = `${idPrefix}-arrow`;
  const titleId = `${idPrefix}-title`;
  const descriptionId = `${idPrefix}-description`;

  return (
    <DiagramFrame
      className="role-workflow-diagram"
      label="How the roles work together"
    >
      <svg
        aria-labelledby={`${titleId} ${descriptionId}`}
        className="diagram-svg mx-auto block h-auto min-w-[720px] w-full max-w-[968px]"
        role="img"
        viewBox="0 0 968 300"
        xmlns="http://www.w3.org/2000/svg"
      >
        <title id={titleId}>How the roles work together</title>
        <desc id={descriptionId}>
          School Admin sets up the school, Teacher records health information,
          Parent reports tablet consumption, and School Admin and Teacher
          monitor progress and follow-up.
        </desc>
        <defs>
          <marker
            id={markerId}
            markerHeight="8"
            markerWidth="8"
            orient="auto-start-reverse"
            refX="7"
            refY="4"
            viewBox="0 0 8 8"
          >
            <path
              d="M 0 0 L 8 4 L 0 8 Z"
              fill={DIAGRAM_TOKENS.colors.connector}
            />
          </marker>
        </defs>

        <WorkflowConnection
          fromX={nodes[0].x + nodeWidth}
          index={0}
          markerId={markerId}
          prefersReducedMotion={prefersReducedMotion}
          toX={nodes[1].x}
        />
        <WorkflowConnection
          fromX={nodes[1].x + nodeWidth}
          index={1}
          markerId={markerId}
          prefersReducedMotion={prefersReducedMotion}
          toX={nodes[2].x}
        />
        <WorkflowConnection
          fromX={nodes[2].x + nodeWidth}
          index={2}
          markerId={markerId}
          prefersReducedMotion={prefersReducedMotion}
          toX={nodes[3].x}
        />

        {nodes.map((node) => (
          <WorkflowNode key={node.title} {...node} />
        ))}
      </svg>
    </DiagramFrame>
  );
}
