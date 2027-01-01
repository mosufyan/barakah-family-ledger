/**
 * Reads an Excel workbook (.xlsx) back into pages of rows, on the website and, through
 * ledger-core.js, on the iPhone. It needs nothing from the browser, so both read files the same way.
 * Files from Barakah, Excel, Numbers and Google Sheets all open.
 */

/** Limits that keep a broken or hostile file from freezing the app. */
export const READ_LIMITS = { bytes: 16_000_000, unpacked: 64_000_000, files: 2_000, rows: 200_000, columns: 200 };

const problem = (words) => Object.assign(new Error(words), { readable: true });

/* ---------- Inflate (RFC 1951), for files that Excel and Numbers squeeze ---------- */

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_MORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_MORE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** A Huffman code as counts per length and symbols in code order, as in zlib's puff.c. */
function huffman(lengths) {
  const counts = new Uint16Array(16);
  for (const length of lengths) counts[length] += 1;
  counts[0] = 0;
  const offsets = new Uint16Array(16);
  for (let length = 1; length < 16; length += 1) offsets[length] = offsets[length - 1] + counts[length - 1];
  const symbols = new Uint16Array(lengths.length);
  lengths.forEach((length, symbol) => {
    if (length) symbols[offsets[length]++] = symbol;
  });
  return { counts, symbols };
}

const FIXED = (() => {
  const lit = Array.from({ length: 288 }, (_, n) => (n < 144 ? 8 : n < 256 ? 9 : n < 280 ? 7 : 8));
  return { lit: huffman(lit), dist: huffman(new Array(30).fill(5)) };
})();

export function inflate(input, expected = 0, most = READ_LIMITS.unpacked) {
  let [at, bit, size] = [0, 0, 0];
  let out = new Uint8Array(Math.min(most, Math.max(1024, expected || input.length * 4)));
  const room = (more) => {
    if (size + more > most) throw problem("This file unpacks to more than Barakah can open.");
    if (size + more <= out.length) return;
    const bigger = new Uint8Array(Math.min(most, Math.max(out.length * 2, size + more)));
    bigger.set(out.subarray(0, size));
    out = bigger;
  };
  const bits = (count) => {
    let value = 0;
    for (let n = 0; n < count; n += 1) {
      if (at >= input.length) throw problem("This file is cut short.");
      value |= ((input[at] >> bit) & 1) << n;
      if (++bit === 8) [bit, at] = [0, at + 1];
    }
    return value;
  };
  const decode = ({ counts, symbols }) => {
    let [code, first, index] = [0, 0, 0];
    for (let length = 1; length < 16; length += 1) {
      code |= bits(1);
      const count = counts[length];
      if (code - count < first) return symbols[index + (code - first)];
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw problem("This file is damaged.");
  };
  let last = 0;
  do {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      if (bit) [bit, at] = [0, at + 1];
      if (at + 4 > input.length) throw problem("This file is cut short.");
      const length = input[at] | (input[at + 1] << 8);
      at += 4;
      if (at + length > input.length) throw problem("This file is cut short.");
      room(length);
      out.set(input.subarray(at, at + length), size);
      [size, at] = [size + length, at + length];
      continue;
    }
    if (type === 3) throw problem("This file is damaged.");
    let { lit, dist } = FIXED;
    if (type === 2) {
      const [literals, distances, codes] = [bits(5) + 257, bits(5) + 1, bits(4) + 4];
      const lengths = new Array(19).fill(0);
      for (let n = 0; n < codes; n += 1) lengths[CODE_ORDER[n]] = bits(3);
      const table = huffman(lengths);
      const all = [];
      while (all.length < literals + distances) {
        const symbol = decode(table);
        if (symbol < 16) all.push(symbol);
        else {
          if (symbol === 16 && !all.length) throw problem("This file is damaged.");
          const [value, times] = symbol === 16 ? [all[all.length - 1], 3 + bits(2)] : symbol === 17 ? [0, 3 + bits(3)] : [0, 11 + bits(7)];
          for (let n = 0; n < times; n += 1) all.push(value);
        }
      }
      if (all.length > literals + distances) throw problem("This file is damaged.");
      [lit, dist] = [huffman(all.slice(0, literals)), huffman(all.slice(literals))];
    }
    for (;;) {
      const symbol = decode(lit);
      if (symbol < 256) {
        room(1);
        out[size++] = symbol;
      } else if (symbol === 256) break;
      else {
        const which = symbol - 257;
        if (which >= 29) throw problem("This file is damaged.");
        const length = LENGTH_BASE[which] + bits(LENGTH_MORE[which]);
        const far = decode(dist);
        if (far >= 30) throw problem("This file is damaged.");
        const back = DISTANCE_BASE[far] + bits(DISTANCE_MORE[far]);
        if (back > size) throw problem("This file is damaged.");
        room(length);
        for (let n = 0; n < length; n += 1, size += 1) out[size] = out[size - back];
      }
    }
  } while (!last);
  return out.subarray(0, size);
}

