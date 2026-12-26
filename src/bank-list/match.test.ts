import { describe, expect, it } from "vitest";

import { madeUpIban } from "../sepa/made-up.ts";
import type { Booking } from "./booking.ts";
import { match, settle, type OpenBill, type Proposal, type SentFile, type SentLine } from "./match.ts";
import { reasonIn, reasonOf } from "./reasons.ts";

let marks = 0;
const booking = (more: Partial<Booking>): Booking => ({
  day: "2027-03-03", cents: 12_000, kind: "in", name: "", iban: null, text: "", endToEnd: null, mandateRef: null, batchRef: null, back: null, payments: null, mark: String((marks += 1)), ...more,
});
const bill = (n: number, more: Partial<OpenBill> = {}): OpenBill => ({
  id: `b${n}`, number: `B-${n}`, openCents: 12_000, payerId: `p${n}`, payerName: `Person Nummer${n}`, ibans: [madeUpIban(n)], memberNumbers: [String(n + 5000)], dueOn: "2027-03-01", inFile: false, ...more,
});
const line = (n: number, more: Partial<SentLine> = {}): SentLine => ({
  id: `l${n}`, endToEnd: `B${n}-1`, mandateRef: `M-${n}`, iban: madeUpIban(n), holder: `Person Nummer${n}`, cents: 12_000, state: "booked", ...more,
});
const file = (lines: SentLine[], more: Partial<SentFile> = {}): SentFile => ({ id: "f1", messageId: "C7f3a-12", dueOn: "2027-03-01", state: "booked", lines, ...more });
const one = (what: Partial<Booking>, bills: OpenBill[], files: SentFile[] = []): Proposal => match([booking(what)], bills, files)[0]!;

