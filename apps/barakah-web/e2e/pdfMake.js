/** Small made-up PDFs, written by hand, so no test needs a real one. */

/**
 * @param {{ pages?: number, size?: [number, number], extra?: string, pageExtra?: string, objects?: string[] }} [how]
 *   `extra` goes in the catalogue, `pageExtra` in every page, `objects` at the end, numbered from `first(pages)`.
 */
export function makePdf({ pages = 1, size = [595, 842], extra = "", pageExtra = "", objects = [] } = {}) {
  const list = [
    `<< /Type /Catalog /Pages 2 0 R ${extra} >>`,
    `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, n) => `${4 + n * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let n = 1; n <= pages; n += 1) {
    const drawing = `0.08 0.36 0.37 rg 40 ${size[1] - 120} ${size[0] - 80} 80 re f 1 g BT /F1 30 Tf 60 ${size[1] - 90} Td (Made-up page ${n}) Tj ET`;
    list.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.join(" ")}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + (n - 1) * 2} 0 R ${pageExtra} >>`,
      `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`
    );
  }
  list.push(...objects);
  let text = "%PDF-1.7\n";
  const at = list.map((body, n) => {
    const from = text.length;
    text += `${n + 1} 0 obj\n${body}\nendobj\n`;
    return from;
  });
  const table = text.length;
  text += `xref\n0 ${list.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${list.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(text, "latin1"));
}

/** The number of the first of `objects` in a PDF of this many pages. */
export const first = (pages = 1) => 4 + pages * 2;
