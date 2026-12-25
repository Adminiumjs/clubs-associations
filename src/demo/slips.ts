/**
 * The photos of the slips in the club's book, drawn here from the entries themselves: a till roll with the words, the day and
 * the sum that stand in the book. No picture is loaded, and none belongs to anybody else.
 *
 * Demo build only.
 */
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import type { Rows } from "../data/worked.ts";
import { formatFor } from "../i18n/format.ts";

const MARK = "slip-";
/** One slip the auditors have to ask for; every other one is there. */
const LOST = "Referees, December";
/** The bank's own charge stands on its statement: nobody gets a slip for it. */
const BANK = /^Bank charges/;
export function addSlips(rows: Rows): void {
  for (const e of rows.get("entries")!) if (yes(e["sorted"]) && e["photo"] == null && (num(e["amount"])! < 0 || e["count_day"] != null) && idOf(e["line_id"]) === null && e["between_key"] == null && e["text"] !== LOST && !BANK.test(String(e["text"]))) e["photo"] = `${MARK}${String(e["id"])}`;
}
const safe = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${String(c.charCodeAt(0))};`);
/** Null for what is no slip of these. */
export function slipOf(ref: unknown, entries: readonly Row[], locale: string, zone: string): string | null {
  if (typeof ref !== "string" || !ref.startsWith(MARK)) return null;
  const e = entries.find((row) => String(row["id"]) === ref.slice(MARK.length));
  if (e === undefined) return null;
  const f = formatFor(locale, zone, "EUR");
  const words = (str(e["text"]) ?? "").split(" ").reduce<string[]>((lines, word) => ((lines.at(-1) ?? "").length + word.length > 22 || lines.length === 0 ? [...lines, word] : [...lines.slice(0, -1), `${lines.at(-1)!} ${word}`]), []);
  const sum = f.money(Math.abs(num(e["amount"])!));
  const line = (y: number, text: string, size: number, weight = 400) => `<text x="300" y="${String(y)}" font-size="${String(size)}" font-weight="${String(weight)}" text-anchor="middle">${safe(text)}</text>`;
  const bars = [...String(Number(e["id"]) * 7_919 + 104_729).repeat(4)].map((c, i) => `<rect x="${String(170 + i * 11)}" y="620" width="${String(2 + (Number(c) % 4) * 2)}" height="56"/>`).slice(0, 24).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800"><rect width="600" height="800" fill="#c9bfae"/><path d="M96 60l24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 24-14 24 14 6-4v702l-24 14-24-14-24 14-24-14-24 14-24-14-24 14-24-14-24 14-24-14-24 14-24-14-24 14-24-14-24 14-24-14-6 4z" fill="#fffdf8"/><g fill="#22201c" font-family="ui-monospace, Menlo, Consolas, monospace">${line(150, "* * *", 30)}${words.map((w, i) => line(230 + i * 44, w, 32, 700)).join("")}${line(400, f.date(String(e["day"])), 28)}<path d="M150 440h300" stroke="#22201c" stroke-width="3" stroke-dasharray="10 8"/>${line(520, sum, 52, 700)}<path d="M150 560h300" stroke="#22201c" stroke-width="3" stroke-dasharray="10 8"/>${bars}${line(715, `No. ${String(e["number_seq"])}`, 22)}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
