// Stand-ins for the speech and push services, as in e2e/global-setup.js. Local only.
import { createServer } from "node:http";
const PORT = Number(process.env.FILM_PORT);
createServer((req, res) => {
  const chunks = []; req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const reply = (s, b) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
    if (req.url === "/stt") return reply(200, { text: Buffer.concat(chunks).toString("utf8").match(/«([^»]*)»/)?.[1] || "" });
    if (req.url === "/realtime/client_secrets") return reply(200, { value: "e2e-token" });
    // Only for scripts/test-console.sh: the films' assistant answers without a service, as before.
    if (req.url === "/chat/completions" && process.env.FILM_CHAT) return reply(200, { choices: [{ message: { content: "Two households. One has no recovery key." } }] });
    return reply(404, { error: "not in tests" });
  });
}).listen(PORT + 1, "127.0.0.1");
const sent = new Map();
createServer((req, res) => {
  const chunks = []; req.on("data", (c) => chunks.push(c));
  req.on("end", () => { const got = sent.get(req.url) || []; if (req.method === "GET") return res.end(JSON.stringify(got)); sent.set(req.url, [...got, 1]); res.writeHead(201).end(); });
}).listen(PORT + 2, "127.0.0.1");
// A mail stand-in: takes any message and keeps it in mail.log on this machine. Nothing leaves it.
import { createServer as tcp } from "node:net";
import { appendFileSync } from "node:fs";
tcp((s) => {
  let data = false, buf = "", login = 0;
  s.write("220 localhost fake\r\n");
  s.on("error", () => {});
  s.on("data", (c) => {
    buf += c.toString("utf8");
    if (data) { if (buf.includes("\r\n.\r\n")) { appendFileSync(process.env.FILM_MAIL, buf + "\n=====\n"); buf = ""; data = false; s.write("250 ok\r\n"); } return; }
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2); const u = line.toUpperCase();
      if (login > 0) { login--; s.write(login ? "334 UGFzc3dvcmQ6\r\n" : "235 ok\r\n"); continue; }
      if (u.startsWith("EHLO") || u.startsWith("HELO")) s.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
      else if (u.startsWith("AUTH PLAIN")) s.write("235 ok\r\n");
      else if (u.startsWith("AUTH LOGIN")) { login = 2; s.write("334 VXNlcm5hbWU6\r\n"); }
      else if (u.startsWith("DATA")) { data = true; s.write("354 go\r\n"); }
      else if (u.startsWith("QUIT")) { s.write("221 bye\r\n"); s.end(); }
      else s.write("250 ok\r\n");
    }
  });
}).listen(PORT + 3, "127.0.0.1");
