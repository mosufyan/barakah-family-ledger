/**
 * A real Excel workbook (.xlsx), which also opens in Numbers and Google Sheets.
 * The iPhone app writes the same file in Workbook.swift.
 */
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const KIND = "application/vnd.openxmlformats-officedocument.spreadsheetml";
export const XLSX = `${KIND}.sheet`;

const escaped = (text) =>
  // Control characters are not allowed in these files.
  String(text).replace(/[^\P{Cc}\n\t]/gu, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const isMoney = (label) => /\([$₹]\)/.test(String(label));

/** Excel needs every page to have a name of its own, 31 letters at most and without these signs. */
function pageNames(sheets) {
  const used = new Set();
  return sheets.map(([given]) => {
    const base = String(given).replace(/[[\]:*?/\\]/g, " ").trim() || "Sheet";
    let name = base.slice(0, 31);
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base.slice(0, 28)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

function sheetXml(rows) {
  const heads = rows[0] || [];
  const widths = heads.map((_, column) => Math.min(48, 4 + rows.reduce((most, row) => Math.max(most, typeof row[column] === "number" ? 10 : String(row[column] ?? "").length), 0)));
  const body = rows.map((row, index) => {
    const named = row.some((cell) => typeof cell === "string" && isMoney(cell));
    const cells = row.map((cell, column) => {
      if (typeof cell === "number" && Number.isFinite(cell)) return `<c s="${named || isMoney(heads[column]) ? 2 : 0}"><v>${cell}</v></c>`;
      // Text stays text, so nothing typed into the ledger can run as a formula.
      return `<c s="${index ? 0 : 1}" t="inlineStr"><is><t xml:space="preserve">${escaped(cell ?? "")}</t></is></c>`;
    });
    return `<row r="${index + 1}">${cells.join("")}</row>`;
  });
  return `<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${body.join("")}</sheetData></worksheet>`;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit += 1) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});
const checksum = (bytes) => ~bytes.reduce((sum, byte) => (sum >>> 8) ^ CRC[(sum ^ byte) & 255], 0xffffffff) >>> 0;
const short = (value) => [value & 255, (value >>> 8) & 255];
const long = (value) => [...short(value), ...short(value >>> 16)];

/** Just enough of the zip format for a workbook: files stored as they are. */
function zip(files) {
  const utf8 = new TextEncoder();
  const [body, index] = [[], []];
  let at = 0;
  for (const [name, text] of files) {
    const path = utf8.encode(name);
    const content = utf8.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${text}`);
    // Version, flags, method, time, date (1 January 1980), checksum, sizes.
    const facts = [...[20, 0x0800, 0, 0, 0x21].flatMap(short), ...long(checksum(content)), ...long(content.length), ...long(content.length), ...short(path.length), 0, 0];
    index.push(Uint8Array.from([...long(0x02014b50), 20, 0, ...facts, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...long(at)]), path);
    const head = Uint8Array.from([...long(0x04034b50), ...facts]);
    body.push(head, path, content);
    at += head.length + path.length + content.length;
  }
  const size = index.reduce((sum, part) => sum + part.length, 0);
  const parts = [...body, ...index, Uint8Array.from([...long(0x06054b50), 0, 0, 0, 0, ...short(files.length), ...short(files.length), ...long(size), ...long(at), 0, 0])];
  const file = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let place = 0;
  for (const part of parts) {
    file.set(part, place);
    place += part.length;
  }
  return file;
}

/** @param {[string, (string|number)[][]][]} sheets @returns {Uint8Array} */
export function makeWorkbook(sheets) {
  const names = pageNames(sheets);
  return zip([
    ["[Content_Types].xml", `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${KIND}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${KIND}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${KIND}.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>${names.map((name, i) => `<sheet name="${escaped(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<Relationships xmlns="${PACKAGE}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId0" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`],
    // Styles: 0 plain, 1 heading, 2 money.
    ["xl/styles.xml", `<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF145C5F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...sheets.map(([, rows], i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(rows)]),
  ]);
}
