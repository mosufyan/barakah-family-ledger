/**
 * Safe rich text for assistant chat bubbles and voice captions.
 * Supports: paragraphs, lists, **bold**, `inline code`, fenced code,
 * ```mermaid``` diagrams, autolinked http(s) URLs and emails (literal text),
 * and markdown / angle links with literal email/URL labels for contacts.
 */

import { applyDeferredStyles, deferInlineStyles } from "../cspStyles.js";

/**
 * @param {string} href
 */
function isSafeHref(href) {
  const h = String(href || "").trim();
  return /^(https?:\/\/|mailto:)/i.test(h);
}

/** An address as it is compared: no "https://", "www." or last slash, and look-alike letters made plain. */
const bareAddress = (text) => text.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
const ADDRESS_IN = /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{N}.-])[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,6}\.\p{L}{2,24}(?![\p{L}\p{N}])(?:\/\S*)?/giu;

/** Whether a link's words are, or hold, an address other than the one it opens. */
function namesAnotherPlace(href, label) {
  const target = bareAddress(href);
  const host = target.split(/[/?#]/)[0];
  const said = label.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "");
  return (said.match(ADDRESS_IN) || []).some((one) => ![target, host].includes(bareAddress(one)));
}

/**
 * Prefer the literal address/URL as visible text for contact-style links.
 * @param {string} href
 * @param {string} label
 */
function literalLinkLabel(href, label) {
  const h = String(href || "").trim();
  const raw = String(label || "").trim();
  if (/^mailto:/i.test(h)) {
    const email = h.replace(/^mailto:/i, "").split("?")[0];
    return email || raw || h;
  }
  if (/^https?:\/\//i.test(h)) {
    if (!raw || /^(link|url|website|site|here|click here|contact)$/i.test(raw) || namesAnotherPlace(h, raw)) {
      return h;
    }
  }
  return raw || h;
}

/**
 * Inline formatting without overlapping replacements.
 * @param {string} text
 * @param {(s: string) => string} escapeHtml
 */
function formatInline(text, escapeHtml) {
  const source = String(text || "");
  if (!source) return "";

  /** @type {{ start: number, end: number, html: string }[]} */
  const hits = [];

  const pushHit = (start, end, html) => {
    if (start < 0 || end <= start) return;
    if (hits.some((h) => !(end <= h.start || start >= h.end))) return;
    hits.push({ start, end, html });
  };

  let m;
  const mdLink = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  while ((m = mdLink.exec(source))) {
    const href = String(m[2] || "").trim();
    if (!isSafeHref(href)) continue;
    const label = literalLinkLabel(href, m[1]);
    pushHit(
      m.index,
      m.index + m[0].length,
      `<a class="assistant-msg-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
    );
  }

  const angleAutolink =
    /<(https?:\/\/[^>\s]+|mailto:[^>\s]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>/gi;
  while ((m = angleAutolink.exec(source))) {
    const inner = String(m[1] || "").trim();
    const href =
      /^https?:\/\//i.test(inner) || /^mailto:/i.test(inner) ? inner : `mailto:${inner}`;
    if (!isSafeHref(href)) continue;
    const label = literalLinkLabel(href, inner.replace(/^mailto:/i, ""));
    pushHit(
      m.index,
      m.index + m[0].length,
      `<a class="assistant-msg-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
    );
  }

  const codeRe = /`([^`\n]+)`/g;
  while ((m = codeRe.exec(source))) {
    pushHit(
      m.index,
      m.index + m[0].length,
      `<code class="assistant-msg-code">${escapeHtml(m[1])}</code>`
    );
  }

  const boldRe = /\*\*([^*]+)\*\*/g;
  while ((m = boldRe.exec(source))) {
    pushHit(m.index, m.index + m[0].length, `<strong>${escapeHtml(m[1])}</strong>`);
  }

  const urlRe = /https?:\/\/[^\s<>"'`)\]}]+/gi;
  while ((m = urlRe.exec(source))) {
    let url = m[0];
    url = url.replace(/[),.;:!?]+$/g, "");
    const end = m.index + url.length;
    pushHit(
      m.index,
      end,
      `<a class="assistant-msg-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`
    );
  }

  const emailRe = /(?<![\w.+-])([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  while ((m = emailRe.exec(source))) {
    const email = m[1];
    pushHit(
      m.index,
      m.index + email.length,
      `<a class="assistant-msg-link" href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`
    );
  }

  const italicRe = /(?<![\w_])_([^_\n]+?)_(?![\w_])/g;
  while ((m = italicRe.exec(source))) {
    pushHit(m.index, m.index + m[0].length, `<em>${escapeHtml(m[1])}</em>`);
  }

  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  /** @type {{ start: number, end: number, html: string }[]} */
  const chosen = [];
  for (const hit of hits) {
    if (chosen.some((h) => !(hit.end <= h.start || hit.start >= h.end))) continue;
    chosen.push(hit);
  }
  chosen.sort((a, b) => a.start - b.start);

  let out = "";
  let cursor = 0;
  for (const hit of chosen) {
    out += escapeHtml(source.slice(cursor, hit.start));
    out += hit.html;
    cursor = hit.end;
  }
  out += escapeHtml(source.slice(cursor));
  return out;
}

/**
 * LLM sometimes omits the `mermaid` language tag. Detect diagram bodies.
 * @param {string} body
 */
function looksLikeMermaid(body) {
  const head = String(body || "")
    .trim()
    .split(/\n/, 1)[0]
    .trim()
    .toLowerCase();
  return /^(pie|flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|gantt|journey|gitGraph|mindmap|timeline|quadrantChart|sankey|xychart|block-beta)\b/i.test(
    head
  );
}

/**
 * Mermaid pie values must be plain numbers — strip $ ₹ and thousands commas.
 * @param {string} src
 */
export function sanitizeMermaidSource(src) {
  let out = String(src || "");
  // pie / xychart numeric slots: `"Label" : $1,234.56` → `"Label" : 1234.56`
  out = out.replace(
    /("(?:\\.|[^"\\])*")\s*:\s*[$₹]?\s*(-?\d{1,3}(?:,\d{3})*(?:\.\d+)?|-?\d+(?:\.\d+)?)/g,
    (_m, label, num) => `${label} : ${String(num).replace(/,/g, "")}`
  );
  // Bare currency leftovers on value lines inside pie blocks
  out = out.replace(
    /(^\s*(?:"(?:\\.|[^"\\])*"|[A-Za-z][\w\s-]*)\s*:\s*)[$₹]\s*(-?\d)/gm,
    "$1$2"
  );
  return out;
}

