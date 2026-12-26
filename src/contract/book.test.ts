/**
 * Gifts and the cash book on a real Adminium, through what their pages call: as the treasurer, a second treasurer, the board, the
 * auditor and a member. Adminium writes the lines of payments, files and gifts itself; the bank's list brings the rest, and each
 * account holds what the bank says.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { str, type Row } from "../data/rows.ts";
import { KEY } from "../manifest/build.ts";
import { countOf } from "../screens/book/logic/count.ts";
import { halves, monthRows, total, yearSheet } from "../screens/book/logic/entries.ts";
import { payoutOf } from "../screens/book/logic/missing.ts";
import { certifiable, hurdles, numberOf, thingOf } from "../screens/book/logic/receipts.ts";
import { GERMAN, printedOf, readPrinted } from "../screens/book/logic/wording.ts";
import { answerOf } from "../screens/money/logic/answers.ts";
import { bankAccounts, keep, readFor, readUntil, type Answer, type Found } from "../screens/money/logic/bank.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { losing } from "../screens/money/testing/slow.ts";
import { liveStaff } from "../staff/live.ts";
import { refusalOf, type StaffPort } from "../staff/port.ts";
import {
  accountsOf, addPhoto, beside, checksOf, closeMonth, closeYear, heldOn, issue, keepCash, lastGift, lastNumber, letRead, moveOver, nameGiver, noteGift, openNext, paidIn, place, putRight, readBook, readGifts, returnGift, saveGiver, setCounted, setOpening, sort, sortBetween, sortPayout, toAuditors, unnamedGifts, usualCategories, waitingHalf, withdraw, writeCharge, writeDown, writeMissing, type Book, type Entry,
} from "../staff/ports/book.ts";
import { announce, cents, makeFiles, preview, readyForLook, saveRun, textOf, uploaded } from "../staff/ports/money.ts";
import { clubOn, IBANS, until, why } from "../testing/club.ts";
import { Caller, ENGINES, ok } from "../testing/contract-harness.ts";

const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const german = (c: number): string => `${c < 0 ? "-" : ""}${String(Math.floor(Math.abs(c) / 100))},${String(Math.abs(c) % 100).padStart(2, "0")}`;
interface Booked { day: string; kind: string; text: string; name?: string; sum: number; mandate?: string; end?: string; batch?: string; of?: number; charge?: number }
const csv = (list: readonly Booked[]): Uint8Array =>
  new TextEncoder().encode([HEAD, ...list.map((b) => {
    const d = `${b.day.slice(8, 10)}.${b.day.slice(5, 7)}.${b.day.slice(2, 4)}`;
    return [IBANS[0], d, d, b.kind, b.text, "", b.mandate ?? "", b.end ?? "", b.batch ?? "", b.of === undefined ? "" : german(b.of), b.charge === undefined ? "" : german(b.charge), b.name ?? "", "", "", german(b.sum), "EUR", "Umsatz gebucht"];
  })].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));

const refused = async (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: unknown) => refusalOf(e)?.code ?? String(e));
/** The words the pages put into the book. */
const names = { between: "Between own accounts", text: "Moved between own accounts", payout: "Payout to the bank", fee: "Fee of the payment service" };

/** What a line says that is of a day in a closed month. */
const later = (day: string) => `of ${day}`;

