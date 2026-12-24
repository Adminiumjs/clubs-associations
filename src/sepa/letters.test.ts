import { describe, expect, it } from "vitest";

import { isReference, isWritten, sameReference, write } from "./letters.ts";

const text = (typed: string): string => write(typed, 70).text;

describe("letters", () => {
  it("leaves German names as they are", () => {
    for (const name of ["Jörg Müller-Lüdenscheidt", "Ärzte & Söhne GmbH", "Weiß, Ilse", "O'Neill (Kasse)"])
      expect(write(name, 70)).toEqual({ text: name, changed: false, lost: [], cut: false });
    // The same "ü", typed as "u" and two dots.
    expect(write("Mu\u0308ller", 70)).toMatchObject({ text: "Müller", changed: false });
  });
  it("writes other names in the nearest way", () => {
    const names: [string, string][] = [
      ["Łukasz Wójcik", "Lukasz Wojcik"], ["Søren Kjær", "Soren Kjaer"], ["Đorđe Šćepanović", "Dorde Scepanovic"], ["İbrahim Yılmaz", "Ibrahim Yilmaz"],
      ["Þóra Æðey", "Thora Aedey"], ["Γιώργος Παπαδόπουλος", "Giorgos Papadopoylos"], ["Юлия Щукина", "Yuliya Shtukina"], ["Їжак Ґалаґан", "Yizhak Galagan"],
      ["GROẞE", "GROSSE"], ["“Tom” – Vater; Kasse_1", "'Tom' - Vater, Kasse-1"], ["a@b.example", "a(at)b.example"], ["ﬁn № 5", "fin Nr. 5"],
    ];
    for (const [typed, written] of names) expect(text(typed), typed).toBe(written);
  });
  it("says which letters can't be written", () => {
    expect(write("王 Wang 🎾", 70)).toEqual({ text: "Wang", changed: true, lost: ["王", "🎾"], cut: false });
  });
  it("cuts at the limit and says so", () => {
    expect(write("x".repeat(71), 70)).toMatchObject({ text: "x".repeat(70), cut: true, changed: true });
    expect(write(`${"x".repeat(69)} yz`, 70).text).toBe("x".repeat(69));
  });
  it("never writes a letter the bank refuses, for any sign there is", () => {
    for (let code = 0; code < 0x30000; code += 1) {
      if (code >= 0xd800 && code <= 0xdfff) continue;
      const one = write(`a${String.fromCodePoint(code)}b`, 70);
      if (!isWritten(one.text, 70) || /undefined/.test(one.text)) throw new Error(`U+${code.toString(16)} became ${one.text}`);
      if (one.text === "ab" && one.lost.length === 0 && !/[\p{Mark}\p{Cf}]/u.test(String.fromCodePoint(code))) {
        const small = String.fromCodePoint(code).normalize("NFKD");
        if (!/^[\p{Mark}\p{Cf}]*$/u.test(small)) throw new Error(`U+${code.toString(16)} went away without a word`);
      }
    }
  });
  it("knows a reference", () => {
    for (const good of ["C7f3a-12", "M-1023", "B1042-1", "a b", "x".repeat(35)]) expect(isReference(good), good).toBe(true);
    for (const bad of ["", "/M1", "M1/", "M//1", "x".repeat(36), "Müller", " M1", "M_1", "M1\n"]) expect(isReference(bad), bad).toBe(false);
    expect(sameReference("m-1023", "M-1023")).toBe(true);
    expect(sameReference("M 1023", "M1023")).toBe(false);
  });
});