/**
 * @param {string} raw
 * @returns {{ kind: "text" | "code" | "mermaid", lang?: string, body: string }[]}
 */
function splitFences(raw) {
  const source = String(raw || "").replace(/\r\n/g, "\n");
  /** @type {{ kind: "text" | "code" | "mermaid", lang?: string, body: string }[]} */
  const chunks = [];
  const fence = /```([a-zA-Z0-9_-]*)[ \t]*\n?([\s\S]*?)```/g;
  let last = 0;
  let m;
  while ((m = fence.exec(source))) {
    if (m.index > last) {
      chunks.push({ kind: "text", body: source.slice(last, m.index) });
    }
    const lang = String(m[1] || "").toLowerCase();
    const body = String(m[2] || "").replace(/\n$/, "");
    if (lang === "mermaid" || (!lang && looksLikeMermaid(body))) {
      chunks.push({ kind: "mermaid", lang: "mermaid", body: sanitizeMermaidSource(body) });
    } else {
      chunks.push({ kind: "code", lang: lang || "text", body });
    }
    last = m.index + m[0].length;
  }
  if (last < source.length) {
    chunks.push({ kind: "text", body: source.slice(last) });
  }
  return chunks.length ? chunks : [{ kind: "text", body: source }];
}

const HEAD_ICONS = [
  [/zakat/i, "🕌"],
  [/usd\s*→\s*inr|\bfx\b|exchange/i, "💱"],
  [/categor|spend|expens/i, "🧾"],
  [/access|member/i, "👥"],
  [/went up|grew/i, "📈"],
  [/\bowe\b|\bdebt/i, "💳"],
  [/sav(?:e|ing)/i, "💰"],
  [/\bsteps?\b/i, "✅"],
  [/invest/i, "📈"],
  [/income/i, "💵"],
  [/budget|goal/i, "🎯"],
  [/snapshot|summary|overview|year-by-year|compare/i, "📊"],
];
const LEADING_EMOJI_RE = /^(\p{Extended_Pictographic}\uFE0F?)\s*/u;
const STAT_RE = /^(?:(\p{Extended_Pictographic}\uFE0F?)\s*)?\*\*([^*]+?):\*\*\s*(.*)$/u;

