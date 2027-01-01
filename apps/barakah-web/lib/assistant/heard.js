/** The most of one message that is read. Nobody asks in more, and long runs of nothing only cost time. */
export const HEARD_MOST = 4000;

/** What was typed or said, with a long run of spaces, dots or commas cut to its first three. */
export function heard(text) {
  return String(text ?? "").slice(0, 8000).replace(/[\s.,;:!?…·-]{6,}/g, (run) => `${run.slice(0, 3)} `).slice(0, HEARD_MOST).trim();
}
