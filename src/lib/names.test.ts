import { describe, expect, it } from "vitest";

import { askFor, begins, enough, familyFirst, finds, initialsOf, inTwo, lastFirst, lastWord, named, wholeName } from "./names.ts";

const sources = import.meta.glob<string>("../{staff,screens}/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });

describe("names", () => {
  it("are saved with their order, wherever somebody new is written down", () => {
    const saves = Object.entries(sources).filter(([file]) => !file.includes(".test.")).flatMap(([file, text]) => [...text.matchAll(/save\("people", (\w+)/g)].map((m) => `${file} ${m[1]!}`));
    expect(saves.length).toBeGreaterThan(5);
    expect(saves.filter((one) => !one.endsWith(" named"))).toEqual([]);
  });
  it("are found by any part of them, whatever the accents and the case", () => {
    expect([finds("jor mull", "Jörg Müller"), finds("MÜLLER, jörg", "Jörg Müller"), finds("jorg x", "Jörg Müller"), finds("", "Jörg Müller")]).toEqual([true, true, false, true]);
    expect([enough("m"), enough("mu"), enough("王")]).toEqual([false, true, true]);
  });
  it("without a space are found in both orders", () => {
    for (const typed of ["王", "小明", "王小明", "小明王", "小明 王", "王，小明"]) expect(finds(typed, "小明 王"), typed).toBe(true);
    expect([finds("李", "小明 王"), finds("王小", "王小明"), askFor("王小明 x")]).toEqual([false, true, ["王", "小", "明", "x"]]);
  });
  it("at the door are looked for by how they begin", () => {
    expect([begins("bra", "Mila Brandt"), begins("bra", "Aylin Ibrahim"), begins("mia lena", "Mia-Lena Kern"), begins("王小", "小明 王"), begins("王", "王小明")]).toEqual([true, false, true, true, true]);
  });
  it("have two letters, and an order on a list", () => {
    expect(["Mila Brandt", "Anna", "小明 王", "欧阳小明", ""].map(initialsOf)).toEqual(["MB", "A", "小王", "小明", ""]);
    expect([lastWord("Mila van Berg"), lastWord("王小明"), lastFirst("Brandt", "Mila", ", "), lastFirst("王", "小明", "，"), lastFirst("Brandt", null, ", ")]).toEqual(["Berg", "王小明", "Brandt, Mila", "王小明", "Brandt"]);
  });
  it("in Chinese characters begin with the family's, with nothing between", () => {
    expect([["Mila", "Brandt"], ["小明", "王"], [null, "王小明"], ["さくら", "田中"], ["민수", "김"], [null, "Brandt"], ["Ming", "王"], ["マイク", "スミス"], [" 小明 ", " 王 "]].map(([a, b]) => wholeName(a, b)))
      .toEqual(["Mila Brandt", "王小明", "王小明", "田中さくら", "김민수", "Brandt", "Ming 王", "マイク スミス", "王小明"]);
    expect([familyFirst("小明", "王"), familyFirst("Mila", "Brandt"), familyFirst(null, null)]).toEqual([true, false, false]);
    expect([named({ first_name: "小明", last_name: "王" }).last_first, named({ last_name: "Brandt" }).last_first]).toEqual([true, false]);
    expect(["王 小明", "王小明", " Mila  van Berg ", "Sportshop"].map(inTwo)).toEqual([{ first: null, last: "王小明" }, { first: null, last: "王小明" }, { first: "Mila van", last: "Berg" }, { first: null, last: "Sportshop" }]);
  });
});