/** Short lead lines such as "Zakat for **2026**:" become a header with a topic emoji. */
function formatHeadLine(line, escapeHtml) {
  const own = line.match(LEADING_EMOJI_RE);
  const text = own ? line.slice(own[0].length) : line;
  const icon = own?.[1] || HEAD_ICONS.find(([re]) => re.test(text))?.[1] || "✨";
  return `<p class="assistant-msg-head"><span class="assistant-msg-head-icon" aria-hidden="true">${icon}</span><span>${formatInline(text, escapeHtml)}</span></p>`;
}

function statTone(icon, value) {
  if (icon === "📈" || /^\+/.test(value)) return " assistant-stat--up";
  if (icon === "📉" || /^[−-]\s?[$₹\d]/.test(value)) return " assistant-stat--down";
  return "";
}

/** "**Label:** value" bullets render as label/value rows; anything else stays a plain item. */
function formatListItem(body, escapeHtml) {
  const stat = body.match(STAT_RE);
  if (!stat) return { html: `<li>${formatInline(body, escapeHtml)}</li>`, stat: false };
  const [, icon, label, value] = stat;
  const iconHtml = icon ? `<span class="assistant-stat-icon" aria-hidden="true">${icon}</span>` : "";
  const parts = value.split(/\s+·\s+/);
  const valueHtml =
    parts.length > 1
      ? parts
          .map((part) => {
            const kv = part.match(/^([\p{L}][\p{L} ]*?)\s+([^\p{L}\s].*)$/u);
            return kv
              ? `<span class="assistant-stat-part"><span class="assistant-stat-part-key">${formatInline(kv[1], escapeHtml)}</span>${formatInline(kv[2], escapeHtml)}</span>`
              : `<span class="assistant-stat-part">${formatInline(part, escapeHtml)}</span>`;
          })
          .join("")
      : formatInline(value, escapeHtml);
  return {
    stat: true,
    html: `<li class="assistant-stat${statTone(icon, value.trim())}"><span class="assistant-stat-label">${iconHtml}${formatInline(label, escapeHtml)}</span><span class="assistant-stat-value">${valueHtml}</span></li>`,
  };
}

/**
 * @param {string} text
 * @param {(s: string) => string} escapeHtml
 */
function formatTextBlocks(text, escapeHtml) {
  const source = String(text || "").trim();
  if (!source) return "";

  const lines = source.split("\n");
  /** @type {string[]} */
  const parts = [];
  /** @type {{ html: string, stat: boolean }[]} */
  let listItems = [];

  const flushList = () => {
    if (!listItems.length) return;
    const stats = listItems.every((i) => i.stat);
    parts.push(
      `<ul class="assistant-msg-list${stats ? " assistant-stats" : ""}">${listItems.map((i) => i.html).join("")}</ul>`
    );
    listItems = [];
  };

  const flushParagraph = (buf, { beforeList = false } = {}) => {
    const joined = buf.join(" ").replace(/\s+/g, " ").trim();
    if (!joined) return;
    if (beforeList && buf.length === 1 && joined.length <= 90 && /:$/.test(joined)) {
      parts.push(formatHeadLine(joined, escapeHtml));
      return;
    }
    parts.push(`<p>${formatInline(joined, escapeHtml)}</p>`);
  };

  /** @type {string[]} */
  let para = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      flushParagraph(para);
      para = [];
      continue;
    }
    const heading = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      flushList();
      flushParagraph(para);
      para = [];
      parts.push(formatHeadLine(heading[1], escapeHtml));
      continue;
    }
    const bullet = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bullet) {
      flushParagraph(para, { beforeList: true });
      para = [];
      listItems.push(formatListItem(bullet[1], escapeHtml));
      continue;
    }
    flushList();
    para.push(trimmed);
  }
  flushList();
  flushParagraph(para);

  return parts.join("") || `<p>${formatInline(source, escapeHtml)}</p>`;
}

