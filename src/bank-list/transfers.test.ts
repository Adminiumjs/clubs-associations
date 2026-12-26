/** Transfers on the bank's list against the bills: what is booked without a question, and what somebody is asked. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { answerOf, likely } from "../screens/money/logic/answers.ts";
import { byItself } from "../screens/money/logic/bank.ts";
import { marked, type RawBooking } from "./booking.ts";
import { BILL_WORDS, match, type OpenBill } from "./match.ts";

const bill = (id: string, payerName: string, openCents: number, more: Partial<OpenBill> = {}): OpenBill => ({ id, number: `B-${id}`, openCents, payerId: `p${id}`, payerName, ibans: [], memberNumbers: [], dueOn: "2027-02-15", inFile: false, ...more });
const came = (name: string, text: string, cents: number, iban: string | null = null): RawBooking => ({ day: "2027-02-12", cents, name, text, kind: "in", iban, endToEnd: null, mandateRef: null, batchRef: null, back: null, payments: null });
const found = (list: RawBooking[], bills: OpenBill[]) => {
  const bookings = marked(null, list);
  return match(bookings, bills, []).map((proposal, i) => ({ booking: bookings[i]!, proposal, row: null, maybe: false }));
};
const saved = (list: RawBooking[], bills: OpenBill[]) => found(list, bills).map((one) => byItself(one) ?? answerOf(one, new Map()));
const ADA = "DE02120300000000202051";

describe("a transfer", () => {
  it("with somebody else's number is not booked for them without a question", () => {
    const bills = [bill("1042", "Ada Berg", 60_00, { ibans: [ADA] }), bill("1024", "Bo Falk", 60_00)];
    // Her own account, her own name, her own sum; two figures turned round.
    expect(saved([came("Ada Berg", "Beitrag B-1024", 60_00, ADA)], bills)).toEqual([null]);
  });
  it("sent twice on one day pays the bill once, and the second waits for a person", () => {
    const bills = [bill("1042", "Ada Berg", 60_00, { ibans: [ADA] })];
    expect(saved([came("Ada Berg", "Beitrag B-1042", 60_00, ADA), came("Ada Berg", "Beitrag B-1042", 60_00, ADA)], bills)).toEqual([{ do: "pay", parts: [{ billId: "1042", cents: 60_00 }] }, null]);
  });
  it("by a name alone, with half a sum, with an unknown number or from a stranger is asked about", () => {
    const bills = [bill("1042", "Ada Berg", 60_00), bill("1043", "Ada Berg", 60_00)];
    expect(saved([came("Ada Berg", "Beitrag", 60_00), came("Ada Berg", "Beitrag B-9999", 30_00), came("Somebody Else", "B-1042", 30_00), came("Somebody Else", "B-1042", 60_00)], bills)).toEqual([null, null, null, null]);
  });
  it("with a figure in its words names no bill: its payer's own is proposed", () => {
    const bills = [bill("1", "Bo Falk", 60_00), bill("12", "Cem Gul", 60_00), bill("30", "Ada Berg", 60_00, { ibans: [ADA] })];
    for (const text of ["Beitrag 1. Halbjahr 2027", "Mitgliedsbeitrag 12/2027", "1", "Beitrag 12"]) {
      const [one] = found([came("Ada Berg", text, 60_00, ADA)], bills);
      expect(byItself(one!), text).toBeNull();
      expect(likely(one!), text).toEqual({ do: "pay", parts: [{ billId: "30", cents: 60_00 }] });
    }
  });
});

it("knows the word for a bill in every language the app writes it in", () => {
  const words = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"].map((tag) => (JSON.parse(readFileSync(`translations/mail/${tag}.json`, "utf8")) as Record<string, string>)["label.bill"]);
  expect([...BILL_WORDS]).toEqual(words);
});
