/** Sums as they are typed, shown, written in words and put into a file: to the cent, and in a currency without cents. */
import { describe, expect, it } from "vitest";

import { placesOf, plainSum, sumText, sumTyped } from "../../../i18n/sums.ts";
import { balanceCell, csv, inCell, outCell, partedBy } from "./csv.ts";
import { eurosInWords, numberInGerman } from "./inWords.ts";

describe("a sum somebody types", () => {
  it.each([
    ["285,00", "EUR", 28500], ["285.00", "EUR", 28500], ["285", "EUR", 28500], ["1.234,50", "EUR", 123450], ["1,234.50", "EUR", 123450], ["1 234,5", "EUR", 123450], ["1'234.50", "CHF", 123450], ["€ 12,30", "EUR", 1230], ["12,30 €", "EUR", 1230],
    ["1.234", "EUR", 123400], ["0,01", "EUR", 1], ["999.999.999,99", "EUR", 99999999999],
    ["1234", "JPY", 123400], ["1,234", "JPY", 123400], ["¥1,234", "JPY", 123400], ["1.234.567", "JPY", 123456700],
  ])("%s in %s", (typed, currency, cents) => expect(sumTyped(typed, "de-DE", currency)).toBe(cents));
  it.each([["", "EUR"], ["-5", "EUR"], ["abc", "EUR"], ["1,2,3", "EUR"], ["12,345,6", "EUR"], ["1.23.456", "EUR"], ["=1+1", "EUR"], ["12.5", "JPY"], ["12,50", "JPY"]])("%s in %s is none", (typed, currency) => expect(sumTyped(typed, "de-DE", currency)).toBeNull());
  it.each([["en-US", "EUR", 3032595, "€30,325.95"], ["de-DE", "EUR", 3032595, "30.325,95\u00a0€"], ["en-US", "EUR", -700, "−€7.00"], ["en-US", "JPY", 123400, "JP¥1,234"], ["en-US", "EUR", 0, "€0.00"], ["en-US", "JPY", 12350, "JP¥123.50"]])("reads in %s as %s %i", (locale, currency, cents, text) => expect(sumText(locale, currency, cents)).toBe(text));
  it("comes back as it went out, in every language and currency", () => {
    for (const locale of ["en-US", "de-DE", "fr-FR", "cs-CZ", "da-DK", "ar-EG", "zh-CN", "es-ES"]) for (const [currency, sums] of [["EUR", [1, 99, 100, 123450, 99999999]], ["JPY", [100, 123400, 99999900]]] as const) for (const cents of sums) expect([locale, currency, sumTyped(plainSum(locale, currency, cents), locale, currency)]).toEqual([locale, currency, cents]);
  });
  it("knows a currency it has never heard of has two places", () => expect([placesOf("EUR"), placesOf("JPY"), placesOf("??")]).toEqual([2, 0, 2]));
});
describe("a sum in German words", () => {
  it.each([
    [1, "ein Cent"], [100, "ein Euro"], [101, "ein Euro und ein Cent"], [5000, "fünfzig Euro"], [1250, "zwölf Euro und fünfzig Cent"], [1600, "sechzehn Euro"], [1700, "siebzehn Euro"], [2100, "einundzwanzig Euro"], [6600, "sechsundsechzig Euro"], [7700, "siebenundsiebzig Euro"], [10000, "einhundert Euro"],
    [10100, "einhundertein Euro"], [20000, "zweihundert Euro"], [123400, "eintausendzweihundertvierunddreißig Euro"], [100000000, "eine Million Euro"], [210100000, "zwei Millionen einhunderttausend Euro".replace("einhunderttausend", "einhunderteintausend")],
  ])("%i", (cents, words) => expect(eurosInWords(cents)).toBe(words));
  it("has a word of its own for every number below ten thousand", () => expect(new Set(Array.from({ length: 10_000 }, (_, n) => numberInGerman(n))).size).toBe(10_000));
  it("has none for nothing or less", () => expect([0, -1, 1.5].map((n) => { try { return eurosInWords(n); } catch { return null; } })).toEqual([null, null, null]));
});
describe("the file for a spreadsheet", () => {
  it("parts its cells as the reader's spreadsheet does", () => expect(["en-US", "de-DE", "fr-FR", "zh-CN"].map(partedBy)).toEqual([",", ";", ";", ","]));
  it("lets no cell run as a formula, whatever somebody typed at their bank", () => {
    const bad = ["=1+1", "+49 40", "-5", "@SUM(A1)", "=HYPERLINK(\"http://x\")", "\t=1", "\r=1", " =1"];
    const cells = csv([bad], "en-US").replace("\uFEFF", "").trimEnd();
    expect(cells.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"/, "")).filter((c) => /^[=+\-@\t\r]/.test(c))).toEqual([]);
  });
  it("keeps quotes, commas and lines of a text in one cell", () => expect(csv([['Nets, "new"', "a\nb", null]], "en-US")).toBe('\uFEFF"Nets, ""new""","a\nb",""\r\n'));
  it("writes sums without a sign in front", () => {
    expect([inCell("de-DE", "EUR", 1250), outCell("de-DE", "EUR", 1250), inCell("de-DE", "EUR", -1250), outCell("de-DE", "EUR", -1250)]).toEqual(["12,50", "", "", "12,50"]);
    expect([balanceCell("en-US", "EUR", -700), balanceCell("en-US", "EUR", 700), balanceCell("en-US", "JPY", 123400)]).toEqual(["(7.00)", "7.00", "1234"]);
  });
});
