/** Which gifts can be certified, for whom, in which year, and what stands on the paper. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../../data/rows.ts";
import { addressOf, certifiable, hurdles, isThing, nextNumber, noticeAge, numberOf, thingOf, waitsForReceipt, type Form } from "./receipts.ts";
import { GERMAN, printedOf, readPrinted, sentences } from "./wording.ts";

const CLUB: Row = { country: "DE", tax_office: "Musterstadt", tax_number: "99/999", tax_notice_on: "2025-06-17", tax_notice_kind: "exempt", purposes_text: "Sport", receipts_ok: 1 };
const gift = (more: Row = {}): Row => ({ id: "1", person_id: "p", day: "2027-01-30", amount: "50.00", way: "bank", state: "received", receipted: 0, ...more });
const why = (club: Row, gifts: Row[], form: Form = "de_single", today = "2027-03-01") => hurdles(club, gifts, form, today).map((h) => h.why);

describe("a receipt for the German tax office", () => {
  it.each([
    ["a gift of money", CLUB, [gift()], []], ["cash that was counted", CLUB, [gift({ way: "cash_counted" })], []], ["another country", { ...CLUB, country: "AT" }, [gift()], ["country"]], ["no tax number", { ...CLUB, tax_number: "" }, [gift()], ["notice"]],
    ["a notice that ended", { ...CLUB, tax_notice_until: "2027-02-28" }, [gift()], ["ended"]], ["a notice good until today", { ...CLUB, tax_notice_until: "2027-03-01" }, [gift()], []],
    ["a notice older than five years", { ...CLUB, tax_notice_on: "2022-02-28" }, [gift()], ["old"]], ["just five years old", { ...CLUB, tax_notice_on: "2022-03-01" }, [gift()], []], ["the statutes' finding, after three", { ...CLUB, tax_notice_kind: "statutes", tax_notice_on: "2024-02-29" }, [gift()], ["old"]],
    ["wording nobody checked", { ...CLUB, receipts_ok: 0 }, [gift()], ["wording"]], ["a thing", CLUB, [gift({ way: "thing", purpose: "Net", value_source: "bill" })], ["noMoney"]], ["one that went back", CLUB, [gift({ state: "returned" })], ["returned"]], ["one with a receipt", CLUB, [gift({ receipted: 1 })], ["receipted"]],
    ["nobody named", CLUB, [gift({ person_id: null })], ["nobody"]], ["nothing given", CLUB, [gift({ amount: 0 })], ["nothing"]], ["no gift at all", CLUB, [], ["nothing"]],
  ] as const)("%s", (_, club, gifts, stops) => expect(why(club, [...gifts])).toEqual(stops));
  it("for a year holds that year's gifts of one giver, once it is over", () => {
    const last = [gift({ day: "2026-03-15" }), gift({ day: "2026-04-15" })];
    expect(why(CLUB, last, "de_yearly")).toEqual([]);
    expect(why(CLUB, [gift(), gift()], "de_yearly")).toEqual(["early"]);
    expect(why(CLUB, [last[0]!, gift({ day: "2025-01-01" })], "de_yearly")).toEqual(["years"]);
    expect(why(CLUB, [last[0]!, gift({ day: "2026-01-01", person_id: "q" })], "de_yearly")).toEqual(["givers"]);
    expect(why(CLUB, last, "de_single")).toEqual(["years"]);
  });
  it("is no hurdle for a letter of thanks", () => expect(why({ country: "AT" }, [gift({ way: "waived_expense", receipted: 1 })], "letter")).toEqual([]));
  it("takes only gifts that wait for one", () => {
    const all = [gift({ id: 1, day: "2026-05-01" }), gift({ id: 2, day: "2026-02-01" }), gift({ id: 3, day: "2026-02-01", receipted: 1 }), gift({ id: 4, day: "2026-02-01", state: "returned" }), gift({ id: 5, day: "2026-02-01", way: "waived_expense" }), gift({ id: 6, day: "2027-02-01" }), gift({ id: 7, day: "2026-02-01", person_id: "q" })];
    expect(certifiable(all, "p", "2026").map((g) => g["id"])).toEqual([2, 1]);
    expect(all.filter(waitsForReceipt).map((g) => g["id"])).toEqual([1, 2, 6, 7]);
  });
});
describe("the number", () => {
  it("runs on through the years, with the year of issue in front", () => {
    expect(numberOf({ number_seq: 3, issued_on: "2028-01-10", created_at: "2027-12-31" }, "2028-02-01")).toBe("Z-2028-0003");
    expect(numberOf({ number_seq: null, issued_on: "2028-01-10" }, "2028-02-01")).toBe("–");
    expect([nextNumber([], "2027-03-01"), nextNumber([{ number_seq: 2 }, { number_seq: 11 }], "2027-03-01")]).toEqual(["Z-2027-0001", "Z-2027-0012"]);
  });
});
describe("a thing", () => {
  it("keeps what it is and where its value comes from", () => {
    const row = gift({ way: "thing", purpose: "Trumpet", value_source: "bill of the shop" });
    expect([isThing(row), thingOf(row), isThing(gift({ way: "waived_expense", purpose: "Drive to Köln" }))]).toEqual([true, { what: "Trumpet", source: "bill of the shop" }, false]);
  });
});
describe("the paper", () => {
  it("quotes the notice, and the finding of the statutes in other words", () => {
    expect(sentences(CLUB, "de_single")[0]).toContain("vom 17. Juni 2025");
    expect(sentences({ ...CLUB, tax_notice_kind: "statutes" }, "de_single")[0]).toContain("§ 60a AO");
    expect([sentences(CLUB, "de_single").length, sentences(CLUB, "de_yearly").length]).toEqual([3, 4]);
  });
  it("says what is missing where a detail is", () => expect(sentences({ country: "DE" }, "de_single")[0]).toContain(GERMAN.missing));
  it("writes an address without gaps", () => expect([addressOf({ street: "Weg 1", zip: "99999", town: "Ort" }), addressOf({ town: "Ort" }), addressOf({})]).toEqual(["Weg 1, 99999 Ort", "Ort", ""]));
  it("counts how long the notice is good", () => expect(noticeAge(CLUB, "2027-03-01")).toEqual({ old: false, until: "2030-06-17" }));
  it("heads the notice as the tax office does", () => expect([sentences(CLUB, "de_single")[0], sentences({ ...CLUB, tax_notice_kind: "annex" }, "de_single")[0]].map((x) => /\((Freistellungsbescheid|Anlage zum Körperschaftsteuerbescheid)\)/.exec(x!)?.[1])).toEqual(["Freistellungsbescheid", "Anlage zum Körperschaftsteuerbescheid"]));
  it("is read back as it was kept, as a row or as its text", () => {
    const kept = printedOf({ ...CLUB, club_name: "TSV", street: "Weg 1", zip: "99999", town: "Ort" }, "de_single", 50_00, "Murat", "Kassenführung");
    expect([kept.words, kept.notice, kept.club.town]).toEqual(["fünfzig Euro", "2025-06-17", "Ort"]);
    expect([readPrinted(kept), readPrinted(JSON.stringify(kept)), readPrinted(null), readPrinted("{"), readPrinted({})]).toEqual([kept, kept, null, null, null]);
  });
});