/**
 * @param {string} raw
 * @param {(s: string) => string} escapeHtml
 * @returns {string} HTML fragment (no outer wrapper required)
 */
export function formatAssistantReplyHtml(raw, escapeHtml) {
  const source = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (!source) return "";

  const chunks = splitFences(source);
  /** @type {string[]} */
  const parts = [];

  for (const chunk of chunks) {
    if (chunk.kind === "mermaid") {
      const clean = sanitizeMermaidSource(chunk.body);
      const encoded = encodeURIComponent(clean);
      parts.push(
        `<div class="assistant-mermaid" data-assistant-mermaid="1" data-mermaid-src="${escapeHtml(encoded)}" role="img" aria-label="Diagram"><pre class="assistant-mermaid-fallback muted">${escapeHtml(clean)}</pre></div>`
      );
      continue;
    }
    if (chunk.kind === "code") {
      const lang = escapeHtml(chunk.lang || "text");
      parts.push(
        `<pre class="assistant-msg-pre" data-lang="${lang}"><code class="assistant-msg-codeblock">${escapeHtml(chunk.body)}</code></pre>`
      );
      continue;
    }
    const html = formatTextBlocks(chunk.body, escapeHtml);
    if (html) parts.push(html);
  }

  return parts.join("") || `<p>${formatInline(source, escapeHtml)}</p>`;
}

/**
 * Lazy-render Mermaid diagrams inside a chat/captions root.
 * @param {ParentNode | null | undefined} root
 * @param {{ dark?: boolean }} [opts]
 */
/** Serialize Mermaid renders — PTT/S2S paint captions and the hidden transcript together. */
let mermaidMountChain = Promise.resolve();

export async function mountAssistantMermaid(root, opts = {}) {
  const run = mermaidMountChain.then(() => mountAssistantMermaidNow(root, opts));
  mermaidMountChain = run.catch(() => {});
  return run;
}

/**
 * @param {ParentNode | null | undefined} root
 * @param {{ dark?: boolean }} [opts]
 */
