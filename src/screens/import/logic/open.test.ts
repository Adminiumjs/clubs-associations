/** What the old list says is still open: every sum is billed, or it stands on the list of those that are not. */
import { describe, expect, it } from "vitest";

import { check, NOBODY, seenAs, type Checked, type Choices, type There } from "./check.ts";
import { guess } from "./fields.ts";
import { readDay, readSum } from "./read.ts";
import { readText } from "./sheet.ts";

const NOW = { today: "2027-01-11", yearStart: "2027-01-01", currency: "EUR", words: { credit: (c: number) => `credit ${String(c)}`, member: "Member" } };
const look = (text: string, { there = {}, ...more }: Partial<Omit<Choices, "map">> & { there?: Partial<There> } = {}): Checked => {
  const sheet = readText(text);
  const club = { ...NOBODY, ...there };
  return check(sheet, { map: guess(sheet.heads, sheet.rows, club.departments).map, edits: {}, ways: {}, answers: {}, ...more }, club, NOW);
};
const openOf = (c: Checked) => c.plan.open.flatMap((o) => o.lines).reduce((n, l) => n + l.cents, 0);
const outOf = (c: Checked) => c.sumsOut.map((s) => [s.name, s.cents ?? s.text, s.why]);
const asked = (c: Checked) => c.questions.filter((q) => !q.answered).map((q) => q.kind);
const HEAD = "Vorname;Nachname;Geburtsdatum;Eintritt;Abteilung;Offener Betrag\n";

describe("open sums of an old list", () => {
  it("are added up where somebody has a row for each department", () => {
    const c = look(`${HEAD}Mia;Berg;1.2.1990;1.1.2020;Turnen;60,00\nMia;Berg;1.2.1990;1.1.2020;Tennis;84,00\n`);
    expect([openOf(c), outOf(c), c.plan.members.length]).toEqual([144_00, [], 1]);
  });
  it("are asked about where two rows of one person say the same: one debt written twice, or two", () => {
    const text = `${HEAD}Mia;Berg;1.2.1990;1.1.2020;Turnen;60,00\nMia;Berg;1.2.1990;1.1.2020;Tennis;60,00\n`;
    expect(asked(look(text))).toEqual(expect.arrayContaining(["sumTwice", "sumsOut"]));
    const once = look(text, { answers: { sumTwice: "once" } });
    expect([openOf(once), outOf(once)]).toEqual([60_00, [["Mia Berg", 60_00, "twice"]]]);
    const both = look(text, { answers: { sumTwice: "both" } });
    expect([openOf(both), outOf(both), asked(both).filter((q) => q.startsWith("sum"))]).toEqual([120_00, [], []]);
  });
  it("of whoever is here already, has left, or stands on a row nobody can read are named with their sums, and somebody has to see them", () => {
    const there: Partial<There> = { people: [{ id: "7", first: "Mia", last: "Berg", born: "1990-02-01", birthYear: 1990, number: 3, mandate: false, home: null }], highest: 3 };
    const text = "Vorname;Nachname;Geburtsdatum;Eintritt;Austritt;Offener Betrag\nMia;Berg;1.2.1990;1.1.2020;;60,00\nTom;Alt;1.2.1980;1.1.2010;31.12.2026;120,00\n;;;;;12,50\nEva;Neu;1.2.1981;1.1.2010;;viel\nKai;Lang;1.2.1991;1.1.2020;;24,00\n";
    const c = look(text, { there });
    expect(openOf(c)).toBe(24_00);
    expect(outOf(c)).toEqual([["Mia Berg", 60_00, "here"], ["Tom Alt", 120_00, "left"], ["", 12_50, "row"], ["Eva Neu", "viel", "unread"]]);
    expect(asked(c)).toContain("sumsOut");
    const seen = seenAs(c.sumsOut);
    expect(asked(look(text, { there, answers: { sumsOut: seen } }))).not.toContain("sumsOut");
    // Another sum among them is not one that was seen.
    expect(asked(look(text.replace("120,00", "130,00"), { there, answers: { sumsOut: seen } }))).toContain("sumsOut");
  });
  it("that the club owes stand on the list too, with what becomes of them", () => {
    const text = `${HEAD}Mia;Berg;1.2.1990;1.1.2020;Turnen;-20,00\nMia;Berg;1.2.1990;1.1.2020;Tennis;30,00\n`;
    const c = look(text, { answers: { minus: "credit" } });
    expect([openOf(c), outOf(c), c.plan.people[0]!.note]).toEqual([30_00, [["Mia Berg", -20_00, "note"]], "credit 2000"]);
    expect(outOf(look(text, { answers: { minus: "credit" }, ways: { credit: "none" } }))).toEqual([["Mia Berg", -20_00, "credit"]]);
  });
  it("make one bill for whoever pays for the family, with a line for each member", () => {
    const c = look("Vorname;Nachname;Geburtsdatum;Eintritt;Familie;Zahler;Offener Betrag\nMia;Berg;1.2.1990;1.1.2020;F1;ja;60,00\nTim;Berg;1.2.2018;1.1.2020;F1;;24,00\n");
    expect([c.plan.open.length, openOf(c)]).toEqual([1, 84_00]);
  });
  it("are read in every form a list writes them", () => {
    expect(["1.200", "1.200,50", "1,200.50", "12,5", "12.5", "60", "60,00 €", "EUR 60", "-24,00", "24,00-", "1'200.00", "60,--", "abc", "12,345"].map(readSum)).toEqual([1200_00, 1200_50, 1200_50, 12_50, 12_50, 60_00, 60_00, 60_00, -24_00, -24_00, 1200_00, 60_00, null, 12345_00]);
  });
  it("ask what \"12.375\" is, unless the list says it itself", () => {
    const one = `${HEAD}Mia;Berg;1.2.1990;1.1.2020;Turnen;12.375\n`;
    expect(asked(look(one))).toEqual(["thousands"]);
    expect([true, false].map((thousands) => openOf(look(one, { answers: { thousands } })))).toEqual([12375_00, 12_38]);
    const with_ = (other: string) => look(`${one}Tim;Falk;1.2.1991;1.1.2020;Turnen;${other}\n`);
    expect([with_("60,00"), with_("60.00"), with_("60")].map((c) => [asked(c), openOf(c)])).toEqual([[[], 12435_00], [[], 72_38], [["thousands"], 12435_00]]);
  });
  it("and days in strange forms are read as they are, or not at all", () => {
    const r = (x: string) => { const d = readDay(x, { monthFirst: false }, 2027); return "day" in d ? d.day : "month" in d ? d.month : "year" in d ? String(d.year) : d.fault; };
    expect(["29.2.2023", "29.2.2024", "31.4.2020", "1.1.27", "1.1.28", "42164", "2015-6-9", "9. Juni 2015", "Juni 2015", "2015", "32.1.2020", "00.00.0000"].map(r)).toEqual(["day", "2024-02-29", "day", "2027-01-01", "1928-01-01", "2015-06-09", "2015-06-09", "2015-06-09", "2015-06", "2015", "day", "day"]);
  });
});
