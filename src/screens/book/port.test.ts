/** The book on the made-up club, through the port its pages use: every step once, whoever presses twice, and to the cent. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SAMPLE_PEOPLE } from "../../data/sample/index.ts";
import { str, yes, type Row } from "../../data/rows.ts";
import type { World } from "../../data/world.ts";
import { sampleStaff } from "../../staff/sample.ts";
import type { StaffPort } from "../../staff/port.ts";
import { cents } from "../../staff/ports/money.ts";
import { evening } from "../money/testing/evening.ts";
import { losing } from "../money/testing/slow.ts";
import {
  accountsOf, bankShows, beside, betweenCategory, checksOf, closeMonth, closeYear, dayOfRight, entriesOf, issue, lastGift, lastNumber, moveOver, nameGiver, noteGift, openNext, paidIn, place, putRight, readBook, readGifts, returnGift, setCounted, sort, sortBetween, sortPayout, toAuditors, unnamedGifts, waitingHalf, withdraw, withPlaced, writeBankLine, writeDown, writeMissing, type Book,
} from "../../staff/ports/book.ts";
import { halves, total, yearSheet } from "./logic/entries.ts";
import { payoutOf } from "./logic/missing.ts";
import { certifiable, numberOf } from "./logic/receipts.ts";
import { GERMAN, printedOf } from "./logic/wording.ts";

vi.setConfig({ testTimeout: 60_000 });
const fresh = evening(() => null);
let world: World;
const as = (who: string): StaffPort => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === who)!);
let murat: StaffPort;
beforeEach(async () => { ({ world } = await fresh()); murat = as("murat"); });
const book = async (port = murat, year: string | null = null): Promise<Book> => (await readBook(port, year))!;
const yearNamed = async (name: string) => String((await murat.rows("book_years")).find((y) => y["name"] === name)!["id"]);
const cat = (b: Book, name: string) => String(b.categories.find((c) => c["name"] === name)!["id"]);
const acc = (b: Book, kind: string) => String(b.accounts.find((a) => a["kind"] === kind)!["id"]);
const holds = (b: Book) => ["bank", "cash_box", "provider"].map((k) => b.now.get(acc(b, k)));
const names = { between: "Between own accounts", text: "Moved", payout: "Payout", fee: "Fee of the payment service" };
const late = (day: string) => `of ${day}`;
/** What the treasurer does with the nine lines of the evening. */
async function sorted(): Promise<Book> {
  const b = await book();
  for (const e of b.entries.filter((x) => !x.sorted)) {
    const bank = e.bankLineId === null ? null : b.bank!.get(e.bankLineId)!;
    if (bank?.text === "Auszahlung") await sortPayout(murat, b, e, { account: acc(b, "provider"), fee: payoutOf(e.cents, b.sources.payments!, 0, 0)!.fee, feeCategory: cat(b, "Office, post, bank") }, names);
    else await place(murat, e, bank === null ? e.categoryId! : cat(b, bank.text === "Entgelt Januar" ? "Office, post, bank" : bank.text === "Januar" ? "Halls and pool" : "Referees"));
  }
  return book();
}