async function mountAssistantMermaidNow(root, opts = {}) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  const nodes = [...root.querySelectorAll("[data-assistant-mermaid='1']")].filter(
    (el) => el instanceof HTMLElement && !el.dataset.mermaidReady
  );
  if (!nodes.length) return;

  let mermaid;
  try {
    mermaid = (await import("mermaid")).default;
  } catch {
    return;
  }

  const dark = Boolean(opts.dark);
  const narrow =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 639px)").matches;

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    flowchart: {
      curve: "basis",
      htmlLabels: false,
      padding: narrow ? 6 : 10,
      useMaxWidth: true,
    },
    sequence: { useMaxWidth: true, mirrorActors: false },
    pie: { useMaxWidth: true },
    xyChart: {
      width: narrow ? 340 : 440,
      height: narrow ? 260 : 300,
      titleFontSize: 16,
      xAxis: { labelFontSize: 13, titleFontSize: 13 },
      yAxis: { labelFontSize: 13, titleFontSize: 13 },
    },
    themeVariables: dark
      ? {
          primaryColor: "#083344",
          primaryTextColor: "#e2e8f0",
          primaryBorderColor: "#22d3ee",
          secondaryColor: "#2e1065",
          tertiaryColor: "#052e16",
          lineColor: "#94a3b8",
          textColor: "#e2e8f0",
          mainBkg: "#0a101c",
          xyChart: xyColors("#e2e8f0", "#22d3ee, #fbbf24, #c084fc, #34d399"),
          pieOpacity: "1",
          pieSectionTextColor: "#08131a",
          pieStrokeColor: "#102e32",
          pieOuterStrokeColor: "#102e32",
          pie1: "#22d3ee",
          pie2: "#c084fc",
          pie3: "#34d399",
          pie4: "#fbbf24",
          pie5: "#60a5fa",
          pie6: "#f472b6",
          pie7: "#a3e635",
          pie8: "#fb7185",
          pie9: "#5eead4",
          pie10: "#fdba74",
          pie11: "#cbd5e1",
          pie12: "#a5b4fc",
          pieTitleTextSize: narrow ? "12px" : "14px",
          pieSectionTextSize: "22px",
          fontSize: narrow ? "12px" : "14px",
        }
      : {
          primaryColor: "#e0f2fe",
          primaryTextColor: "#0f172a",
          primaryBorderColor: "#0284c7",
          secondaryColor: "#ede9fe",
          tertiaryColor: "#d1fae5",
          lineColor: "#64748b",
          textColor: "#0f172a",
          mainBkg: "#f8fafc",
          xyChart: xyColors("#0f172a", "#0284c7, #b45309, #7c3aed, #059669"),
          pieOpacity: "1",
          pieSectionTextColor: "#ffffff",
          pieStrokeColor: "#ffffff",
          pieOuterStrokeColor: "#ffffff",
          pie1: "#0284c7",
          pie2: "#7c3aed",
          pie3: "#047857",
          pie4: "#b45309",
          pie5: "#2563eb",
          pie6: "#db2777",
          pie7: "#4d7c0f",
          pie8: "#e11d48",
          pie9: "#0f766e",
          pie10: "#9a3412",
          pie11: "#475569",
          pie12: "#4338ca",
          pieTitleTextSize: narrow ? "12px" : "14px",
          pieSectionTextSize: "22px",
          fontSize: narrow ? "12px" : "14px",
        },
  });

  for (const el of nodes) {
    if (!(el instanceof HTMLElement)) continue;
    let src = "";
    try {
      src = decodeURIComponent(el.dataset.mermaidSrc || "");
    } catch {
      src = "";
    }
    if (!src.trim()) continue;
    const clean = sanitizeMermaidSource(src);
    const id = `asst-mmd-${Math.random().toString(36).slice(2, 10)}`;
    try {
      const { svg, css } = await renderWithinPolicy(mermaid, id, clean);
      insertStyledSvg(el, id, svg, css);
      fitMermaidSvg(el);
      layoutPieChart(el, clean);
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.className = "assistant-chart-zoom";
      zoom.dataset.assistantChartZoom = "1";
      zoom.setAttribute("aria-label", "Expand chart");
      zoom.textContent = "⤢ Expand";
      el.append(zoom);
      el.dataset.mermaidReady = "1";
      el.classList.add("assistant-mermaid--ready");
    } catch {
      // Keep sanitized fallback so users see numbers, not broken currency syntax.
      el.innerHTML = `<pre class="assistant-mermaid-fallback muted"></pre>`;
      const pre = el.querySelector("pre");
      if (pre) pre.textContent = clean;
      el.dataset.mermaidReady = "error";
    }
  }
}

/**
 * Mermaid measures labels in a scratch SVG that it styles with style="…" and <style>
 * text, both blocked by the site policy (console errors, and labels measured unstyled).
 * While it renders, send style attributes through the CSSOM and keep the <style> text
 * for insertStyledSvg. Renders are serialized by mermaidMountChain, so the swap is brief.
 */