/** The smallest picture there is. */
const PIXEL = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "book", { staff: ["treasurer", "board", "auditor"], online: true });
    let murat: StaffPort;
    let petra: StaffPort;
    let ruth: StaffPort;
    let second: StaffPort;
    let sven: { caller: Caller; email: string; password: string; secret: string };
    let ada: Row;
    let bo: Row;
    let shirt: Row;
    let box = "";
    let run = "";
    /** Signed in for half an hour of the server's clock at a time. */
    const on = async (day: string): Promise<void> => {
      if (day !== "") await co.later(Date.parse(`${day}T18:40:00Z`));
      for (const key of ["treasurer", "board", "auditor"] as const) await co.again(key);
      [murat, petra, ruth] = [await co.portOf("treasurer"), await co.portOf("board"), await co.portOf("auditor")];
      await sven.caller.signInWithCode(sven.email, sven.password, sven.secret, co.now(), KEY);
      const load = async () => parseStaffConfig(ok(await sven.caller.get(`/apps/${KEY}/staff/surface-config.json`)));
      second = (await liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, sven.caller.fetcher()))!;
    };
    const book = async (port = murat, year: string | null = String(co.at.year["id"])): Promise<Book> => (await readBook(port, year))!;
    const cat = (b: Book, name: string): string => String(b.categories.find((c) => c["name"] === name)!["id"]);
    const bank = () => String(co.at.bank["id"]);
    const online = () => String(co.at.online["id"]);
    const holds = (b: Book) => [bank(), box, online()].map((a) => b.now.get(a) ?? 0);
    /** Until Adminium has written what it writes by itself. */
    const settled = (port = murat): Promise<Book> => until(async () => { const b = await book(port); return b.missing.length === 0 ? b : null; }, "the lines Adminium writes", 60_000, 500);
    /** The bank's list, read and kept as its page does, each line by the answer it is offered; what is no fee goes into the book. */
    const readList = async (list: readonly Booked[], to: string, port = murat): Promise<string[]> => {
      const club = (await port.rows("settings"))[0]!;
      const got = await readFor(port, csv(list), await bankAccounts(port, club));
      if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
      const answers = got.read.found.map((found): { found: Found; answer: Answer } => {
        const p = found.proposal;
        if (p.kind === "returned") return { found, answer: { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next: "later" } };
        // Whole, but not quite sure: the treasurer says yes.
        if (p.kind === "bills" && p.leftCents === 0) return { found, answer: { do: "pay", parts: p.parts } };
        return { found, answer: answerOf(found, new Map()) ?? { do: "entry" } };
      });
      await keep(port, answers, { club, account: got.account, words: { returned: (day) => `The debit came back on ${day}`, tooMuch: "Paid too much" } });
      await readUntil(port, got.account, to);
      return answers.map((a) => a.answer.do);
    };
    /** One bank file of every bill that waits for one, taken to the bank. */
    const fileOfAll = async (): Promise<Row> => {
      const [file] = await makeFiles(murat, "2027-02-15", (await readyFor(murat, { run }))!.bills, { lead: "Fees", run });
      const text = await textOf(murat, String(file!["id"]));
      if (!text.ok) throw new Error(JSON.stringify(text).slice(0, 600));
      await uploaded(murat, String(file!["id"]), text.fingerprint);
      return file!;
    };
    const lineOf = (b: Book, text: string): Entry => b.entries.find((e) => e.bankLineId !== null && b.bank!.get(e.bankLineId)?.text === text)!;
    const JANUARY: Booked[] = [
      { day: "2027-01-12", kind: "GUTSCHR. UEBERWEISUNG", text: "Beitrag", name: "Ada Berg", sum: 60_00 },
      { day: "2027-01-13", kind: "ONLINE-UEBERWEISUNG", text: "Halle Januar", name: "Sporthalle", sum: -480_00 },
      { day: "2027-01-14", kind: "GUTSCHR. UEBERWEISUNG", text: "Spende", name: "Dora Lang", sum: 50_00 },
      { day: "2027-01-20", kind: "GUTSCHR. UEBERWEISUNG", text: "Auszahlung", name: "Pay service", sum: 23_40 },
      { day: "2027-01-21", kind: "BARGELDEINZAHLUNG", text: "Bareinzahlung", name: "", sum: 100_00 },
      { day: "2027-01-29", kind: "ENTGELTABSCHLUSS", text: "Entgelt Januar", sum: -7_00 },
    ];

    beforeAll(async () => {
      const made = ok(await co.root.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles.find((r) => r.name === "Treasurer")!;
      const [email, password] = [`second.${engine}@club-proof.dev`, `${crypto.randomUUID()}Aa1!`];
      const invited = ok(await co.root.post<{ invite: { token: string } }>("/api/v1/users", { email, name: "second person", roleIds: [made.id] }), 201);
      ok(await new Caller(co.base, { origin: co.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
      const caller = new Caller(co.base, { origin: co.base });
      await caller.signInToScreens(email, password, KEY);
      sven = { caller, email, password, secret: await caller.setUpSecondFactor(password, co.now()) };
      ({ person: ada } = await co.join("Ada", "Berg", "1984-03-01", { mail: "ada" }));
      ({ person: bo } = await co.join("Bo", "Falk", "1990-01-01", { mail: "bo" }));
      await on("");
    }, 600_000);

    it("keeps January: fees, a hall, a gift, a payout, cash, and closes with what the bank says", async () => {
      // Bills of 60.00 each: Ada pays by transfer, Bo by debit.
      await co.mandate(bo);
      const days = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
      run = String((await saveRun(murat, days, await preview(murat, days)))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      await co.left("notice", 1);
      // Card money of another bill: it lies at the pay service, less its fee.
      const extra = await co.make("fee_runs", { title: "Club shirts", term: "2027", due_on: "2027-02-15", file_from: "2027-02-15", file_until: "2027-02-15", payers_wanted: 1, wanted: "24.00" });
      const part = await co.make("fee_run_parts", { run_id: extra["id"], part_no: 1 });
      shirt = await co.make("bills", { part_id: part["id"], payer_id: ada["id"], way: "transfer", due_on: "2027-02-15" }, { dues: [{ member_id: (await co.find("members", (m) => String(m["person_id"]) === String(ada["id"])))["id"], text: "Club shirt", amount: "24.00" }] });
      await co.set("fee_runs", extra["id"], { state: "checked" });
      await announce(petra, String(extra["id"]));
      const till = await co.checkout("bill", refOf("bill"), String(shirt["id"]), String((await co.row("bills", shirt["id"]))["link_token"]));
      ok(await till.finish("succeeds"));

      await usualCategories(murat, [{ name: "Halls and pool", area: "purpose", way: "out" }, { name: "Office, post, bank", area: "purpose", way: "out" }, { name: "Spring party", area: "taxable_business", way: "both" }, { name: "Fees", area: "purpose", way: "in" }]);
      await keepCash(murat, await book(), true, "Cash box");
      box = String((await murat.rows("accounts")).find((a) => a["kind"] === "cash_box")!["id"]);
      const year = String(co.at.year["id"]);
      await Promise.all([setOpening(murat, year, bank(), 1_000_00), setOpening(murat, year, box, 100_00), setOpening(murat, year, online(), 0)]);

      await on("2027-02-01");
      const kept = await readList(JANUARY, "2027-01-31");
      expect(kept).toEqual(["pay", "entry", "entry", "entry", "entry", "entry"]);
      // A second treasurer has the same list, and reads it too.
      expect(await readList(JANUARY, "2027-01-31", second)).toEqual([]);
      let b = await settled();
      expect([b.entries.filter((e) => e.sorted), b.entries.length, beside(b)]).toMatchObject([[], 7, { difference: 0, agrees: true }]);
      expect((await murat.rows("categories")).filter((c) => c["name"] === "Fees")).toHaveLength(1);

      // The box: counted once a day, whoever counts; 100.00 went to the bank, and the bank's own line is the other half.
      const above = await lastNumber(murat);
      const counted = countOf(b.entries, box, "2027-01-17", 85_00, b.now.get(box)!);
      const party = { day: "2027-01-17", cents: counted.fresh, accountId: box, categoryId: cat(b, "Spring party"), text: "Winter party", countDay: "2027-01-17" };
      await expect(writeDown(losing(murat, "entries"), b, party, above)).rejects.toThrow();
      await writeDown(murat, b, party, above);
      expect(await refused(writeDown(second, b, { ...party, cents: 84_00 }, await lastNumber(second)))).not.toBe("taken");
      const move = { from: box, to: bank(), day: "2027-01-21", cents: 100_00, text: names.text, key: `move-${engine}` };
      await moveOver(murat, b, move, names);
      await moveOver(second, b, move, names);
      b = await book();
      expect(halves(b.entries, b.between).map((h) => h.cents)).toEqual([-100_00]);

      const cashIn = lineOf(b, "Bareinzahlung");
      await sortBetween(murat, b, cashIn, { key: waitingHalf(cashIn, halves(b.entries, b.between))! }, names);
      const payout = lineOf(b, "Auszahlung");
      // The service that is only rehearsed names no fee: then the page asks what was kept.
      expect(payoutOf(payout.cents, b.sources.payments!, 0, 0)).toBeNull();
      const fee = 60;
      await expect(sortPayout(losing(murat, "entries", { at: 2 }), b, payout, { account: online(), fee, feeCategory: cat(b, "Office, post, bank") }, names)).rejects.toThrow();
      await sortPayout(murat, b, payout, { account: online(), fee, feeCategory: cat(b, "Office, post, bank") }, names);
      await place(murat, lineOf(b, "Halle Januar"), cat(b, "Halls and pool"));
      await place(murat, lineOf(b, "Entgelt Januar"), cat(b, "Office, post, bank"));
      await place(murat, lineOf(b, "Spende"), cat(b, "Gifts"));
      expect(checksOf(await book(), "2027-01")).toMatchObject({ ok: false });
      for (const e of b.entries.filter((x) => x.from !== null)) await sort(murat, e.id);

      b = await book();
      expect([holds(b), b.missing, b.unlike, halves(b.entries, b.between), checksOf(b, "2027-01").ok]).toEqual([[746_40, 85_00, 0], [], [], [], true]);
      expect(b.entries.filter((e) => e.text === names.fee).map((e) => e.cents)).toEqual([-60]);
      // Who paid by transfer is in no line an auditor reads.
      expect(b.entries.map((e) => e.text ?? "").join(" ")).not.toMatch(/Dora|Berg|Falk/);
      const sheet = yearSheet(b.entries, b.categories);
      expect([sheet.result, sheet.now.in, sheet.now.out, sheet.underway, sheet.nowhere]).toEqual([total(b.entries), 219_00, 487_60, 0, []]);

      // Both treasurers close it in the same moment.
      const closed = await Promise.all([murat, second].map((port) => refused(closeMonth(port, b, "2027-01", "What the accounts held"))));
      expect(closed).toEqual(["taken", "taken"]);
      b = await book();
      expect([b.shut, b.closed.get("2027-01")?.held, b.entries.filter((e) => e.cents === 0).length, holds(b)]).toEqual(["2027-01-31", "What the accounts held", 0, [746_40, 85_00, 0]]);
      await expect(writeDown(murat, b, { ...party, day: "2027-01-18", countDay: "2027-01-18" }, await lastNumber(murat))).rejects.toThrow("closed");
    });

    it("never changes a line's money: a second one puts it right, and says why", async () => {
      const b = await book();
      const wrong = b.entries.find((e) => e.cents === -480_00)!;
      for (const port of [murat, second, petra]) {
        expect(await refused(port.update("entries", wrong.id, { amount: "-48.00" }))).not.toBe("taken");
        expect(await refused(port.update("entries", wrong.id, { day: "2027-01-14" }))).not.toBe("taken");
        expect(await refused(port.remove("entries", wrong.id))).not.toBe("taken");
      }
      expect(await refused(petra.save("entries", { year_id: b.year["id"], account_id: box, day: "2027-02-01", amount: "1.00", sorted: true }))).not.toBe("taken");
      const right = { cents: -480_00, accountId: bank(), categoryId: cat(b, "Spring party"), text: "Hall for the winter party" };
      await expect(putRight(losing(murat, "entries", { at: 2 }), b, wrong, right, "It was the hall of the party")).rejects.toThrow();
      await Promise.all([murat, second].map((port) => refused(putRight(port, b, wrong, right, "It was the hall of the party"))));
      const now = await book();
      const back = now.entries.find((e) => e.correctsId === wrong.id)!;
      expect([back.cents, back.text, back.day, now.entries.filter((e) => e.correctsId === back.id).map((e) => [e.cents, e.categoryId]), holds(now), beside(now)!.agrees]).toEqual([480_00, "It was the hall of the party", "2027-02-01", [[-480_00, cat(b, "Spring party")]], holds(b), true]);
      expect(yearSheet(now.entries, now.categories).areas.map((a) => [a.area, a.in, a.out])).toContainEqual(["taxable_business", 85_00, 480_00]);
    });

    it("holds a closed month against everybody, by the page, by the API, in a file, by an undo and by Adminium's own hand", async () => {
      const b = await book();
      const year = String(co.at.year["id"]);
      const shut = b.entries.find((e) => e.day === "2027-01-13")!;
      const january = await co.row("book_months", String((await co.row("entries", shut.id))["month_id"]));
      const february = await co.find("book_months", (m) => m["name"] === "2027-02");
      expect([january["name"], january["state"], february["state"]]).toEqual(["2027-01", "closed", "open"]);
      // What stands in it, by whom and when it was last touched.
      const inIt = async () => (await co.rows("entries")).filter((e) => String(e["month_id"]) === String(january["id"])).map((e) => JSON.stringify(e)).sort();
      const before = await inIt();
      const row = (more: Row = {}): Row => ({ year_id: year, account_id: box, day: "2027-01-10", amount: "5.00", text: "Too late", sorted: true, category_id: cat(b, "Spring party"), ...more });
      const everybody = [["a treasurer", co.staff.treasurer.caller], ["the Super Admin", co.root]] as const;
      const free = await co.make("entries", row({ day: "2027-02-01", text: "Of February" }));
      expect(String(free["month_id"])).toBe(String(february["id"]));
      for (const [who, caller] of everybody) {
        const says = async (what: string, reply: Promise<{ status: number }>) => expect([who, what, (await reply).status >= 400]).toEqual([who, what, true]);
        await says("writes into it", co.save(caller, "entries", row()));
        await says("names another month for it", co.save(caller, "entries", row({ month_id: february["id"] })));
        await says("names none", co.save(caller, "entries", row({ month_id: null })));
        await says("changes the text", co.change(caller, "entries", shut.id, { text: "Another" }));
        await says("changes the category", co.change(caller, "entries", shut.id, { category_id: cat(b, "Fees") }));
        await says("changes the sum", co.change(caller, "entries", shut.id, { amount: "-1.00" }));
        await says("lets one out", co.change(caller, "entries", shut.id, { day: "2027-02-01" }));
        // The month is worked out from the day: whoever names another one is refused, or not heard.
        await co.change(caller, "entries", shut.id, { month_id: february["id"] });
        expect([who, String((await co.row("entries", shut.id))["month_id"])]).toEqual([who, String(january["id"])]);
        await says("moves one in", co.change(caller, "entries", free["id"], { day: "2027-01-31" }));
        await says("takes one away", caller.delete(`${co.url("entries")}/${shut.id}`));
        await says("opens it again", co.change(caller, "book_months", january["id"], { state: "open" }));
        await says("moves its days", co.change(caller, "book_months", january["id"], { to_on: "2027-01-30" }));
        await says("moves the next one over it", co.change(caller, "book_months", february["id"], { from_on: "2027-01-02" }));
        await says("lays a second one over it", co.save(caller, "book_months", { year_id: year, n: 13, name: "again", from_on: "2027-01-01", to_on: "2027-01-31" }));
        await says("lays a second one over it from its middle on", co.save(caller, "book_months", { year_id: year, n: 14, name: "2027-14", from_on: "2027-01-31", to_on: "2027-01-31" }));
        await says("removes it", caller.delete(`${co.url("book_months")}/${String(january["id"])}`));
        await says("moves the year's first day", co.change(caller, "book_years", year, { from_on: "2027-01-02" }));
        await says("rewrites what the accounts held", co.change(caller, "book_months", january["id"], { held: "Something else" }));
      }
      expect(await inIt()).toEqual(before);

      // In a file: the line for February comes in, the ones for January do not, whatever month they name; and none is changed by one.
      const file = (lines: readonly string[]) => lines.join("\n");
      const table = co.ids()["entries"]!;
      const cells = (day: string, text: string, month = "") => [year, box, day, "5.00", text, "true", cat(b, "Spring party"), month].join(",");
      const head = "year_id,account_id,day,amount,text,sorted,category_id,month_id";
      const plain = (l: string) => l.replace(/,[^,]*$/, "");
      expect(await co.root.bringIn(co.connection(), table, file([plain(head), plain(cells("2027-01-10", "In a file")), plain(cells("2027-02-01", "In a file"))]))).toMatchObject({ inserted: 1 });
      expect(await co.root.bringIn(co.connection(), table, file([head, cells("2027-01-10", "Names February", String(february["id"])), cells("2027-01-10", "Names none")]))).toMatchObject({ inserted: 0 });
      expect(await co.root.bringIn(co.connection(), table, file(["id,text", `${shut.id},Changed by a file`]), { mode: "upsert", matchColumn: "id" })).toMatchObject({ updated: 0 });
      expect(await co.root.bringIn(co.connection(), table, file(["id,day", `${String(free["id"])},2027-01-31`]), { mode: "upsert", matchColumn: "id" })).toMatchObject({ updated: 0 });
      expect(await inIt()).toEqual(before);

      // An undo writes without the rules, so nothing that is tied to a month gives one out: no line, and no closing.
      type Undone = { data: Row; undoToken?: string | null };
      const changed = ok(await co.root.patch<Undone>(`${co.url("entries")}/${String(free["id"])}`, { values: { text: "Changed" } }));
      const held = ok(await co.root.patch<Undone>(`${co.url("book_months")}/${String(february["id"])}`, { values: { held: "x" } }));
      expect([changed.undoToken ?? null, held.undoToken ?? null]).toEqual([null, null]);

      // A rule somebody makes by hand writes as Adminium does, and is refused as everybody is.
      const rule = async (name: string, action: Record<string, unknown>) => ok(await co.root.post<{ rule?: { id: string }; data?: { id: string }; id?: string }>("/api/v1/automations", {
        name, connectionId: co.connection(), enabled: true, trigger: { kind: "record", event: "created", connectionId: co.connection(), table, when: [{ left: { field: "text" }, op: "is", right: name }] },
        graph: { version: 1, nodes: [{ id: "t", kind: "trigger", title: "When" }, { id: "a", kind: "action", title: "Do", action }] },
      }), 201);
      await rule("A rule writes", { kind: "record.create", table, values: { year_id: year, account_id: box, day: "2027-01-11", amount: "5.00", text: "Written by a rule", category_id: cat(b, "Spring party") } });
      await rule("A rule moves", { kind: "record.update", values: { day: "2027-01-11" } });
      for (const text of ["A rule writes", "A rule moves"]) await co.make("entries", row({ day: "2027-02-01", text }));
      // A rule waits out the minute in which its cause could be undone.
      await co.later(co.now() + 61_000);
      const ran = await until(async () => {
        const { runs } = ok(await co.root.get<{ runs: { status: string; ruleName?: string }[] }>("/api/v1/automation-runs"));
        const done = runs.filter((r) => ["failed", "succeeded"].includes(r.status));
        return done.length >= 2 ? done : null;
      }, "the two rules to have run", 90_000, 1_000);
      expect(ran.map((r) => r.status)).toEqual(["failed", "failed"]);

      // Money noted now for a day in January: Adminium writes no line there. The book names it, and its line goes on the first open day.
      const gift = await co.make("donations", { person_id: ada["id"], day: "2027-01-15", amount: "12.00", way: "cash_counted", account_id: box });
      const late = await until(async () => { const now = await book(); return now.missing.length > 0 ? now : null; }, "the gift to be missing in the book", 60_000, 500);
      expect(late.missing.map((m) => [m.link, m.id, m.cents, m.day])).toEqual([["donation_id", String(gift["id"]), 12_00, "2027-01-15"]]);
      expect(await inIt()).toEqual(before);
      await writeMissing(murat, late, late.missing[0]!, later);
      const written = (await book()).entries.find((e) => e.from?.link === "donation_id" && e.from.id === String(gift["id"]))!;
      expect([written.day, written.text, written.cents]).toEqual(["2027-02-01", "of 2027-01-15", 12_00]);

      // Put back as it was, for the months that follow: each line gets one that takes it back.
      let now = await book();
      const root = (e: Entry) => e.correctsId === null && !b.entries.some((x) => x.id === e.id);
      for (const e of now.entries.filter(root)) await putRight(murat, now, e, null, "Only a trial");
      now = await book();
      for (const e of now.entries.filter((x) => !x.sorted)) await sort(murat, e.id);
      expect([holds(await book()), await inIt()]).toEqual([holds(b), before]);
    });

    it("has a bank file, a debit that came back and the bank's charge for it once", async () => {
      await on("2027-02-05");
      const file = await fileOfAll();
      await on("2027-02-22");
      const [debit] = await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file["id"] }] });
      const sum = cents(debit!["amount"]);
      await readList([
        { day: "2027-02-15", kind: "SAMMEL-LS-EINZUG", text: `Sammler ${String(file["bank_ref"])}`, sum, batch: String(file["bank_ref"]) },
        { day: "2027-02-18", kind: "RUECKLASTSCHRIFT", text: "AM04 RUECKGABE MANGELS DECKUNG", name: "Bo Falk", sum: -sum - 3_50, mandate: String(debit!["mandate_ref"]), end: String(debit!["end_to_end"]), of: sum, charge: 3_50 },
      ], "2027-02-22");
      let b = await settled();
      expect([b.entries.filter((e) => e.from?.link === "file_id" || e.from?.link === "line_id").map((e) => e.cents), beside(b)]).toMatchObject([[sum, -sum], { difference: -3_50, agrees: false, onlyBank: [], onlyBook: [], charges: [{ cents: -3_50 }] }]);
      const [charge] = beside(b)!.charges;
      await writeCharge(murat, b, charge!, cat(b, "Office, post, bank"), "Bank charge for a debit that came back", later);
      await writeCharge(second, b, charge!, cat(b, "Office, post, bank"), "Bank charge for a debit that came back", later);
      for (const e of b.entries.filter((x) => !x.sorted)) await sort(murat, e.id);
      b = await book();
      expect([holds(b), beside(b)!.agrees, b.missing, b.unlike]).toEqual([[742_90, 85_00, 0], true, [], []]);
      // The board sees of the files and of what came back the sums, for the year sheet, and nobody's name, account or mandate.
      const seen = { debit_files: ["id", "state", "due_on", "booked_total"], debit_lines: ["id", "file_id", "state", "returned_on", "amount"] };
      for (const [table, columns] of Object.entries(seen)) {
        const rows = await petra.rows(table);
        expect([table, rows.length > 0, rows.flatMap((r) => Object.keys(r).filter((c) => r[c] != null && !columns.includes(c)))]).toEqual([table, true, []]);
      }
      expect((await book(petra)).unseen).toBe(false);
    });

    it("certifies a gift once, with a number, and takes it back with a trace", async () => {
      await on("2027-02-23");
      const b = await book();
      const entry = unnamedGifts(b.entries, await murat.rows("donations"))[0]!;
      const dora = await saveGiver(murat, { name: "Dora Lang", street: "Ahornallee 21", zip: "99999", town: "Ahornfeld", email: "", country: "DE", language: null });
      // The search for a giver, as somebody types it.
      expect((await murat.rows("people", { where: [{ column: "name", op: "ilike", value: "%lang%" }, { column: "name", op: "ilike", value: "%do%" }], limit: 7 })).map((p) => str(p["name"]))).toEqual(["Dora Lang"]);
      const gift = await nameGiver(murat, entry, { person: String(dora["id"]), day: entry.day, cents: entry.cents, way: "bank", purpose: null });
      let now = await settled();
      // January was shut, and nothing in it was touched: the gift names the bank's line, which stands in the book already.
      expect(heldOn(now, "2027-01-31")).toEqual(heldOn(b, "2027-01-31"));
      for (const e of now.entries.filter((x) => !x.sorted)) await sort(murat, e.id);
      now = await book();
      expect([holds(now), beside(now)!.agrees, now.entries.filter((e) => e.from?.link === "donation_id" && e.from.id === String(gift["id"])).length]).toEqual([[742_90, 85_00, 0], true, 0]);
      const above = await lastGift(murat);
      const thing = await noteGift(murat, { person: String(dora["id"]), day: "2027-02-20", cents: 120_00, way: "thing", purpose: "Trumpet", source: "bill of the shop" }, above);

      // Without the notice of the tax office Adminium itself takes no receipt.
      const today = "2027-02-23";
      const paper = (all: { settings: Row }): Row => ({ person_id: dora["id"], name: "Dora Lang", address: "Ahornallee 21, 99999 Ahornfeld", form: "de_single", settings_id: all.settings["id"], printed: printedOf(all.settings, "de_single", 50_00, "Murat", GERMAN.office) });
      let all = await readGifts(murat);
      expect(hurdles(all.settings, [gift], "de_single", today).map((h) => h.why)).toEqual(["notice"]);
      expect(await refused(issue(murat, paper(all), [String(gift["id"])]))).not.toBe("taken");
      await petra.update("settings", String(all.settings["id"]), { tax_office: "Musterstadt", tax_number: "99/999/99999", tax_notice_kind: "exempt", tax_notice_on: "2025-06-17", purposes_text: "Sport" });
      all = await readGifts(murat);
      expect(hurdles(all.settings, [gift], "de_single", today).map((h) => h.why)).toEqual(["wording"]);
      expect(await refused(issue(murat, paper(all), [String(gift["id"])]))).not.toBe("taken");
      await petra.update("settings", String(all.settings["id"]), { receipt_wording_checked_on: today, receipt_wording_checked_by: "Tax adviser" });
      all = await readGifts(murat);
      expect([hurdles(all.settings, [gift], "de_single", today), certifiable(all.gifts, String(dora["id"]), "2027").map((g) => String(g["id"])), thingOf(all.gifts.find((g) => String(g["id"]) === String(thing["id"]))!)]).toEqual([[], [String(gift["id"])], { what: "Trumpet", source: "bill of the shop" }]);

      await expect(issue(losing(murat, "receipts"), paper(all), [String(gift["id"])])).rejects.toThrow();
      const [mine, theirs] = await Promise.all([murat, second].map((port) => issue(port, paper(all), [String(gift["id"])])));
      expect([mine!["id"], mine!["state"], numberOf(mine!, today), cents((await murat.row("receipts", String(mine!["id"])))!["total"]), (await murat.rows("receipts")).length]).toEqual([theirs!["id"], "issued", "Z-2027-0001", 50_00, 1]);
      const no = String(mine!["id"]);
      for (const patch of [{ name: "Somebody else" }, { number_seq: 7 }, { state: "making" }]) expect(await refused(murat.update("receipts", no, patch))).not.toBe("taken");
      expect(await refused(murat.remove("receipts", no))).not.toBe("taken");
      expect(await refused(returnGift(murat, String(gift["id"]), today, null))).not.toBe("taken");

      // What was printed stays as it was printed: a new notice, another address and another tax office change nothing on it.
      const kept = readPrinted((await murat.row("receipts", no))!["printed"])!;
      expect([kept.said.join(" "), kept.notice, kept.words]).toEqual([expect.stringMatching(/Freistellungsbescheid.*Musterstadt.*17\. Juni 2025/), "2025-06-17", "fünfzig Euro"]);
      await petra.update("settings", String(all.settings["id"]), { tax_office: "Anderstadt", tax_notice_kind: "statutes", tax_notice_on: "2027-02-01", street: "Neue Straße 9" });
      expect(readPrinted((await second.row("receipts", no))!["printed"])).toEqual(kept);
      for (const port of [murat, petra]) expect(await refused(port.update("receipts", no, { printed: { ...kept, said: ["Something else"] } }))).not.toBe("taken");
      expect((await co.change(co.root, "receipts", no, { printed: { ...kept, said: ["Something else"] } })).status).toBe(409);
      await withdraw(murat, no, "sent back");
      await withdraw(second, no, "sent back");
      const [line] = await murat.rows("receipt_lines", { where: [{ column: "receipt_id", op: "eq", value: no }] });
      const gone = (await murat.row("receipts", no))!;
      expect([gone["state"], gone["reason"], cents(gone["total"]), str(line!["donation_id"]), String(line!["day"]).slice(0, 10), cents(line!["amount"])]).toEqual(["withdrawn", "sent back", 50_00, null, "2027-01-14", 50_00]);
      await returnGift(murat, String(gift["id"]), today, null);
      now = await settled();
      expect(now.entries.filter((e) => e.from?.link === "donation_back_id").map((e) => e.cents)).toEqual([-50_00]);
      // The bank's list was read to the 22nd: this line is newer, and no difference.
      expect(beside(now)!.agrees).toBe(true);
      for (const e of now.entries.filter((x) => !x.sorted)) await sort(murat, e.id);
    });

    it("shows a member nothing of the book, and a payer's fees as they were paid", async () => {
      const page = await co.member(co.mailbox("ada"));
      for (const ref of ["entries", "donations", "receipts", "receipt_lines", "book_years", "bank_lines", "accounts"]) expect([ref, (await page.ask("GET", `records/${ref}?limit=5`)).status]).not.toEqual([ref, 200]);
      expect((await paidIn(murat, String(ada["id"]), "2027")).map((p) => [p.way, p.cents])).toEqual([["online", 24_00], ["bank", 60_00]]);
      expect((await paidIn(murat, String(bo["id"]), "2027")).reduce((n, p) => n + p.cents, 0)).toBe(0);
    });

    it("shows the year to its auditor for a time, and is closed by the board for good", async () => {
      await on("2028-01-10");
      const year = String(co.at.year["id"]);
      let b = await book(petra);
      const next = await openNext(petra, b);
      expect(await openNext(petra, await book(petra))).toMatchObject({ id: next["id"] });
      await letRead(petra, year, co.staff.auditor.id, "2028-01-05", "2028-02-05");
      const hall = b.entries.find((e) => e.cents === -480_00)!;
      // January is closed: the line takes no slip any more, so one found now lies beside it, once.
      const png = new Blob([PIXEL], { type: "image/png" });
      expect(await refused(addPhoto(murat, hall.id, png, "slip.png"))).not.toBe("taken");
      await addPhoto(murat, hall.id, png, "slip.png", true);
      expect(await refused(addPhoto(murat, hall.id, png, "slip.png", true))).not.toBe("taken");
      for (const [account, sum] of [[bank(), 692_90], [box, 80_00], [online(), 0]] as const) await setCounted(petra, year, account, sum, account === box ? "5.00 missing, looked for" : null);
      await toAuditors(petra, year);
      b = await book(petra);
      expect(accountsOf(b).map((a) => [a.should, a.is, a.difference]).sort((x, y) => y[0]! - x[0]!)).toEqual([[692_90, 692_90, 0], [85_00, 80_00, -5_00], [0, 0, 0]]);

      const read = await book(ruth, null);
      expect([String(read.year["id"]), accountsOf(read).map((a) => a.difference).sort((x, y) => x! - y!), total(read.entries), read.people.size, read.sources.payments, read.sources.gifts]).toEqual([year, [-5_00, 0, 0], total(b.entries), 0, null, null]);
      expect((await ruth.rows("book_years")).map((y) => y["name"])).toEqual(["2027"]);
      expect((await ruth.rows("auditors")).map((a) => [a["user_id"], String(a["to_on"]).slice(0, 10)])).toEqual([[co.staff.auditor.id, "2028-02-05"]]);
      for (const l of await ruth.rows("bank_lines")) expect([l["name"], l["text"], l["details"], l["mark"]].filter((x) => x != null)).toEqual([]);
      for (const table of ["donations", "receipts", "people", "payments", "debit_lines", "mandates", "bills"]) expect([table, await refused(ruth.rows(table))]).not.toEqual([table, "taken"]);
      expect(await refused(ruth.update("entries", read.entries[0]!.id, { text: "x" }))).not.toBe("taken");
      expect(await refused(ruth.save("entries", { year_id: year, account_id: box, day: "2027-12-31", amount: "1.00" }))).not.toBe("taken");
      expect(JSON.stringify(read.entries)).not.toMatch(/Dora|Berg|Falk/);

      // The slip behind a line: the auditor sees it, somebody without a sign-in does not.
      const slip = ruth.fileUrl(read.entries.find((e) => e.id === hall.id)!.photo)!;
      expect([(await co.staff.auditor.caller.get(slip)).status, (await fetch(new URL(slip, co.base))).status === 200]).toEqual([200, false]);

      // Only the board shuts it, and only with nothing left to sort.
      const row = await murat.save("entries", { year_id: year, account_id: box, category_id: cat(b, "Halls and pool"), day: "2027-12-30", amount: "-1.00", text: "Tape", sorted: false });
      expect(await refused(petra.update("book_years", year, { state: "closed" }))).not.toBe("taken");
      await sort(murat, String(row["id"]));
      await setCounted(petra, year, box, 79_00, "5.00 missing, looked for");
      expect(await refused(murat.update("book_years", year, { state: "closed" }))).not.toBe("taken");
      await closeYear(petra, await book(petra));
      await closeYear(petra, await book(petra));
      const after = await readBook(murat, String(next["id"]));
      expect([(await petra.row("book_years", year))!["state"], after!.openings.get(box), after!.openings.get(bank())]).toEqual(["closed", 79_00, 692_90]);
      expect(await refused(murat.save("entries", { year_id: year, account_id: box, day: "2027-12-31", amount: "1.00", sorted: true }))).not.toBe("taken");
      expect(await refused(sort(murat, String(row["id"]), cat(b, "Gifts")))).not.toBe("taken");
      expect(await refused(petra.update("book_years", year, { state: "open" }))).not.toBe("taken");

      await on("2028-02-10");
      expect(await ruth.rows("book_years").catch(() => [])).toEqual([]);
      expect(await ruth.rows("entries").catch(() => [])).toEqual([]);

      // A club that begins in the middle of a month has a short one first.
      const young = await co.make("book_years", { name: "2030", from_on: "2030-03-15", to_on: "2030-12-31" });
      for (const m of monthRows("2030-03-15", "2030-12-31")) await co.make("book_months", { year_id: young["id"], ...m });
      expect((await co.rows("book_months")).filter((m) => String(m["year_id"]) === String(young["id"])).map((m) => m["name"]).slice(0, 2)).toEqual(["2030-03", "2030-04"]);
    });
  });