it("writes down the fee of each payout, of two that came on one day and cost the same as well", async () => {
  const b = await book();
  const [bank, provider, category] = [acc(b, "bank"), acc(b, "provider"), cat(b, "Office, post, bank")];
  const day = b.entries.find((e) => !e.sorted)!.day;
  const lines = [];
  for (const cents of [96_00, 48_00]) lines.push(await writeDown(murat, b, { day, cents, accountId: bank, categoryId: category, text: `Payout ${String(cents)}` }, await lastNumber(murat)));
  const now = await book();
  for (let twice = 0; twice < 2; twice += 1) for (const row of lines) await sortPayout(murat, now, now.entries.find((e) => e.id === String(row["id"]))!, { account: provider, fee: 1_50, feeCategory: category }, names);
  expect((await book()).entries.filter((e) => e.text === names.fee && e.cents === -1_50)).toHaveLength(2);
});
describe("the book of the evening", () => {
  it("holds what the bank says, and names nine lines to sort", async () => {
    const b = await book();
    expect([holds(b), b.entries.filter((e) => !e.sorted).length, b.missing, b.unlike, b.unseen]).toEqual([[30_325_95, 214_30, 96_00], 9, [], [], false]);
    expect(beside(b)).toMatchObject({ from: "2027-01-09", to: "2027-02-24", difference: 0, onlyBank: [], onlyBook: [] });
  });
  it("has a line that Adminium writes while the book is read", async () => {
    // The first look at the entries comes a moment too early for the line of the bank file.
    let first = true;
    const late: StaffPort = { ...murat, rows: async (table, query) => {
      const got = await murat.rows(table, query);
      if (table !== "entries" || !first) return got;
      first = false;
      return got.filter((r) => r["file_id"] == null);
    } };
    const [b, whole] = [await book(late), await book()];
    expect([b.entries.length, b.missing, holds(b), beside(b)!.difference]).toEqual([whole.entries.length, [], holds(whole), 0]);
  });
  it("needs no second reading to show a line in its place", async () => {
    const b = await book();
    const line = b.entries.find((e) => !e.sorted && e.bankLineId !== null && e.cents < 0)!;
    await place(murat, line, cat(b, "Repairs"));
    expect(withPlaced(b, new Map([[line.id, cat(b, "Repairs")]])).entries).toEqual((await book()).entries);
    expect(withPlaced(b, new Map())).toBe(b);
  });
  it("is closed for last year, and agrees with its statements", async () => {
    for (const [name, sums] of [["2025", [2712_40, 192_30, 0]], ["2026", [8412_60, 214_30, 0]]] as const) {
      const b = await book(murat, await yearNamed(name));
      expect(accountsOf(b).map((a) => [a.should, a.difference])).toEqual(sums.map((s) => [s, 0]));
      const sheet = yearSheet(b.entries, b.categories);
      expect(sheet.result).toBe(total(b.entries));
    }
  });
  it("has the payout in three lines, the fee named, and nothing left at the pay service", async () => {
    const b = await sorted();
    expect([holds(b), b.entries.filter((e) => !e.sorted)]).toEqual([[30_325_95, 214_30, 0], []]);
    expect(b.entries.find((e) => e.text === names.fee)).toMatchObject({ cents: -1_65, accountId: acc(b, "provider") });
    expect(halves(b.entries, b.between)).toEqual([]);
    const sheet = yearSheet(b.entries, b.categories);
    expect([sheet.result, sheet.nowhere, sheet.underway]).toEqual([total(b.entries), [], 0]);
  });
  it("lets go of who paid by transfer once a line is sorted", async () => {
    const b = await book();
    const line = [...b.bank!.values()].find((l) => l.name === "Metzgerei Grün")!;
    const row = world.rows.get("entries")!.find((x) => String(x["bank_line_id"]) === line.id)!;
    row["text"] = "Metzgerei Grün, Spende";
    const e = (await book()).entries.find((x) => x.id === String(row["id"]))!;
    await place(murat, e, cat(b, "Gifts"));
    expect((await murat.row("entries", e.id))!["text"]).toBeNull();
  });
});

describe("money without a line", () => {
  it("is named, and written once with the tie of its row", async () => {
    const one = (await murat.rows("entries", { where: [{ column: "payment_id", op: "not_null" }] }))[0]!;
    world.rows.set("entries", world.rows.get("entries")!.filter((e) => e["id"] !== one["id"]));
    const b = await book();
    expect(b.missing.map((m) => [m.link, m.id, m.cents])).toEqual([["payment_id", String(one["payment_id"]), cents(one["amount"])]]);
    expect(beside(b)!.difference).toBe(cents(one["amount"]));
    await writeMissing(murat, b, b.missing[0]!, late);
    await writeMissing(murat, b, b.missing[0]!, late);
    const now = await book();
    expect([now.missing, now.entries.filter((e) => e.from?.id === String(one["payment_id"]) && e.from.link === "payment_id").length]).toEqual([[], 1]);
  });
  it("on the bank's list is written once, to sort", async () => {
    const line = (await murat.rows("bank_lines")).find((l) => l["text"] === "Januar")!;
    world.rows.set("entries", world.rows.get("entries")!.filter((e) => e["bank_line_id"] !== line["id"]));
    const b = await book();
    const [only] = beside(b)!.onlyBank;
    expect([beside(b)!.difference, only!.cents]).toEqual([-480_00, -480_00]);
    await writeBankLine(murat, b, only!, late);
    await writeBankLine(murat, b, only!, late);
    expect([beside(await book())!.difference, (await book()).entries.filter((e) => e.bankLineId === only!.id).map((e) => e.sorted)]).toEqual([0, [false]]);
  });
});