/** What can make a box in a diagram a link, run something, or fetch a picture from elsewhere. */
const DIAGRAM_LINK = /^\s*(?:click|href|callback|call)\s|^\s*links?\s+(?![-=<.~]).*[@{"]|:\/\/|\bjavascript:|@\{[^}]*\bimg\b/i;

/** The statements on a line of a diagram: ";" ends one, except inside quotes. A line with an open quote is cut at each. */
function statementsOf(line) {
  const parts = line.split(";");
  if ((line.split('"').length - 1) % 2) return parts;
  const whole = [];
  let open = false;
  for (const part of parts) {
    if (open) whole[whole.length - 1] += `;${part}`;
    else whole.push(part);
    if ((part.split('"').length - 1) % 2) open = !open;
  }
  return whole;
}

/**
 * A diagram from the assistant may not link anywhere: "click" would turn a box into a link to any site, so it is
 * taken out before Mermaid sees the diagram, and so are the directives that change Mermaid's settings.
 * @param {string} src
 */
export function withoutDiagramLinks(src) {
  let text = String(src || "");
  // Again until nothing changes: taking one out can join the pieces around it into another.
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/^\s*---[ \t]*\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/, "").replace(/%%\{[\s\S]*?(?:\}%%|$)/g, "");
  }
  return text
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .flatMap((line) => {
      const all = statementsOf(line);
      const kept = all.filter((one) => !DIAGRAM_LINK.test(one));
      return all.length === kept.length ? [line] : kept.some((one) => one.trim()) ? [kept.join(";")] : [];
    })
    .join("\n");
}

async function renderWithinPolicy(mermaid, id, src) {
  src = withoutDiagramLinks(src);
  const setAttribute = Element.prototype.setAttribute;
  const textContent = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  const styleProtos = [globalThis.SVGStyleElement, globalThis.HTMLStyleElement]
    .filter(Boolean)
    .map((C) => C.prototype);
  let css = "";
  Element.prototype.setAttribute = function setAttributeWithinPolicy(name, value) {
    if (String(name).toLowerCase() === "style" && this.style) {
      this.style.cssText = String(value);
      return;
    }
    return setAttribute.call(this, name, value);
  };
  const innerHTML = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
  const capture = (real) => ({
    configurable: true,
    get() {
      return real.get.call(this);
    },
    set(value) {
      css += `${String(value ?? "")}\n`;
    },
  });
  for (const proto of styleProtos) {
    Object.defineProperty(proto, "textContent", capture(textContent));
    Object.defineProperty(proto, "innerHTML", capture(innerHTML));
  }
  // Even an empty <style> placed in the page is a violation; give Mermaid an inert stand-in.
  const createElement = Document.prototype.createElement;
  Document.prototype.createElement = function createElementWithinPolicy(tag, opts) {
    if (String(tag).toLowerCase() !== "style") return createElement.call(this, tag, opts);
    const standIn = this.createElementNS("http://www.w3.org/2000/svg", "desc");
    Object.defineProperty(standIn, "innerHTML", capture(innerHTML));
    Object.defineProperty(standIn, "textContent", capture(textContent));
    return standIn;
  };
  try {
    const out = await mermaid.render(id, src);
    return { svg: out.svg, css };
  } finally {
    Document.prototype.createElement = createElement;
    Element.prototype.setAttribute = setAttribute;
    for (const proto of styleProtos) {
      delete proto.textContent;
      delete proto.innerHTML;
    }
  }
}

/** @type {Map<string, CSSStyleSheet>} */
const diagramSheets = new Map();

/**
 * The site's security policy blocks inline styles, which Mermaid relies on:
 * without them every label and legend box is black. Apply the same rules
 * through the style APIs the policy allows.
 * @param {HTMLElement} el
 * @param {string} id Mermaid scopes every rule to this id.
 * @param {string} svg
 */
function insertStyledSvg(el, id, svg, capturedCss = "") {
  let css = capturedCss;
  let markup = svg;
  // Again until nothing changes: taking one out can join the pieces around it into another.
  for (let before = ""; before !== markup; ) {
    before = markup;
    markup = markup.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, rules) => {
      css += rules;
      return "";
    });
  }
  el.innerHTML = deferInlineStyles(markup);
  applyDeferredStyles(el);
  for (const oldId of diagramSheets.keys()) {
    if (!document.getElementById(oldId)) diagramSheets.delete(oldId);
  }
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const others = document.adoptedStyleSheets.filter((s) => !diagramSheetsEver.has(s));
  diagramSheetsEver.add(sheet);
  diagramSheets.set(id, sheet);
  document.adoptedStyleSheets = [...others, ...diagramSheets.values()];
}

