/**
 * Screenshot gallery: 50 reply use cases × mobile/tablet/desktop.
 * Each page shows Text + PTT + S2S chrome with the same rich-text body.
 */
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = "/opt/cursor/artifacts/assistant-format-gallery";

const CASES = [
  { id: 1, title: "Year snapshot bullets", body: "Year **2026** snapshot:\n- **Income:** $48,000\n- **Expenses:** $31,200\n- **Net:** $16,800" },
  { id: 2, title: "Category pie", body: "Top categories for **2026**:\n- **Groceries:** ₹42,000 (28%)\n- **Rent:** ₹60,000 (40%)\n- **Travel:** ₹18,000 (12%)\n\n```mermaid\npie title 2026 expenses\n  \"Groceries\" : 42000\n  \"Rent\" : 60000\n  \"Travel\" : 18000\n```" },
  { id: 3, title: "Zakat summary", body: "Zakat for **2026**:\n- **Zakatable wealth:** $22,400\n- **Zakat due (2.5%):** $560" },
  { id: 4, title: "FX status", body: "USD→INR for **2026**:\n- **Rate:** 83.25\n- **Frozen:** no\n- **Source:** RBI reference" },
  { id: 5, title: "Literal email autolink", body: "Owner contact: owner@twin.homes — ask them about access." },
  { id: 6, title: "Literal URL autolink", body: "Open the dashboard at https://old-address.example.test/app when signed in." },
  { id: 7, title: "Mailto click-here to literal", body: "Reach us at [Click here](mailto:family@example.com) for invite help." },
  { id: 8, title: "Website label to literal URL", body: "Docs: [website](https://ledger.example/help)" },
  { id: 9, title: "Angle bracket email", body: "Contact <owner@twin.homes> if FX looks wrong." },
  { id: 10, title: "Inline code txn id", body: "Created draft `txn_add` for groceries — confirm in the card below." },
  { id: 11, title: "Fenced JS snippet", body: "Example confirm flow:\n```js\nawait confirmDraft(draftId)\n```" },
  { id: 12, title: "Flowchart mermaid", body: "How confirm works:\n```mermaid\nflowchart LR\n  Ask --> Draft --> Confirm --> Ledger\n```" },
  { id: 13, title: "Member roles list", body: "Household access:\n- **Sam:** owner\n- **Alex:** editor\n- **Riya:** viewer" },
  { id: 14, title: "Viewer write denial", body: "You're signed in as a viewer, so I can only look up ledger facts. Ask an owner or editor if you need a transaction added." },
  { id: 15, title: "Greeting", body: "I'm doing well — happy to help with your household ledger. What would you like to know?" },
  { id: 16, title: "Thanks reply", body: "You're welcome — ask anytime about spending, savings, zakat, or FX." },
  { id: 17, title: "Missing year", body: "I don't have ledger data for 2019. Available years: 2024, 2025, 2026." },
  { id: 18, title: "Investment mix pie", body: "Investments:\n- **Index:** $12,000\n- **Gold:** $4,500\n- **Cash:** $2,000\n\n```mermaid\npie title Investments\n  \"Index\" : 12000\n  \"Gold\" : 4500\n  \"Cash\" : 2000\n```" },
  { id: 19, title: "Budget vs actual", body: "Budget check for **2026**:\n- **Planned:** $36,000\n- **Actual:** $31,200\n- **Remaining:** $4,800" },
  { id: 20, title: "Multi email and url", body: "CC editor@home.example and viewer@home.example or see https://example.com/members." },
  { id: 21, title: "Bold labels only", body: "**Income** is up; **expenses** are steady; **net** improved versus last year." },
  { id: 22, title: "Numbered lines as list", body: "Next steps:\n1. Review categories\n2. Freeze FX if traveling\n3. Confirm zakat estimate" },
  { id: 23, title: "Star bullets", body: "Quick facts:\n* **Active year:** 2026\n* **FX frozen:** no\n* **Members:** 3" },
  { id: 24, title: "Escaped HTML attempt", body: "Hello <script>alert(1)</script> — still safe **friend**." },
  { id: 25, title: "Sequence diagram", body: "Invite flow:\n```mermaid\nsequenceDiagram\n  Owner->>App: Invite email\n  App->>Member: Join link\n  Member->>App: Accept\n```" },
  { id: 26, title: "Savings goal", body: "Savings toward emergency fund:\n- **Goal:** $15,000\n- **Saved:** $9,750\n- **Gap:** $5,250" },
  { id: 27, title: "India spend pie", body: "India spend:\n- **Utilities:** ₹8,400\n- **School:** ₹22,000\n- **Food:** ₹15,600\n\n```mermaid\npie title India spend\n  \"Utilities\" : 8400\n  \"School\" : 22000\n  \"Food\" : 15600\n```" },
  { id: 28, title: "USA spend pie", body: "USA spend:\n- **Rent:** $2,400\n- **Insurance:** $420\n- **Transit:** $180\n\n```mermaid\npie title USA spend\n  \"Rent\" : 2400\n  \"Insurance\" : 420\n  \"Transit\" : 180\n```" },
  { id: 29, title: "Code plus link", body: "Run `restore_backup` only after reading https://example.com/backup-guide." },
  { id: 30, title: "Owner inbox hint", body: "Owners reply in the live-agent inbox — Talk to owner is for viewers and editors." },
  { id: 31, title: "Quota message", body: "Daily voice turn limit reached. Try again later." },
  { id: 32, title: "Long category list", body: "Top categories for **2026**:\n- **Rent:** ₹60,000 (30%)\n- **Groceries:** ₹40,000 (20%)\n- **School:** ₹30,000 (15%)\n- **Travel:** ₹20,000 (10%)\n- **Utilities:** ₹18,000 (9%)\n- **Other:** ₹32,000 (16%)" },
  { id: 33, title: "Flowchart decision", body: "```mermaid\nflowchart TD\n  Q[Ask] --> R{Write?}\n  R -->|No| Facts[Grounded facts]\n  R -->|Yes| Draft[Confirm draft]\n```" },
  { id: 34, title: "Giving line", body: "Year **2026** snapshot:\n- **Income:** $48,000\n- **Giving:** $2,400\n- **Net:** $14,400" },
  { id: 35, title: "Telugu locale note", body: "Reply language set to **Telugu**. Year **2026** net looks healthy." },
  { id: 36, title: "Hindi locale note", body: "Reply language set to **Hindi**. FX rate is **83.25**." },
  { id: 37, title: "Two paragraphs", body: "Here is a short overview of 2026.\n\nIncome is ahead of expenses, and zakat is already estimated below." },
  { id: 38, title: "Mixed bold in list", body: "Alerts:\n- **FX** not frozen\n- **Zakat** estimate ready\n- **Backup** older than 30 days" },
  { id: 39, title: "Markdown link keep label", body: "See the [Q3 report](https://example.com/q3) for details." },
  { id: 40, title: "Empty categories", body: "No India expense categories found for 2026." },
  { id: 41, title: "Confirm preview style", body: "Draft ready:\n- **Action:** `txn_add`\n- **Amount:** $50\n- **Category:** groceries" },
  { id: 42, title: "Pie and bullets savings", body: "Savings mix:\n- **Emergency:** $9,000\n- **Travel:** $1,500\n\n```mermaid\npie title Savings\n  \"Emergency\" : 9000\n  \"Travel\" : 1500\n```" },
  { id: 43, title: "Editor permissions", body: "As an editor you can add expenses. Destructive resets stay owner-only." },
  { id: 44, title: "Live handoff copy", body: "I can keep answering from the ledger, or you can talk to the owner for a human reply." },
  { id: 45, title: "FX frozen yes", body: "USD→INR for **2026**:\n- **Rate:** 82.10\n- **Frozen:** yes" },
  { id: 46, title: "Codeblock JSON", body: "Intent preview:\n```json\n{ \"action\": \"txn_add\", \"amount\": 50 }\n```" },
  { id: 47, title: "Triple contact", body: "Email a@example.com, b@example.com, or visit https://example.com/contact." },
  { id: 48, title: "YoY compare", body: "Compared with **2025**:\n- **Income:** +8%\n- **Expenses:** -3%\n- **Net:** +14%" },
  { id: 49, title: "Architecture mini flow", body: "```mermaid\nflowchart LR\n  Text --> AskAPI --> Grounded\n  Grounded --> UI\n  Grounded -.->|optional| Grok\n```" },
  { id: 50, title: "Kitchen sink", body: "Year **2026** overview for owner@twin.homes:\n- **Income:** $48,000\n- **Site:** https://example.com/app\n- Use `ledger_summary` anytime\n\n```mermaid\npie title Mix\n  \"Needs\" : 55\n  \"Wants\" : 25\n  \"Savings\" : 20\n```" },
];

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CSS = `
:root { --brand:#0f766e; --ink:#0f172a; --line:#dbe3ea; --surface:#fff; --muted:#64748b; --card:#f8fafc; }
* { box-sizing: border-box; }
body { margin:0; font-family: system-ui, sans-serif; background:#e8eef3; color:var(--ink); }
.page { padding: 12px; }
.meta { font-size: 12px; color: var(--muted); margin: 0 0 10px; }
.modes { display:flex; flex-direction:column; gap:14px; }
.panel { background: var(--card); border:1px solid var(--line); border-radius: 14px; overflow:hidden; min-height: 240px; display:flex; flex-direction:column; }
.panel-h { padding:10px 12px; border-bottom:1px solid var(--line); font-size:12px; font-weight:650; background:#0f766e; color:#fff; }
.panel-b { padding:12px; flex:1; overflow:auto; }
.assistant-msg { max-width:100%; width:100%; padding:10px 12px; border-radius:12px; border:1px solid var(--line); background:var(--surface); font-size:14px; line-height:1.45; }
.assistant-msg-list { margin:6px 0 0; padding-left:18px; }
.assistant-msg-link { color:#0f766e; word-break:break-all; }
.assistant-msg-code { font-family: ui-monospace, monospace; background:#eef2f7; padding:1px 5px; border-radius:4px; }
.assistant-msg-pre { margin-top:8px; padding:8px; border:1px solid var(--line); border-radius:8px; overflow:auto; background:#0b1220; color:#e2e8f0; }
.assistant-mermaid { margin-top:8px; width:100%; overflow:auto; border:1px solid var(--line); border-radius:10px; padding:6px; background:#fff; }
.assistant-mermaid svg { width:100% !important; height:auto !important; max-width:100%; display:block; }
.captions { display:flex; flex-direction:column; gap:8px; min-height:180px; }
.assistant-voice-caption { width:100%; padding:10px 12px; border-radius:12px; font-size:14px; line-height:1.45; }
.assistant-voice-caption--user { background:#0f766e; color:#fff; align-self:flex-end; max-width:92%; width:auto; }
.assistant-voice-caption--assistant { background:var(--surface); border:1px solid var(--line); }
.stage-top { text-align:center; color:var(--muted); font-size:11px; margin-bottom:8px; }
`;

