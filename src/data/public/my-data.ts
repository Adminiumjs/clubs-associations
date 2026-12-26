/**
 * One's own data as a file. Adminium's own holds who somebody is and wherever their name, address or words stand; what the
 * club keeps beside that (the membership, the bills, the hours) is read at the doors these pages use, and put into the same file.
 */
import { GIFTS, HOURS, MEETINGS, SPORT, type PartKey } from "../../manifest/parts.ts";
import type { Row } from "../rows.ts";
import type { Door, PublicPort } from "./port.ts";

const OWN: readonly (readonly [Door, PartKey?])[] = [
  ["me"], ["members"], ["my_departments"], ["my_places", SPORT], ["marks", SPORT], ["helping", HOURS], ["hours", HOURS], ["consents"], ["noes_of_mine"], ["notices"], ["proofs"],
  ["bills"], ["lines"], ["payments"], ["debits"], ["mandates"], ["gifts", GIFTS], ["receipts", GIFTS], ["receipt_lines", GIFTS], ["invited", MEETINGS],
];
/** A row names its department by a number; whoever reads the file knows it by its name. */
const NAMED: readonly (readonly [column: string, door: Door, as: string])[] = [["department_id", "departments", "department"], ["group_id", "my_groups", "group"], ["kind_id", "kinds", "kind"], ["meeting_id", "meetings", "meeting"]];
const PART_OF: Partial<Record<Door, PartKey>> = { my_groups: SPORT, meetings: MEETINGS };
const there = (port: PublicPort, part: PartKey | undefined): boolean => part === undefined || port.has(part);

/** What the club's pages show whoever is signed in, table by table, with names beside the numbers. */
export async function ownRows(port: PublicPort): Promise<Record<string, Row[]>> {
  const own = await Promise.all(OWN.filter(([, part]) => there(port, part)).map(async ([door]) => [door, await port.rows(door)] as const));
  const names = new Map<string, Map<string, unknown>>();
  for (const [column, door] of NAMED) {
    if (!there(port, PART_OF[door]) || !own.some(([, rows]) => rows.some((row) => row[column] !== undefined))) continue;
    names.set(column, new Map((await port.rows(door)).map((row) => [String(row["id"]), row["name"] ?? row["title"]])));
  }
  const say = (row: Row): Row => ({ ...row, ...Object.fromEntries(NAMED.flatMap(([column, , as]) => { const name = names.get(column)?.get(String(row[column])); return name === undefined ? [] : [[as, name]]; })) });
  return Object.fromEntries(own.map(([door, rows]) => [door, rows.map(say)]));
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crcOf = (bytes: Uint8Array): number => ~bytes.reduce((c, b) => CRC[(c ^ b) & 0xff]! ^ (c >>> 8), -1) >>> 0;
const END = 0x06054b50;
/** One more file in a zip, as it is: behind the others, and named in the list at the end. */
export function withFile(zip: Uint8Array, name: string, content: Uint8Array): Uint8Array<ArrayBuffer> {
  const old = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && old.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new Error("the file Adminium gave out is no zip");
  const [count, listSize, listAt] = [old.getUint16(end + 10, true), old.getUint32(end + 12, true), old.getUint32(end + 16, true)];
  const label = new TextEncoder().encode(name);
  // Version, "the name is UTF-8", not packed, the first day a zip knows, checksum, both sizes, length of the name.
  const about = (head: DataView, at: number) => {
    [20, 0x0800, 0, 0, 0x21].forEach((v, i) => head.setUint16(at + 2 * i, v, true));
    [crcOf(content), content.length, content.length].forEach((v, i) => head.setUint32(at + 10 + 4 * i, v, true));
    head.setUint16(at + 22, label.length, true);
  };
  const file = new DataView(new ArrayBuffer(30));
  file.setUint32(0, 0x04034b50, true);
  about(file, 4);
  const entry = new DataView(new ArrayBuffer(46));
  entry.setUint32(0, 0x02014b50, true);
  entry.setUint16(4, 20, true);
  about(entry, 6);
  entry.setUint32(42, listAt, true);
  const last = new DataView(new ArrayBuffer(22));
  last.setUint32(0, END, true);
  for (const at of [8, 10]) last.setUint16(at, count + 1, true);
  last.setUint32(12, listSize + 46 + label.length, true);
  last.setUint32(16, listAt + 30 + label.length + content.length, true);
  const parts = [zip.subarray(0, listAt), file, label, content, zip.subarray(listAt, listAt + listSize), entry, label, last].map((p) => (p instanceof DataView ? new Uint8Array(p.buffer) : p));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

export const PAGES_FILE = "club-pages.json";
/** The one file somebody takes along. Adminium asks for a code first where the last one is too old, so its own comes first. */
export async function takeAlong(port: PublicPort): Promise<{ name: string; file: Blob }> {
  const given = await port.myData();
  const pages = JSON.stringify(await ownRows(port), null, 2);
  if (given.type.includes("json")) return { name: "my-data.json", file: new Blob([pages], { type: "application/json" }) };
  return { name: "my-data.zip", file: new Blob([withFile(new Uint8Array(await given.arrayBuffer()), PAGES_FILE, new TextEncoder().encode(pages))], { type: "application/zip" }) };
}
