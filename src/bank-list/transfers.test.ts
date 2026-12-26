/** Transfers on the bank's list against the bills: what is booked without a question, and what somebody is asked. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { answerOf, likely } from "../screens/money/logic/answers.ts";
import { byItself } from "../screens/money/logic/bank.ts";
import { marked, type RawBooking } from "./booking.ts";
import { BILL_WORDS, match, memberNumbersIn, type OpenBill } from "./match.ts";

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

describe("a member's number in the words of a transfer", () => {
  it("is one only behind a word for it, in all eight languages", () => {
    const said: Record<string, string[]> = {
      "12": ["Mitglied Nr. 12", "Mitgliedsnummer 12", "Mitgliedsnr.12", "Mitglieds-Nr.: 0012", "MITGL.-NR. 12 BEITRAG", "Mgl.Nr. 12", "Member no. 12", "member number: 12", "Membership no 12", "Member ID 12", "Member #12", "N° de membre 12", "Numéro d'adhérent : 12", "Adhérente n° 12", "membre no 12", "Medlemsnr. 12", "medlem nr. 12", "Medlemsnummer 12", "Členské číslo 12", "CLENSKE CISLO 12", "člen č. 12", "číslo člena: 12", "رقم العضوية 12", "رقم العضو: ١٢".replace("١٢", "12"), "会员号12", "会员编号：12", "會員號 12", "Mitgliedsnr. 12, 2027", "Mitglied Nr. 12/2027", "Mitglied Nr. 12. Beitrag 1. Halbjahr"],
      "12,13": ["Mitglieder Nr. 12 und 13", "Mitgliedsnummern 12, 13", "Member numbers 12 & 13", "Medlem nr. 12 og 13", "Membres n° 12 et 13", "会员号12和13"],
      "": [
        "Mitgliedsbeitrag 1. Halbjahr 2027", "Mitgliedsbeitrag 1/2027", "Mitgliedsbeitrag 2027 1. HJ", "Mitgliedsbeitrag 12/2027", "Mitgliedsbeitrag Nr. 1", "Mitgliedschaft 2 Halbjahr", "Mitgliedsbeitrag 3. Quartal", "Mitgliedsbeitrag Q3 2027", "Mitgliedsbeitrag 12.02.2027", "Mitglied 2 Beitrag",
        "Mitgliedsbeitrag Herren 2", "Mitgliedsbeitrag U12", "Membership 1st half 2027", "Member fee 1/2027", "Membership 2027", "Cotisation membre 1er semestre 2027", "Adhésion 2/2027", "Medlemskontingent 1. halvår 2027", "Medlemskab 2027", "Členský příspěvek 1. pololetí 2027", "Clensky prispevek 2027", "اشتراك العضوية 2027", "会员费 2027年上半年", "會員費 1", "Team 2 Mitglied",
      ],
    };
    for (const [want, texts] of Object.entries(said)) for (const text of texts) expect(memberNumbersIn(text).join(), text).toBe(want);
  });
  const names = ["Ada Berg", "Bo Falk", "Cem Gul", "Dana Hoff", "Eli Iser", "Fay Jung"];
  const club = names.map((name, i) => bill(String(i + 1), name, 60_00, { memberNumbers: [String(i + 1)], ibans: [`DE${String(i + 1)}`] }));
  it("and no half-year, quarter, year, day or team in them puts money on a stranger's bill in one press", () => {
    for (const text of ["Mitgliedsbeitrag 1. Halbjahr 2027", "Mitgliedsbeitrag 1/2027", "Mitgliedsbeitrag 2. Quartal 2027", "Mitgliedsbeitrag 2027", "Mitgliedsbeitrag 05.01.2027", "Mitgliedsbeitrag Herren 2", "Membership 1st half 2027", "Member fee 1/2027", "Mitgliedschaft 2 Halbjahr", "Mitglied Nr. 1 Beitrag", "Rechnung B-1 Mitglied Nr. 2"]) {
      const got = found(["Cem Gul", "Dana Hoff", "Eli Iser"].map((name) => came(name, text, 60_00, `DE${String(names.indexOf(name) + 1)}`)), club);
      expect(got.map((one) => [byItself(one), likely(one)]).flat().flatMap((a) => (a?.do === "pay" ? a.parts.map((p) => p.billId) : [])).filter((id) => !["3", "4", "5"].includes(id)), text).toEqual([]);
    }
  });
  it("names whom a stranger pays for, and is taken one by one", () => {
    const [one] = found([came("Oma Krug", "Beitrag Mitglied Nr. 4", 60_00)], club);
    expect(one!.proposal).toMatchObject({ kind: "bills", sure: false, payer: false, why: ["member-number", "amount"], parts: [{ billId: "4", cents: 60_00 }] });
    expect(likely(one!)).toBeNull();
  });
  it("beside a bill of the payer's own with that sum asks which was meant, their own first", () => {
    const [one] = found([came("Cem Gul", "Mitglied Nr. 1", 60_00)], club);
    expect(one!.proposal).toMatchObject({ kind: "choose", billIds: ["3", "1"] });
  });
  it("of two in one family with the same fee asks which, and takes the one whose number stands there", () => {
    const family = [bill("7", "Ada Berg", 60_00, { ibans: [ADA], memberNumbers: ["7"], memberNames: ["Mia Berg"] }), bill("8", "Ada Berg", 60_00, { ibans: [ADA], memberNumbers: ["8"], memberNames: ["Tom Berg"] })];
    expect(found([came("Ada Berg", "Beitrag", 60_00, ADA)], family)[0]!.proposal).toMatchObject({ kind: "choose", billIds: ["7", "8"] });
    expect(likely(found([came("Ada Berg", "Mitgliedsnummer 8", 60_00, ADA)], family)[0]!)).toEqual({ do: "pay", parts: [{ billId: "8", cents: 60_00 }] });
  });
  it("father and son of one name are told apart by the account, or by a person", () => {
    const two = [bill("1", "Hans Berg", 0, { ibans: [ADA], payerId: "father" }), bill("2", "Hans Berg", 60_00, { payerId: "son" })];
    expect(likely(found([came("Hans Berg", "Beitrag", 60_00, ADA)], two)[0]!)).toBeNull();
  });
});

it("knows the word for a bill in every language the app writes it in", () => {
  const words = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"].map((tag) => (JSON.parse(readFileSync(`translations/mail/${tag}.json`, "utf8")) as Record<string, string>)["label.bill"]);
  expect([...BILL_WORDS]).toEqual(words);
});