/* ---------- Zip ---------- */

/** UTF-8 to text. The iPhone runs this without a browser, so it does not count on TextDecoder. */
export function utf8(bytes) {
  if (typeof TextDecoder === "function") return new TextDecoder().decode(bytes);
  let out = "";
  for (let at = 0; at < bytes.length; ) {
    const first = bytes[at];
    const more = first < 0x80 ? 0 : first >= 0xf0 ? 3 : first >= 0xe0 ? 2 : first >= 0xc0 ? 1 : -1;
    if (more < 0 || at + more >= bytes.length + (more ? 0 : 1)) {
      out += "\uFFFD";
      at += 1;
      continue;
    }
    let code = more ? first & (0x3f >> more) : first;
    for (let n = 1; n <= more; n += 1) code = (code << 6) | (bytes[at + n] & 0x3f);
    out += String.fromCodePoint(code > 0x10ffff ? 0xfffd : code);
    at += more + 1;
  }
  return out;
}

const word = (bytes, at) => bytes[at] | (bytes[at + 1] << 8);
const long = (bytes, at) => (word(bytes, at) | (word(bytes, at + 2) << 16)) >>> 0;

/** @param {Uint8Array} bytes @returns {Map<string, () => Uint8Array>} each file, opened when asked */
export function unzip(bytes) {
  if (bytes.length > READ_LIMITS.bytes) throw problem("This file is too big to open.");
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 65_535); at -= 1) {
    if (long(bytes, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) throw problem("This is not an Excel file.");
  const [count, start] = [word(bytes, end + 10), long(bytes, end + 16)];
  if (count === 0xffff || start === 0xffffffff) throw problem("This file is too big to open.");
  if (count > READ_LIMITS.files) throw problem("This file has too many parts to open.");
  const files = new Map();
  let unpacked = 0;
  let at = start;
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.length || long(bytes, at) !== 0x02014b50) throw problem("This file is damaged.");
    const [method, packed, size, nameLength, extra, note, local] = [word(bytes, at + 10), long(bytes, at + 20), long(bytes, at + 24), word(bytes, at + 28), word(bytes, at + 30), word(bytes, at + 32), long(bytes, at + 42)];
    const name = utf8(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + note;
    if (method !== 0 && method !== 8) throw problem("This file is packed in a way Barakah cannot open. Save it again as an Excel workbook.");
    unpacked += size;
    if (unpacked > READ_LIMITS.unpacked) throw problem("This file unpacks to more than Barakah can open.");
    files.set(name, () => {
      if (local + 30 > bytes.length || long(bytes, local) !== 0x04034b50) throw problem("This file is damaged.");
      const from = local + 30 + word(bytes, local + 26) + word(bytes, local + 28);
      if (from + packed > bytes.length) throw problem("This file is cut short.");
      const raw = bytes.subarray(from, from + packed);
      return method === 0 ? raw : inflate(raw, size, Math.min(READ_LIMITS.unpacked, size || READ_LIMITS.unpacked));
    });
  }
  return files;
}

