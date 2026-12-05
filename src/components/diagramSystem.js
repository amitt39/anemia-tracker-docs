import { useEffect, useState } from "react";

export const DIAGRAM_TOKENS = Object.freeze({
  colors: Object.freeze({
    ink: "#1c1c19",
    canvas: "#f6f3ee",
    page: "#fcf9f4",
    border: "#d5c2c7",
    connector: "#97425d",
    admin: "#59253e",
    teacher: "#ffd9e1",
    parent: "#c7eadc",
    monitoring: "#1d3d33",
    teacherText: "#59253e",
    parentText: "#1d3d33",
  }),
  node: Object.freeze({
    width: 178,
    height: 116,
    radius: 16,
    padding: 20,
    borderWidth: 1.25,
    borderDash: "1 6",
  }),
  type: Object.freeze({
    categorySize: 9,
    categoryWeight: 700,
    categoryTracking: 1.25,
    titleSize: 17,
    titleWeight: 700,
    descriptionSize: 12,
    descriptionWeight: 500,
  }),
  connector: Object.freeze({
    width: 1.25,
    beamWidth: 1.75,
    dash: "2 10",
    particleSize: 3.2,
    animationSeconds: 2,
  }),
  spacing: Object.freeze({
    node: 32,
    rank: 48,
    frame: 18,
  }),
});

export function getDiagramIdPrefix(prefix, id) {
  return `${prefix}-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

export function hexToRgba(hex, opacity) {
  const value = hex.replace("#", "");
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
}

export function getDiagramRole(text) {
  const normalizedText = text.toLowerCase();

  if (/parent|guardian|family|student-parent|school_parent/.test(normalizedText)) {
    return "parent";
  }

  if (/teacher|classroom|hb_test|screening/.test(normalizedText)) {
    return "teacher";
  }

  if (/admin|school|follow-up|followup|monitor|api|express|database|postgres|db/.test(normalizedText)) {
    return "admin";
  }

  return "neutral";
}

export function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);

    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  return prefersReducedMotion;
}

