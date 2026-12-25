import { describe, expect, it } from "vitest";

import { after, comes, freeProxy, gives, guardOf, heldBy, isThere, leaves, mayGive, mayHold, meet, never, parentComes, parentLeaves, seatOf, takesBack, votesHere, votesIn, type Seat } from "./door.ts";

const AT = "2027-03-19T17:52:00.000Z";
const LATER = "2027-03-19T19:10:00.000Z";
const seat = (id: string, more: Partial<Seat> = {}): Seat => ({ id, member: `m${id}`, no: "1", person: id, name: id, here: "no", vote: true, votes: false, through: null, proxy: null, young: false, parents: [], why: null, came: null, left: null, ...more });
const of = (seats: readonly Seat[], id: string) => seats.find((s) => s.id === id)!;

describe("votes in somebody's hand", () => {
  it.each([
    ["none allowed", 0, [], null],
    ["the first of two", 2, [], 1],
    ["the second", 2, [1], 2],
    ["the first came themselves", 2, [2], 1],
    ["no more than two", 2, [1, 2], null],
  ] as [string, number, number[], number | null][])("%s", (_, most, taken, free) => {
    expect(freeProxy(taken.map((n) => seat(`x${String(n)}`, { through: "ann", proxy: n })), "ann", most)).toBe(free);
  });
  it("counts a parent's children beside the proxies, never among them", () => {
    const seats = [seat("ann", { votes: true, here: "hall" }), seat("kim", { young: true, through: "ann", votes: true, here: "hall" }), seat("ben", { through: "ann", proxy: 1, votes: true, here: "hall" }), seat("old")];
    expect([freeProxy(seats, "ann", 1), freeProxy(seats, "ann", 2)]).toEqual([null, 2]);
    expect(heldBy(seats, "ann").map((s) => s.id)).toEqual(["kim", "ben"]);
    expect([votesHere(seats), votesIn(seats, "hall"), votesIn(seats, "online")]).toEqual([3, 3, 0]);
    expect(seats.map(isThere)).toEqual([true, false, false, false]);
  });
  it.each([
    ["whoever is here and votes", { votes: true, here: "hall" }, true, false],
    ["somebody who is not here", {}, false, true],
    ["somebody without a vote", { vote: false, here: "hall" }, false, false],
    ["a vote that is in a hand already", { votes: true, here: "hall", through: "ann", proxy: 1 }, false, false],
    ["a child's vote is its parent's, and is not passed on", { young: true }, false, false],
  ] as [string, Partial<Seat>, boolean, boolean][])("%s", (_, more, hold, give) => expect([mayHold(seat("x", more)), mayGive(seat("x", more))]).toEqual([hold, give]));
});

describe("an evening at the door", () => {
  const start = [seat("ann"), seat("ben"), seat("kim", { young: true, parents: ["ann"] }), seat("cat", { vote: false, why: "kind" }), seat("dan")];
  it("comes, holds a vote, leaves with it, is back with it", () => {
    let now = after(start, comes(start, of(start, "ann"), "hall", AT));
    now = after(now, [parentComes(of(now, "kim"), "ann", "hall", AT), gives(of(now, "ben"), of(now, "ann"), 1, AT)]);
    expect(votesHere(now)).toBe(3);
    now = after(now, leaves(now, of(now, "ann"), LATER));
    expect([votesHere(now), of(now, "ann").left, of(now, "ann").came]).toEqual([0, LATER, AT]);
    now = after(now, comes(now, of(now, "ann"), "hall", LATER));
    expect([votesHere(now), of(now, "ann").came, of(now, "ann").left]).toEqual([3, AT, null]);
  });
  it("gives the vote back to whoever comes themselves", () => {
    let now = after(start, comes(start, of(start, "ann"), "online", AT));
    now = after(now, [gives(of(now, "ben"), of(now, "ann"), 1, AT)]);
    expect([votesIn(now, "online"), isThere(of(now, "ben"))]).toEqual([2, false]);
    now = after(now, comes(now, of(now, "ben"), "hall", LATER));
    expect(of(now, "ben")).toMatchObject({ through: null, proxy: null, votes: true, here: "hall" });
    now = after(now, leaves(now, of(now, "ann"), LATER));
    expect(votesHere(now)).toBe(1);
  });
  it("lets somebody without a vote in, without one", () => {
    const now = after(start, comes(start, of(start, "cat"), "hall", AT));
    expect([votesHere(now), isThere(of(now, "cat"))]).toEqual([0, true]);
  });
  it("never lets a child vote itself, in the room or not", () => {
    let now = after(start, comes(start, of(start, "kim"), "hall", AT));
    expect(votesHere(now)).toBe(0);
    now = after(now, [parentComes(of(now, "kim"), "ann", "hall", AT)]);
    expect(votesHere(now)).toBe(1);
    now = after(now, comes(now, of(now, "kim"), "hall", LATER));
    expect([votesHere(now), of(now, "kim").through]).toEqual([1, "ann"]);
    expect(votesHere(after(now, [parentLeaves(of(now, "kim"), LATER)]))).toBe(0);
  });
  it("takes back a press that was a mistake, and a proxy", () => {
    let now = after(start, comes(start, of(start, "ann"), "hall", AT));
    now = after(now, [gives(of(now, "ben"), of(now, "ann"), 1, AT)]);
    expect(votesHere(after(now, [takesBack(of(now, "ben"), LATER)]))).toBe(1);
    now = after(now, never(now, of(now, "ann"), LATER));
    expect(now).toEqual(start);
  });
});

describe("two people at the door", () => {
  const row = (more = {}) => ({ here: "no", votes_here: 0, votes_through_id: null, came_at: null, left_at: null, ...more });
  it.each([
    ["both let the same member in", row({ here: "hall", votes_here: 1, came_at: AT }), { here: "hall", votes_here: true }, LATER, "same"],
    ["MySQL's 0 is a no", row(), { here: "no", votes_here: false, votes_through_id: null }, AT, "same"],
    ["my press was later", row({ here: "hall", votes_here: 1, came_at: AT }), { here: "no", votes_here: false }, LATER, "mine"],
    ["an old press arrives after the other's later one", row({ left_at: LATER }), { here: "hall", votes_here: true }, AT, "theirs"],
    ["nobody wrote a time", row({ here: "online", votes_here: 1 }), { here: "hall", votes_here: true }, AT, "mine"],
  ])("%s", (_, server, patch, at, who) => expect(meet(server, { row: "1", patch, at })).toBe(who));
  it("guards a press with what the row showed", () => expect(guardOf(row({ id: "9" }))).toEqual({ here: "no", votes_here: 0, votes_through_id: null }));
});
it("reads a seat from its row on every database", () => {
  expect(seatOf({ id: "1", member_id: "2", member_no: 1023, person_id: "3", here: "hall", has_vote: 1, votes_here: 0, votes_through_id: null }, { name: "Ann", young: false, parents: [] })).toMatchObject({ no: "1023", vote: true, votes: false, through: null, proxy: null, came: null });
});
