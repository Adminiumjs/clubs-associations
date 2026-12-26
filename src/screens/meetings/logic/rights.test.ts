import { describe, expect, it } from "vitest";

import type { Row } from "../../../data/rows.ts";
import { clubOf, isMemberOn, listFor, questionsOpen, rightOf, toldOf, voteRules, type VoteRules } from "./rights.ts";

const DAY = "2027-03-19";
const person = (id: string, more: Row = {}): Row => ({ id, email: `${id}@example.com`, no_mail_since: null, bounced_at: null, born_on: "1980-05-01", birth_year: 1980, ...more });
const member = (id: string, more: Row = {}): Row => ({ id: `m-${id}`, person_id: id, kind_id: "full", state: "active", leaves_on: null, payer_id: null, ...more });
const child = (id: string, born: string, more: Row = {}) => person(id, { email: null, born_on: born, birth_year: Number(born.slice(0, 4)), ...more });
const club = (more: Partial<Parameters<typeof clubOf>[0]> = {}) =>
  clubOf({
    members: [],
    people: [person("ann"), person("ben"), person("gran"), child("kim", "2014-02-01"), child("tom", "2010-06-01"), child("sam", "2011-03-19"), child("eve", "2011-03-20"), person("old", { email: null }), person("away", { no_mail_since: "2026-01-01" }), person("back", { bounced_at: "2026-01-01" }), person("what", { born_on: null, birth_year: null }), person("year", { born_on: null, birth_year: 2011 }), child("teen", "2010-06-01", { email: "teen@example.com" })],
    kinds: [{ id: "full", votes: true }, { id: "friend", votes: 0 }],
    links: [{ guardian_id: "ann", person_id: "kim", state: "active" }, { guardian_id: "ben", person_id: "tom", state: "waiting" }],
    households: [{ id: "h1", payer_id: "ben" }],
    householdPeople: [{ household_id: "h1", person_id: "tom" }, { household_id: "h1", person_id: "teen" }, { household_id: "h1", person_id: "ben" }],
    bills: [],
    dues: [],
    ...more,
  });
const RULES: VoteRules = { fromAge: 16, parents: false, lostAfter: null, proxies: 0, quorum: null, abstentions: false, way: "mail" };

describe("who may vote on the day", () => {
  it.each([
    ["an adult", "ann", {}, {}, { vote: true, why: null, through: [], unknown: false }],
    ["a supporter has no vote", "ann", { kind_id: "friend" }, {}, { vote: false, why: "kind", through: [], unknown: false }],
    ["a kind nobody knows any more", "ann", { kind_id: "gone" }, {}, { vote: false, why: "kind", through: [], unknown: false }],
    ["sixteen on the very day", "sam", {}, {}, { vote: true, why: null, through: [], unknown: false }],
    ["sixteen the day after", "eve", {}, {}, { vote: false, why: "age", through: [], unknown: false }],
    ["a child, and parents do not vote", "kim", {}, {}, { vote: false, why: "age", through: [], unknown: false }],
    ["a child, and a checked parent votes", "kim", {}, { parents: true }, { vote: true, why: null, through: ["ann"], unknown: false }],
    ["a child whose parent nobody has checked", "eve", {}, { parents: true }, { vote: true, why: null, through: [], unknown: false }],
    ["of age by then: nobody else votes for them", "sam", {}, { parents: true }, { vote: true, why: null, through: [], unknown: false }],
    ["a child of a kind without a vote", "kim", { kind_id: "friend" }, { parents: true }, { vote: false, why: "kind", through: [], unknown: false }],
    ["nobody knows how old", "what", {}, {}, { vote: true, why: null, through: [], unknown: true }],
    ["only the year is known, and it is that year", "year", {}, {}, { vote: true, why: null, through: [], unknown: true }],
  ] as [string, string, Row, Partial<VoteRules>, object][])("%s", (_, who, more, rules, right) => {
    expect(rightOf(club(), member(who, more), { ...RULES, ...rules }, DAY)).toEqual(right);
  });

  let made = 0;
  const FOR: Record<string, string[]> = { ann: ["ann"], ben: ["ben", "tom"], gran: ["tom"] };
  const bill = (payer: string, due: string, more: Row = {}): Row => ({ id: `b${String((made += 1))}`, payer_id: payer, due_on: due, state: "announced", is_paid: 0, ...more });
  it.each([
    ["nobody loses a vote where the statutes do not say so", null, [bill("ann", "2026-01-01")], "ann", true],
    ["ninety-one days late", 90, [bill("ann", "2026-12-18")], "ann", false],
    ["ninety days late", 90, [bill("ann", "2026-12-19")], "ann", true],
    ["paid since", 90, [bill("ann", "2026-01-01", { is_paid: 1 })], "ann", true],
    ["a bill nobody was told of", 90, [bill("ann", "2026-01-01", { state: "draft" })], "ann", true],
    ["cancelled", 90, [bill("ann", "2026-01-01", { state: "cancelled" })], "ann", true],
    ["the oldest one counts", 90, [bill("ann", "2027-03-01"), bill("ann", "2026-01-01")], "ann", false],
    ["the household's bill with a line for the child", 0, [bill("ben", "2026-01-01")], "tom", false],
    ["somebody else's bill", 90, [bill("ben", "2026-01-01")], "ann", true],
  ] as [string, number | null, Row[], string, boolean][])("owing: %s", (_, lostAfter, bills, who, vote) => {
    // A bill has a line for each member it is for.
    const lines = bills.flatMap((b) => FOR[String(b["payer_id"])]!.map((m) => ({ bill_id: b["id"], member_id: `m-${m}` })));
    expect(rightOf(club({ bills, dues: lines }), member(who), { ...RULES, lostAfter }, DAY)).toMatchObject({ vote, why: vote ? null : "owes" });
  });
  it("asks the payer named on the member before the household's", () => {
    const one = bill("gran", "2026-01-01");
    expect(rightOf(club({ bills: [one], dues: [{ bill_id: one["id"], member_id: "m-tom" }] }), member("tom", { payer_id: "gran" }), { ...RULES, lostAfter: 0 }, DAY).why).toBe("owes");
  });
  describe("a debt that is not one's own", () => {
    const one = { id: "b", payer_id: "ben", due_on: "2026-01-01", state: "announced", is_paid: 0 };
    const vote = (more: Partial<Parameters<typeof clubOf>[0]>, row = member("tom"), day = DAY) => rightOf(club({ bills: [one], dues: [{ bill_id: "b", member_id: "m-tom" }], ...more }), row, { ...RULES, lostAfter: 0 }, day).vote;
    const lives = (to: string | null) => [{ household_id: "h1", person_id: "tom", to_on: to }];
    it("counts while they live there, and no longer once they have moved out", () => {
      expect([vote({}), vote({ householdPeople: lives("2027-03-19") }), vote({ householdPeople: lives("2027-03-18") })]).toEqual([false, false, true]);
    });
    it("is judged for the day of the meeting", () => expect(vote({ householdPeople: lives("2027-04-30") }, member("tom"), "2027-05-01")).toBe(true));
    it("is not theirs when the bill is for others of the household", () => expect(vote({ dues: [{ bill_id: "b", member_id: "m-ben" }] })).toBe(true));
    it("stays with a former payer when somebody else pays now", () => expect(vote({}, member("tom", { payer_id: "gran" }))).toBe(true));
  });
});

