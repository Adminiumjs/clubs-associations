import { describe, expect, it } from "vitest";

import { askFor, begins, enough, finds, initialsOf, lastFirst, lastWord } from "./names.ts";

describe("names", () => {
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
});
