/** What is done a second time with the same people, bills and words is a second thing; what is only sent again is the first one. */
import { beforeAll, describe, expect, it } from "vitest";

import { type Row } from "../data/rows.ts";
import { likely } from "../screens/money/logic/answers.ts";
import { bankAccounts, keep, known, place, readFor, waiting } from "../screens/money/logic/bank.ts";
import { whoIsBehind } from "../screens/money/logic/behind.ts";
import { announce, cents, correct, noteCredit, pay, preview, readyForLook, refundPaid, saveRun, setAgainst, TakenOtherwise } from "../staff/ports/money.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";
import { clubOn, IBANS, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const csv = (list: readonly (readonly [name: string, text: string])[]): Uint8Array =>
  new TextEncoder().encode([HEAD, ...list.map(([name, text]) => [IBANS[0], "11.01.27", "11.01.27", "GUTSCHR. UEBERWEISUNG", text, "", "", "", "", "", "", name, IBANS[3], "", "60,00", "EUR", "Umsatz gebucht"])].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "twice", { staff: ["treasurer", "board"] });
    const who: Record<string, { person: Row; member: Row }> = {};
    let [murat, petra]: StaffPort[] = [];
    const money = () => murat!;
    const club = async (): Promise<Row> => (await money().rows("settings"))[0]!;
    const billsOf = (name: string): Promise<Row[]> => money().rows("bills", { where: [{ column: "payer_id", op: "eq", value: who[name]!.person["id"] }], order: "id.asc" });
    const bill = async (id: unknown): Promise<Row> => (await money().row("bills", String(id)))!;
    const bank = () => String(co.at.bank["id"]);
    const told = async (title: string, term: string, dueOn: string): Promise<void> => {
      const run = String((await saveRun(money(), { title, term, dueOn }, await preview(money(), { term, dueOn })))["id"]);
      await readyForLook(money(), run);
      await announce(petra!, run);
    };

    beforeAll(async () => {
      for (const [first, last] of [["Ada", "Berg"], ["Bo", "Falk"], ["Cem", "Gul"], ["Dana", "Hoff"]] as const) who[first] = await co.join(first, last, "1984-03-01", { mail: first.toLowerCase() });
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
      await told("First half", "2027-H1", "2027-02-15");
      await told("Second half", "2027-H2", "2027-08-16");
    }, 600_000);

    it("one press on all that is proposed pays nobody's bill with somebody else's money", async () => {
      const first = (await money().rows("members")).find((m) => String(m["number_seq"]) === "1")!;
      const owner = Object.keys(who).find((n) => String(who[n]!.member["id"]) === String(first["id"]))!;
      const payers = Object.keys(who).filter((n) => n !== owner).slice(0, 2);
      const c = await club();
      const got = await readFor(money(), csv(payers.map((n) => [String(who[n]!.person["name"]), "Mitgliedsbeitrag 1. Halbjahr 2027"] as const)), await bankAccounts(money(), c));
      if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
      const some = got.read.found.flatMap((found) => { const answer = likely(found); return answer === null ? [] : [{ found, answer }]; });
      await keep(money(), some, { club: c, account: got.account, words: { returned: (d) => d, tooMuch: "Paid too much" } });
      expect((await billsOf(owner)).map((b) => cents(b["paid"]))).toEqual([0, 0]);
      for (const p of await money().rows("payments")) await co.set("payments", p["id"], { voided: true });
    });
    it("a second credit of one bill, set against the same other one, moves whole, pressed twice as well", async () => {
      const [a, b] = await billsOf("Ada") as [Row, Row];
      const words = { out: "Credit moved from bill 1 to bill 2", in: "Credit of bill 1 taken off bill 2" };
      const both = async () => [cents((await bill(a["id"]))["balance"]), cents((await bill(b["id"]))["balance"])];
      const lower = (amount: number, text: string) => correct(money(), { bill: String(a["id"]), amount: -amount, text }, newKey());
      await pay(money(), String(a["id"]), "60.00", "bank", bank(), newKey());
      await lower(20_00, "Left swimming");
      await setAgainst(money(), await bill(a["id"]), await bill(b["id"]), words);
      expect(await both()).toEqual([0, 40_00]);
      await lower(20_00, "Joined in March");
      const [from, to] = [await bill(a["id"]), await bill(b["id"])];
      // Two presses at one moment, with what both pages had read.
      await Promise.all([1, 2].map(() => setAgainst(money(), from, to, words)));
      expect(await both()).toEqual([0, 20_00]);
      // Broken off between its two lines, the second press writes the other one.
      await lower(10_00, "A badge given back");
      await correct(money(), { bill: String(b["id"]), amount: -10_00, text: words.in }, newKey());
      expect(await both()).toEqual([-10_00, 10_00]);
      expect(await setAgainst(money(), await bill(a["id"]), await bill(b["id"]), words)).toBe(10_00);
      expect(await both()).toEqual([0, 10_00]);
    });
    it("a credit that comes back after its refund was dropped, or paid, is noted again", async () => {
      const [a] = await billsOf("Bo") as [Row];
      const states = async () => (await money().rows("refunds", { where: [{ column: "bill_id", op: "eq", value: a["id"] }], order: "id.asc" })).map((r) => r["state"]);
      const first = await pay(money(), String(a["id"]), "80.00", "bank", bank(), newKey());
      const press = async () => noteCredit(money(), String(a["id"]), -cents((await bill(a["id"]))["balance"]), "Paid too much");
      const one = await press();
      expect((await press())["id"]).toBe(one["id"]);
      // As "take back" on the bank's list does with it.
      await money().update("payments", String(first["id"]), { voided: true });
      await money().update("refunds", String(one["id"]), { state: "dropped" });
      await pay(money(), String(a["id"]), "80.00", "bank", bank(), newKey());
      const two = await press();
      expect(await states()).toEqual(["dropped", "noted"]);
      expect((await whoIsBehind(money(), await club())).credits.map((c) => [c.sum, c.refund?.["id"]])).toEqual([[20_00, two["id"]]]);
      await refundPaid(money(), String(two["id"]), today(money()));
      await pay(money(), String(a["id"]), "20.00", "bank", bank(), newKey());
      await press();
      expect(await states()).toEqual(["dropped", "paid", "noted"]);
    });
    it("a press sent again with another sum says that the first one was taken", async () => {
      const [a] = await billsOf("Cem") as [Row];
      const [key, other] = [newKey(), newKey()];
      const first = await pay(money(), String(a["id"]), "60.00", "bank", bank(), key);
      expect((await pay(money(), String(a["id"]), "60.00", "bank", bank(), key))["id"]).toBe(first["id"]);
      await expect(pay(money(), String(a["id"]), "50.00", "bank", bank(), key)).rejects.toBeInstanceOf(TakenOtherwise);
      await correct(money(), { bill: String(a["id"]), amount: -5_00, text: "Badge" }, other);
      await expect(correct(money(), { bill: String(a["id"]), amount: -15_00, text: "Badge" }, other)).rejects.toBeInstanceOf(TakenOtherwise);
      expect(cents((await bill(a["id"]))["balance"])).toBe(-5_00);
    });
    it("a transfer for two bills that broke off after the first has only its rest to place", async () => {
      const [a, b] = await billsOf("Dana") as [Row, Row];
      const row = await money().save("bank_lines", { account_id: bank(), day: "2027-01-11", amount: "120.00", name: "Dana Hoff", text: "Both halves", mark: "both-halves" });
      const parts = [a, b].map((x) => ({ billId: String(x["id"]), cents: 60_00 }));
      await place(money(), row, parts.slice(0, 1), "2027-01-11", co.at.bank);
      const [rest] = (await waiting(money(), await known(money()))).filter((f) => f.booking.mark === "both-halves");
      expect(rest!.booking.cents).toBe(60_00);
      expect(rest!.proposal).toMatchObject({ kind: "bills", parts: parts.slice(1), leftCents: 0 });
      for (let twice = 0; twice < 2; twice += 1) await place(money(), row, parts, "2027-01-11", co.at.bank);
      expect([cents((await bill(a["id"]))["balance"]), cents((await bill(b["id"]))["balance"])]).toEqual([0, 0]);
    });
  });
