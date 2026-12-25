/** What the minutes say for a result: a correction stands in them, a lost quorum too, and nobody is named with their vote. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../../data/rows.ts";
import type { Evening } from "../../../staff/ports/meetings.ts";
import { inForce, traceOf } from "../../../staff/ports/meetings.ts";
import { withNote } from "./sheet.ts";
import { cameIn, resultLine, write, writeNext, type Writing } from "./write.ts";

/** The key and what is filled in: the words themselves are the translation's. */
const w = {
  t: ((key: string, v: Record<string, unknown> = {}) => [key.replace(/^gm\./, ""), ...Object.values(v)].join(" ").trim()) as unknown as Writing["t"],
  f: { dayOf: (at: string) => at.slice(0, 10), day: (d: string) => d.slice(0, 10), dayYear: (d: string) => d.slice(0, 10), date: (d: string) => d.slice(0, 10), time: (at: string) => at.slice(11, 16), count: (n: number, u: string) => `${String(n)} ${u}` } as unknown as Writing["f"],
  list: (rows: readonly string[]) => rows.join("+"),
  gap: " ",
};
const people = new Map<string, Row>([["7", { id: 7, name: "Nils Roth" }], ["1", { id: 1, name: "Petra Winkler" }], ["2", { id: 2, name: "Lena Hoffmann" }]]);
const count = (y: number, n: number, a: number, more: Row = {}): Row => ({ id: 1, yes: y, no: n, abstained: a, needs: "simple", abstentions: false, by_ballot: false, elected_id: null, accepted: null, corrects_id: null, round: 1, agenda_item_id: 5, ...more });

describe("a result in words", () => {
  it.each<[string, Row, Row, Row[], string]>([
    ["more yes than no", { kind: "decision" }, count(50, 0, 9), [], "p.numbers 50 0 9 p.passed"],
    ["as many yes as no", { kind: "decision" }, count(20, 20, 9), [], "p.numbers 20 20 9 p.notPassed"],
    ["three quarters, abstentions left out", { kind: "statutes" }, count(45, 9, 5, { needs: "three_quarters" }), [], "p.numbers 45 9 5 p.share.three_quarters 54 41 p.statutes"],
    ["three quarters, abstentions counted", { kind: "statutes" }, count(44, 10, 5, { needs: "three_quarters", abstentions: true }), [], "p.numbers 44 10 5 p.share.three_quarters 59 45 p.statutesNot"],
    ["two thirds", { kind: "decision" }, count(20, 10, 0, { needs: "two_thirds" }), [], "p.numbers 20 10 0 p.share.two_thirds 30 20 p.passed"],
    ["elected and says yes", { kind: "election" }, count(55, 0, 3, { elected_id: 7, accepted: true }), [], "p.numbers 55 0 3 p.electedYes Nils Roth"],
    ["elected and says no", { kind: "election" }, count(55, 0, 3, { elected_id: 7, accepted: false }), [], "p.numbers 55 0 3 p.electedNo Nils Roth"],
    ["elected, not asked yet", { kind: "election" }, count(55, 0, 3, { elected_id: 7 }), [], "p.numbers 55 0 3 p.elected Nils Roth"],
    ["not elected", { kind: "election" }, count(5, 6, 1, { elected_id: 7 }), [], "p.numbers 5 6 1 p.notElected Nils Roth"],
    ["secret", { kind: "decision" }, count(5, 4, 0, { by_ballot: true }), [], "p.numbers 5 4 0 p.passed p.secret"],
    ["corrected twice", { kind: "decision" }, count(5, 6, 1, { correct_why: "One row twice." }), [count(9, 2, 1), count(8, 3, 1)], "p.numbers 5 6 1 p.notPassed p.before 9 2 1 p.before 8 3 1 p.why One row twice."],
  ])("%s", (_, item, row, before, want) => expect(resultLine(w, item, row, people, before)).toBe(want));
});

