import { useId } from "react";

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
    x: 314,
  },
  {
    category: "Family access",
    description: "Health records · Dose reporting",
    fill: "#c7eadc",
    fillOpacity: 0.72,
    title: "Parent",
    text: "#1d3d33",
    x: 596,
  },
  {
    category: "Progress review",
    description: "School Admin · Teacher",
    fill: "#1d3d33",
    fillOpacity: 0.08,
    title: "Monitoring & Follow-up",
    titleLines: ["Monitoring &", "Follow-up"],
    text: "#1d3d33",
    x: 878,
  },
];

const nodeWidth = 224;
const nodeHeight = 148;
const nodeY = 104;
const pathY = nodeY + nodeHeight / 2;

const workflowStyles = `
.role-workflow-diagram .role-workflow-beam {
  animation: role-workflow-beam-travel 8s linear infinite;
  stroke-dasharray: 2 10;
}

@keyframes role-workflow-beam-travel {
  to {
    stroke-dashoffset: -48;
  }
}

@media (prefers-reduced-motion: reduce) {
  .role-workflow-diagram .role-workflow-beam {
    animation: none;
  }
}
`;

function getIdPrefix(id) {
  return `role-workflow-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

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
  const titleY = nodeY + 64;
  const descriptionY = nodeY + 110;
  const visibleTitleLines = titleLines ?? [title];

  return (
    <g aria-label={`${title}: ${description}`} role="group">
      <rect
        fill={fill}
        fillOpacity={fillOpacity}
        height={nodeHeight}
        rx="18"
        ry="18"
        stroke={text}
        strokeDasharray="1 6"
        strokeLinecap="round"
        strokeWidth="1.25"
        width={nodeWidth}
        x={x}
        y={nodeY}
      />
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize="10"
        fontWeight="700"
        letterSpacing="1.4"
        style={{ textTransform: "uppercase" }}
        x={x + 22}
        y={nodeY + 30}
      >
        {category.toUpperCase()}
      </text>
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize="19"
        fontWeight="700"
        x={x + 22}
        y={titleY}
      >
        {visibleTitleLines.map((line, index) => (
          <tspan key={line} dy={index === 0 ? 0 : 23} x={x + 22}>
            {line}
          </tspan>
        ))}
      </text>
      <text
        fill={text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize="13"
        fontWeight="500"
        x={x + 22}
        y={descriptionY}
      >
        {description.split(" · ").map((item, index) => (
          <tspan key={item} dy={index === 0 ? 0 : 22} x={x + 22}>
            {item}
            {index === 0 ? " ·" : ""}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function WorkflowConnection({ fromX, id, markerId, toX }) {
  const path = `M ${fromX} ${pathY} C ${fromX + 20} ${pathY}, ${toX - 20} ${pathY}, ${toX} ${pathY}`;

  return (
    <g aria-hidden="true">
      <path
        d={path}
        fill="none"
        markerEnd={`url(#${markerId})`}
        opacity="0.3"
        stroke="#97425d"
        strokeLinecap="round"
        strokeWidth="1.25"
      />
      <path
        className="role-workflow-beam"
        d={path}
        fill="none"
        id={id}
        markerEnd={`url(#${markerId})`}
        opacity="0.9"
        stroke="#97425d"
        strokeLinecap="round"
        strokeWidth="1.75"
      />
    </g>
  );
}

export default function RoleWorkflowDiagram() {
  const reactId = useId();
  const idPrefix = getIdPrefix(reactId);
  const markerId = `${idPrefix}-arrow`;
  const titleId = `${idPrefix}-title`;
  const descriptionId = `${idPrefix}-description`;

  return (
    <div className="role-workflow-diagram my-6 w-full max-w-full overflow-x-auto bg-transparent">
      <style>{workflowStyles}</style>
      <svg
        aria-labelledby={`${titleId} ${descriptionId}`}
        className="mx-auto block h-auto min-w-[860px] w-full max-w-[1134px]"
        role="img"
        viewBox="0 0 1134 356"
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
            <path d="M 0 0 L 8 4 L 0 8 Z" fill="#97425d" />
          </marker>
        </defs>

        <WorkflowConnection
          fromX={nodes[0].x + nodeWidth}
          id={`${idPrefix}-admin-teacher`}
          markerId={markerId}
          toX={nodes[1].x}
        />
        <WorkflowConnection
          fromX={nodes[1].x + nodeWidth}
          id={`${idPrefix}-teacher-parent`}
          markerId={markerId}
          toX={nodes[2].x}
        />
        <WorkflowConnection
          fromX={nodes[2].x + nodeWidth}
          id={`${idPrefix}-parent-monitoring`}
          markerId={markerId}
          toX={nodes[3].x}
        />

        {nodes.map((node) => (
          <WorkflowNode key={node.title} {...node} />
        ))}
      </svg>
    </div>
  );
}