describe("transfers", () => {
  const bills = [bill(1042), bill(1043, { openCents: 3_000, payerId: "p1042", payerName: "Person Nummer1042" }), bill(12, { openCents: 5_000 })];
  const name = "Person Nummer1042";

  it("finds the number of a bill however it is written", () => {
    for (const text of ["B-1042", "b 1042", "Rechnung B1042.", "Rechnung 1042", "RECHNUNG NR. 1042", "Facture n 1042 B-1042", "vyzva 1042", "账单1042", "会费B-1042", "الفاتورة 1042", "Beitrag/B-01042/2027", "B – 1042", "RE B.1042 Person"])
      expect(one({ text, name }, bills), text).toMatchObject({ kind: "bills", sure: true, parts: [{ billId: "b1042", cents: 12_000 }], leftCents: 0 });
    for (const text of ["B-10421", "AB-1042", "1042", "B-104", "Beitrag 12/2027", "Abrechnung 1042", "12. Mai"]) expect(one({ text }, bills), text).toEqual({ kind: "none" });
  });
  it("puts a number together that the bank broke in two, but asks", () => {
    expect(one({ text: "Beitrag B-10 42", name }, bills)).toMatchObject({ kind: "bills", sure: false, parts: [{ billId: "b1042", cents: 12_000 }] });
  });
  it("splits one transfer for several bills", () => {
    for (const text of ["B-1042 und B-1043", "B-1042, 1043", "B-1042/1043"])
      expect(one({ text, name, cents: 15_000 }, bills), text).toMatchObject({ kind: "bills", sure: true, parts: [{ billId: "b1042", cents: 12_000 }, { billId: "b1043", cents: 3_000 }], leftCents: 0 });
  });
  it("never gives money to a stranger's bill because of a bare number", () => {
    const some = [bill(1042), bill(2027, { dueOn: "2026-01-01" })];
    expect(one({ text: "B-1042, 2027", cents: 8_000, iban: madeUpIban(1042) }, some)).toMatchObject({ sure: false, parts: [{ billId: "b1042", cents: 8_000 }] });
  });
  it("asks when the number is somebody else's, with the payer's own bill first", () => {
    const two = [bill(1024), bill(1042)];
    expect(one({ text: "Beitrag B-1024", name, iban: madeUpIban(1042) }, two)).toEqual({ kind: "choose", sure: false, why: ["bill-number"], billIds: ["b1042", "b1024"], leftCents: 12_000 });
    expect(one({ text: "B-1042", name: "Oma Krug" }, two)).toMatchObject({ kind: "bills", sure: false, why: ["bill-number", "amount"] });
  });
  it("knows a bill by the member it is for, when somebody else pays it", () => {
    const some = [bill(1042, { memberNames: ["Mia Berg"] })];
    for (const text of ["B-1042 Mia Berg", "B-1042 Mitglied Nr. 6042"]) expect(one({ text, name: "Oma Krug" }, some), text).toMatchObject({ kind: "bills", sure: true });
    expect(one({ text: "B-1042", name: "Berg, Mia" }, some)).toMatchObject({ sure: true });
  });
  it("doesn't trust a number by chance", () => {
    expect(one({ text: "Haus B 12", cents: 2_000 }, bills)).toMatchObject({ kind: "bills", sure: false });
  });
  it("shows what was paid too much", () => {
    expect(one({ text: "B-1042", cents: 14_400, iban: madeUpIban(1042) }, bills)).toMatchObject({ sure: false, parts: [{ billId: "b1042", cents: 12_000 }], leftCents: 2_400 });
  });
  it("sees a second payment for the same bill", () => {
    const [first, second] = match([booking({ text: "B-1042", name }), booking({ text: "B-1042", name })], bills, []);
    expect(first).toMatchObject({ kind: "bills", sure: true });
    expect(second).toEqual({ kind: "paid-already", sure: false, why: ["bill-number"], billIds: ["b1042"], leftCents: 12_000 });
  });
  it("proposes by the member's number, the account and the name, and asks", () => {
    expect(one({ text: "Beitrag Mitglied Nr. 6042" }, bills)).toMatchObject({ sure: false, why: ["member-number", "amount"], parts: [{ billId: "b1042" }] });
    expect(one({ iban: madeUpIban(1042) }, bills)).toMatchObject({ sure: false, why: ["account", "amount"], parts: [{ billId: "b1042" }] });
    const named = [bill(1, { payerName: "Jörg Müller", ibans: [] })];
    for (const name of ["MUELLER, JOERG", "Joerg Mueller und Anna Mueller", "Herr Jörg Müller"]) expect(one({ name }, named), name).toMatchObject({ kind: "bills", sure: false, why: ["name", "amount"] });
  });
  it("asks who it was when half a name and the exact sum are all there is", () => {
    const some = [bill(1, { payerName: "Walter Novak" }), bill(2, { payerName: "Walter Pereira" }), bill(3, { payerName: "Walter Fuchs", openCents: 3_600 })];
    expect(one({ name: "Walter", text: "Walter, Beitrag" }, some)).toMatchObject({ kind: "choose", sure: false, billIds: ["b1", "b2"], leftCents: 12_000 });
    expect(one({ name: "Walter", cents: 11_000 }, some)).toEqual({ kind: "none" });
  });
  it("sees one transfer for two in the names of its text, and asks", () => {
    const some = [bill(1, { payerName: "Eva Schäfer" }), bill(2, { payerName: "Claudia Möller" }), bill(3, { payerName: "Jan Beck" })];
    const said = { name: "Eva Schaefer", text: "Beitrag 2027 Schäfer und Möller", cents: 24_000 };
    expect(one(said, some)).toMatchObject({ kind: "bills", sure: false, why: ["name", "amount"], leftCents: 0, parts: [{ billId: "b1", cents: 12_000 }, { billId: "b2", cents: 12_000 }] });
    // Two Möllers owe the same: it can't know which, so it stays with the one who paid.
    expect(one(said, [...some, bill(4, { payerName: "Udo Möller" })])).toMatchObject({ parts: [{ billId: "b1" }], leftCents: 12_000 });
  });
  it("finds the only bills of a payer that make the amount, else lets a person choose", () => {
    const mine = { payerId: "p", ibans: [madeUpIban(1)] };
    const some = [bill(1, { ...mine, openCents: 1_000 }), bill(2, { ...mine, openCents: 2_000 }), bill(3, { ...mine, openCents: 4_000 })];
    expect(one({ iban: madeUpIban(1), cents: 5_000 }, some)).toMatchObject({ kind: "bills", sure: false, parts: [{ billId: "b1", cents: 1_000 }, { billId: "b3", cents: 4_000 }] });
    expect(one({ iban: madeUpIban(1), cents: 4_500 }, some)).toMatchObject({ kind: "choose", billIds: ["b1", "b2", "b3"] });
    expect(one({ iban: madeUpIban(1), cents: 1_000 }, [...some, bill(4, { ...mine, openCents: 1_000 })])).toMatchObject({ kind: "choose", billIds: ["b1", "b4"] });
  });
  it("warns when the bill is being debited as well", () => {
    expect(one({ text: "B-1042", name }, [bill(1042, { inFile: true })])).toMatchObject({ kind: "bills", sure: false, alsoInFile: true });
  });
  it("never shares out more than came in or than is open", () => {
    const some = Array.from({ length: 60 }, (_, i) => bill(i + 1, { openCents: 100 * (1 + (i % 7)), payerId: `p${i % 9}`, ibans: [madeUpIban(i % 9)] }));
    const list = Array.from({ length: 200 }, (_, i) => booking({ cents: 50 * (1 + ((i * 13) % 40)), iban: madeUpIban(i % 11), text: i % 3 ? "" : `B-${i % 70}, ${(i * 7) % 70}` }));
    const paid = new Map<string, number>();
    match(list, some, []).forEach((found, i) => {
      if (found.kind !== "bills") return;
      expect(found.parts.reduce((sum, part) => sum + part.cents, 0) + found.leftCents).toBe(list[i]!.cents);
      expect(found.leftCents).toBeGreaterThanOrEqual(0);
      for (const part of found.parts) paid.set(part.billId, (paid.get(part.billId) ?? 0) + part.cents);
    });
    for (const each of some) expect(paid.get(each.id) ?? 0).toBeLessThanOrEqual(each.openCents);
    expect(paid.size).toBeGreaterThan(10);
  });
  it("leaves rent and strangers alone", () => {
    expect(match([booking({ kind: "out", cents: -30_000, text: "Miete B-1042" }), booking({ kind: "charge", cents: -990 }), booking({ name: "Wer Anders" })], bills, [])).toEqual([{ kind: "none" }, { kind: "none" }, { kind: "none" }]);
  });
});

