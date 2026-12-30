/** Diagram kinds the assistant emits; keep in sync with looksLikeMermaid in src/assistant/formatReply.js. */
export const DIAGRAM_HEAD = "pie|flowchart|graph|sequenceDiagram|xychart-beta|xychart";

const FENCE_RE = new RegExp("```(?:mermaid)?[^`]*?\\b(?:" + DIAGRAM_HEAD + ")\\b", "i");
const FIRST_FENCE_RE = new RegExp("```(?:mermaid)?[^`]*?\\b(?:" + DIAGRAM_HEAD + ")\\b[^`]*```", "i");

/** @param {string} text */
export function hasDiagramFence(text) {
  return FENCE_RE.test(String(text || ""));
}

/** @param {string} text */
export function firstDiagramFence(text) {
  return String(text || "").match(FIRST_FENCE_RE)?.[0] || null;
}
