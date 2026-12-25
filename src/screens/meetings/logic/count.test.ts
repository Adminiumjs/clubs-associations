import { describe, expect, it } from "vitest";

import { castOf, electionOf, faultOf, isPassed, neededOf, quorumOf, type Needs } from "./count.ts";

describe("a majority", () => {
  const CASES: [needs: Needs, yes: number, no: number, abstained: number, counted: boolean, needed: number, passed: boolean][] = [
    // Abstentions count for nobody.
    ["simple", 52, 0, 9, false, 27, true],
    ["simple", 1, 0, 60, false, 1, true],
    ["simple", 30, 30, 1, false, 31, false],
    ["simple", 31, 30, 0, false, 31, true],
    ["simple", 0, 0, 61, false, 1, false],
    ["simple", 0, 1, 0, false, 1, false],
    ["two_thirds", 40, 20, 5, false, 40, true],
    ["two_thirds", 39, 20, 0, false, 40, false],
    ["two_thirds", 41, 21, 0, false, 42, false],
    ["three_quarters", 47, 9, 5, false, 42, true],
    ["three_quarters", 42, 14, 5, false, 42, true],
    ["three_quarters", 41, 15, 5, false, 42, false],
    ["three_quarters", 3, 1, 0, false, 3, true],
    ["three_quarters", 4, 2, 0, false, 5, false],
    ["three_quarters", 0, 0, 0, false, 1, false],
    // The statutes say "of those who are there".
    ["simple", 30, 20, 11, true, 31, false],
    ["simple", 31, 20, 10, true, 31, true],
    ["three_quarters", 47, 9, 5, true, 46, true],
    ["three_quarters", 45, 9, 7, true, 46, false],
  ];
  it.each(CASES)("%s: %i yes, %i no, %i abstained (counted: %s) needs %i", (needs, yes, no, abstained, counted, needed, passed) => {
    const count = { yes, no, abstained };
    expect(neededOf(needs, castOf(count, counted))).toBe(needed);
    expect(isPassed(needs, count, counted)).toBe(passed);
  });
  it("agrees with the rule in fractions, for every count up to forty", () => {
    for (let yes = 0; yes <= 40; yes += 1)
      for (let no = 0; no <= 40; no += 1) {
        expect(isPassed("simple", { yes, no, abstained: 7 })).toBe(yes > no);
        expect(isPassed("two_thirds", { yes, no, abstained: 7 })).toBe(yes > 0 && yes >= 2 * no);
        expect(isPassed("three_quarters", { yes, no, abstained: 7 })).toBe(yes > 0 && yes >= 3 * no);
      }
  });
});
it.each([
  [{ yes: 50, no: 9, abstained: 5 }, 61, "over"],
  [{ yes: 47, no: 9, abstained: 5 }, 61, null],
  [{ yes: 47, no: 9, abstained: 2 }, 61, null],
  [{ yes: 47, no: null, abstained: 5 }, 61, "empty"],
  [{ yes: 0, no: 0, abstained: 0 }, 61, "none"],
] as const)("%o with %i votes in the room: %s", (count, here, fault) => expect(faultOf(count, here)).toBe(fault));

describe("several stand for one office", () => {
  it.each([
    ["more than half", [["a", 31], ["b", 20]], 5, 5, { elected: "a", again: [], cast: 56, needed: 29 }],
    ["nobody has half: the two in front again", [["a", 25], ["b", 20], ["c", 11]], 0, 5, { elected: null, again: ["a", "b"], cast: 56, needed: 29 }],
    ["level for the second place: three again", [["a", 25], ["b", 15], ["c", 15]], 1, 5, { elected: null, again: ["a", "b", "c"], cast: 56, needed: 29 }],
    ["exactly half is not enough", [["a", 28], ["b", 28]], 0, 0, { elected: null, again: ["a", "b"], cast: 56, needed: 29 }],
    ["one alone, and more say no", [["a", 20]], 30, 5, { elected: null, again: [], cast: 50, needed: 26 }],
    ["nobody voted", [["a", 0], ["b", 0]], 0, 9, { elected: null, again: ["a", "b"], cast: 0, needed: 1 }],
  ] as const)("%s", (_, list, against, abstained, said) => {
    expect(electionOf(list.map(([id, votes]) => ({ id, votes })), against, abstained)).toEqual(said);
  });
});
it.each([[null, 188, null], [0, 188, null], [25, 188, 47], [10, 188, 19], [50, 7, 4], [100, 7, 7]])("%s of a hundred of %i votes: %s", (percent, votes, needed) => expect(quorumOf(percent, votes)).toBe(needed));
