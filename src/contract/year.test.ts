/**
 * One whole year of the made-up club on a real Adminium, from the first of March on: the bank's list and the cash book, a gift
 * and its receipt, the general meeting, the party and its hours, a notice, every month closed, the year closed, and the fees of
 * the next one. After each part the figures are added up from the bare rows, and what the pages say must be the same.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { readFamily } from "../data/public/people.ts";
import { readOwing } from "../data/public/owe.ts";
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { memoryRows, SAMPLE_MOMENT, sampleRows } from "../data/sample/index.ts";
import { figuresOn } from "../figures/index.ts";
import { formatFor } from "../i18n/format.ts";
import { KEY } from "../manifest/build.ts";
import { guess, habits } from "../screens/book/logic/guess.ts";
import { yearSheet } from "../screens/book/logic/entries.ts";
import { payoutOf } from "../screens/book/logic/missing.ts";
import { certifiable, numberOf } from "../screens/book/logic/receipts.ts";
import { GERMAN, printedOf, readPrinted } from "../screens/book/logic/wording.ts";
import { deskOf } from "../screens/meetings/desk.ts";
import { comes as comesIn } from "../screens/meetings/logic/door.ts";
import { toText } from "../screens/meetings/logic/sheet.ts";
import { write } from "../screens/meetings/logic/write.ts";
import { bankAccounts, keep, readFor, readUntil, type Answer, type Found } from "../screens/money/logic/bank.ts";
import { answerOf } from "../screens/money/logic/answers.ts";
import { whoIsBehind } from "../screens/money/logic/behind.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";
import {
  accountsOf, beside, bankShows, checksOf, closeMonth, closeYear, issue, letRead, nameGiver, openNext, paidIn, place, readBook, readGifts, setCounted, sort, sortBetween, sortPayout, toAuditors, writeCharge, writeMissing, type Book,
} from "../staff/ports/book.ts";
import { agendaOf, begin, close as closeMeeting, evening, inForce, invite, lock, rulesOf, saveItem, startMinutes, takesOffice, traceOf, writeResult } from "../staff/ports/meetings.ts";
import { announce, cents, draftSheet, lettersPosted, makeFiles, preview, readyForLook, saveRun, saveSheet, sheetOf, textOf, uploaded } from "../staff/ports/money.ts";
import { confirmNotice } from "../staff/ports/office.ts";
import { bringUpToDate, countDay, figureInput, giveHours, helping, season } from "../staff/ports/sport.ts";
import { clubOn, ok, until, why, ZONE } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const id = (v: unknown): string => String(v);
const add = (list: readonly Row[], column: string): number => list.reduce((n, r) => n + cents(r[column]), 0);
const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const german = (c: number): string => `${c < 0 ? "-" : ""}${String(Math.floor(Math.abs(c) / 100))},${String(Math.abs(c) % 100).padStart(2, "0")}`;
interface Booked { day: string; text: string; name?: string; sum: number }
/** What a line of the book says that is of a day in a closed month, and the words the pages put into it. */
const later = (on: string): string => `of ${on}`;
const MOVED = "Moved between own accounts";
const names = { between: "Between own accounts", text: MOVED, payout: "Payout to the bank", fee: "Fee of the payment service" };

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "year", { bare: true, page: true, staff: ["treasurer", "board", "secretary", "auditor"] });
    let [murat, petra, lena, ruth]: StaffPort[] = [];
    /** Signed in for half an hour of the server's clock at a time. */
    const on = async (at: number | string): Promise<void> => {
      await co.later(typeof at === "number" ? at : Date.parse(`${at}T17:40:00Z`));
      for (const key of ["treasurer", "board", "secretary", "auditor"] as const) await co.again(key);
      [murat, petra, lena, ruth] = [await co.portOf("treasurer"), await co.portOf("board"), await co.portOf("secretary"), await co.portOf("auditor")];
    };
    const club = async (): Promise<Row> => (await murat!.rows("settings"))[0]!;
    const book = async (port = murat!, year = "2027"): Promise<Book> => (await readBook(port, id((await co.find("book_years", (y) => y["name"] === year))["id"])))!;
    const cat = (b: Book, name: string): string => id(b.categories.find((c) => c["name"] === name)!["id"]);
    const personOf = (name: string): Promise<Row> => co.find("people", (p) => p["name"] === name);

    /** The bank's list, read and kept as its page does. What is no fee goes into the book. */
    const readList = async (list: readonly Booked[], to: string): Promise<string[]> => {
      const all = await club();
      const bytes = new TextEncoder().encode([HEAD, ...list.map((b) => {
        const d = `${b.day.slice(8, 10)}.${b.day.slice(5, 7)}.${b.day.slice(2, 4)}`;
        return [id(all["creditor_iban"]), d, d, b.sum > 0 ? "GUTSCHR. UEBERWEISUNG" : "ONLINE-UEBERWEISUNG", b.text, "", "", "", "", "", "", b.name ?? "", "", "", german(b.sum), "EUR", "Umsatz gebucht"];
      })].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));
      const got = await readFor(murat!, bytes, await bankAccounts(murat!, all));
      if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
      const answers = got.read.found.map((found): { found: Found; answer: Answer } => {
        const p = found.proposal;
        return { found, answer: p.kind === "bills" && p.leftCents === 0 ? { do: "pay", parts: p.parts } : (answerOf(found, new Map()) ?? { do: "entry" }) };
      });
      await keep(murat!, answers, { club: all, account: got.account, words: { returned: (on) => `The debit came back on ${on}`, tooMuch: "Paid too much" } });
      await readUntil(murat!, got.account, to);
      return answers.map((a) => a.answer.do);
    };
    /** Every line gets its place: the one that is offered, or the one that is named here. */
    const sortAll = async (named: readonly (readonly [text: RegExp, category: string])[] = []): Promise<void> => {
      let b = await book();
      for (const one of b.missing) await writeMissing(murat!, b, one, later);
      for (const one of beside(b)?.charges ?? []) await writeCharge(murat!, b, one, cat(b, "Office, post, bank"), "Charge for a debit that came back", later);
      b = await book();
      const known = { categories: b.categories, dues: idOf(b.settings["dues_category_id"]), gifts: idOf(b.settings["gifts_category_id"]), before: habits(b.entries, b.bank ?? new Map()), given: new Set((b.sources.gifts ?? []).flatMap((g) => [idOf(g["bank_line_id"]), idOf(g["back_line_id"])]).filter((x) => x !== null)) };
      for (const e of b.entries.filter((x) => !x.sorted)) {
        const line = e.bankLineId === null ? null : b.bank!.get(e.bankLineId)!;
        const said = [line?.name, line?.text, e.text].filter((x) => x != null).join(" ");
        const wanted = named.find(([text]) => text.test(said));
        const g = guess(e, line, known);
        if (wanted !== undefined) await place(murat!, e, cat(b, wanted[1]));
        else if (g?.is === "category") await place(murat!, e, g.id);
        else if (g?.is === "payout") await sortPayout(murat!, b, e, { account: id(b.settings["online_account_id"]), fee: payoutOf(e.cents, b.sources.payments!, 0, 0)!.fee, feeCategory: cat(b, "Office, post, bank") }, names);
        else if (e.betweenKey !== null) await sort(murat!, e.id);
        else if (g?.is === "between") await sortBetween(murat!, b, e, { account: id(b.accounts.find((a) => a["kind"] === "cash_box")!["id"]) }, names);
        else throw new Error(`nobody knows where "${said}" (${String(e.cents)}) goes`);
      }
    };
    const closeMonths = async (months: readonly string[]): Promise<void> => {
      for (const month of months) {
        const b = await book();
        const checks = checksOf(b, month);
        expect([month, checks.ok, checks.unsorted.length, checks.missing.length, checks.halves.length, checks.below.length, checks.bank?.difference ?? 0], JSON.stringify({ ...checks, bank: { ...checks.bank, onlyBank: checks.bank?.onlyBank, onlyBook: checks.bank?.onlyBook } }).slice(0, 1500)).toEqual([month, true, 0, 0, 0, 0, 0]);
        await closeMonth(murat!, b, month, "Closed");
      }
      expect((await co.rows("book_months")).filter((m) => months.includes(id(m["name"]))).map((m) => m["state"])).toEqual(months.map(() => "closed"));
    };

    /** Everything is added up from the bare rows, and each page that says a sum says that one. */
    const agrees = async (when: string): Promise<void> => {
      const raw: Record<string, Row[]> = {};
      for (const t of ["bills", "dues", "payments", "refunds", "fee_runs", "debit_files", "debit_lines", "donations", "receipts", "receipt_lines", "bank_lines", "entries", "year_balances", "book_years", "categories", "members", "hours"]) raw[t] = await co.rows(t);
      const of = (t: string, column: string, value: unknown, more: (r: Row) => boolean = () => true) => raw[t]!.filter((r) => idOf(r[column]) === id(value) && more(r));
      const wrong: string[] = [];
      const same = (what: string, a: number, b: number) => { if (a !== b) wrong.push(`${when}, ${what}: ${String(a)} is not ${String(b)}`); };

      // Fees: a bill is its lines, a run is its bills, and what is open is what nobody paid.
      const paid = (r: Row) => !yes(r["voided"]);
      let open = 0;
      const today = day(new Date(co.now()).toISOString())!;
      for (const b of raw["bills"]!) {
        const total = add(of("dues", "bill_id", b["id"]), "amount");
        const came = add(of("payments", "bill_id", b["id"], paid), "amount") - add(of("payments", "bill_id", b["id"], paid), "refunded") + add(of("debit_lines", "bill_id", b["id"], (l) => l["state"] === "booked"), "amount") - add(of("refunds", "bill_id", b["id"], (r) => r["state"] === "paid"), "amount");
        same(`bill ${id(b["id"])}`, cents(b["total"]), total);
        same(`what is open of bill ${id(b["id"])}`, cents(b["balance"]), total - came);
        if (b["state"] === "announced" && total - came > 0 && day(b["due_on"])! < today && num(b["in_file"]) === 0) open += total - came;
      }
      for (const r of raw["fee_runs"]!) {
        same(`run ${id(r["title"])}`, cents(r["total"]), add(of("bills", "run_id", r["id"]), "total"));
        same(`what run ${id(r["title"])} wanted`, cents(r["wanted"]), add(of("dues", "run_id", r["id"], (d) => ["fee", "joining", "hours"].includes(id(d["kind"]))), "amount"));
      }
      for (const f of raw["debit_files"]!) same(`file ${id(f["bank_ref"])}`, cents(f["total"]), add(of("debit_lines", "file_id", f["id"]), "amount"));
      for (const port of [murat!, petra!]) same(`who is behind, for ${port.me().name}`, (await whoIsBehind(port, await club())).open, open);

      // The book: each year by itself, as the treasurer, the board and the auditor read it.
      for (const y of raw["book_years"]!) {
        const [from, to] = [day(y["from_on"])!, day(y["to_on"])!];
        const mine = of("entries", "year_id", y["id"]);
        const b = await book(murat!, id(y["name"]));
        for (const a of accountsOf(b)) same(`${id(y["name"])}, account ${a.id}`, a.should, add(of("year_balances", "year_id", y["id"], (r) => idOf(r["account_id"]) === a.id), "opening") + add(mine.filter((e) => idOf(e["account_id"]) === a.id), "amount"));
        const sheet = yearSheet(b.entries, b.categories);
        same(`${id(y["name"])}, the result`, sheet.result + sheet.underway + add(mine.filter((e) => !yes(e["sorted"])), "amount"), add(mine, "amount"));
        const seen = await book(petra!, id(y["name"]));
        same(`${id(y["name"])}, the board's result`, yearSheet(seen.entries, seen.categories).result, sheet.result);
        if (y["name"] !== "2027") continue;
        const inYear = (v: unknown) => day(v) !== null && day(v)! >= from && day(v)! <= to;
        const linked = (column: string) => add(mine.filter((e) => idOf(e[column]) !== null && idOf(e["corrects_id"]) === null), "amount");
        same("payments in the book", linked("payment_id"), add(raw["payments"]!.filter((p) => inYear(p["paid_on"] ?? p["paid_at"])), "amount"));
        same("bank files in the book", linked("file_id"), add(raw["debit_files"]!.filter((f) => f["state"] === "booked"), "total"));
        same("debits that came back in the book", linked("line_id"), -add(raw["debit_lines"]!.filter((l) => l["state"] === "returned" && inYear(l["returned_on"])), "amount"));
        same("refunds in the book", linked("refund_id"), -add(raw["refunds"]!.filter((r) => r["state"] === "paid" && inYear(r["paid_on"])), "amount"));
        // Money for fees is the fees' category, money given the gifts': nothing of it lies anywhere else.
        const sorted = (name: string) => add(mine.filter((e) => yes(e["sorted"]) && idOf(e["category_id"]) === cat(b, name)), "amount");
        if (mine.every((e) => yes(e["sorted"]))) {
          same("the category of the fees", sorted("Fees"), linked("payment_id") + linked("file_id") + linked("line_id") + linked("refund_id") + linked("voided_id"));
          const given = (g: Row) => ["bank", "online", "cash_counted"].includes(id(g["way"])) && inYear(g["day"]);
          same("the category of the gifts", sorted("Gifts"), add(raw["donations"]!.filter(given), "amount") - add(raw["donations"]!.filter((g) => given(g) && inYear(g["returned_on"])), "amount"));
          const list = beside(b)!;
          expect([when, list.agrees, list.difference], JSON.stringify(list).slice(0, 1200)).toEqual([when, true, 0]);
          const main = id(b.main!["id"]);
          same("the bank's own list", b.now.get(main) ?? 0, b.openings.get(main)! + add(raw["bank_lines"]!.filter((l) => day(l["day"])! >= from && day(l["day"])! <= to), "amount"));
        }
      }
      for (const r of raw["receipts"]!) same(`receipt ${id(r["id"])}`, cents(r["total"]), add(of("receipt_lines", "receipt_id", r["id"]), "amount"));

      // What each payer is told they paid in the year, together: what came.
      const payers = [...new Set(raw["bills"]!.filter((b) => cents(b["total"]) !== cents(b["balance"])).map((b) => id(b["payer_id"])))].slice(0, 12);
      for (const p of payers) same(`what payer ${p} paid`, (await paidIn(murat!, p, "2027")).reduce((n, x) => n + x.cents, 0), raw["bills"]!.filter((b) => id(b["payer_id"]) === p && day(b["due_on"])!.startsWith("2027")).reduce((n, b) => n + cents(b["total"]) - cents(b["balance"]), 0));

      expect(wrong.slice(0, 20), `${String(wrong.length)} differ`).toEqual([]);
    };

    beforeAll(async () => {
      // On the sample's own evening every date of it stays where it was written.
      await co.later(SAMPLE_MOMENT);
      await co.root.signIn(process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password");
      const { jobId } = ok(await co.root.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
      const job = await until(async () => {
        const reply = await co.root.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null);
        return reply !== null && ["succeeded", "failed"].includes(ok(reply).data.status) ? ok(reply).data : null;
      }, "the sample to be added", 600_000, 1_000);
      expect(job.lastError ?? null).toBeNull();
      expect((await co.rows("book_years")).map((y) => [y["name"], day(y["from_on"])])).toEqual([["2025", "2025-01-01"], ["2026", "2026-01-01"], ["2027", "2027-01-01"]]);
      // What the club says of itself is no part of the sample: its board writes it once, here as the made-up club has it.
      const words = memoryRows("en-US");
      const said = words.get("settings")![0]!;
      const LISTS: Record<string, string> = { open_year_id: "book_years", main_account_id: "accounts", online_account_id: "accounts", dues_category_id: "categories", gifts_category_id: "categories" };
      const values: Row = {};
      for (const column of Object.keys(sampleRows().tables.get("settings")![0]!.row)) {
        const list = LISTS[column];
        const name = list === undefined ? null : words.get(list)!.find((r) => r["id"] === said[column])!["name"];
        values[column] = list === undefined ? said[column] : (await co.find(list, (r) => r["name"] === name))["id"];
      }
      await co.make("settings", values);
      // Who pays by debit: a person and their mandate name each other, and a file of made-up rows can write only one of the two.
      for (const m of (await co.rows("mandates")).filter((x) => x["state"] === "active")) await co.set("people", m["payer_id"], { mandate_id: m["id"] });
      await on(SAMPLE_MOMENT + 60_000);
    }, 900_000);

    it("stands on the first of March with figures that agree", async () => {
      await agrees("1 March");
      expect(add(await co.rows("fee_runs"), "total")).toBe(22_788_00);
    });

    it("closes January, calls the meeting and reads the bank's list of February", async () => {
      await sortAll();
      await closeMonths(["2027-01"]);
      const meeting = (await lena!.rows("meetings")).find((m) => m["title"] === "General meeting 2027")!;
      // The election needs its question; what is on the agenda is sent as it stands.
      for (const i of (await agendaOf(lena!, id(meeting["id"]))).filter((x) => x["kind"] === "election" && str(x["question"]) === null)) await saveItem(lena!, id(meeting["id"]), i, { question: "Shall Nils Roth become treasurer until 2029?" });
      await invite(lena!, id(meeting["id"]));
      expect((await lena!.row("meetings", id(meeting["id"])))!["state"]).toBe("invited");
      await on("2027-03-02");
      await bankShows(murat!, await book(), "2027-02-28");
      await sortAll();
      await closeMonths(["2027-02"]);
      await agrees("February");
    }, 900_000);

    it("holds the meeting, elects a treasurer and closes the year before", async () => {
      await on("2027-03-19");
      const meeting = id((await lena!.rows("meetings")).find((m) => m["title"] === "General meeting 2027")!["id"]);
      const rules = await rulesOf(lena!);
      const desk = deskOf(lena!, meeting);
      await desk.refresh();
      const seats = () => desk.seats(desk.store.get());
      const grown = seats().filter((s) => s.vote && !s.young).slice(0, 21);
      for (const s of grown) desk.press(comesIn(seats(), seats().find((x) => x.id === s.id)!, "hall", co.iso(co.now())));
      expect(await desk.settled()).toBe(true);
      const people = await lena!.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: meeting }] });
      const n = people.filter((p) => yes(p["votes_here"])).length;
      expect([n, num((await lena!.row("meetings", meeting))!["votes_present"]), num((await lena!.row("meetings", meeting))!["invited"])]).toEqual([21, 21, people.length]);
      await begin(lena!, (await lena!.row("meetings", meeting))!);
      const nils = await personOf("Nils Roth");
      for (const item of (await agendaOf(lena!, meeting)).filter((i) => i["kind"] !== "report")) {
        const wanted = item["kind"] === "election" ? { elected: id(nils["id"]) } : {};
        const row = await writeResult(lena!, rules, { item, question: str(item["question"]) ?? id(item["title"]), yes: 19, no: 1, abstained: 1, needs: str(item["needs"]) ?? "simple", secret: false, round: 1, ...wanted } as never);
        expect([item["title"], yes((await lena!.row("results", id(row["id"])))!["passed"]), num(row["votes_here"])]).toEqual([item["title"], true, 21]);
        if (item["kind"] === "election") await takesOffice(lena!, id(row["id"]), true);
      }
      await closeMeeting(lena!, (await lena!.row("meetings", meeting))!);
      const who = { leader: grown[0]!.person, writer: grown[1]!.person };
      const sheet = await startMinutes(lena!, meeting, who);
      const words = { t: ((key: string, v: Row = {}) => [key, ...Object.values(v)].join(" ")) as never, list: (x: readonly string[]) => x.join(", "), gap: " ", f: formatFor("en-US", ZONE, "EUR") };
      const text = write(words, (await evening(lena!, meeting))!, null, who, inForce, traceOf);
      await lock(lena!, sheet, toText([...text.head, ...text.parts.flatMap((p) => p.blocks), ...text.signs]), "2027-03-19");
      const held = (await lena!.row("meetings", meeting))!;
      const office = (await lena!.rows("offices")).find((o) => o["name"] === "Treasurer")!;
      const terms = (await lena!.rows("office_terms", { where: [{ column: "office_id", op: "eq", value: office["id"] }] })).filter((t) => day(t["to_on"]) === null || day(t["to_on"])! >= "2027-03-19");
      expect([held["state"], terms.map((t) => [id(t["person_id"]), day(t["from_on"]), day(t["to_on"])])]).toEqual(["signed", [[id(nils["id"]), "2027-03-19", "2029-03-31"]]]);

      // The board is discharged: 2026 is closed for good, and what each account held is what 2027 began with.
      const before = await book(petra!, "2026");
      await closeYear(petra!, before);
      const now = await book();
      expect((await co.find("book_years", (y) => y["name"] === "2026"))["state"]).toBe("closed");
      for (const a of accountsOf(before)) expect([a.id, now.openings.get(a.id) ?? 0]).toEqual([a.id, a.is]);
      await agrees("the meeting");
    }, 900_000);

    it("takes what was still open, a gift with its receipt, and the spring", async () => {
      await on("2027-04-02");
      const late = (await whoIsBehind(murat!, await club())).remind.concat((await whoIsBehind(murat!, await club())).soon);
      expect(late.length).toBeGreaterThan(1);
      const two = late.slice(0, 2);
      const did = await readList([
        ...two.map((l) => ({ day: "2027-03-22", text: `Beitrag B-${id(l.bills[0]!.bill["number_seq"])}`, name: id(l.payer["name"]), sum: l.open })),
        { day: "2027-03-24", text: "Spende", name: "Metzgerei Grün", sum: 250_00 }, { day: "2027-03-29", text: "Halle März", name: "Sporthalle Ahornfeld", sum: -480_00 }, { day: "2027-03-31", text: "Entgelt März", sum: -7_00 },
      ], "2027-04-01");
      expect(did.filter((x) => x === "pay")).toHaveLength(2);
      for (const l of two) expect(cents((await murat!.row("bills", id(l.bills[0]!.bill["id"])))!["balance"])).toBe(0);

      // The bank's line is the gift: whoever gave it is named, and nothing is written twice.
      const line = [...(await book()).entries].find((e) => e.cents === 250_00)!;
      const giver = (await co.find("donations", (g) => cents(g["amount"]) === 560_00))["person_id"];
      const gift = await nameGiver(murat!, line, { person: id(giver), day: line.day, cents: 250_00, way: "bank", purpose: null });
      const gifts = await readGifts(murat!);
      const mine = certifiable(gifts.gifts, id(giver), "2027");
      expect(mine.map((g) => id(g["id"]))).toContain(id(gift["id"]));
      const someone = await co.row("people", giver);
      const receipt = await issue(murat!, { person_id: giver, name: someone["name"], address: "Marktstraße 4, 12345 Ahornfeld", form: "de_single", settings_id: gifts.settings["id"], printed: printedOf(gifts.settings, "de_single", 250_00, "Murat", GERMAN.office) }, [id(gift["id"])]);
      const kept = (await murat!.row("receipts", id(receipt["id"])))!;
      expect([kept["state"], cents(kept["total"]), numberOf(kept, "2027-04-02").startsWith("Z-2027-"), readPrinted(kept["printed"])!.words]).toEqual(["issued", 250_00, true, "zweihundertfünfzig Euro"]);
      await sortAll();
      await closeMonths(["2027-03"]);
      await agrees("March");
    }, 900_000);

    it("counts the party, a notice and the summer", async () => {
      await on("2027-04-25");
      const party = (await helping(lena!, "2027-04-20")).occasions[0]!.duties;
      const day1 = await countDay(lena!, party, () => true, 1);
      expect([party.length, day1.people > 5, (await countDay(lena!, party, () => true, 1)).minutes]).toEqual([5, true, day1.minutes]);
      const hours = await co.rows("hours");
      expect(hours.filter((h) => h["duty_id"] !== null).reduce((n, h) => n + num(h["minutes"])!, 0)).toBe(day1.minutes);
      const someone = await personOf("Volker Thomsen");
      const volker = await co.find("members", (m) => id(m["person_id"]) === id(someone["id"]));
      await giveHours(lena!, volker, { what: "Roof", day: "2027-04-20", minutes: 600, department: null }, 1, newKey());
      const all = await season(lena!);
      await bringUpToDate(lena!, all.stale);
      const members = new Map((await co.rows("members")).map((m) => [id(m["id"]), m]));
      for (const [m, o] of all.owes) expect([m, num(members.get(m)!["hours_open"]), o.open]).toEqual([m, o.open, Math.max(0, o.owed - hoursOf(await co.rows("hours"), m))]);
      expect(all.owes.get(id(volker["id"]))!.open).toBe(0);

      const notice = await co.find("notices", (n) => n["state"] === "new");
      await confirmNotice(petra!, notice, "2027-12-31");
      expect(day((await co.row("members", notice["member_id"]))["leaves_on"])).toBe("2027-12-31");

      await on("2027-07-02");
      const spring = [[/Trainer/, "Trainers"], [/Frühlingsfest Einnahmen/, "Spring party"], [/Getränke/, "Food and drink bought"], [/Zuschuss/, "Grant from the town"]] as const;
      await readList([
        { day: "2027-04-26", text: "Frühlingsfest Einnahmen", name: "", sum: 1_830_50 }, { day: "2027-04-28", text: "Getränke Frühlingsfest", name: "Getränke Moll", sum: -612_40 }, { day: "2027-05-14", text: "Zuschuss Jugend", name: "Stadt Ahornfeld", sum: 1_500_00 },
        { day: "2027-05-31", text: "Trainer April und Mai", name: "Tobias", sum: -1_280_00 }, { day: "2027-06-30", text: "Entgelt Quartal", sum: -7_00 },
      ], "2027-07-01");
      await sortAll(spring);
      await agrees("June");
      await closeMonths(["2027-04", "2027-05", "2027-06"]);
    }, 900_000);

    it("closes the year: twelve months, what was counted, the auditor's look, and nothing more goes in", async () => {
      await on("2028-01-06");
      await readList([
        { day: "2027-10-04", text: "Trainer Sommer", name: "Tobias", sum: -2_460_00 }, { day: "2027-11-12", text: "Bareinzahlung", sum: 100_00 }, { day: "2027-12-20", text: "Spende", name: "Metzgerei Grün", sum: 300_00 }, { day: "2027-12-31", text: "Entgelt Dezember", sum: -7_00 },
      ], "2028-01-05");
      await nameGiver(murat!, (await book()).entries.find((e) => e.cents === 300_00)!, { person: id((await co.find("donations", (g) => cents(g["amount"]) === 560_00))["person_id"]), day: "2027-12-20", cents: 300_00, way: "bank", purpose: null });
      await sortAll([[/Trainer/, "Trainers"]]);
      await agrees("December");
      await closeMonths(["2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"]);
      const year = id((await co.find("book_years", (y) => y["name"] === "2027"))["id"]);
      await openNext(petra!, await book(petra!));
      for (const a of accountsOf(await book())) await setCounted(murat!, year, a.id, a.should, null);
      await letRead(petra!, year, co.staff.auditor.id, "2028-01-05", "2028-02-05");
      await toAuditors(petra!, year);
      const [seen, mine] = [await readBook(ruth!, null), await book()];
      expect([yearSheet(seen!.entries, seen!.categories).result, accountsOf(seen!).map((a) => a.difference)]).toEqual([yearSheet(mine.entries, mine.categories).result, [0, 0, 0]]);
      await closeYear(petra!, await book(petra!));
      const after = await book(murat!, "2028");
      for (const a of accountsOf(await book())) expect([a.id, after.openings.get(a.id) ?? 0]).toEqual([a.id, a.is]);
      expect(await murat!.save("entries", { year_id: year, account_id: after.accounts[0]!["id"], day: "2027-12-30", amount: "1.00", sorted: true }).then(() => "taken", () => "refused")).toBe("refused");
      await agrees("the closed year");
    }, 900_000);

    it("bills the next year: dearer, without whoever left, and with the hours nobody did", async () => {
      const sheet = await sheetOf(murat!);
      await saveSheet(murat!, draftSheet(sheet, "2028-01-01", { percent: 3, roundTo: 100 }));
      const owes = (await season(lena!, "2027-12-31")).owes;
      const plan = await preview(murat!, { term: "2028", dueOn: "2028-02-15", hours: "2027" });
      expect(plan.problems).toEqual([]);
      const days = { title: "Fees 2028", term: "2028", dueOn: "2028-02-15" };
      const run = id((await saveRun(murat!, days, plan))["id"]);
      await readyForLook(murat!, run);
      await announce(petra!, run);
      const bills = (await co.rows("bills")).filter((b) => id(b["run_id"]) === run);
      const dues = (await co.rows("dues")).filter((d) => id(d["run_id"]) === run);
      expect([bills.length, add(bills, "total")]).toEqual([plan.totals.payers, plan.totals.total]);
      // Who left on the last day of the year pays nothing any more.
      const gone = (await co.rows("notices")).filter((n) => n["state"] === "confirmed").map((n) => id(n["member_id"]));
      expect(dues.filter((d) => gone.includes(id(d["member_id"])) && d["kind"] === "fee")).toEqual([]);
      // Ten euros an hour, raised by 3% to full euros: ten. Each member's line is what the hours' page says is open.
      const missing = [...owes.values()].filter((o) => o.open > 0);
      expect(missing.length).toBeGreaterThan(20);
      const rate = sheet.find((r) => r.code === "hours")!.amount;
      expect(add(dues.filter((d) => d["kind"] === "hours"), "amount")).toBe(missing.reduce((n, o) => n + Math.round((o.open / 60) * rate), 0));
      const input = (await figureInput(lena!)).input;
      const figures = figuresOn(input, "2028-01-01");
      expect(figures.total.all + figures.notReported).toBe(input.members.filter((m) => m.leavesOn == null || m.leavesOn >= "2028-01-01").length);

      // No mail goes to an address kept for examples, so nobody has heard yet and nothing may be debited. The treasurer posts letters.
      expect((await readyFor(murat!, { run }))!.bills).toEqual([]);
      await lettersPosted(murat!, bills.filter((b) => b["way"] === "debit"), today(murat!));
      const ready = (await readyFor(murat!, { run }))!;
      const whys = (list: readonly { why: string }[]) => [...new Set(list.map((x) => x.why))];
      expect([ready.bills.length, (await co.rows("bills")).filter((b) => id(b["run_id"]) === run && b["way"] === "debit").length]).toEqual([expect.any(Number), ready.bills.length]);
      expect([ready.bills.length > 100, whys(ready.unfit), whys(ready.apart)]).toEqual([true, [], []]);
      const [file] = await makeFiles(murat!, "2028-02-15", ready.bills, { lead: "Fees", run });
      const text = await textOf(murat!, id(file!["id"]));
      if (!text.ok) throw new Error(JSON.stringify(text).slice(0, 600));
      await uploaded(murat!, id(file!["id"]), text.fingerprint);
      expect([text.count, cents(file!["total"])]).toEqual([ready.bills.length, ready.total]);
      await agrees("the next fees");

      // A payer sees on their own page what the treasurer sees.
      const [bill] = bills.filter((b) => b["way"] === "transfer");
      await co.set("people", bill!["payer_id"], { email: co.mailbox("payer"), sign_in_email: co.mailbox("payer") });
      await co.inBrowser(async (page) => {
        await page.sendLink(co.mailbox("payer"), "en-US");
        const mail = await until(async () => (await co.mails(co.mailbox("payer"))).find((m) => /#[A-Za-z0-9_-]{20,}/.test(m.text)), "the sign-in mail", 60_000, 250);
        await page.openSignIn(/#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]!);
        expect(id((await readFamily(page))!.me["name"])).toBe(id((await co.row("people", bill!["payer_id"]))["name"]));
        const open = (await co.rows("bills")).filter((b) => id(b["payer_id"]) === id(bill!["payer_id"]) && b["state"] === "announced");
        expect(open.length).toBeGreaterThan(0);
        expect((await readOwing(page)).bills.map((b) => cents(b.row["balance"])).sort()).toEqual(open.map((b) => cents(b["balance"])).sort());
      });
    }, 900_000);
  });

/** Minutes a member has done in the season, by the bare rows. */
function hoursOf(rows: readonly Row[], member: string): number {
  return rows.filter((h) => id(h["member_id"]) === member && h["state"] === "confirmed" && h["season"] === "2027").reduce((n, h) => n + num(h["minutes"])!, 0);
}
