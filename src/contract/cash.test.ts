/** The book at its edges: cash given back, receipts withdrawn, the minutes after New Year on a server that runs on UTC, two years open at once. */
import { beforeAll, describe, expect, it } from "vitest";

import { num, type Row } from "../data/rows.ts";
import { printedOf } from "../screens/book/logic/wording.ts";
import { yearChecks } from "../screens/book/logic/closing.ts";
import { monthRows } from "../screens/book/logic/entries.ts";
import { accountsOf, closeYear, heldOn, issue, keepCash, lastGift, lastNumber, moveToYear, noteGift, openNext, place, readBook, returnGift, setCounted, setOpening, sort, toAuditors, withdraw, writeDown, type Book } from "../staff/ports/book.ts";
import { announce, cents, correct, day, noteRefund, pay, preview, readyForLook, refundPaid, saveRun } from "../staff/ports/money.ts";
import { refusalOf, today, type StaffPort } from "../staff/port.ts";
import { clubOn, until, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

// A container runs on UTC. A machine on Berlin time hides the fault of the day; the server takes this over from here.
process.env["TZ"] = "UTC";

const refused = async (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: unknown) => refusalOf(e)?.code ?? String(e));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "cash", { staff: ["treasurer", "board"] });
    const H1 = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
    const who: Record<string, { person: Row; member: Row }> = {};
    let murat: StaffPort;
    let petra: StaffPort;
    let box = "";
    let y26: Row;
    const bank = () => String(co.at.bank["id"]);
    const on = async (at: string): Promise<void> => {
      if (at !== "") await co.later(Date.parse(at));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    const book = async (year: unknown = co.at.year["id"], port = murat): Promise<Book> => (await readBook(port, String(year)))!;
    const settled = (year: unknown = co.at.year["id"]): Promise<Book> => until(async () => { const b = await book(year); return b.missing.length === 0 ? b : null; }, "the lines Adminium writes", 60_000, 500);
    const billOf = async (name: string): Promise<Row> => (await murat.rows("bills", { where: [{ column: "payer_id", op: "eq", value: who[name]!.person["id"] }] }))[0]!;
    const hand = async (b: Book, d: string, sum: number, account = bank()): Promise<Row> => writeDown(murat, b, { day: d, cents: sum, accountId: account, categoryId: String(co.at.fees["id"]), text: `By hand ${d} ${sum}` }, await lastNumber(murat));

    beforeAll(async () => {
      for (const [first, last] of [["Ada", "Berg"], ["Bo", "Falk"], ["Cem", "Gul"]] as const) who[first] = await co.join(first, last, "1984-03-01", { mail: first.toLowerCase(), person: { street: "Weg 1", zip: "12345", town: "Ahornfeld" } });
      await on("");
      await keepCash(murat, await book(), true, "Cash box");
      box = String((await murat.rows("accounts")).find((a) => a["kind"] === "cash_box")!["id"]);
      await setOpening(murat, String(co.at.year["id"]), bank(), 0);
      await setOpening(murat, String(co.at.year["id"]), box, 0);
      const run = String((await saveRun(murat, H1, await preview(murat, { term: H1.term, dueOn: H1.dueOn })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
    }, 600_000);

    it("money given back out of the cash box leaves the cash box", async () => {
      const bill = String((await billOf("Ada"))["id"]);
      await pay(murat, bill, "60.00", "till", box, crypto.randomUUID());
      await correct(murat, { bill, amount: -20_00, text: "Joined in March" }, crypto.randomUUID());
      const before = await settled();
      expect([heldOn(before, "9999").get(box), heldOn(before, "9999").get(bank()) ?? 0]).toEqual([60_00, 0]);
      // What the page "Who is behind" does: "Pay back", then "Paid back". It asks for no account and no day.
      const refund = await noteRefund(murat, bill, 20_00, "Paid too much", crypto.randomUUID());
      await refundPaid(murat, String(refund["id"]), today(murat));
      const after = await until(async () => { const b = await book(); return b.entries.length > before.entries.length ? b : null; }, "the line of the refund", 60_000, 500);
      expect(heldOn(after, "9999").get(box)).toBe(40_00);
    });

    it("what is taken out again before Adminium has written its line gets both lines", async () => {
      const lines = async (link: string, id: unknown) => (await co.rows("entries")).filter((e) => String(e[link]) === String(id)).map((e) => cents(e["amount"]));
      const gift = await noteGift(murat, { person: String(who["Cem"]!.person["id"]), day: "2027-01-02", cents: 5_00, way: "bank", purpose: "Youth" }, await lastGift(murat));
      await returnGift(murat, String(gift["id"]), today(murat), null);
      await pay(murat, String((await billOf("Cem"))["id"]), "7.00", "till", box, crypto.randomUUID());
      const paid = (await murat.rows("payments")).find((p) => cents(p["amount"]) === 7_00)!;
      await co.set("payments", paid["id"], { voided: true });
      await settled();
      expect([await lines("donation_id", gift["id"]), await lines("donation_back_id", gift["id"]), await lines("payment_id", paid["id"]), await lines("voided_id", paid["id"])]).toEqual([[5_00], [-5_00], [7_00], [-7_00]]);
    });

    it("receipts are numbered without a gap, whatever was withdrawn, and a gift on one can't be sent back", async () => {
      await petra.update("settings", String((await murat.rows("settings"))[0]!["id"]), { tax_office: "Musterstadt", tax_number: "99/999/99999", tax_notice_kind: "exempt", tax_notice_on: "2025-06-17", purposes_text: "Sport", receipt_wording_checked_on: today(murat), receipt_wording_checked_by: "Tax adviser" });
      const settings = (await murat.rows("settings"))[0]!;
      const gifts: Row[] = [];
      for (const [i, sum] of [50_00, 75_50, 1_234_56].entries()) gifts.push(await noteGift(murat, { person: String(who["Cem"]!.person["id"]), day: `2027-01-0${i + 3}`, cents: sum, way: "bank", purpose: "Youth" }, await lastGift(murat)));
      const write = (g: Row) => issue(murat, { person_id: who["Cem"]!.person["id"], name: "Cem Gul", address: "Weg 1, 12345 Ahornfeld", settings_id: settings["id"], form: "de_single", printed: printedOf(settings, "de_single", cents(g["amount"]), "Murat", "treasurer") } as Row, [String(g["id"])]);
      const out = [];
      for (const g of gifts) out.push(await write(g));
      expect(await refused(returnGift(murat, String(gifts[0]!["id"]), today(murat), null))).not.toBe("taken");
      await withdraw(murat, String(out[0]!["id"]), "The gift was sent back");
      expect(await refused(returnGift(murat, String(gifts[0]!["id"]), today(murat), null))).toBe("taken");
      await withdraw(murat, String(out[1]!["id"]), "Wrong address");
      await write(gifts[1]!);
      const all = (await murat.rows("receipts")).map((r) => num(r["number_seq"]));
      expect([...all].sort((a, b) => a! - b!)).toEqual(all.map((_, i) => i + Math.min(...(all as number[]))));
    });

    it("on a server that runs on UTC a payment half an hour after midnight on New Year's Day in Berlin is money of the new year", async () => {
      await on("2027-12-31T23:20:00Z");
      expect(today(murat)).toBe("2028-01-01");
      await pay(murat, String((await billOf("Bo"))["id"]), "60.00", "bank", bank(), crypto.randomUUID());
      const paid = (await murat.rows("payments")).find((p) => cents(p["amount"]) === 60_00 && p["method"] === "bank")!;
      expect(day(paid["paid_on"])).toBe("2028-01-01");
    });

    it("with two years open the older one is closed first, and each year begins with what the one before ended with", async () => {
      // 2026 was opened late, to bring it in, and waits for the meeting; 2027 is over, too.
      y26 = await co.make("book_years", { name: "2026", from_on: "2026-01-01", to_on: "2026-12-31" });
      for (const m of monthRows("2026-01-01", "2026-12-31")) await co.make("book_months", { year_id: y26["id"], ...m });
      await setOpening(murat, String(y26["id"]), bank(), 500_00);
      await hand(await book(y26["id"]), "2026-06-01", 100_00);
      await hand(await settled(), "2027-06-01", 1_000_00);
      for (const e of (await settled()).entries.filter((x) => !x.sorted)) await (e.from !== null ? sort(murat, e.id) : place(murat, e, String(co.at.fees["id"])));
      const next = await openNext(murat, await book());
      // The payment of New Year's Day belongs to the next year: the page says so, and moves it.
      for (const e of (await book()).entries.filter((x) => !x.fits)) await moveToYear(murat, e.id, String(next["id"]));
      const count = async (id: unknown) => { const b = await book(id); for (const l of accountsOf(b)) await setCounted(murat, String(id), l.id, l.should, null); return accountsOf(await book(id)).find((l) => l.id === bank())!.is!; };
      const checks = (b: Book) => yearChecks(b.year, b.years, b.entries, accountsOf(b), { missing: b.missing, unseen: b.unseen, between: b.between, accounts: b.accounts, openings: b.openings, today: b.today });
      const opening = async (id: unknown) => cents((await murat.rows("year_balances")).find((r) => String(r["year_id"]) === String(id) && String(r["account_id"]) === bank())?.["opening"]);
      await setOpening(murat, String(co.at.year["id"]), bank(), 600_00);
      await count(co.at.year["id"]);
      await toAuditors(murat, String(co.at.year["id"]));
      await on("");
      const early = await book(co.at.year["id"], petra);
      expect([checks(early).ready, checks(early).before?.["name"]]).toEqual([false, "2026"]);
      await expect(closeYear(petra, early)).rejects.toThrow();

      const end26 = await count(y26["id"]);
      expect(end26).toBe(600_00);
      await toAuditors(murat, String(y26["id"]));
      const p26 = await book(y26["id"], petra);
      expect(checks(p26)).toMatchObject({ ready: true, before: null });
      await closeYear(petra, p26);
      expect(await opening(co.at.year["id"])).toBe(end26);

      const end27 = await count(co.at.year["id"]);
      const p27 = await book(co.at.year["id"], petra);
      expect(checks(p27)).toMatchObject({ ready: true, before: null });
      await closeYear(petra, p27);
      expect(await opening(next["id"])).toBe(end27);
    });
  });