const seat = (more: Row): Row => ({ has_vote: true, votes_here: false, here: "no", left_at: null, invited_how: "mail", invited_on: "2027-03-01", proxy_no: null, ...more });
const list = [seat({ votes_here: true, here: "hall" }), seat({ votes_here: true, here: "online" }), seat({ left_at: "2027-03-19T19:40:00Z" }), seat({ votes_here: true, proxy_no: 1 }), seat({}), seat({ has_vote: false, here: "hall", invited_how: "post", invited_on: "2027-03-02" })];
const evening = (more: Partial<Evening> = {}, vote: Row = {}): Evening => ({
  rules: { club: { club_name: "TSV" }, vote: { quorum: null, ...vote } } as unknown as Evening["rules"],
  meeting: { id: 3, title: "General meeting", starts_at: "2027-03-19T19:00:00", began_at: "2027-03-19T19:04:00", ended_at: "2027-03-19T21:10:00", way: "both", place: "Club house" },
  items: [{ id: 5, position: 1, title: "Discharge", kind: "decision" }, { id: 6, position: 2, title: "Reports", kind: "report" }, { id: 8, position: 3, title: "Benches", kind: "decision", late: true }],
  list, results: [], people, parents: new Map(), ...more,
});
const signers = { leader: "1", writer: "2" };
const said = (e: Evening, draft: string | null = null) => write(w, e, draft, signers, inForce, traceOf);

it("names the votes of each, where several stood: a vote for another is no no", () => {
  expect(resultLine(w, { kind: "election" }, count(25, 30, 4, { elected_id: 7 }), people, [count(26, 29, 4)], true)).toBe("p.numbersFor Nils Roth 25 55 4 p.notElected Nils Roth p.beforeFor 26");
});

describe("the sheet", () => {
  it("counts who was in the room at any time, by the vote and not by the head", () => {
    expect(cameIn(list)).toHaveLength(4);
    const text = said(evening()).head.map((b) => ("text" in b ? b.text : "")).join(" | ");
    expect(text).toContain("p.invitedTo 2027-03-01 2027-03-02 by.mail+by.post 17 day 2");
    expect(text).toContain("p.came 5 4 p.far 1 p.proxies 1");
    expect(text).not.toMatch(/quorum/i);
  });
  it("says whether enough were there, where the statutes ask for it", () => {
    const text = (percent: number) => said(evening({}, { quorum: percent })).head.map((b) => ("text" in b ? b.text : "")).join(" ");
    expect([text(80).includes("p.quorum"), text(100).includes("p.noQuorum")]).toEqual([true, true]);
  });
  it("misses a question without a result until somebody says why there is none", () => {
    expect(said(evening()).parts.map((p) => p.missing)).toEqual([true, false, true]);
    expect(said(evening(), withNote(null, "3", "Taken back.")).parts.map((p) => p.missing)).toEqual([true, false, false]);
    expect(said(evening({ results: [count(5, 4, 0)] })).parts[0]!.missing).toBe(false);
  });
  it("writes the count in force, with the wrong one named in it", () => {
    const wrong = count(9, 2, 1, { id: 1 });
    const right = count(5, 6, 1, { id: 2, corrects_id: 1, correct_why: "Twice." });
    const lines = said(evening({ results: [wrong, right] })).parts[0]!.blocks.map((b) => ("text" in b ? b.text : ""));
    expect(lines.filter((l) => l.startsWith("p.numbers"))).toEqual(["p.numbers 5 6 1 p.notPassed p.before 9 2 1 p.why Twice."]);
  });
  it("marks an item that came up on the evening", () => expect(said(evening()).parts[2]!.blocks).toContainEqual({ kind: "text", text: "p.late" }));
  it("holds no word on a second sheet but the ones that are written there", () => {
    const next = writeNext(w, evening(), withNote(null, "0", "Item 1: it was 6."), 1, signers, "2027-03-22");
    expect([next.parts[0]!.missing, next.parts[0]!.blocks[0]]).toEqual([false, { kind: "text", text: "Item 1: it was 6." }]);
    expect(writeNext(w, evening(), null, 1, signers, "2027-03-22").parts[0]!.missing).toBe(true);
  });
});