function pageHtml(c, html) {
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Case ${c.id}</title><style>${CSS}</style></head><body>
<div class="page" data-case="${c.id}">
<p class="meta">Case ${c.id}/50 · ${esc(c.title)} · Text + Push-to-talk + Speech-to-speech</p>
<div class="modes">
<section class="panel" data-mode="text"><div class="panel-h">Text chat</div><div class="panel-b"><div class="assistant-msg">${html}</div></div></section>
<section class="panel" data-mode="ptt"><div class="panel-h">Push-to-talk captions</div><div class="panel-b"><div class="stage-top">PTT · captions fill the frame</div><div class="captions"><div class="assistant-voice-caption assistant-voice-caption--user"><p>${esc("Show me " + c.title.toLowerCase())}</p></div><div class="assistant-voice-caption assistant-voice-caption--assistant">${html}</div></div></div></section>
<section class="panel" data-mode="s2s"><div class="panel-h">Speech-to-speech captions</div><div class="panel-b"><div class="stage-top">Live S2S · same rich formatter</div><div class="captions"><div class="assistant-voice-caption assistant-voice-caption--user"><p>And the diagram?</p></div><div class="assistant-voice-caption assistant-voice-caption--assistant">${html}</div></div></div></section>
</div></div></body></html>`;
}

async function main() {
  const { formatAssistantReplyHtml, mountAssistantMermaid } = await import(
    pathToFileURL(join(root, "src/assistant/formatReply.js")).href
  );
  const pages = new Map(
    CASES.map((c) => [c.id, pageHtml(c, formatAssistantReplyHtml(c.body, esc))])
  );

  const server = createServer((req, res) => {
    const id = Number(new URL(req.url || "/", "http://127.0.0.1").pathname.split("/").pop());
    const html = pages.get(id);
    if (!html) {
      res.writeHead(404);
      res.end("missing");
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });
  await new Promise((r) => server.listen(8791, "127.0.0.1", r));
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const viewports = [
    { name: "mobile", width: 390, height: 844 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1280, height: 900 },
  ];
  const manifest = [];

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
    });
    const page = await context.newPage();
    // Expose Node mount helper into the page via Function binding of preformatted SVG is hard;
    // instead evaluate mermaid in Node after parse — call mount from Playwright with addInitScript no.
    // Use page.evaluate with dynamic import of mermaid from the served... inject via Function from Node:
    await page.exposeFunction("__mountMermaidNode", async (payload) => {
      // no-op placeholder
      return payload;
    });

    for (const c of CASES) {
      await page.goto(`http://127.0.0.1:8791/case/${c.id}`, { waitUntil: "domcontentloaded" });
      await page.evaluate(async () => {
        const nodes = [...document.querySelectorAll("[data-assistant-mermaid='1']")];
        if (!nodes.length) return;
        const mermaid = (await import("https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          pie: { useMaxWidth: true },
          flowchart: { useMaxWidth: true },
        });
        for (const el of nodes) {
          let src = "";
          try {
            src = decodeURIComponent(el.getAttribute("data-mermaid-src") || "");
          } catch {
            src = "";
          }
          if (!src.trim()) continue;
          try {
            const id = `g-${Math.random().toString(36).slice(2, 9)}`;
            const { svg } = await mermaid.render(id, src);
            el.innerHTML = svg;
            const s = el.querySelector("svg");
            if (s) {
              s.removeAttribute("height");
              s.setAttribute("width", "100%");
              s.style.width = "100%";
              s.style.height = "auto";
            }
          } catch {
            /* keep fallback */
          }
        }
      });
      // Give pies a beat to layout
      await page.waitForTimeout(200);
      const file = `case-${String(c.id).padStart(2, "0")}-${vp.name}.png`;
      const path = join(outDir, file);
      await page.screenshot({ path, fullPage: true });
      manifest.push({ caseId: c.id, title: c.title, viewport: vp.name, file, path });
      console.log(file);
    }
    await context.close();
  }

  await browser.close();
  server.close();
  writeFileSync(join(outDir, "manifest.json"), JSON.stringify({ count: manifest.length, cases: CASES.length, viewports: 3, modes: ["text", "ptt", "s2s"], manifest }, null, 2));
  writeFileSync(
    join(outDir, "index.html"),
    `<!doctype html><meta charset="utf-8"/><title>Assistant format gallery</title>
<style>body{font-family:system-ui;margin:24px} .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px} fig{margin:0;border:1px solid #ddd;border-radius:8px;overflow:hidden;background:#fff} img{width:100%;height:auto;display:block} cap{display:block;padding:8px;font-size:12px}</style>
<h1>50 cases × mobile / tablet / desktop</h1>
<p>Each shot includes Text, Push-to-talk, and Speech-to-speech panels.</p>
<div class="g">${manifest
      .map(
        (m) =>
          `<figure><a href="${m.file}"><img src="${m.file}" alt="${esc(m.title)} ${m.viewport}"/></a><figcaption>Case ${m.caseId} · ${esc(m.title)} · ${m.viewport}</figcaption></figure>`
      )
      .join("")}</div>`
  );
  // silence unused import lint in case bundlers care
  void mountAssistantMermaid;
  console.log(`Done: ${manifest.length} screenshots → ${outDir}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