describe("a line by hand", () => {
  const nets = (b: Book) => ({ day: "2027-03-01", cents: -28_50, accountId: acc(b, "cash_box"), categoryId: cat(b, "Balls, suits, instruments"), text: "Football nets" });
  it("is written once, though the first answer never came", async () => {
    const b = await book();
    const above = await lastNumber(murat);
    await expect(writeDown(losing(murat, "entries"), b, nets(b), above)).rejects.toThrow();
    const row = await writeDown(murat, b, nets(b), above);
    expect((await entriesOf(murat, String(b.year["id"]))).filter((e) => e.text === "Football nets").map((e) => e.id)).toEqual([String(row["id"])]);
  });
  it("is two where somebody bought the same twice", async () => {
    const b = await book();
    await writeDown(murat, b, nets(b), await lastNumber(murat));
    await writeDown(murat, b, nets(b), await lastNumber(murat));
    expect((await book()).now.get(acc(b, "cash_box"))).toBe(214_30 - 57_00);
  });
});

describe("money between the club's accounts", () => {
  it("is one line in the box, and the bank's own line is its other half", async () => {
    const b = await sorted();
    const one = { from: acc(b, "cash_box"), to: acc(b, "bank"), day: "2027-03-01", cents: 150_00, text: "Box to bank", key: "move-a" };
    await moveOver(murat, b, one, names);
    await moveOver(murat, b, one, names);
    const [half] = halves((await book()).entries, b.between);
    expect([half!.cents, half!.list.length]).toEqual([-150_00, 1]);
    const line = await murat.save("bank_lines", { account_id: acc(b, "bank"), day: "2027-03-01", amount: "150.00", text: "Bareinzahlung", mark: "x-1", state: "new" });
    const row = await murat.save("entries", { year_id: b.year["id"], account_id: acc(b, "bank"), day: "2027-03-01", amount: "150.00", bank_line_id: line["id"], sorted: false });
    const now = await book();
    const mine = now.entries.find((e) => e.id === String(row["id"]))!;
    await sortBetween(murat, now, mine, { key: waitingHalf(mine, halves(now.entries, now.between))! }, names);
    const done = await book();
    expect([halves(done.entries, done.between), total(done.entries) - total(b.entries)]).toEqual([[], 0]);
  });
  it("makes its category once", async () => { const id = await betweenCategory(murat, "x"); expect([await betweenCategory(murat, "x"), (await murat.rows("categories")).filter((c) => c["area"] === "between_own").length]).toEqual([id, 1]); });
});

describe("putting right", () => {
  it("leaves the wrong line, takes it back with a reason and writes the right one, once", async () => {
    const b = await sorted();
    const wrong = b.entries.find((e) => e.cents === -480_00)!;
    const right = { cents: -48_00, accountId: wrong.accountId!, categoryId: wrong.categoryId!, text: "Hall, January" };
    await expect(putRight(losing(murat, "entries", { at: 2 }), b, wrong, right, "a nought too many")).rejects.toThrow();
    await putRight(murat, b, wrong, right, "a nought too many");
    await putRight(murat, b, wrong, right, "a nought too many");
    const now = await book();
    const back = now.entries.filter((e) => e.correctsId === wrong.id);
    expect([now.entries.find((e) => e.id === wrong.id)!.cents, back.map((e) => [e.cents, e.text, e.day]), now.entries.filter((e) => e.correctsId === back[0]!.id).map((e) => [e.cents, e.text])]).toEqual([-480_00, [[480_00, "a nought too many", "2027-03-01"]], [[-48_00, "Hall, January"]]]);
    expect(now.now.get(wrong.accountId!)).toBe(30_325_95 + 432_00);
  });
  it("puts a line of a closed year right in the open one", async () => {
    const b = await book(murat, await yearNamed("2025"));
    expect(dayOfRight(b)).toMatchObject({ day: "2027-03-01", year: { name: "2027" } });
    await putRight(murat, b, b.entries[0]!, null, "never paid");
    expect((await book(murat, await yearNamed("2025"))).entries.length).toBe(b.entries.length);
  });
});

