/** Inline SVG icons for the ledger assistant (portfolio-parity, no emoji). */

function svg(path, { size = 16, className = "" } = {}) {
  const cls = className ? ` class="${className}"` : "";
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export const assistantIcons = {
  sparkles: (opts) =>
    svg(
      `<path d="M12 3v3"/><path d="M12 18v3"/><path d="M3 12h3"/><path d="M18 12h3"/><path d="m5.6 5.6 2.1 2.1"/><path d="m16.3 16.3 2.1 2.1"/><path d="m5.6 18.4 2.1-2.1"/><path d="m16.3 7.7 2.1-2.1"/><circle cx="12" cy="12" r="2.2"/>`,
      opts
    ),
  globe: (opts) =>
    svg(
      `<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>`,
      opts
    ),
  x: (opts) => svg(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`, opts),
  mic: (opts) =>
    svg(
      `<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0"/><path d="M12 19v3"/><path d="M8 22h8"/>`,
      opts
    ),
  waveform: (opts) => svg(`<path d="M3 10v4"/><path d="M7.5 6v12"/><path d="M12 3v18"/><path d="M16.5 7v10"/><path d="M21 10v4"/>`, opts),
  target: (opts) => svg(`<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>`, opts),
  stop: (opts) => svg(`<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/>`, opts),
  headphones: (opts) =>
    svg(
      `<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><path d="M21 16v2a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h3z"/><path d="M3 16v2a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2H3z"/>`,
      opts
    ),
  send: (opts) =>
    svg(`<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>`, opts),
  maximize: (opts) =>
    svg(
      `<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>`,
      opts
    ),
  minimize: (opts) =>
    svg(
      `<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>`,
      opts
    ),
  bot: (opts) =>
    svg(
      `<rect width="16" height="12" x="4" y="8" rx="2"/><path d="M12 2v4"/><path d="M9 14h.01"/><path d="M15 14h.01"/><path d="M10 18h4"/>`,
      opts
    ),
  message: (opts) =>
    svg(
      `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
      opts
    ),
  user: (opts) =>
    svg(
      `<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`,
      opts
    ),
  volume: (opts) =>
    svg(
      `<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`,
      opts
    ),
  volumeOff: (opts) =>
    svg(
      `<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m23 9-6 6"/><path d="m17 9 6 6"/>`,
      opts
    ),
  loader: (opts) =>
    svg(`<path d="M21 12a9 9 0 1 1-6.219-8.56"/>`, {
      ...opts,
      className: `${opts?.className || ""} assistant-icon--spin`.trim(),
    }),
};
