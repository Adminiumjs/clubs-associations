/** Money that goes an odd way: a gift in cash, a lost answer, a paid bill to be cancelled, a sum raised after it was told, a return noted by hand. */
import { beforeAll, describe, expect, it } from "vitest";

import type { Row } from "../data/rows.ts";
import { answerOf } from "../screens/money/logic/answers.ts";
import { bankAccounts, giveBack, keep, readFor, readUntil, type Answer } from "../screens/money/logic/bank.ts";
import { whoIsBehind } from "../screens/money/logic/behind.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { losing } from "../screens/money/testing/slow.ts";
import { beside, heldOn, keepCash, lastGift, noteGift, readBook, type Book } from "../staff/ports/book.ts";
import { announce, booked, cancelBill, cents, correct, makeFiles, pay, preview, readyForLook, saveRun, textOf, toDebit, uploaded } from "../staff/ports/money.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, IBANS, until, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const german = (c: number): string => `${c < 0 ? "-" : ""}${String(Math.floor(Math.abs(c) / 100))},${String(Math.abs(c) % 100).padStart(2, "0")}`;
interface Booked { day: string; kind: string; text: string; name?: string; sum: number; mandate?: string; end?: string; batch?: string; of?: number; charge?: number }
const csv = (list: readonly Booked[]): Uint8Array =>
  new TextEncoder().encode([HEAD, ...list.map((b) => {
    const d = `${b.day.slice(8, 10)}.${b.day.slice(5, 7)}.${b.day.slice(2, 4)}`;
    return [IBANS[0], d, d, b.kind, b.text, "", b.mandate ?? "", b.end ?? "", b.batch ?? "", b.of === undefined ? "" : german(b.of), b.charge === undefined ? "" : german(b.charge), b.name ?? "", "", "", german(b.sum), "EUR", "Umsatz gebucht"];
  })].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "settling", { staff: ["treasurer", "board"] });
    const H1 = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
    const who: Record<string, { person: Row; member: Row }> = {};
    let murat: StaffPort;
    let petra: StaffPort;
    let run = "";
    const club = async (): Promise<Row> => (await murat.rows("settings"))[0]!;
    const on = async (d: string, at = "18:40"): Promise<void> => {
      if (d !== "") await co.later(Date.parse(`${d}T${at}:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    const billsOf = (name: string): Promise<Row[]> => murat.rows("bills", { where: [{ column: "payer_id", op: "eq", value: who[name]!.person["id"] }], order: "id.asc" });
    const billOf = async (name: string): Promise<Row> => (await billsOf(name)).filter((b) => b["state"] !== "cancelled")[0]!;
    const book = async (): Promise<Book> => (await readBook(murat, String(co.at.year["id"])))!;
    const settled = (): Promise<Book> => until(async () => { const b = await book(); return b.missing.length === 0 ? b : null; }, "the lines Adminium writes", 60_000, 500);
    const readList = async (list: readonly Booked[], to: string) => {
      const c = await club();
      const got = await readFor(murat, csv(list), await bankAccounts(murat, c));
      if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
      const answers = got.read.found.map((found) => {
        const p = found.proposal;
        const by = answerOf(found, new Map());
        const answer: Answer = by ?? (p.kind === "returned" ? { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next: "later" } : { do: "entry" });
        return { found, answer };
      });
      await keep(murat, answers, { club: c, account: got.account, words: { returned: (d) => `The debit came back on ${d}`, tooMuch: "Paid too much" } });
      await readUntil(murat, got.account, to);
      return answers;
    };

    beforeAll(async () => {
      for (const [first, last, born] of [["Ada", "Berg", "1984-03-01"], ["Bo", "Falk", "1990-01-01"], ["Cem", "Gul", "1991-01-01"], ["Dana", "Hoff", "1992-01-01"], ["Eli", "Iser", "1993-01-01"], ["Fay", "Jung", "1994-01-01"], ["Gus", "Kern", "1995-01-01"], ["Hugo", "Lenz", "1996-01-01"]] as const)
        who[first] = await co.join(first, last, born, { mail: first.toLowerCase() });
      for (const [i, name] of ["Ada", "Bo", "Cem"].entries()) await co.mandate(who[name]!.person, { typed_iban: IBANS[1 + (i % 3)], typed_last4: IBANS[1 + (i % 3)]!.slice(-4) });
      await on("");
      run = String((await saveRun(murat, H1, await preview(murat, { term: H1.term, dueOn: H1.dueOn })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      await co.left("notice", 3);
    }, 600_000);

    it("eight members at 60.00, three by debit", async () => {
      const bills = await murat.rows("bills");
      expect([bills.length, bills.reduce((n, b) => n + cents(b["total"]), 0), bills.filter((b) => b["way"] === "debit").length]).toEqual([8, 480_00, 3]);
    });

    it("a gift counted in cash stands in the cash box, not on the bank account", async () => {
      await keepCash(murat, await book(), true, "Cash box");
      const before = await settled();
      const box = String(before.accounts.find((a) => a["kind"] === "cash_box")!["id"]);
      const bank = String(co.at.bank["id"]);
      await noteGift(murat, { person: String(who["Hugo"]!.person["id"]), day: "2027-01-11", cents: 50_00, way: "cash_counted", purpose: "Summer party" }, await lastGift(murat));
      const after = await until(async () => { const b = await book(); return b.entries.length > before.entries.length ? b : null; }, "the line of the gift", 60_000, 500);
      const moved = (a: string) => (heldOn(after, "9999").get(a) ?? 0) - (heldOn(before, "9999").get(a) ?? 0);
      expect({ box: moved(box), bank: moved(bank) }).toEqual({ box: 50_00, bank: 0 });
    });

    it("a correction whose answer got lost is written once, however often it is pressed", async () => {
      const bill = String((await billOf("Dana"))["id"]);
      const key = crypto.randomUUID();
      const press = (port: StaffPort) => correct(port, { bill, amount: -10_00, text: "Moved away in May" }, key);
      await press(losing(murat, "dues")).catch(() => undefined);
      await press(murat);
      expect(cents((await murat.row("bills", bill))!["balance"])).toBe(50_00);
    });

    it("a bill that was paid and then cancelled leaves its money somewhere the club sees it", async () => {
      const bill = String((await billOf("Eli"))["id"]);
      await pay(murat, bill, "60.00", "bank", String(co.at.bank["id"]), crypto.randomUUID());
      await cancelBill(murat, bill, "Billed by mistake").catch(() => undefined);
      const behind = await whoIsBehind(murat, await club());
      const row = (await murat.row("bills", bill))!;
      const again = (await preview(murat, { term: H1.term, dueOn: "2027-03-15" })).bills.find((b) => b.payerId === String(who["Eli"]!.person["id"]));
      // Given back first; or set to nothing, and the 60.00 wait as a credit under the name.
      expect([row["state"], cents(row["paid"]), behind.credits.length, again]).toEqual(["announced", 60_00, 0, undefined]);
      await correct(murat, { bill, amount: -60_00, text: "Billed by mistake" }, crypto.randomUUID());
      expect((await whoIsBehind(murat, await club())).credits.map((c) => [c.payer["name"], c.sum])).toEqual([["Eli Iser", 60_00]]);
    });

    it("a cancelling that broke off between the bill and its lines can be finished", async () => {
      const bill = String((await billOf("Fay"))["id"]);
      let first = true;
      const breaks: StaffPort = { ...murat, update: async (table, id, patch, from, seen) => { if (table === "dues" && first) { first = false; throw Object.assign(new Error("no answer"), { name: "TypeError" }); } return murat.update(table, id, patch, from, seen); } };
      await cancelBill(breaks, bill, "Wrong person").catch(() => undefined);
      const again = (await preview(murat, { term: H1.term, dueOn: "2027-03-15" })).bills.find((b) => b.payerId === String(who["Fay"]!.person["id"]));
      // The page offers nothing for a cancelled bill (BillActs returns null), so what is left now is what stays.
      expect({ state: (await murat.row("bills", bill))!["state"], billedAnew: again?.total }).toEqual({ state: "cancelled", billedAnew: 60_00 });
    });

    it("nobody is debited more than the mail said", async () => {
      await on("2027-02-05");
      const bill = String((await billOf("Bo"))["id"]);
      await correct(murat, { bill, amount: 40_00, text: "Hall shoes" }, crypto.randomUUID());
      await co.later(co.now() + 60_000);
      const mails = (await co.rows("messages")).filter((m) => String(m["bill_id"]) === bill).map((m) => m["kind"]);
      const ready = (await readyFor(murat, { run }))!;
      const mine = ready.bills.find((b) => String(b["id"]) === bill);
      expect([mails.length, mine === undefined ? null : toDebit(mine)]).toEqual([1, 60_00]);
    });

    it("a return noted by hand, then found on the bank's list with its charge, leaves the book equal to the bank", async () => {
      const ready = (await readyFor(murat, { run }))!;
      const [file] = await makeFiles(murat, H1.dueOn, ready.bills, { lead: "Fees", run });
      const text = await textOf(murat, String(file!["id"]));
      if (!text.ok) throw new Error("unwritable");
      await uploaded(murat, String(file!["id"]), text.fingerprint);
      await on("2027-02-15");
      await booked(murat, String(file!["id"]));
      await on("2027-02-18");
      const line = (await murat.rows("debit_lines")).find((l) => String(l["payer_id"]) === String(who["Cem"]!.person["id"]))!;
      // As the page saves it with the field for the bank's charge left empty.
      await giveBack(murat, await club(), { line, reason: "AM04", on: "2027-02-17", took: 0, next: "later", words: "Came back" });
      const end = `B${String(line["bill_id"])}`;
      await readList([{ day: "2027-02-17", kind: "RUECKLASTSCHRIFT", text: `RETOURE AM04 ${String(line["end_to_end"] ?? end)}`, name: "Cem Gul", sum: -63_50, of: 60_00, charge: 3_50, end: String(line["end_to_end"] ?? end), mandate: String(line["mandate_reference"] ?? "") }], "2027-02-18");
      const now = await settled();
      const list = beside(now, "2027-02-18");
      const offered = [...(list?.onlyBank ?? [])].map((l) => l.cents);
      const charges = (list?.charges ?? []).map((c) => c.cents);
      // The bank took 63.50. The book has 60.00 of it; what is offered to be written must be 3.50.
      const inBook = now.entries.filter((e) => e.day === "2027-02-17").reduce((n, e) => n + e.cents, 0);
      expect(inBook + offered.reduce((n, x) => n + x, 0) + charges.reduce((n, x) => n + x, 0)).toBe(-63_50);
    });
  });

