/** A day is the club's day: a moment kept at 23:20 in Greenwich is tomorrow in Berlin and still yesterday in New York. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { dayAt, today } from "./port.ts";

const files = (at: string): string[] => readdirSync(at, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(at, f.name)) : /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name) ? [join(at, f.name)] : []));
/** The first ten letters of a moment, or a moment given to a reader of days. */
const CUT = [/_at"\][^;,{]{0,40}\.slice\(0, ?10\)/, /\bday(?:Of)?\((?:[A-Za-z]+(?:\[0\])?!?)\["[a-z_]+_at"\]/, /toISOString\(\)\.slice\(0, ?10\) *[<>]=?/];

describe("a day", () => {
  it("is the one on the club's calendar", () => {
    const at = (zone: string, moment: string) => ({ zone: () => zone, now: () => Date.parse(moment) });
    expect(dayAt(at("Europe/Berlin", ""), "2027-12-31T23:20:00.000Z")).toBe("2028-01-01");
    expect(dayAt(at("America/New_York", ""), "2028-01-01T03:00:00.000Z")).toBe("2027-12-31");
    expect(dayAt(at("America/New_York", ""), "2028-01-01")).toBe("2028-01-01");
    expect(dayAt(at("Europe/Berlin", ""), null)).toBeNull();
    expect(today(at("Europe/Berlin", "2027-12-31T23:20:00.000Z"))).toBe("2028-01-01");
  });
  it("is never cut out of a moment's text", () => {
    const found = ["src/staff", "src/screens", "src/app", "src/components", "src/data/public"].flatMap(files).flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((line, i) => (CUT.some((c) => c.test(line)) ? [`${f}:${String(i + 1)}`] : [])));
    expect(found).toEqual([]);
  });
});
