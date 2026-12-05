export default function DiagramFrame({ children, className = "", label }) {
  return (
    <div
      aria-label={label}
      className={`diagram-frame ${className}`}
      role={label ? "group" : undefined}
    >
      <div className="diagram-viewport">{children}</div>
    </div>
  );
}

