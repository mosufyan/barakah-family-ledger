/** The chart under an answer that compares several years. Pure. */

function chartNumber(n) {
  return Math.max(0, Math.round((Number(n) || 0) * 100) / 100);
}

function niceCeil(n) {
  if (!(n > 0)) return 1;
  // Tops close to the tallest bar that also give few axis numbers, so they never collide on a phone.
  const need = n * 1.05;
  const unit = 10 ** Math.floor(Math.log10(need));
  const top = [1, 1.6, 2, 3.5, 5, 8, 10].find((t) => t * unit >= need) || 10;
  return Number((top * unit).toPrecision(6));
}

/** How many numbers the chart library (d3) writes on an axis from lo to hi. */
export function axisNumbers(lo, hi) {
  const raw = (hi - lo) / 10;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / unit;
  const step = (lead >= Math.sqrt(50) ? 10 : lead >= Math.sqrt(10) ? 5 : lead >= Math.SQRT2 ? 2 : 1) * unit;
  return Math.floor(hi / step + 1e-9) - Math.ceil(lo / step - 1e-9) + 1;
}

/** Round numbers around the lowest and highest point, widened until the axis stays readable. */
function niceRange(min, max) {
  const span = max - min || max * 0.1 || 1;
  const step = 10 ** Math.floor(Math.log10(span)) / 2;
  const lo = Math.max(0, Math.floor(min / step) * step);
  let hi = Math.ceil(max / step) * step;
  while (hi <= lo || axisNumbers(lo, hi) > 11) hi += step;
  return [lo, hi].map((n) => Number(n.toPrecision(12)));
}

/** Bars start at zero so heights compare honestly; lines hug their range. */
export function xyChart({ title, years, yLabel, series }) {
  const values = series.flatMap((s) => s.values.map(chartNumber));
  const lineOnly = series.every((s) => s.kind === "line");
  const [lo, hi] = lineOnly ? niceRange(Math.min(...values), Math.max(...values)) : [0, niceCeil(Math.max(...values))];
  const lines = [
    "```mermaid",
    "xychart-beta",
    `  title "${title}"`,
    `  x-axis [${years.map((y) => `"${y}"`).join(", ")}]`,
    `  y-axis "${yLabel}" ${lo} --> ${hi}`,
    ...series.map((s) => `  ${s.kind || "bar"} [${s.values.map(chartNumber).join(", ")}]`),
    "```",
  ];
  return lines.join("\n");
}
