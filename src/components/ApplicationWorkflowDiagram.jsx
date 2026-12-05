import { useId } from "react";
import DiagramFrame from "./DiagramFrame.jsx";
import {
  DIAGRAM_TOKENS,
  getDiagramIdPrefix,
  hexToRgba,
  usePrefersReducedMotion,
} from "./diagramSystem.js";

const palette = {
  admin: {
    fill: "#59253e",
    fillOpacity: 0.08,
    stroke: "#59253e",
    text: "#59253e",
  },
  teacher: {
    fill: "#ffd9e1",
    fillOpacity: 0.7,
    stroke: "#59253e",
    text: "#59253e",
  },
  parent: {
    fill: "#c7eadc",
    fillOpacity: 0.72,
    stroke: "#1d3d33",
    text: "#1d3d33",
  },
  monitoring: {
    fill: "#1d3d33",
    fillOpacity: 0.08,
    stroke: "#1d3d33",
    text: "#1d3d33",
  },
  adminAction: {
    fill: "#ffd9e1",
    fillOpacity: 0.72,
    stroke: "#97425d",
    text: "#59253e",
  },
  adminOwner: {
    fill: "#97425d",
    fillOpacity: 0.2,
    stroke: "#59253e",
    text: "#59253e",
  },
  teacherOutcome: {
    fill: "#e7ccd8",
    fillOpacity: 0.8,
    stroke: "#97425d",
    text: "#59253e",
  },
  neutral: {
    fill: "#fcf9f4",
    fillOpacity: 0.72,
    stroke: "#97425d",
    text: "#59253e",
  },
};

const nodeWidth = DIAGRAM_TOKENS.node.width;
const nodeHeight = DIAGRAM_TOKENS.node.height;

function getWorkflowStyle(styleName) {
  return palette[styleName] ?? palette.neutral;
}

function getNodeEdgeCenter(node, side) {
  return {
    x: node.x + (side === "right" ? nodeWidth : 0),
    y: node.y + nodeHeight / 2,
  };
}

