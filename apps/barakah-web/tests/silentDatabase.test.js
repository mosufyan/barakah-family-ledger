/** A database that takes connections and then says nothing: worse than one that refuses, because nothing ever fails by itself. */
import { createServer } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

let server;
/** Whether it lets people sign in before it goes quiet: its queries then hang. */
let welcomes = false;
const open = new Set();
beforeAll(async () => {
  server = createServer((socket) => {
    open.add(socket);
    socket.on("error", () => {});
    socket.once("data", () => {
      // "You are signed in", then "ready for a query".
      if (welcomes) socket.write(Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});
afterAll(() => {
  for (const socket of open) socket.destroy();
  server.close();
  vi.unstubAllEnvs();
});

it.each([[false, "says nothing at all"], [true, "signs people in and then hangs"]])("the health check gives up after a few seconds (%s: it %s)", { timeout: 60_000 }, async (lets) => {
  welcomes = lets;
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", `postgres://made-up:made-up@127.0.0.1:${server.address().port}/made_up`);
  const { GET } = await import("../api/health.js");
  const started = Date.now();
  const res = await GET(new Request("https://barakah.example/api/health", { headers: { "x-real-ip": "203.0.113.20" } }));
  expect(res.status).toBe(503);
  expect(Date.now() - started).toBeLessThan(11_000);
});

it("a connection the database drops in the middle of a request fails that request and nothing else", { timeout: 60_000 }, async () => {
  welcomes = true;
  vi.resetModules();
  const { sql } = await import("../lib/db.js");
  const stopped = [];
  const note = (error) => stopped.push(error.message);
  process.on("uncaughtException", note);
  const asked = sql("select 1").then(() => "answered", (error) => error.message);
  await new Promise((resolve) => setTimeout(resolve, 400));
  for (const socket of open) socket.destroy();
  expect(await asked).toMatch(/terminated|closed/i);
  await new Promise((resolve) => setTimeout(resolve, 50));
  process.off("uncaughtException", note);
  expect(stopped).toEqual([]);
});
