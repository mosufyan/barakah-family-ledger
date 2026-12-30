/**
 * Reads the words of a PDF that Chromium printed, page by page and with where each run sits,
 * so a test can check what really landed on which sheet. Only what Chromium writes is understood.
 */
import { inflateSync } from "node:zlib";

const latin = (bytes) => Buffer.from(bytes).toString("latin1");

/** Every numbered object: its dictionary text and, where it has one, its unpacked stream. */
function objects(file) {
  const text = latin(file);
  const all = new Map();
  for (const found of text.matchAll(/(?:^|\n)(\d+) 0 obj\n/g)) {
    const from = found.index + found[0].length;
    const stream = text.indexOf(" stream\n", from);
    const end = text.indexOf("endobj", from);
    if (stream < 0 || stream > end) {
      all.set(Number(found[1]), { dict: text.slice(from, end), data: null });
      continue;
    }
    const dict = text.slice(from, stream);
    const length = Number(/\/Length (\d+)/.exec(dict)?.[1] ?? 0);
    const raw = file.subarray(stream + 8, stream + 8 + length);
    all.set(Number(found[1]), { dict, data: /FlateDecode/.test(dict) ? inflateSync(raw) : raw });
  }
  return all;
}

/** A font's table from the numbers in the page to the letters they stand for. */
function letters(cmap) {
  const map = new Map();
  const word = (hex) => String.fromCharCode(...(hex.match(/.{4}/g) || []).map((h) => parseInt(h, 16)));
  for (const [, body] of cmap.matchAll(/beginbfchar\n([^]*?)endbfchar/g)) for (const [, code, to] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(code, 16), word(to));
  for (const [, body] of cmap.matchAll(/beginbfrange\n([^]*?)endbfrange/g)) {
    for (const [, lo, hi, to] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      for (let code = parseInt(lo, 16), n = 0; code <= parseInt(hi, 16); code += 1, n += 1) map.set(code, String.fromCodePoint(parseInt(to, 16) + n));
    }
  }
  return map;
}

const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + b * i, a * h + b * j, c * g + d * i, c * h + d * j, e * g + f * i + k, e * h + f * j + l];

/** The runs of text one stream draws: { text, x, y }, y measured down from the top of the sheet. */
function runs(all, stream, resources, height, start = [1, 0, 0, 1, 0, 0], out = []) {
  const fonts = new Map([.../\/Font <<([^>]*)>>/.exec(resources)?.[1].matchAll(/\/(\w+) (\d+) 0 R/g) ?? []].map(([, name, id]) => {
    const table = /\/ToUnicode (\d+) 0 R/.exec(all.get(Number(id))?.dict ?? "")?.[1];
    return [name, table ? letters(latin(all.get(Number(table)).data)) : new Map()];
  }));
  const forms = new Map([.../\/XObject <<([^>]*)>>/.exec(resources)?.[1].matchAll(/\/(\w+) (\d+) 0 R/g) ?? []].map(([, name, id]) => [name, Number(id)]));
  const tokens = latin(stream).match(/<[0-9A-Fa-f\s]*>|\((?:\\.|[^\\)])*\)|\[|\]|\/[^\s/<>[\]()]+|[-+.\d][-+.\deE]*|[A-Za-z'"*]+/g) || [];
  let [ctm, saved, text, font, stack] = [start, [], [1, 0, 0, 1, 0, 0], new Map(), []];
  const read = (hex) => (hex.replace(/[<>\s]/g, "").match(/.{4}/g) || []).map((h) => font.get(parseInt(h, 16)) ?? "").join("");
  const put = (words) => {
    if (!words) return;
    const [, , , , x, y] = times(text, ctm);
    out.push({ text: words, x, y: height - y });
  };
  for (const token of tokens) {
    if (/^[A-Za-z'"*]+$/.test(token)) {
      const n = stack.filter((s) => typeof s === "number");
      if (token === "q") saved.push(ctm);
      else if (token === "Q") ctm = saved.pop() ?? ctm;
      else if (token === "cm") ctm = times(n.slice(-6), ctm);
      else if (token === "BT") text = [1, 0, 0, 1, 0, 0];
      else if (token === "Tm") text = n.slice(-6);
      else if (token === "Td" || token === "TD") text = times([1, 0, 0, 1, ...n.slice(-2)], text);
      else if (token === "Tf") font = fonts.get(String(stack.at(-2)).slice(1)) ?? new Map();
      else if (token === "Tj" || token === "TJ") put(stack.filter((s) => typeof s === "string" && s.startsWith("<")).map(read).join(""));
      else if (token === "Do") {
        const form = all.get(forms.get(String(stack.at(-1)).slice(1)));
        if (form?.data && /\/Subtype \/Form/.test(form.dict)) runs(all, form.data, form.dict, height, ctm, out);
      }
      stack = [];
    } else stack.push(/^[-+.\d]/.test(token) ? Number(token) : token);
  }
  return out;
}

/**
 * @param {Uint8Array} file a PDF from Chromium
 * @returns {{ height: number, lines: { text: string, y: number }[] }[]} each sheet's lines, top to bottom
 */
export function pdfPages(file) {
  const all = objects(file);
  const kids = (id) => {
    const { dict } = all.get(id);
    if (!/\/Type \/Pages\b/.test(dict)) return [id];
    return [.../\/Kids \[([^\]]*)\]/.exec(dict)[1].matchAll(/(\d+) 0 R/g)].flatMap(([, kid]) => kids(Number(kid)));
  };
  const root = [...all].find(([, o]) => /\/Type \/Pages\b/.test(o.dict) && !/\/Parent /.test(o.dict))[0];
  return kids(root).map((id) => {
    const { dict } = all.get(id);
    const height = Number(/\/MediaBox \[[-\d.]+ [-\d.]+ [-\d.]+ ([-\d.]+)\]/.exec(dict)[1]);
    const found = runs(all, all.get(Number(/\/Contents (\d+) 0 R/.exec(dict)[1])).data, dict, height);
    // Runs on one baseline make a line, read left to right.
    const rows = new Map();
    for (const run of found) {
      const key = [...rows.keys()].find((y) => Math.abs(y - run.y) < 1.5) ?? run.y;
      rows.set(key, [...(rows.get(key) ?? []), run]);
    }
    const lines = [...rows].sort(([a], [b]) => a - b).map(([y, parts]) => ({ y, text: parts.sort((a, b) => a.x - b.x).map((p) => p.text).join(" ").replace(/\s+/g, " ").trim() }));
    return { height, lines: lines.filter((line) => line.text) };
  });
}