function WorkflowNode({
  category,
  descriptionLines,
  style,
  titleLines,
  x,
  y,
}) {
  const colors = getWorkflowStyle(style);

  return (
    <g
      aria-label={`${titleLines.join(" ")}: ${descriptionLines.join(" ")}`}
      role="group"
      transform={`translate(${x} ${y})`}
    >
      <rect
        fill={colors.fill}
        fillOpacity={colors.fillOpacity}
        height={nodeHeight}
        rx={DIAGRAM_TOKENS.node.radius}
        ry={DIAGRAM_TOKENS.node.radius}
        stroke={colors.stroke}
        strokeDasharray={DIAGRAM_TOKENS.node.borderDash}
        strokeLinecap="round"
        strokeWidth={DIAGRAM_TOKENS.node.borderWidth}
        width={nodeWidth}
      />
      <text
        fill={colors.text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.categorySize}
        fontWeight={DIAGRAM_TOKENS.type.categoryWeight}
        letterSpacing={DIAGRAM_TOKENS.type.categoryTracking}
        x="20"
        y="24"
      >
        {category.toUpperCase()}
      </text>
      <text
        fill={colors.text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.titleSize}
        fontWeight={DIAGRAM_TOKENS.type.titleWeight}
        x="20"
        y="53"
      >
        {titleLines.map((line, index) => (
          <tspan key={line} dy={index === 0 ? 0 : 20} x="20">
            {line}
          </tspan>
        ))}
      </text>
      <text
        fill={colors.text}
        fontFamily="Atkinson Hyperlegible Next, sans-serif"
        fontSize={DIAGRAM_TOKENS.type.descriptionSize}
        fontWeight={DIAGRAM_TOKENS.type.descriptionWeight}
        x="20"
        y="93"
      >
        {descriptionLines.map((line, index) => (
          <tspan key={line} dy={index === 0 ? 0 : 17} x="20">
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function WorkflowHtmlNode({ category, descriptionLines, style, titleLines, x, y }) {
  const colors = getWorkflowStyle(style);

  return (
    <div
      aria-label={`${titleLines.join(" ")}: ${descriptionLines.join(" ")}`}
      role="group"
      style={{
        backgroundColor: hexToRgba(colors.fill, colors.fillOpacity),
        border: `${DIAGRAM_TOKENS.node.borderWidth}px dotted ${colors.stroke}`,
        borderRadius: `${DIAGRAM_TOKENS.node.radius}px`,
        boxSizing: "border-box",
        color: colors.text,
        fontFamily: "Atkinson Hyperlegible Next, sans-serif",
        height: `${nodeHeight}px`,
        left: `${x}px`,
        position: "absolute",
        top: `${y}px`,
        width: `${nodeWidth}px`,
      }}
    >
      <span
        style={{
          fontSize: `${DIAGRAM_TOKENS.type.categorySize}px`,
          fontWeight: DIAGRAM_TOKENS.type.categoryWeight,
          left: "20px",
          letterSpacing: "1.25px",
          lineHeight: "11px",
          position: "absolute",
          textTransform: "uppercase",
          top: "15px",
        }}
      >
        {category}
      </span>
      <span
        style={{
          fontSize: `${DIAGRAM_TOKENS.type.titleSize}px`,
          fontWeight: DIAGRAM_TOKENS.type.titleWeight,
          left: "20px",
          lineHeight: "20px",
          position: "absolute",
          top: "39px",
        }}
      >
        {titleLines.map((line) => (
          <span key={line} style={{ display: "block" }}>
            {line}
          </span>
        ))}
      </span>
      <span
        style={{
          fontSize: `${DIAGRAM_TOKENS.type.descriptionSize}px`,
          fontWeight: DIAGRAM_TOKENS.type.descriptionWeight,
          left: "20px",
          lineHeight: "17px",
          position: "absolute",
          top: "80px",
        }}
      >
        {descriptionLines.map((line) => (
          <span key={line} style={{ display: "block" }}>
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}

function createCubicConnector(start, end) {
  const horizontalOffset = Math.max(18, (end.x - start.x) * 0.48);

  return `M ${start.x} ${start.y} C ${start.x + horizontalOffset} ${start.y}, ${end.x - horizontalOffset} ${end.y}, ${end.x} ${end.y}`;
}

function getSetupConnectorPaths(nodes) {
  const [owner, school, teacher, classroom, assignment, students, access] =
    nodes;
  const assignmentLeft = getNodeEdgeCenter(assignment, "left");
  const mergePoint = {
    x: assignmentLeft.x - 20,
    y: assignmentLeft.y,
  };

  return [
    {
      begin: 0.1,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: `M ${getNodeEdgeCenter(owner, "right").x} ${getNodeEdgeCenter(owner, "right").y} L ${getNodeEdgeCenter(school, "left").x} ${getNodeEdgeCenter(school, "left").y}`,
    },
    {
      begin: 0.7,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: createCubicConnector(
        getNodeEdgeCenter(school, "right"),
        getNodeEdgeCenter(teacher, "left"),
      ),
    },
    {
      begin: 1.1,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: createCubicConnector(
        getNodeEdgeCenter(school, "right"),
        getNodeEdgeCenter(classroom, "left"),
      ),
    },
    {
      begin: 1.6,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: createCubicConnector(
        getNodeEdgeCenter(teacher, "right"),
        mergePoint,
      ),
    },
    {
      begin: 2.1,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: createCubicConnector(
        getNodeEdgeCenter(classroom, "right"),
        mergePoint,
      ),
    },
    {
      begin: 2.6,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: `M ${mergePoint.x} ${mergePoint.y} L ${assignmentLeft.x} ${assignmentLeft.y}`,
    },
    {
      begin: 0.9,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: `M ${getNodeEdgeCenter(assignment, "right").x} ${getNodeEdgeCenter(assignment, "right").y} L ${getNodeEdgeCenter(students, "left").x} ${getNodeEdgeCenter(students, "left").y}`,
    },
    {
      begin: 1.4,
      duration: DIAGRAM_TOKENS.connector.animationSeconds,
      d: `M ${getNodeEdgeCenter(students, "right").x} ${getNodeEdgeCenter(students, "right").y} L ${getNodeEdgeCenter(access, "left").x} ${getNodeEdgeCenter(access, "left").y}`,
    },
  ];
}

function SetupConnectorLayer({ definition }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const connectorPaths = getSetupConnectorPaths(definition.nodes);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0"
      height={definition.height}
      preserveAspectRatio="none"
      viewBox={`0 0 ${definition.width} ${definition.height}`}
      width={definition.width}
      xmlns="http://www.w3.org/2000/svg"
    >
      {connectorPaths.map(({ d }, index) => (
        <path
          className="diagram-connector-base"
          d={d}
          key={`setup-connector-${index}`}
          fill="none"
          stroke={DIAGRAM_TOKENS.colors.connector}
          strokeLinecap="round"
          strokeOpacity="0.4"
          strokeWidth={DIAGRAM_TOKENS.connector.width}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {!prefersReducedMotion
        ? connectorPaths.map(({ begin, d, duration }, index) => (
            <circle
              className="diagram-particle"
              fill={DIAGRAM_TOKENS.colors.connector}
              key={`setup-particle-${index}`}
              opacity="0.95"
              r={DIAGRAM_TOKENS.connector.particleSize}
            >
              <animateMotion
                begin={`${begin}s`}
                dur={`${duration}s`}
                path={d}
                repeatCount="indefinite"
              />
            </circle>
          ))
        : null}
    </svg>
  );
}

function SetupWorkflowDiagram({ definition }) {
  return (
    <DiagramFrame
      className="application-workflow-diagram"
      label="School setup and student enrollment workflow diagram"
    >
      <div
        style={{
          height: `${definition.height}px`,
          margin: "0 auto",
          minWidth: `${Math.min(definition.width, 920)}px`,
          position: "relative",
          width: `${definition.width}px`,
        }}
      >
        <SetupConnectorLayer definition={definition} />
        {definition.nodes.map((node, index) => (
          <WorkflowHtmlNode key={`${node.titleLines.join("-")}-${index}`} {...node} />
        ))}
      </div>
    </DiagramFrame>
  );
}

function WorkflowConnection({
  d,
  index,
  markerId,
  prefersReducedMotion,
  showMarker = true,
}) {
  return (
    <g aria-hidden="true" fill="none" pointerEvents="none">
      <path
        className="diagram-connector-base"
        d={d}
        markerEnd={showMarker ? `url(#${markerId})` : undefined}
        opacity="0.24"
        stroke={DIAGRAM_TOKENS.colors.connector}
        strokeLinecap="round"
        strokeWidth={DIAGRAM_TOKENS.connector.width}
        vectorEffect="non-scaling-stroke"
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
            begin={`${index * 0.16}s`}
            dur={`${DIAGRAM_TOKENS.connector.animationSeconds}s`}
            path={d}
            repeatCount="indefinite"
          />
        </circle>
      ) : null}
    </g>
  );
}

function SetupDiagram() {
  const nodes = [
    {
      category: "Owner",
      descriptionLines: ["School setup · enrollment"],
      style: "adminOwner",
      titleLines: ["School Admin"],
      x: 20,
      y: 164,
    },
    {
      category: "Admin action",
      descriptionLines: ["School structure"],
      style: "adminAction",
      titleLines: ["Set up school"],
      x: 255,
      y: 164,
    },
    {
      category: "Admin action",
      descriptionLines: ["Teacher account"],
      style: "adminAction",
      titleLines: ["Create teacher"],
      x: 490,
      y: 12,
    },
    {
      category: "Admin action",
      descriptionLines: ["Grade and section"],
      style: "adminAction",
      titleLines: ["Create classroom"],
      x: 490,
      y: 316,
    },
    {
      category: "Admin action",
      descriptionLines: ["Primary teacher"],
      style: "adminAction",
      titleLines: ["Assign teacher", "to classroom"],
      x: 725,
      y: 164,
    },
    {
      category: "Admin action",
      descriptionLines: ["Classroom roster"],
      style: "adminAction",
      titleLines: ["Enroll students"],
      x: 960,
      y: 164,
    },
    {
      category: "Teacher outcome",
      descriptionLines: ["Assigned students"],
      style: "teacherOutcome",
      titleLines: ["Teacher access", "enabled"],
      x: 1195,
      y: 164,
    },
  ];

  return { height: 456, nodes, width: 1390 };
}

function ParentOnboardingDiagram() {
  const nodes = [
    {
      category: "Role",
      descriptionLines: ["School setup + linking"],
      style: "admin",
      titleLines: ["School Admin"],
      x: 20,
      y: 232,
    },
    {
      category: "Automatic path",
      descriptionLines: ["Registered phone"],
      style: "admin",
      titleLines: ["Enroll student", "with phone"],
      x: 250,
      y: 80,
    },
    {
      category: "Automatic path",
      descriptionLines: ["During enrollment"],
      style: "parent",
      titleLines: ["Automatic", "child link"],
      x: 450,
      y: 80,
    },
    {
      category: "Automatic path",
      descriptionLines: ["Six-digit code"],
      style: "parent",
      titleLines: ["Parent verifies", "phone OTP"],
      x: 650,
      y: 80,
    },
    {
      category: "Shared outcome",
      descriptionLines: ["Verified access"],
      style: "parent",
      titleLines: ["Parent accesses", "child records"],
      x: 1280,
      y: 232,
    },
    {
      category: "Invitation path",
      descriptionLines: ["In-app invitation"],
      style: "admin",
      titleLines: ["Send school", "invitation"],
      x: 250,
      y: 360,
    },
    {
      category: "Invitation path",
      descriptionLines: ["Parent action"],
      style: "parent",
      titleLines: ["Accept", "invitation"],
      x: 450,
      y: 360,
    },
    {
      category: "Invitation path",
      descriptionLines: ["Pending request"],
      style: "neutral",
      titleLines: ["Child-link", "request"],
      x: 650,
      y: 360,
    },
    {
      category: "Invitation path",
      descriptionLines: ["Parent action"],
      style: "parent",
      titleLines: ["Parent confirms", "child link"],
      x: 850,
      y: 360,
    },
    {
      category: "Invitation path",
      descriptionLines: ["School action"],
      style: "admin",
      titleLines: ["School verifies", "link"],
      x: 1050,
      y: 360,
    },
  ];

  const connections = [
    "M 198 290 C 220 290, 220 138, 250 138",
    "M 198 290 C 220 290, 220 418, 250 418",
    "M 428 138 C 438 138, 440 138, 450 138",
    "M 628 138 C 638 138, 640 138, 650 138",
    "M 828 138 C 950 138, 1100 290, 1280 290",
    "M 428 418 C 438 418, 440 418, 450 418",
    "M 628 418 C 638 418, 640 418, 650 418",
    "M 828 418 C 838 418, 840 418, 850 418",
    "M 1028 418 C 1038 418, 1040 418, 1050 418",
    "M 1228 418 C 1250 418, 1250 290, 1280 290",
  ];

  return { connections, height: 520, nodes, width: 1480 };
}

function HbSupplementationDiagram() {
  const nodes = [
    {
      category: "Role",
      descriptionLines: ["Assigned student"],
      style: "teacher",
      titleLines: ["Teacher"],
      x: 20,
      y: 150,
    },
    {
      category: "Step 1",
      descriptionLines: ["Health record"],
      style: "teacher",
      titleLines: ["Record Hb", "result"],
      x: 216,
      y: 150,
    },
    {
      category: "Step 2",
      descriptionLines: ["Existing result"],
      style: "neutral",
      titleLines: ["Select reference", "Hb test"],
      x: 412,
      y: 150,
    },
    {
      category: "Step 3",
      descriptionLines: ["Teacher-initiated"],
      style: "teacher",
      titleLines: ["Create tablet", "course"],
      x: 608,
      y: 150,
    },
    {
      category: "Step 4",
      descriptionLines: ["Start to end dates"],
      style: "neutral",
      titleLines: ["Generate weekly", "dose schedule"],
      x: 804,
      y: 150,
    },
    {
      category: "Family view",
      descriptionLines: ["Scheduled doses"],
      style: "parent",
      titleLines: ["Parent views", "schedule"],
      x: 1000,
      y: 20,
    },
    {
      category: "School view",
      descriptionLines: ["Course and doses"],
      style: "monitoring",
      titleLines: ["School Admin", "monitors"],
      x: 1000,
      y: 278,
    },
  ];

  const connections = [
    "M 198 208 C 208 208, 206 208, 216 208",
    "M 394 208 C 404 208, 402 208, 412 208",
    "M 590 208 C 600 208, 598 208, 608 208",
    "M 786 208 C 796 208, 794 208, 804 208",
    "M 982 208 C 994 208, 990 78, 1000 78",
    "M 982 208 C 994 208, 990 336, 1000 336",
  ];

  return { connections, height: 440, nodes, width: 1190 };
}

function DoseMonitoringDiagram() {
  const nodes = [
    {
      category: "Role",
      descriptionLines: ["Verified child"],
      style: "parent",
      titleLines: ["Parent"],
      x: 20,
      y: 160,
    },
    {
      category: "Action",
      descriptionLines: ["Parent statement"],
      style: "parent",
      titleLines: ["Report scheduled", "dose"],
      x: 210,
      y: 160,
    },
    {
      category: "Record",
      descriptionLines: ["Status updated"],
      style: "neutral",
      titleLines: ["Dose record", "updated"],
      x: 400,
      y: 160,
    },
    {
      category: "Monitoring",
      descriptionLines: ["School-wide view"],
      style: "admin",
      titleLines: ["School Admin", "monitors"],
      x: 590,
      y: 20,
    },
    {
      category: "Monitoring",
      descriptionLines: ["Assigned students"],
      style: "teacher",
      titleLines: ["Teacher", "monitors"],
      x: 590,
      y: 160,
    },
    {
      category: "Follow-up input",
      descriptionLines: ["Date has passed"],
      style: "neutral",
      titleLines: ["Overdue", "dose"],
      x: 590,
      y: 300,
    },
    {
      category: "School action",
      descriptionLines: ["Manual review"],
      style: "admin",
      titleLines: ["Manually flag", "student"],
      x: 790,
      y: 20,
    },
    {
      category: "School follow-up",
      descriptionLines: ["Overdue or flagged"],
      style: "monitoring",
      titleLines: ["School Admin", "follow-up queue"],
      x: 790,
      y: 160,
    },
    {
      category: "Teacher dashboard",
      descriptionLines: ["Flagged students only"],
      style: "teacher",
      titleLines: ["Teacher flagged-", "student count"],
      x: 790,
      y: 300,
    },
  ];

  const connections = [
    "M 198 218 C 208 218, 210 218, 220 218",
    "M 388 218 C 398 218, 390 218, 400 218",
    "M 578 218 C 590 218, 582 78, 590 78",
    "M 578 218 C 586 218, 582 218, 590 218",
    "M 578 218 C 590 218, 582 358, 590 358",
    "M 768 78 C 778 78, 780 78, 790 78",
    "M 768 358 C 780 358, 778 218, 790 218",
    "M 879 136 L 879 160",
    "M 968 78 C 1000 122, 1000 358, 968 358",
  ];

  return { connections, height: 440, nodes, width: 1120 };
}

function getDiagramDefinition(chart) {
  if (chart.includes("Teacher access enabled")) {
    return SetupDiagram();
  }

  if (chart.includes("Enroll student with parent phone")) {
    return ParentOnboardingDiagram();
  }

  if (chart.includes("Generate weekly dose schedule")) {
    return HbSupplementationDiagram();
  }

  if (chart.includes("Dose record updated")) {
    return DoseMonitoringDiagram();
  }

  return null;
}

function isApplicationWorkflowChart(chart) {
  return Boolean(
    chart &&
      (chart.includes("Teacher access enabled") ||
        chart.includes("Enroll student with parent phone") ||
        chart.includes("Generate weekly dose schedule") ||
        chart.includes("Dose record updated")),
  );
}

function ApplicationWorkflowDiagram({ chart }) {
  const reactId = useId();
  const prefersReducedMotion = usePrefersReducedMotion();
  const idPrefix = getDiagramIdPrefix("application-workflow", reactId);
  const markerId = `${idPrefix}-arrow`;
  const titleId = `${idPrefix}-title`;
  const descriptionId = `${idPrefix}-description`;
  const isSetupDiagram = chart.includes("Teacher access enabled");
  const arrowColor = DIAGRAM_TOKENS.colors.connector;
  const definition = getDiagramDefinition(chart);

  if (!definition) {
    return null;
  }

  if (isSetupDiagram) {
    return <SetupWorkflowDiagram definition={definition} />;
  }

  return (
    <DiagramFrame
      className="application-workflow-diagram"
      label="Application workflow diagram"
    >
      <svg
        aria-labelledby={`${titleId} ${descriptionId}`}
        className="diagram-svg mx-auto block h-auto max-w-none"
        role="img"
        style={{ minWidth: `${Math.min(definition.width, 920)}px`, width: "100%" }}
        viewBox={`0 0 ${definition.width} ${definition.height}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <title id={titleId}>Application workflow diagram</title>
        <desc id={descriptionId}>
          A visual summary of the roles, actions, records, and monitoring steps
          in the Application Workflow.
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
            <path d="M 0 0 L 8 4 L 0 8 Z" fill={arrowColor} opacity="1" />
          </marker>
        </defs>

        {definition.connections.map((connection, index) => (
          <WorkflowConnection
            d={typeof connection === "string" ? connection : connection.d}
            index={index}
            key={`${typeof connection === "string" ? connection : connection.d}-${index}`}
            markerId={markerId}
            prefersReducedMotion={prefersReducedMotion}
            showMarker={
              typeof connection === "string" ? true : connection.showMarker
            }
          />
        ))}

        {definition.nodes.map((node, index) => (
          <WorkflowNode key={`${node.titleLines.join("-")}-${index}`} {...node} />
        ))}
      </svg>
    </DiagramFrame>
  );
}

ApplicationWorkflowDiagram.supportsChart = isApplicationWorkflowChart;

export default ApplicationWorkflowDiagram;