describe("a month", () => {
  it("once closed takes nothing and lets nothing go, though a page asks", async () => {
    const b = await sorted();
    await closeMonth(murat, b, "2027-01", "Closed");
    const [january, february] = ["2027-01", "2027-02"].map((m) => b.entries.find((e) => e.day.startsWith(m) && e.from === null)!);
    for (const [entry, patch] of [[january!, { text: "x" }], [january!, { day: "2027-02-20" }], [february!, { day: "2027-01-20" }]] as const) await expect(murat.update("entries", entry.id, patch)).rejects.toThrow();
    // Adminium's own line for money of a closed month is not written, and the money itself is noted all the same.
    await noteGift(murat, { person: String((await murat.rows("people"))[0]!["id"]), day: "2027-01-20", cents: 5_00, way: "cash_counted", purpose: null }, 0);
    const now = await book();
    expect([now.missing.map((x) => [x.link, x.day, x.cents]), now.entries.length]).toEqual([[["donation_id", "2027-01-20", 5_00]], b.entries.length]);
    await writeMissing(murat, now, now.missing[0]!, late);
    expect((await book()).entries.find((e) => e.cents === 5_00)).toMatchObject({ day: "2027-03-01", text: "of 2027-01-20" });
  });
  it("is made and closed for a year that was made without its months", async () => {
    const b = await sorted();
    world.rows.set("book_months", world.rows.get("book_months")!.filter((m) => !String(m["name"]).startsWith("2027")));
    for (const e of world.rows.get("entries")!) if (String(e["day"]).startsWith("2027")) e["month_id"] = null;
    await closeMonth(murat, await book(), "2027-01", "Closed");
    const now = await book();
    expect([now.shut, now.months.length]).toEqual(["2027-01-31", 12]);
    await expect(murat.update("entries", b.entries[0]!.id, { text: "x" })).rejects.toThrow();
  });
  it("closes after its last line is sorted, and takes nothing more", async () => {
    await expect(closeMonth(murat, await book(), "2027-01", "x")).rejects.toThrow("not ready");
    const b = await sorted();
    expect(checksOf(b, "2027-01").ok).toBe(true);
    await expect(closeMonth(murat, b, "2027-02", "x")).rejects.toThrow("not ready");
    await closeMonth(murat, b, "2027-01", "January is closed");
    await closeMonth(murat, b, "2027-01", "January is closed");
    const now = await book();
    expect([now.shut, now.closed.get("2027-01")!.held, now.entries.length, holds(now)]).toEqual(["2027-01-31", "January is closed", b.entries.length, holds(b)]);
    await expect(writeDown(murat, now, { day: "2027-01-20", cents: -1, accountId: acc(now, "cash_box"), categoryId: cat(now, "Repairs"), text: "late" }, await lastNumber(murat))).rejects.toThrow("closed");
    expect(dayOfRight(now)!.day).toBe("2027-03-01");
    // The bank's list was read up to 24 February: the last days of that month are still unknown.
    expect(checksOf(now, "2027-02")).toMatchObject({ listRead: false, ok: false, quiet: true });
    // Nothing came after it: the treasurer has seen the balance of the last day at the bank.
    await bankShows(murat, now, "2027-02-28");
    await bankShows(murat, await book(), "2027-02-20");
    const seen = await book();
    expect([String(seen.main!["list_until"]).slice(0, 10), checksOf(seen, "2027-02").ok, beside(seen)!.agrees]).toEqual(["2027-02-28", true, true]);
  });
});

