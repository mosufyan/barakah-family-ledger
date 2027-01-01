import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { JSON_BODY_MAX_BYTES } from "./http.js";
import {
  alertFailure,
  logEvent,
  resolveRequestId,
  runWithObs,
  withRequestIdHeader,
} from "./observability.js";

/**
 * Node middleware that maps /api/<path> to the handler exported by api/<path>.js (GET, POST, ...).
 * Used by the local Vite server and by server.js on Cloud Run.
 * @param {string} root the app folder that holds api/
 * @param {{ fresh?: boolean }} [options] fresh: re-import handlers on every request (dev only)
 */
export function createApiMiddleware(root, options = {}) {
  return async function apiMiddleware(req, res, next) {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      if (!url.pathname.startsWith("/api/")) return next();
      if (!/^\/api\/[A-Za-z0-9/_-]+\/?$/.test(url.pathname)) {
        res.statusCode = 404;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "Not found" }));
        return;
      }

      const rel = url.pathname.replace(/^\/api\//, "").replace(/\/+$/, "");
      if (!rel || rel.includes("..")) {
        res.statusCode = 404;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "Not found" }));
        return;
      }

      const candidates = [
        join(root, "api", `${rel}.js`),
        join(root, "api", rel, "index.js"),
      ];

      let mod;
      for (const file of candidates) {
        try {
          mod = await import(options.fresh ? `${pathToFileURL(file).href}?t=${Date.now()}` : pathToFileURL(file).href);
          break;
        } catch {
          // try next
        }
      }
      if (!mod) {
        res.statusCode = 404;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "Not found" }));
        return;
      }

      const method = (req.method || "GET").toUpperCase();
      const handler = mod[method] || (method === "HEAD" ? mod.GET : null);
      if (typeof handler !== "function") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
        return;
      }

      // The body is held in memory before the handler checks who sent it, so a route that needs more says so.
      const most = Math.max(JSON_BODY_MAX_BYTES, Number(mod.BODY_MAX_BYTES) || 0);
      const declared = Number(req.headers["content-length"] || 0);
      if (Number.isFinite(declared) && declared > most) {
        res.statusCode = 413;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: false, error: "That is too big to send. Try something smaller." }));
        return;
      }

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v == null) continue;
        headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
      }
      // Preserve the browser Host so Origin checks can match local preview ports.
      const host = headers.get("host") || "127.0.0.1";
      const proto = (headers.get("x-forwarded-proto") || "http").split(",")[0].trim();
      // Seed request id before constructing Request so wrapApi can propagate it.
      const requestId = resolveRequestId({
        headers: {
          get: (name) => headers.get(name),
        },
      });
      if (!headers.get("x-request-id")) headers.set("x-request-id", requestId);

      const address = `${proto}://${host}${url.pathname}${url.search}`;

      // Past the usual size, a route that takes very large bodies first looks at who is sending this one.
      let known = typeof mod.BEFORE_LARGE_BODY !== "function";
      const stopped = async () => {
        if (known) return false;
        known = true;
        const answer = await runWithObs({ requestId, path: url.pathname, method }, () => mod.BEFORE_LARGE_BODY(new Request(address, { headers })));
        if (answer.ok) return false;
        res.statusCode = answer.status;
        answer.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await answer.text());
        return true;
      };
      if (declared > JSON_BODY_MAX_BYTES && (await stopped())) return;

      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > most) {
          res.statusCode = 413;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ ok: false, error: "That is too big to send. Try something smaller." }));
          return;
        }
        if (size > JSON_BODY_MAX_BYTES && (await stopped())) return;
        chunks.push(chunk);
      }
      const bodyBuf = Buffer.concat(chunks);
      const request = new Request(address, {
        method,
        headers,
        body: ["GET", "HEAD"].includes(method) ? undefined : bodyBuf,
      });

      const response = await runWithObs(
        { requestId, path: url.pathname, method },
        () => handler(request)
      );
      const stamped = withRequestIdHeader(response, requestId);
      res.statusCode = stamped.status;
      if (!res.getHeader("x-request-id")) res.setHeader("x-request-id", requestId);
      stamped.headers.forEach((value, key) => {
        // Node may need multiple Set-Cookie; append manually when needed.
        if (key.toLowerCase() === "set-cookie") res.appendHeader?.(key, value) || res.setHeader(key, value);
        else res.setHeader(key, value);
      });
      const buf = Buffer.from(await stamped.arrayBuffer());
      res.end(buf);
    } catch (err) {
      const requestId = resolveRequestId({ headers: { get: () => null } });
      logEvent("error", "api_middleware_error", {
        detail: String(err?.message || err).slice(0, 500),
        requestId,
      });
      void alertFailure({
        message: "API middleware error",
        status: 500,
        requestId,
        detail: String(err?.message || err).slice(0, 500),
      });
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.setHeader("x-request-id", requestId);
      // Never echo driver/stack details to the client.
      res.end(JSON.stringify({ ok: false, error: "Something went wrong. Please try again." }));
    }
  };
}