describe("the club's own debits", () => {
  const sent = file([line(1, { state: "sent" }), line(2, { state: "sent", cents: 5_000 }), line(3, { state: "sent", cents: 7_000 })], { state: "sent" });

  it("knows its file by the number, or by day and sum", () => {
    expect(one({ kind: "debits-in", cents: 24_000, batchRef: "C7f3a-12-R" }, [], [sent])).toMatchObject({ kind: "file", sure: true, fileId: "f1", missingCents: 0 });
    expect(one({ cents: 24_000, text: "Sammler C7f3a-12" }, [], [sent])).toMatchObject({ kind: "file", sure: true });
    expect(one({ cents: 24_000, text: "Sammler C7f3a-121" }, [], [sent])).toEqual({ kind: "none" });
    expect(one({ kind: "debits-in", cents: 24_000 }, [], [sent])).toMatchObject({ kind: "file", sure: true, why: ["amount"] });
    expect(one({ kind: "debits-in", cents: 24_000, day: "2027-04-03" }, [], [sent])).toEqual({ kind: "none" });
    expect(one({ kind: "debits-in", cents: 17_000 }, [], [sent])).toMatchObject({ kind: "file", sure: false, missingCents: 7_000 });
  });
  it("knows a debit the bank credited on its own", () => {
    expect(one({ kind: "debits-in", cents: 5_000, endToEnd: "B2-1" }, [], [sent])).toMatchObject({ kind: "debit", sure: true, lineId: "l2" });
  });
  it("tells refused lines from a whole file by the money alone", () => {
    expect(settle(sent, 24_000)).toEqual({ state: "whole" });
    expect(settle(sent, 19_000)).toEqual({ state: "short", missingCents: 5_000, refused: "l2", maybe: [] });
    // 120.00 is line 1, or lines 2 and 3 together.
    expect(settle(sent, 12_000)).toEqual({ state: "short", missingCents: 12_000, refused: null, maybe: ["l1"] });
    expect(settle(file([line(1, { state: "sent" }), line(4, { state: "sent" })]), 12_000)).toMatchObject({ refused: null, maybe: ["l1", "l4"] });
    expect(settle(sent, 24_001)).toEqual({ state: "over", tooMuchCents: 1 });
    expect(settle(file([line(1), line(2, { state: "refused" })]), 12_000)).toEqual({ state: "whole" });
  });
});