/** Marks sheets we created, so old ones can be dropped without touching anyone else's. */
const diagramSheetsEver = new WeakSet();

/**
 * Replace the pie's tiny built-in title and legend with page text: full size,
 * in the page's own colours, with each amount and share.
 * @param {HTMLElement} el
 * @param {string} src
 */
function layoutPieChart(el, src) {
  const svg = el.querySelector("svg");
  const keys = [...el.querySelectorAll("svg .legend")];
  const circle = svg?.querySelector(".pieOuterCircle");
  if (!/^\s*pie\b/i.test(src) || !keys.length || !circle) return;

  const values = new Map();
  for (const m of src.matchAll(/"((?:\\.|[^"\\])*)"\s*:\s*([\d.]+)/g)) {
    values.set(m[1].trim(), Number(m[2]) || 0);
  }
  const total = [...values.values()].reduce((sum, n) => sum + n, 0);
  const list = document.createElement("ul");
  list.className = "assistant-chart-legend";
  for (const key of keys) {
    const label = (key.querySelector("text")?.textContent || "").replace(/\s*\[[\d.]+\]\s*$/, "").trim();
    const value = values.get(label);
    const item = document.createElement("li");
    const swatch = document.createElement("i");
    swatch.style.backgroundColor = getComputedStyle(key.querySelector("rect")).fill;
    const name = document.createElement("span");
    name.textContent = label;
    item.append(swatch, name);
    if (value != null && total > 0) {
      const amount = document.createElement("b");
      const share = (value / total) * 100;
      amount.textContent = `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} (${share > 0 && share < 1 ? "<1" : Math.round(share)}%)`;
      item.append(amount);
    }
    list.append(item);
    key.remove();
  }

  // Labels on thin slices overlap each other; the list below has every share.
  for (const text of svg.querySelectorAll("text.slice")) {
    if (parseInt(text.textContent, 10) < 5) text.remove();
  }
  const heading = svg.querySelector(".pieTitleText");
  if (heading?.textContent.trim()) {
    const title = document.createElement("p");
    title.className = "assistant-chart-title";
    title.textContent = heading.textContent;
    el.prepend(title);
  }
  heading?.remove();

  const r = Number(circle.getAttribute("r")) + 2;
  const at = circle.getCTM();
  const base = svg.getCTM();
  if (at && base) {
    const center = new DOMPoint(0, 0).matrixTransform(base.inverse().multiply(at));
    svg.setAttribute("viewBox", `${center.x - r} ${center.y - r} ${r * 2} ${r * 2}`);
  }
  svg.classList.add("assistant-pie");
  el.append(list);
  // The list is real text now, so let screen readers read it.
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Pie chart");
}

/** Axis, label and bar colours; the chart library's own are unreadable on our panels. */
function xyColors(text, plotColorPalette) {
  return {
    backgroundColor: "transparent",
    titleColor: text,
    xAxisLabelColor: text,
    xAxisTitleColor: text,
    xAxisTickColor: text,
    xAxisLineColor: text,
    yAxisLabelColor: text,
    yAxisTitleColor: text,
    yAxisTickColor: text,
    yAxisLineColor: text,
    plotColorPalette,
  };
}

/**
 * Force Mermaid SVG to scale with its chat/caption container.
 * @param {HTMLElement} el
 */
function fitMermaidSvg(el) {
  const svg = el.querySelector("svg");
  if (!(svg instanceof SVGElement)) return;
  svg.removeAttribute("height");
  svg.setAttribute("width", "100%");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.style.width = "100%";
  svg.style.maxWidth = "100%";
  svg.style.height = "auto";
  svg.style.display = "block";
}
