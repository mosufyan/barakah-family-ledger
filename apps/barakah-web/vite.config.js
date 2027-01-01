import { defineConfig } from "vite";
import { browserRelease } from "./lib/release.js";
import { apiPlugin } from "./vite-plugin-api.js";

// Browser error reports say which build they came from.
process.env.VITE_RELEASE = browserRelease(process.env);

export default defineConfig({
  // Relative paths so the build works on GitHub Pages / CDN mirrors
  base: "./",
  plugins: [apiPlugin()],
  build: {
    // Keep API + migrations out of the static client bundle; host runs them as functions.
    rollupOptions: {
      external: [],
      // The Barakah admin's console is its own page, with its own strict policy.
      // The iPhone app opens passkey-app.html for a passkey (src/passkeys/appRequest.js).
      input: { main: "index.html", console: "console.html", passkeyApp: "passkey-app.html" },
    },
  },
  server: {
    // Ensure /api is handled by our middleware before SPA fallback
  },
});
