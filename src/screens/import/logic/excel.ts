/** The first sheet of an Excel file (`.xlsx`): a zip with a few XML files in it. Dates come out as `2015-06-09`. Formulas give what they last showed. */
export class ExcelFault extends Error {}

/** So much a part may hold once it is unpacked. */
const MOST = 80 * 1024 * 1024;
const MOST_COLUMNS = 200;

async function inflate(packed: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([packed as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MOST) {
      await reader.cancel();
      throw new ExcelFault("too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
/** The files in the zip by their names, each unpacked when it is asked for. */
function filesIn(bytes: Uint8Array): Map<string, () => Promise<string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 66_000 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw new ExcelFault("no zip");
  const files = new Map<string, () => Promise<string>>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new ExcelFault("broken zip");
    const [how, packed, name, extra, note, head] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)];
    files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), async () => {
      if (head + 30 > bytes.length) throw new ExcelFault("broken zip");
      const from = head + 30 + view.getUint16(head + 26, true) + view.getUint16(head + 28, true);
      const part = bytes.subarray(from, from + packed);
      if (how !== 0 && how !== 8) throw new ExcelFault("locked");
      try {
        return new TextDecoder().decode(how === 0 ? part : await inflate(part));
      } catch (error) {
        throw error instanceof ExcelFault ? error : new ExcelFault("broken zip");
      }
    });
    at += 46 + name + extra + note;
  }
  return files;
}
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plainText = (xml: string): string =>
  xml.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
    if (name !== undefined) return NAMED[name] ?? all;
    const code = hex !== undefined ? Number.parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
/** The words of a cell: several runs of one text, without what is written small above it. */
const textIn = (xml: string): string => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => plainText(m[1]!)).join("");
const attribute = (tag: string, name: string): string | null => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;

/** Which styles show a number as a day. */
function dayStyles(xml: string): Set<number> {
  const own = new Map([...xml.matchAll(/<(?:\w+:)?numFmt\b[^>]*>/g)].map(([tag]) => [Number(attribute(tag, "numFmtId")), plainText(attribute(tag, "formatCode") ?? "")] as const));
  const isDay = (id: number): boolean => (id >= 14 && id <= 17) || id === 22 || /[dy]/i.test((own.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  const cells = /<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(xml)?.[0] ?? "";
  return new Set([...cells.matchAll(/<(?:\w+:)?xf\b[^>]*>/g)].flatMap(([tag], i) => (isDay(Number(attribute(tag, "numFmtId") ?? 0)) ? [i] : [])));
}
const columnOf = (ref: string): number => [...(/^[A-Z]+/.exec(ref)?.[0] ?? "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const dayOf = (serial: number, since1904: boolean): string => new Date(Date.UTC(1899, 11, 30) + (Math.floor(serial) + (since1904 ? 1462 : 0)) * 86_400_000).toISOString().slice(0, 10);

export async function excelRows(bytes: Uint8Array): Promise<string[][]> {
  const files = filesIn(bytes);
  const open = async (name: string): Promise<string> => (await files.get(name)?.()) ?? "";
  const book = await open("xl/workbook.xml");
  if (book === "") throw new ExcelFault("no workbook");
  // The first sheet somebody sees: a hidden one is not what they mean.
  const sheets = [...book.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map(([tag]) => tag);
  const first = sheets.find((tag) => !/hidden/i.test(attribute(tag, "state") ?? "")) ?? sheets[0];
  const link = first === undefined ? null : /\s(?:\w+:)?id="(rId[^"]*|R[^"]*)"/.exec(first)?.[1];
  const to = [...(await open("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => tag).find((tag) => attribute(tag, "Id") === link);
  const target = attribute(to ?? "", "Target")?.replace(/^\/?xl\//, "").replace(/^\.\//, "") ?? "worksheets/sheet1.xml";
  const [xml, strings, styles] = await Promise.all([open(`xl/${target}`), open("xl/sharedStrings.xml"), open("xl/styles.xml")]);
  if (xml === "") throw new ExcelFault("no sheet");
  const shared = [...strings.matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map((m) => textIn(m[1] ?? ""));
  const days = dayStyles(styles);
  const since1904 = /date1904="(1|true)"/.test(book);
  const rows: string[][] = [];
  for (const [, tag, body] of xml.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const at = Number(attribute(tag!, "r") ?? rows.length + 1) - 1;
    if (at > 1_000_000 || at < rows.length - 1) continue;
    // Rows far below, coloured and empty, are no members.
    if ((body ?? "") === "") continue;
    const cells: string[] = [];
    for (const [, cell, inner = ""] of body!.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const c = attribute(cell!, "r") === null ? cells.length : columnOf(attribute(cell!, "r")!);
      if (c < 0 || c >= MOST_COLUMNS) continue;
      const kind = attribute(cell!, "t") ?? "n";
      const raw = plainText(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner)?.[1] ?? "");
      let text = kind === "s" ? (shared[Number(raw)] ?? "") : kind === "inlineStr" ? textIn(inner) : kind === "e" ? "" : raw;
      if (kind === "n" && raw !== "" && days.has(Number(attribute(cell!, "s") ?? -1)) && Number(raw) > 0) text = dayOf(Number(raw), since1904);
      // A number is what it is: 12.375 is a share somebody worked out, and never twelve thousand. 0.1 + 0.2 comes in the same way.
      else if (kind === "n" && /\.\d{3,}|e/i.test(raw)) text = String(Math.round(Number(raw) * 100) / 100);
      while (cells.length < c) cells.push("");
      cells[c] = text;
    }
    if (cells.every((x) => x.trim() === "")) continue;
    while (rows.length < at && rows.length < 20_000) rows.push([]);
    rows.push(cells);
    if (rows.length > 20_000) throw new ExcelFault("too large");
  }
  return rows;
}
