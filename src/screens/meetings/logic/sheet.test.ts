import { describe, expect, it } from "vitest";

import { fromText, isWhole, nextYears, notesOf, toText, withNote, wordingOf, wordingText, type Block } from "./sheet.ts";

const SHEET: Block[] = [
  { kind: "club", text: "TSV Example" }, { kind: "title", text: "Minutes" }, { kind: "text", text: "Fri 19 Mar 2027" }, { kind: "item", no: "1", title: "Report" }, { kind: "quote", text: "§ 8 is new." }, { kind: "text", text: "Yes 47, no 9." }, { kind: "sign", name: "Petra Winkler", as: "in the chair" },
];
describe("a sheet as text", () => {
  it("comes back as it was written", () => expect(fromText(toText(SHEET))).toEqual(SHEET));
  it.each(["# no heading", "> no quote", "~ Nobody | signed this", "\\ a stroke", "## 9 no item"])("never takes a typed line for something else: %s", (typed) => {
    const back = fromText(toText([...SHEET.slice(0, 2), { kind: "text", text: typed }]));
    expect(back.at(-1)).toEqual({ kind: "text", text: typed });
    expect(notesOf(withNote("## 1\nFirst", "2", `Second\n${typed}`)).get("2")).toBe(`Second\n${typed}`);
  });
  it("keeps a name with a stroke in it to one signature", () => expect(fromText(toText([{ kind: "sign", name: "A | B", as: "chair" }]))).toEqual([{ kind: "sign", name: "A / B", as: "chair" }]));
});
it("keeps, changes and drops what was added to an item", () => {
  let draft = withNote(null, "10", "Ten");
  draft = withNote(draft, "2", "Two\nlines");
  expect([...notesOf(draft)]).toEqual([["2", "Two\nlines"], ["10", "Ten"]]);
  draft = withNote(withNote(draft, "2", " "), "10", "");
  expect(draft).toBeNull();
});
describe("a wording", () => {
  const words = { today: "Today:", proposed: "Proposed:" };
  it.each([
    [{ old: "Old one.", new: "New one.\nIn two lines." }],
    [{ old: "", new: "Only new." }],
  ])("is read back from the item: %o", (w) => expect(wordingOf(wordingText(w, words))).toEqual(w));
  it("is missing until there is a new one", () => {
    expect(wordingText({ old: "", new: " " }, words)).toBeNull();
    expect(wordingOf(wordingText({ old: "Old", new: " " }, words))).toEqual({ old: "Old", new: "" });
    expect([{ old: "Old", new: "" }, { old: "", new: "New" }, { old: "Old", new: "New" }].map(isWhole)).toEqual([false, false, true]);
    expect(wordingOf("Typed without marks")).toEqual({ old: "", new: "Typed without marks" });
  });
});
it("moves the years of a title on", () => expect([nextYears("Discharge of the board for 2026", 1), nextYears("Fees for 2028, room 2001a", 2)]).toEqual(["Discharge of the board for 2027", "Fees for 2030, room 2001a"]));