describe("how everybody is told", () => {
  it("tells a child who moved through whoever pays now, and nobody who has died", () => {
    const moved = [{ household_id: "h1", person_id: "tom", to_on: "2027-01-31" }];
    expect(toldOf(club({ householdPeople: moved }), member("tom"), "mail", DAY)).toEqual({ person: "tom", how: "post" });
    const people = [person("ben", { no_mail_since: "2027-01-02", no_mail_reason: "died" }), child("tom", "2010-06-01")];
    expect(toldOf(club({ people }), member("tom"), "mail", DAY)).toEqual({ person: "tom", how: "post" });
  });
  it.each([
    ["by mail", "ann", "mail", { person: "ann", how: "mail" }],
    ["no address: a letter", "old", "mail", { person: "old", how: "post" }],
    ["wants no mails: a letter", "away", "mail", { person: "away", how: "post" }],
    ["mails come back: a letter", "back", "mail", { person: "back", how: "post" }],
    ["a child through its checked parent", "kim", "mail", { person: "ann", how: "mail" }],
    ["a child through whoever pays for the household", "tom", "mail", { person: "ben", how: "mail" }],
    ["a child with an address of its own, still through its parent", "teen", "mail", { person: "ben", how: "mail" }],
    ["a child nobody is known for: a letter", "sam", "mail", { person: "sam", how: "post" }],
    ["the statutes want letters", "ann", "post", { person: "ann", how: "post" }],
    ["a letter to a child's parent", "kim", "post", { person: "ann", how: "post" }],
    ["both", "ann", "both", { person: "ann", how: "both" }],
    ["both, and no address", "old", "both", { person: "old", how: "post" }],
  ] as const)("%s", (_, who, way, told) => expect(toldOf(club(), member(who), way, DAY)).toEqual(told));

  it("leaves nobody out: no address, no vote, a child, honorary, on notice", () => {
    const members = [member("ann"), member("old"), member("kim"), member("ben", { kind_id: "friend" }), member("back", { state: "leaving", leaves_on: "2027-03-19" })];
    const gone = [member("gran", { state: "left", leaves_on: "2026-12-31" }), member("away", { state: "leaving", leaves_on: "2027-03-18" }), member("tom", { state: "struck", leaves_on: "2027-03-01" }), member("sam", { state: "died" })];
    expect(listFor(club({ members: [...members, ...gone] }), RULES, DAY).map((l) => l.member["person_id"])).toEqual(["ann", "old", "kim", "ben", "back"]);
    expect(gone.map((m) => isMemberOn(m, DAY))).toEqual([false, false, false, false]);
  });
});

it("knows what the club has not said yet", () => {
  expect(questionsOpen(voteRules({ vote_from_age: null, guardian_votes: null }))).toBe(2);
  expect(questionsOpen(voteRules({ vote_from_age: 16, guardian_votes: 0 }))).toBe(0);
  expect(voteRules({ vote_from_age: 16, guardian_votes: 0, invite_way: "both" })).toEqual({ fromAge: 16, parents: false, lostAfter: null, proxies: 0, quorum: null, abstentions: false, way: "both" });
});
