/**
 * The small coloured pictures in Barakah's emails: the drawing (a name in src/daily/icons.js) and its colour.
 * Mail apps do not draw inline SVG, so scripts/make-email-icons.mjs saves each as public/email/<name>.png,
 * and server.js lets other sites load exactly these. White on every colour is 3:1 or more.
 */
export const EMAIL_ICONS = {
  invite: ["person.2.fill", "#3a8f53"],
  setup: ["house.fill", "#5b62b5"],
  request: ["person", "#a97418"],
  reset: ["lock.fill", "#5b62b5"],
  passkey: ["person.badge.key", "#d0604a"],
  file: ["doc.text.fill", "#1f8f78"],
  code: ["envelope.fill", "#9a5fb0"],
  limit: ["chart.bar.fill", "#a97418"],
  chat: ["phone.fill", "#1f8f78"],
  unsaved: ["arrow.uturn.backward", "#d0604a"],
  track: ["basket.fill", "#1f8f78"],
  family: ["house.fill", "#5b62b5"],
  give: ["moon.stars.fill", "#a97418"],
};

/** The six colours of Barakah's parts, as on the home page (src/landingFeatures.css). */
export const EMAIL_COLOURS = ["#1f9d8b", "#5b62b5", "#c98a2b", "#9a5fb0", "#3f9a5a", "#d0604a"];

export const emailIconPath = (name) => `/email/${name}.png`;