/* ---------- The workbook's pages ---------- */

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const text = (xml) =>
  xml.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, name) => {
    if (name[0] !== "#") return ENTITIES[name] ?? all;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
const attribute = (tag, name) => {
  const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag) ?? new RegExp(`\\s${name}='([^']*)'`).exec(tag);
  return found ? text(found[1]) : "";
};
/** The words in a cell or a shared string: every <t>, joined, leaving out phonetic hints. */
const words = (xml) => [...xml.replace(/<(\w+:)?rPh\b[\s\S]*?<\/(\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => text(m[1])).join("");

/** "C12" to its column, counted from 0. */
function columnOf(reference) {
  const letters = /^([A-Z]+)/i.exec(reference)?.[1]?.toUpperCase() ?? "";
  let column = 0;
  for (const letter of letters) column = column * 26 + (letter.charCodeAt(0) - 64);
  return column - 1;
}

function rowsOf(xml, shared) {
  const rows = [];
  for (const row of xml.matchAll(/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>|<(?:\w+:)?row\b([^>]*)\/>/g)) {
    const number = Number(attribute(row[1] ?? row[3] ?? "", "r")) || rows.length + 1;
    if (number > READ_LIMITS.rows) throw problem("This file has more rows than Barakah can open.");
    const cells = [];
    let next = 0;
    for (const cell of (row[2] ?? "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const [head, body = ""] = [cell[1], cell[2]];
      const reference = attribute(head, "r");
      const column = reference ? columnOf(reference) : next;
      next = column + 1;
      if (column < 0 || column >= READ_LIMITS.columns) continue;
      const type = attribute(head, "t");
      const value = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];
      let read = "";
      if (type === "s") read = shared[Number(value)] ?? "";
      else if (type === "inlineStr") read = words(body);
      else if (type === "str" || type === "e") read = text(value ?? "");
      else if (type === "b") read = value === "1" ? "TRUE" : "FALSE";
      else if (value !== undefined && value.trim() !== "") read = Number.isFinite(Number(value)) ? Number(value) : text(value);
      cells[column] = read;
    }
    rows[number - 1] = Array.from(cells, (cell) => cell ?? "");
  }
  return Array.from(rows, (row) => row ?? []);
}

/** Where one part of the workbook points to another, from the folder it sits in. */
function resolve(folder, target) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = folder.split("/").filter(Boolean);
  for (const piece of target.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece && piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

/**
 * @param {Uint8Array|ArrayBuffer} given the file
 * @returns {[string, (string|number)[][]][]} each page's name and rows, in the workbook's order
 */
export function readWorkbook(given) {
  const bytes = given instanceof Uint8Array ? given : new Uint8Array(given);
  const files = unzip(bytes);
  const read = (name) => {
    const open = files.get(name);
    return open ? utf8(open()) : "";
  };
  const book = read("xl/workbook.xml");
  if (!book) throw problem("This is not an Excel workbook. Choose an .xlsx file.");
  const links = new Map([...read("xl/_rels/workbook.xml.rels").matchAll(/<(?:\w+:)?Relationship\b([^>]*)\/?>/g)].map((m) => [attribute(m[1], "Id"), attribute(m[1], "Target")]));
  const shared = [...read("xl/sharedStrings.xml").matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => words(m[1]));
  const pages = [];
  for (const sheet of book.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)) {
    const name = attribute(sheet[1], "name");
    const target = links.get(attribute(sheet[1], "r:id") || attribute(sheet[1], "id"));
    if (!target) continue;
    const xml = read(resolve("xl", target));
    if (xml) pages.push([name, rowsOf(xml, shared)]);
  }
  if (!pages.length) throw problem("This workbook has no pages Barakah can read.");
  return pages;
}

/** One page as CSV text, so the Daily import reads it as it reads any CSV file. */
export function pageAsCsv(rows) {
  const cell = (value) => {
    const plain = String(value ?? "");
    // The import takes one ' off words such as '=x, which a CSV file adds. An Excel page never had it added.
    const words = /^'+[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/.test(plain) ? `'${plain}` : plain;
    return /[",\n\r;\t]/.test(words) ? `"${words.replaceAll('"', '""')}"` : words;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\n");
}