describe("debits that came back", () => {
  const files = [file([line(1), line(2), line(3, { state: "returned" }), line(4, { state: "refused" })])];
  const back = (more: Partial<Booking>): Partial<Booking> => ({ kind: "back", cents: -12_350, back: { reason: "AM04", originalCents: 12_000, chargeCents: 350 }, ...more });

  it("splits amount and charge and says what to do next", () => {
    expect(one(back({ endToEnd: "B1-1" }), [], files)).toMatchObject({ kind: "returned", sure: true, lineId: "l1", cents: 12_000, chargeCents: 350, state: "ready", reason: { meaning: "no-money", next: "again" } });
    expect(one(back({ endToEnd: "B1- 1" }), [], files)).toMatchObject({ sure: true, lineId: "l1" });
    expect(one(back({ endToEnd: null, batchRef: "B1-1" }), [], files)).toMatchObject({ sure: true, lineId: "l1" });
  });
  it("works the charge out when the bank gives only one amount", () => {
    expect(one(back({ endToEnd: "B1-1", back: { reason: null, originalCents: null, chargeCents: null } }), [], files)).toMatchObject({ sure: true, cents: 12_000, chargeCents: 350, reason: { next: "ask" } });
    expect(one(back({ endToEnd: "B1-1", cents: -20_000, back: null }), [], files)).toMatchObject({ sure: false, chargeCents: 8_000 });
  });
  it("finds the latest debit of a mandate, and by account or name asks", () => {
    const two = [...files, file([line(1, { id: "new", endToEnd: "B77-1" })], { id: "f2", messageId: "C7f3a-13", dueOn: "2027-03-02" })];
    expect(one(back({ mandateRef: "m-1" }), [], two)).toMatchObject({ sure: true, fileId: "f2", lineId: "new" });
    expect(one(back({ iban: madeUpIban(2) }), [], files)).toMatchObject({ sure: false, lineId: "l2", why: ["account", "amount"] });
    expect(one(back({ name: "NUMMER2 PERSON" }), [], files)).toMatchObject({ sure: false, lineId: "l2", why: ["name", "amount"] });
    expect(one(back({}), [], files)).toEqual({ kind: "none" });
  });
  it("calls it returned even when the bank writes REJECT, because the money was there", () => {
    const before = [file([line(1, { state: "sent" })], { state: "sent" })];
    expect(one(back({ endToEnd: "B1-1", text: "REJECT" }), [], before)).toMatchObject({ kind: "returned", state: "book-file-first" });
  });
  it("doesn't take a return twice, and stops at a contradiction", () => {
    expect(one(back({ endToEnd: "B3-1" }), [], files)).toMatchObject({ sure: false, state: "already" });
    expect(one(back({ endToEnd: "B4-1" }), [], files)).toMatchObject({ sure: false, state: "contradiction" });
  });
  it("knows a charge that is booked on its own", () => {
    const list = [booking({ kind: "back", cents: -12_000, endToEnd: "B1-1" }), booking({ kind: "back", cents: -350, endToEnd: "B1-1" }), booking({ kind: "charge", cents: -350, endToEnd: "B2-1" })];
    expect(match(list, [], files)).toMatchObject([{ kind: "returned", chargeCents: 0 }, { kind: "return-charge", lineId: "l1", chargeCents: 350 }, { kind: "return-charge", lineId: "l2", chargeCents: 350 }]);
  });
  it("reads reasons from codes and words", () => {
    expect(["AC04 KONTO AUFGELOEST", "Rückgabe mangels Deckung", "SONSTIGE GRÜNDE", "Widerspruch durch Zahler", "KONTOINHABER VERSTORBEN", "Beitrag"].map(reasonIn)).toEqual(["AC04", "AM04", "MS03", "MD06", "MD07", null]);
    expect(reasonOf("MD07").next).toBe("stop");
    expect(reasonOf("ZZ99<b>")).toEqual({ code: "ZZ99B", meaning: "unknown", next: "look" });
  });
});

it("stays quick with a large club and a very long list", () => {
  const bills = Array.from({ length: 2000 }, (_, i) => bill(i + 1));
  const files = [0, 1].map((n) => file(Array.from({ length: 1000 }, (_, i) => line(n * 1000 + i + 1)), { id: `f${n}`, messageId: `C1-${n}` }));
  const list = Array.from({ length: 5000 }, (_, i) =>
    booking(i % 5 === 0 ? { kind: "back", cents: -12_300, name: `Person Nummer${i}` } : { cents: 12_000, name: `Person Nummer${i}`, text: i % 2 ? `B-${i}` : "Beitrag" }),
  );
  const started = Date.now();
  expect(match(list, bills, files)).toHaveLength(5000);
  expect(Date.now() - started).toBeLessThan(30_000);
}, 60_000);
