// The production server for Google Cloud Run: serves the built site from dist/ and the API from api/.
// Start it with `node scripts/migrate.mjs && node server.js` (the Dockerfile does).

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { createApiMiddleware } from "./lib/apiRouter.js";
import { DOCUMENT_CSP } from "./lib/documentCsp.js";
import { EMAIL_ICONS, emailIconPath } from "./lib/emailIcons.js";
import { CLOUD_RUN_ORIGIN } from "./lib/hosting.js";
import { DOCUMENT_PERMISSIONS_POLICY, securityHeaders } from "./lib/http.js";
import { logEvent } from "./lib/observability.js";
import { initSentryServer } from "./lib/sentry.js";

initSentryServer();

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const api = createApiMiddleware(root);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
};
/** The type a file is sent as. Responses say "nosniff", so a video must be named as one to play. */
export const contentType = (ext) => TYPES[ext] || "application/octet-stream";
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg", ".txt"]);

/** Compressed copies of files already sent, so each is compressed once per instance. */
const packed = new Map();

/**
 * The file under dist/ for a URL path, or null when it would leave dist/.
 * @param {string} pathname
 */
export function distFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const file = normalize(join(dist, decoded));
  return file === dist || file.startsWith(dist + sep) ? file : null;
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/**
 * How long a browser may keep a file: hashed build files for a year, everything else
 * (pages, the service worker, the manifest) is checked again every time.
 * @param {string} pathname
 */
const IN_EMAILS = new Set(["/pwa-192x192.png", ...Object.keys(EMAIL_ICONS).map(emailIconPath)]);

/**
 * Who may load a file. Everything stays same-origin except the logo and the small icons that emails
 * show: a mail app is another site, and would otherwise draw broken pictures. Each is named, so nothing else opens.
 */
export function resourcePolicy(pathname) {
  return IN_EMAILS.has(pathname) ? "cross-origin" : "same-origin";
}

export function cacheControl(pathname) {
  return pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
}

/** Tells Apple which app may use this site's passkeys. The file has no ending, so its type is said here. */
const APP_LINK = "/.well-known/apple-app-site-association";

async function sendStatic(req, res, pathname) {
  let file = distFile(pathname);
  if (!file) return notFound(res);
  if (!(await isFile(file))) {
    // A path with no extension is a page of the app; anything else that is missing is a 404, hidden files such as /.env included.
    if (extname(pathname) || pathname.includes("/.")) return notFound(res);
    file = join(dist, pathname.startsWith("/console") ? "console.html" : "index.html");
    pathname = "/index.html";
  }
  const ext = extname(file).toLowerCase();
  const headers = securityHeaders({
    "content-security-policy": DOCUMENT_CSP,
    "permissions-policy": DOCUMENT_PERMISSIONS_POLICY,
    "cache-control": cacheControl(pathname),
    "content-type": pathname === APP_LINK ? "application/json" : contentType(ext),
    "cross-origin-resource-policy": resourcePolicy(pathname),
    vary: "accept-encoding",
  });
  let body = await readFile(file);
  if (COMPRESSIBLE.has(ext) && body.length > 1024) {
    const accepts = String(req.headers["accept-encoding"] || "");
    const encoding = /\bbr\b/.test(accepts) ? "br" : /\bgzip\b/.test(accepts) ? "gzip" : "";
    if (encoding) {
      const key = `${encoding}:${file}`;
      if (!packed.has(key)) {
        packed.set(
          key,
          encoding === "br"
            ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
            : gzipSync(body, { level: 9 })
        );
      }
      body = packed.get(key);
      headers["content-encoding"] = encoding;
    }
  }
  headers["content-length"] = String(body.length);
  res.writeHead(200, headers);
  res.end(req.method === "HEAD" ? undefined : body);
}

function notFound(res) {
  res.writeHead(404, securityHeaders({ "content-type": "text/plain; charset=utf-8" }));
  res.end("Not found");
}

/**
 * Requests to Cloud Run's own *.run.app address go to the site's real address, so cookies,
 * passkeys and links only ever belong to one place. The uptime check stays reachable there.
 * @param {string} host
 * @param {string} pathname
 */
export function canonicalRedirect(host, pathname) {
  const name = String(host || "").toLowerCase().split(":")[0];
  if (!name.endsWith(".run.app") || pathname === "/api/uptime") return null;
  return CLOUD_RUN_ORIGIN;
}

export async function handle(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  const target = canonicalRedirect(req.headers.host, url.pathname);
  if (target) {
    res.writeHead(308, securityHeaders({ location: `${target}${url.pathname}${url.search}` }));
    res.end();
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    await api(req, res, () => notFound(res));
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, securityHeaders({ allow: "GET, HEAD" }));
    res.end();
    return;
  }
  // The page's files are named relative to its address, so a slash at the end would look for them in the wrong place.
  if (url.pathname === "/how-it-works/") {
    res.writeHead(301, securityHeaders({ location: "/how-it-works" }));
    res.end();
    return;
  }
  await sendStatic(req, res, url.pathname);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080);
  const server = createServer((req, res) => {
    handle(req, res).catch((err) => {
      logEvent("error", "server_error", { detail: String(err?.message || err).slice(0, 300) });
      if (!res.headersSent) res.writeHead(500, securityHeaders({ "content-type": "text/plain" }));
      res.end("Something went wrong.");
    });
  });
  server.requestTimeout = 120_000;
  server.listen(port, () => logEvent("info", "server_listening", { port }));
  // Cloud Run sends SIGTERM before stopping an instance: finish open requests first.
  process.on("SIGTERM", () => server.close(() => process.exit(0)));
}
