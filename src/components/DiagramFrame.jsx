import { useLayoutEffect, useRef } from "react";

const RESPONSIVE_DIAGRAM_BREAKPOINT = 1280;

function getContentWidth(content, currentScale) {
  const contentWidth = content.getBoundingClientRect().width / currentScale;
  const svg = content.matches("svg") ? content : content.querySelector("svg");
  const svgWidth = svg
    ? svg.getBoundingClientRect().width / currentScale
    : 0;

  return Math.max(contentWidth, svgWidth);
}

export default function DiagramFrame({
  children,
  className = "",
  label,
  scaleFloor = 0.78,
}) {
  const viewportRef = useRef(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = viewport?.firstElementChild;

    if (!viewport || !content) {
      return undefined;
    }

    let currentScale = 1;
    let frameId = null;

    function updateScale() {
      frameId = null;
      const viewportStyle = getComputedStyle(viewport);
      const horizontalPadding =
        Number.parseFloat(viewportStyle.paddingLeft) +
        Number.parseFloat(viewportStyle.paddingRight);
      const availableWidth = Math.max(
        1,
        viewport.clientWidth - horizontalPadding,
      );
      const contentWidth = getContentWidth(content, currentScale);
      const shouldScale = window.innerWidth < RESPONSIVE_DIAGRAM_BREAKPOINT;
      const fittedScale = Math.min(1, availableWidth / contentWidth);
      const nextScale = shouldScale
        ? Math.max(scaleFloor, fittedScale)
        : 1;

      if (Math.abs(nextScale - currentScale) > 0.005) {
        currentScale = nextScale;
        content.style.zoom = String(nextScale);
      }
    }

    function scheduleUpdate() {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateScale);
      }
    }

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(viewport);
    resizeObserver.observe(content);

    const mutationObserver = new MutationObserver(scheduleUpdate);
    mutationObserver.observe(content, { childList: true, subtree: true });
    window.addEventListener("resize", scheduleUpdate);
    updateScale();

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", scheduleUpdate);

      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [scaleFloor]);

  return (
    <div
      aria-label={label}
      className={`diagram-frame ${className}`}
      role={label ? "group" : undefined}
    >
      <div className="diagram-viewport" ref={viewportRef}>
        {children}
      </div>
    </div>
  );
}