describe("the year", () => {
  it("goes on into the next with what was counted, and is shut by the board alone", async () => {
    const id = await yearNamed("2026");
    const petra = as("petra");
    let b = await book(petra, id);
    await setCounted(petra, id, acc(b, "cash_box"), 210_00, "4.30 missing since the club evening");
    b = await book(petra, id);
    expect(accountsOf(b).find((a) => a.account["kind"] === "cash_box")).toMatchObject({ should: 214_30, is: 210_00, difference: -4_30 });
    // The new year is begun with it at once, though the old one is still open.
    expect((await book()).openings.get(acc(b, "cash_box"))).toBe(210_00);
    await expect(closeYear(murat, b)).rejects.toThrow();
    await expect(closeYear(petra, await book(petra, await yearNamed("2027"))), "the one before it is still open").rejects.toThrow("not ready");
    await closeYear(petra, b);
    await closeYear(petra, b);
    expect([(await petra.row("book_years", id))!["state"], (await book()).openings.get(acc(b, "cash_box"))]).toEqual(["closed", 210_00]);
    await expect(murat.save("entries", { year_id: id, account_id: acc(b, "cash_box"), day: "2026-12-31", amount: "1.00", sorted: true })).rejects.toThrow();
    await expect(sort(murat, b.entries[0]!.id, cat(b, "Repairs"))).rejects.toThrow();
  });
  it("cannot be shut with a line unsorted", async () => {
    const petra = as("petra");
    await toAuditors(petra, await yearNamed("2027"));
    await expect(petra.update("book_years", await yearNamed("2027"), { state: "closed" })).rejects.toThrow();
  });
  it("opens the one after it once", async () => {
    const petra = as("petra");
    const b = await book(petra);
    const [a, again] = [await openNext(petra, b), await openNext(petra, await book(petra, String(b.year["id"])))];
    expect([a["name"], a["id"], (await petra.rows("settings"))[0]!["open_year_id"]]).toEqual(["2028", again["id"], a["id"]]);
    expect((await readBook(petra, String(a["id"])))!.openings.get(acc(b, "bank"))).toBe(30_325_95);
  });
});

describe("the auditor", () => {
  it("reads the lines of the year, no names, no bank details, and changes nothing", async () => {
    const ruth = as("ruth");
    const b = await book(ruth, await yearNamed("2026"));
    expect([accountsOf(b).map((a) => a.difference), b.people.size, b.sources.payments, b.sources.gifts, b.sources.returned]).toEqual([[0, 0, 0], 0, null, null, null]);
    for (const l of await ruth.rows("bank_lines")) expect([l["name"], l["text"], l["details"], l["mark"]].filter((x) => x != null)).toEqual([]);
    expect((await ruth.rows("book_years")).map((y) => y["name"])).toEqual(["2026"]);
    await expect(ruth.update("entries", b.entries[0]!.id, { text: "x" })).rejects.toThrow();
    await expect(ruth.rows("donations")).rejects.toThrow();
  });
});

describe("a gift", () => {
  const giver = async (last: string): Promise<Row> => (await murat.rows("people")).find((p) => p["last_name"] === last)!;
  it("is noted once, though the first answer never came", async () => {
    const one = { person: String((await giver("Lang"))["id"]), day: "2027-03-01", cents: 25_00, way: "cash_counted" as const, purpose: null };
    const above = await lastGift(murat);
    await expect(noteGift(losing(murat, "donations"), one, above)).rejects.toThrow();
    await noteGift(murat, one, above);
    expect((await murat.rows("donations")).filter((g) => cents(g["amount"]) === 25_00).length).toBe(1);
  });
  it("from the bank's list gets its giver, and stands in the book once", async () => {
    const b = await sorted();
    const line = await murat.save("bank_lines", { account_id: acc(b, "bank"), day: "2027-02-20", amount: "75.00", name: "D. Lang", text: "Spende", mark: "x-2", state: "matched" });
    const row = await murat.save("entries", { year_id: b.year["id"], account_id: acc(b, "bank"), category_id: cat(b, "Gifts"), day: "2027-02-20", amount: "75.00", bank_line_id: line["id"], sorted: true });
    const all = await readGifts(murat);
    expect(unnamedGifts(all.entries, all.gifts).filter((e) => e.id === String(row["id"])).length).toBe(1);
    const e = (await book()).entries.find((x) => x.id === String(row["id"]))!;
    const one = { person: String((await giver("Lang"))["id"]), day: e.day, cents: e.cents, way: "bank" as const, purpose: null };
    const gift = await nameGiver(murat, e, one);
    await nameGiver(murat, e, one);
    const done = await book();
    expect(done.entries.filter((x) => x.from?.id === String(gift["id"]) && x.from.link === "donation_id").map((x) => x.cents)).toEqual([]);
    expect(cents(gift["amount"])).toBe(75_00);
    expect([done.now.get(acc(b, "bank")), beside(done)!.difference]).toEqual([30_325_95 + 75_00, 0]);
  });
});

describe("a receipt", () => {
  const waiting = async () => { const all = await readGifts(murat); const lang = [...all.people.values()].find((p) => p["last_name"] === "Lang")!; return { all, lang, gifts: certifiable(all.gifts, String(lang["id"]), "2027") }; };
  const paper = (who: Row, form = "de_single"): Row => ({ person_id: who["id"], name: str(who["name"]), address: "Ahornallee 21, 99999 Ahornfeld", form, settings_id: 1, printed: printedOf(world.rows.get("settings")![0]!, "de_single", 50_00, "Murat Aydin", GERMAN.office) });
  it("takes one number however often it is pressed, and none is left out", async () => {
    const { lang, gifts } = await waiting();
    expect(gifts.length).toBe(1);
    const ids = gifts.map((g) => String(g["id"]));
    await expect(issue(losing(murat, "receipts"), paper(lang), ids)).rejects.toThrow();
    const made = await issue(murat, paper(lang), ids);
    const again = await issue(murat, paper(lang), ids);
    expect([made["id"], made["state"], numberOf(made, "2027-03-01"), cents(made["total"])]).toEqual([again["id"], "issued", "Z-2027-0003", 50_00]);
    await expect(murat.update("receipts", String(made["id"]), { name: "Somebody else" })).rejects.toThrow();
    await expect(murat.remove("receipts", String(made["id"]))).rejects.toThrow();
  });
  it("is withdrawn with its reason, kept with its sum, and its gift can stand on a new one", async () => {
    const { lang, gifts } = await waiting();
    const ids = gifts.map((g) => String(g["id"]));
    const made = await issue(murat, paper(lang), ids);
    await expect(returnGift(murat, ids[0]!, "2027-03-01", null)).rejects.toThrow();
    await withdraw(murat, String(made["id"]), "wrong address");
    await withdraw(murat, String(made["id"]), "wrong address");
    const [line] = await murat.rows("receipt_lines", { where: [{ column: "receipt_id", op: "eq", value: made["id"] }] });
    expect([(await murat.row("receipts", String(made["id"])))!, line!]).toMatchObject([{ state: "withdrawn", reason: "wrong address", number_seq: 3 }, { donation_id: null, day: "2027-01-30" }]);
    expect(cents(line!["amount"])).toBe(50_00);
    const next = await issue(murat, paper(lang), ids);
    expect(numberOf(next, "2027-03-01")).toBe("Z-2027-0004");
    await withdraw(murat, String(next["id"]), "sent back");
    await returnGift(murat, ids[0]!, "2027-03-01", null);
    expect((await murat.row("donations", ids[0]!))!["state"]).toBe("returned");
  });
});

describe("a statement of fees", () => {
  it("shows what the service gave back on the day it did, not on the day of the payment", async () => {
    const payment = (await murat.rows("payments")).find((p) => !yes(p["voided"]) && cents(p["amount"]) > 0 && cents(p["refunded"]) === 0)!;
    const row = world.rows.get("payments")!.find((p) => p["id"] === payment["id"])!;
    row["refunded"] = 25;
    const event = { ...payment, id: "99001", payment_id: payment["id"], kind: "refund", day: "2027-02-27", amount: 20, into_book: -20 };
    world.rows.get("money_events")!.push(event);
    const back = (await paidIn(murat, String(payment["payer_id"]), "2027")).filter((p) => p.way === "refund").map((p) => [p.day, p.cents]);
    expect(back.sort()).toEqual([["2027-02-27", -20_00], [String(payment["paid_on"]).slice(0, 10), -5_00]].sort());
  });
  it("adds up to what the bills say was paid", async () => {
    const bills = await murat.rows("bills");
    const paid = new Map<string, number>();
    for (const b of bills) paid.set(String(b["payer_id"]), (paid.get(String(b["payer_id"])) ?? 0) + cents(b["paid"]));
    const some = [...paid].filter(([, sum]) => sum > 0).slice(0, 12);
    for (const [who, sum] of some) expect([who, (await paidIn(murat, who, "2027")).reduce((n, p) => n + p.cents, 0)]).toEqual([who, sum]);
  });
});
