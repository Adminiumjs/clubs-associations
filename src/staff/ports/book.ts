/**
 * The cash book and the gifts: what a screen reads of a year, and each step that writes in it. A line that is wrong is never
 * written over: another one takes it back and says why. Every step can be pressed again after a broken line, and finds what the
 * first press left.
 */
import { byId, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { fromCents } from "../../fees/index.ts";
import { closings, isShut, monthChecks, shutUntil, yearAfter, carriedOver, type MonthChecks } from "../../screens/book/logic/closing.ts";
import { accountLines, betweenIn, BETWEEN, entryOf, holds, lastOf, LINKS, monthOf, openingsOf, type AccountLine, type Entry, type Link } from "../../screens/book/logic/entries.ts";
import { bankLineOf, besideTheBank, expected, unlike, without, type BankLine, type Beside, type Missing, type Sources } from "../../screens/book/logic/missing.ts";
import { refusalOf, today, type Condition, type StaffPort } from "../port.ts";
import { cents, day, keyOf } from "./money.ts";

const id = (v: unknown): string => String(v);

// ── the lines of a year, as the treasurer's evening needs them ──
export const lines = (port: StaffPort, year: string): Promise<Row[]> => port.rows("entries", { where: [{ column: "year_id", op: "eq", value: year }], order: "day.asc" });
export const entriesOf = async (port: StaffPort, year: string): Promise<Entry[]> => (await lines(port, year)).map(entryOf);
export const toSort = async (port: StaffPort, year: string): Promise<Row[]> => (await lines(port, year)).filter((e) => !yes(e["sorted"]));

export interface Book {
  settings: Row;
  years: Row[];
  year: Row;
  /** The year new lines go into. */
  open: Row | null;
  accounts: Row[];
  categories: Row[];
  balances: Row[];
  entries: Entry[];
  openings: Map<string, number>;
  /** What each account holds today by the book. */
  now: Map<string, number>;
  between: Set<string>;
  /** The bank's own lines, by id; null for whoever may not read them. */
  bank: Map<string, BankLine> | null;
  sources: Sources;
  missing: Missing[];
  /** Lines whose sum differs from the row they came from. */
  unlike: { entry: Entry; cents: number }[];
  /** Lists this person may not read: what comes from them is not checked here. */
  unseen: boolean;
  closed: Map<string, Entry>;
  /** The last day of the last closed month. */
  shut: string | null;
  main: Row | null;
  people: Map<string, Row>;
  today: string;
}
/** A list by its ids, a hundred at a time. */
async function byIds(port: StaffPort, table: string, column: string, ids: readonly unknown[]): Promise<Row[]> {
  const all = [...new Set(ids.filter((x) => x !== null && x !== undefined && x !== "").map(id))];
  const parts = Array.from({ length: Math.ceil(all.length / 100) }, (_, i) => all.slice(i * 100, i * 100 + 100));
  return (await Promise.all(parts.map((value) => port.rows(table, { where: [{ column, op: "in", value }] })))).flat();
}
export const openYear = (settings: Row, years: readonly Row[]): Row | null => years.find((y) => id(y["id"]) === idOf(settings["open_year_id"]) && y["state"] !== "closed") ?? null;
/** The oldest year that is not closed: what somebody who opens the year sheet is at. */
export const yearAtWork = (years: readonly Row[]): Row | null => [...years].sort((a, b) => id(a["from_on"]).localeCompare(id(b["from_on"]))).find((y) => y["state"] !== "closed") ?? null;

/** Adminium answers only so many questions a minute, and a book asks a good dozen at once: the reading waits as long as it is told to, twice. */
const patient = (port: StaffPort): StaffPort => ({
  ...port,
  rows: async (table, query) => {
    for (let tries = 0; ; tries += 1) {
      try {
        return await port.rows(table, query);
      } catch (error) {
        const e = error as { status?: unknown; retryAfterMs?: unknown } | null;
        if (e?.status !== 429 || tries === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(typeof e.retryAfterMs === "number" ? e.retryAfterMs : 5_000, 30_000)));
      }
    }
  },
});
/** A year of the book with everything its money is known by; null where the club has no book yet. */
export async function readBook(at: StaffPort, which: string | null = null): Promise<Book | null> {
  const port = patient(at);
  const me = port.me();
  const may = (table: string) => me.can(table, "read");
  const [[settings = {}], years, accounts, categories, kept] = await Promise.all([may("settings") ? port.rows("settings") : [], port.rows("book_years", { order: "from_on.asc" }), port.rows("accounts"), port.rows("categories"), port.rows("year_balances")]);
  const open = openYear(settings, years);
  const year = which === null ? (open ?? yearAtWork(years)) : (years.find((y) => id(y["id"]) === which) ?? null);
  if (year === null) return null;
  const [from, to] = [day(year["from_on"])!, day(year["to_on"])!];
  const within = (column: string): Condition[] => [{ column, op: "gte", value: from }, { column, op: "lte", value: to }];
  const list = (table: string, where: Condition[], part = true) => (part && may(table) ? port.rows(table, { where }) : Promise.resolve(null));
  const gifts = port.has("gifts");
  const [rows, bankRows, payments, files, returned, refunds, events, given, sentBack] = await Promise.all([
    port.rows("entries", { where: [{ column: "year_id", op: "eq", value: year["id"] }] }), list("bank_lines", within("day")), list("payments", within("paid_on")), list("debit_files", [{ column: "state", op: "eq", value: "booked" }, ...within("due_on")]),
    list("debit_lines", [{ column: "state", op: "eq", value: "returned" }, ...within("returned_on")]), list("refunds", [{ column: "state", op: "eq", value: "paid" }, ...within("paid_on")]), list("money_events", within("day")),
    list("donations", within("day"), gifts), list("donations", within("returned_on"), gifts),
  ]);
  const sources: Sources = { payments, files, returned, refunds, events, gifts: given === null ? null : [...byId([...given, ...(sentBack ?? [])]).values()] };
  const want = expected(sources, from, to);
  const { missing, found } = await notElsewhere(port, without(want, rows.map(entryOf)));
  // Adminium may have written a line between the two reads: it belongs to the picture that names nothing missing.
  const entries = [...rows, ...found.filter((r) => idOf(r["year_id"]) === id(year["id"]) && !rows.some((x) => x["id"] === r["id"]))].map(entryOf);
  const balances = await livingOpenings(port, year, years, accounts, kept);
  const openings = openingsOf(balances, id(year["id"]));
  const main = accounts.find((a) => id(a["id"]) === idOf(settings["main_account_id"])) ?? accounts.find((a) => a["kind"] === "bank") ?? null;
  const closed = closings(entries, idOf(main?.["id"]));
  const people = may("people") ? byId(await byIds(port, "people", "id", [...(payments ?? []), ...(returned ?? [])].map((r) => r["payer_id"]).concat((sources.gifts ?? []).map((g) => g["person_id"])))) : new Map<string, Row>();
  return {
    settings, years, year, open, accounts, categories, balances, entries, openings, now: holds(entries, openings), between: betweenIn(categories), bank: bankRows === null ? null : new Map(bankRows.map((l) => [id(l["id"]), bankLineOf(l)])), sources, missing,
    unlike: unlike(want, entries), unseen: [payments, files, returned, refunds, events].includes(null), closed, shut: shutUntil(closed), main, people, today: today(port),
  };
}
/**
 * While the year before is still open, lines come into it and its accounts are counted: what this year begins with is worked out
 * from it each time. Its closing writes the sums down for good.
 */
async function livingOpenings(port: StaffPort, year: Row, years: readonly Row[], accounts: readonly Row[], kept: Row[]): Promise<Row[]> {
  const first = Date.parse(`${day(year["from_on"])!}T12:00:00Z`);
  const last = years.find((y) => y["state"] !== "closed" && Date.parse(`${day(y["to_on"])!}T12:00:00Z`) + 86_400_000 === first);
  if (last === undefined || !kept.some((b) => idOf(b["year_id"]) === id(last["id"]))) return kept;
  const [from, to] = [id(last["id"]), id(year["id"])];
  const sums = carriedOver(accountLines(accounts, kept, await entriesOf(port, from), from));
  const mine = (account: string) => kept.find((b) => idOf(b["year_id"]) === to && idOf(b["account_id"]) === account) ?? { year_id: year["id"], account_id: account, counted: null, difference_note: null };
  return [...kept.filter((b) => idOf(b["year_id"]) !== to || !sums.some((c) => c.account === idOf(b["account_id"]))), ...sums.map((c) => ({ ...mine(c.account), opening: fromCents(c.cents) }))];
}
/** A line may stand in another year than its day says: what is really missing is in none. */
async function notElsewhere(port: StaffPort, list: readonly Missing[]): Promise<{ missing: Missing[]; found: Row[] }> {
  const missing: Missing[] = [];
  const found: Row[] = [];
  for (const link of LINKS) {
    const mine = list.filter((m) => m.link === link);
    if (mine.length === 0) continue;
    const there = await byIds(port, "entries", link, mine.map((m) => m.id));
    missing.push(...without(mine, there.map(entryOf)));
    found.push(...there);
  }
  return { missing: missing.sort((a, b) => a.day.localeCompare(b.day)), found };
}
/** The bank account beside the bank's own list, up to a day; null where there is no list, or this person may not read it. */
export function beside(book: Book, until = "9999"): Beside | null {
  const list = day(book.main?.["list_until"]);
  if (book.bank === null || book.main === null || list === null || book.bank.size === 0) return null;
  const found = besideTheBank([...book.bank.values()], book.entries, { payments: book.sources.payments ?? [], gifts: book.sources.gifts ?? [], returned: book.sources.returned ?? [] }, id(book.main["id"]), list < until ? list : until, day(book.year["from_on"])!);
  return found.from === null ? null : found;
}
export const accountsOf = (book: Book): AccountLine[] => accountLines(book.accounts, book.balances, book.entries, id(book.year["id"]));
export const checksOf = (book: Book, month: string): MonthChecks =>
  monthChecks(month, { entries: book.entries, openings: book.openings, accounts: book.accounts, between: book.between, closed: book.closed, missing: book.missing, today: book.today, from: day(book.year["from_on"])!, to: day(book.year["to_on"])!, listUntil: day(book.main?.["list_until"]), beside: (until) => beside(book, until) });

/** The bank's list ends before a month does, and the treasurer has seen the balance of its last day at the bank: the list holds until then. */
export async function bankShows(port: StaffPort, book: Book, until: string): Promise<void> {
  if (book.main !== null && until > (day(book.main["list_until"]) ?? "")) await port.update("accounts", id(book.main["id"]), { list_until: until });
}

// ── sorting ──
/** A line has its place: its category, unless the one it came with is right. */
export const sort = (port: StaffPort, line: string, category?: string): Promise<Row> => port.update("entries", line, { ...(category === undefined ? {} : { category_id: category }), sorted: true });
/**
 * Sorted by the treasurer. What came in by transfer names a person, and the bank's own line keeps that name: the book lets go of it
 * here, so that whoever audits the year never reads it.
 */
export const place = (port: StaffPort, entry: Entry, category: string): Promise<Row> => port.update("entries", entry.id, { category_id: category, sorted: true, ...(entry.bankLineId !== null && entry.cents > 0 ? { text: null } : {}) });
/** The book as it is once lines were placed, without asking for all of it again: a line's place moves no money. */
export const withPlaced = (book: Book, placed: ReadonlyMap<string, string>): Book =>
  placed.size === 0 ? book : { ...book, entries: book.entries.map((e) => (e.sorted || !placed.has(e.id) ? e : { ...e, sorted: true, categoryId: placed.get(e.id)!, text: e.bankLineId !== null && e.cents > 0 ? null : e.text })) };
/** The category that no area counts, made when the first move needs it. */
export async function betweenCategory(port: StaffPort, name: string): Promise<string> {
  const found = (await port.rows("categories")).find((c) => c["area"] === BETWEEN);
  return id((found ?? (await port.save("categories", { name, area: BETWEEN, way: "both", position: 99 })))["id"]);
}
const yearFor = (book: Book, on: string): Row => (on >= day(book.year["from_on"])! && on <= day(book.year["to_on"])! && book.year["state"] !== "closed" ? book.year : (book.open ?? book.year));
/** No line is written into a month that is shut: the screens offer no such day, and a page left open since then is stopped here. */
function written(book: Book, on: string, more: Row): Row {
  if (isShut(on, book.shut)) throw new Error("this month is closed");
  return { year_id: yearFor(book, on)["id"], day: on, sorted: true, ...more };
}

/** Lines above a number that say just this: what a press whose answer got lost has left. */
async function writtenSince(port: StaffPort, above: number, values: Row): Promise<Row | null> {
  const found = await port.rows("entries", { where: [{ column: "number_seq", op: "gt", value: above }, { column: "day", op: "eq", value: values["day"] }] });
  return found.find((r) => cents(r["amount"]) === cents(values["amount"]) && idOf(r["account_id"]) === idOf(values["account_id"]) && idOf(r["corrects_id"]) === null && str(r["text"]) === str(values["text"]) && str(r["between_key"]) === str(values["between_key"])) ?? null;
}
/** The last number of the book: held from the first press on, so that a second one can tell what the first has written. */
export async function lastNumber(port: StaffPort): Promise<number> {
  return num((await port.rows("entries", { where: [{ column: "number_seq", op: "gt", value: 0 }], order: "number_seq.desc", limit: 1 }))[0]?.["number_seq"]) ?? 0;
}
export interface Typed { day: string; cents: number; accountId: string; categoryId: string; text: string; photo?: string | null; countDay?: string }
/** One line by hand. `above` is `lastNumber` as it was before the first press. */
export async function writeDown(port: StaffPort, book: Book, one: Typed, above: number): Promise<Row> {
  const values = written(book, one.day, { account_id: one.accountId, category_id: one.categoryId, amount: fromCents(one.cents), text: one.text.slice(0, 200), ...(one.photo == null ? {} : { photo: one.photo }), ...(one.countDay === undefined ? {} : { count_day: one.countDay }) });
  return (await writtenSince(port, above, values)) ?? port.save("entries", values);
}

/** Money the club moves from one of its accounts to another. The half the bank's list will bring is not written here: it is waited for. */
export async function moveOver(port: StaffPort, book: Book, one: { from: string; to: string; day: string; cents: number; text: string; key: string }, names: { between: string }): Promise<void> {
  const category = await betweenCategory(port, names.between);
  const listed = (account: string) => day(book.accounts.find((a) => id(a["id"]) === account)?.["list_until"]) !== null;
  const there = (await port.rows("entries", { where: [{ column: "between_key", op: "eq", value: one.key }] })).map(entryOf);
  for (const [account, sum] of [[one.from, -one.cents], [one.to, one.cents]] as const)
    if (!listed(account) && !there.some((e) => e.accountId === account)) await port.save("entries", written(book, one.day, { account_id: account, category_id: category, amount: fromCents(sum), text: one.text.slice(0, 200), between_key: one.key }));
}
/** A half that waits for just this sum, in another account: the line of the bank is its other end. */
export const waitingHalf = (entry: Entry, halves: readonly { key: string; list: Entry[]; cents: number }[]): string | null => halves.filter((h) => h.cents === -entry.cents && h.list.every((e) => e.betweenKey !== null && e.accountId !== entry.accountId)).map((h) => h.key).sort()[0] ?? null;
/** The other end of a line that came into a month after it was shut stands on the first day that is open. */
const openDay = (book: Book, on: string): string => (isShut(on, book.shut) ? (dayOfRight(book)?.day ?? on) : on);
/** One of our own accounts is at the other end: joined to the half that waits, or both ends written now. */
export async function sortBetween(port: StaffPort, book: Book, entry: Entry, other: { key: string } | { account: string }, names: { between: string; text: string }): Promise<void> {
  const category = await betweenCategory(port, names.between);
  const key = "key" in other ? other.key : `move-${entry.id}`;
  if ("account" in other && (await port.rows("entries", { where: [{ column: "between_key", op: "eq", value: key }] })).every((r) => id(r["id"]) === entry.id))
    await port.save("entries", written(book, openDay(book, entry.day), { account_id: other.account, category_id: category, amount: fromCents(-entry.cents), text: names.text.slice(0, 200), between_key: key }));
  await port.update("entries", entry.id, { category_id: category, between_key: key, sorted: true });
}
/** The account the pay service holds the club's money in, made when the first payout needs it. */
export async function providerAccount(port: StaffPort, book: Book, name: string): Promise<string> {
  const set = idOf(book.settings["online_account_id"]);
  if (set !== null) return set;
  const found = (await port.rows("accounts")).find((a) => a["kind"] === "provider") ?? (await port.save("accounts", { name, kind: "provider" }));
  await port.update("settings", id(book.settings["id"]), { online_account_id: found["id"] });
  return id(found["id"]);
}
/** What a payout of the pay service is in the book: out of its account, into the bank, and what it kept. */
export async function sortPayout(port: StaffPort, book: Book, entry: Entry, one: { account: string; fee: number; feeCategory: string }, names: { between: string; payout: string; fee: string }): Promise<void> {
  const category = await betweenCategory(port, names.between);
  const key = `payout-${entry.id}`;
  const there = (await port.rows("entries", { where: [{ column: "account_id", op: "eq", value: one.account }, { column: "day", op: "eq", value: openDay(book, entry.day) }] })).map(entryOf);
  if (!there.some((e) => e.betweenKey === key)) await port.save("entries", written(book, openDay(book, entry.day), { account_id: one.account, category_id: category, amount: fromCents(-entry.cents), text: names.payout.slice(0, 200), between_key: key }));
  // The fee has no key of its own: its text names the payout, and there is one a payout.
  if (one.fee !== 0 && !there.some((e) => e.betweenKey === null && e.text === names.fee && e.cents === -one.fee)) await port.save("entries", written(book, openDay(book, entry.day), { account_id: one.account, category_id: one.feeCategory, amount: fromCents(-one.fee), text: names.fee.slice(0, 200) }));
  await port.update("entries", entry.id, { category_id: category, between_key: key, sorted: true });
}
/** The line Adminium should have written and did not: the same line, with the same tie to its row, so there can never be two. */
export async function writeMissing(port: StaffPort, book: Book, one: Missing): Promise<void> {
  if ((await port.rows("entries", { where: [{ column: one.link, op: "eq", value: one.id }] })).length > 0) return;
  try {
    await port.save("entries", { year_id: yearFor(book, one.day)["id"], day: one.day, amount: fromCents(one.cents), text: one.text, sorted: false, [one.link]: one.id, ...(one.accountId === null ? {} : { account_id: one.accountId }) });
  } catch (error) {
    // Adminium was quicker after all.
    if (refusalOf(error)?.reason !== "taken" && (await port.rows("entries", { where: [{ column: one.link, op: "eq", value: one.id }] })).length === 0) throw error;
  }
}
/** A line of the bank that has no line in the book. */
export async function writeBankLine(port: StaffPort, book: Book, line: BankLine): Promise<void> {
  if (book.main === null || (await port.rows("entries", { where: [{ column: "bank_line_id", op: "eq", value: line.id }] })).length > 0) return;
  await port.save("entries", { year_id: yearFor(book, line.day)["id"], account_id: book.main["id"], day: line.day, amount: fromCents(line.cents), text: [line.name, line.text].filter((x) => x !== null).join(", ").slice(0, 200) || null, bank_line_id: line.id, sorted: false });
}
/** What the bank took for a debit that came back, in the same line: the debit itself stands in the book by itself, and this beside it. */
export async function writeCharge(port: StaffPort, book: Book, { line, cents: sum }: Beside["charges"][number], category: string | null, text: string): Promise<void> {
  if (book.main === null || (await port.rows("entries", { where: [{ column: "bank_line_id", op: "eq", value: line.id }] })).length > 0) return;
  await port.save("entries", { year_id: yearFor(book, line.day)["id"], account_id: book.main["id"], day: line.day, amount: fromCents(sum), text: text.slice(0, 200), bank_line_id: line.id, ...(category === null ? { sorted: false } : { category_id: category, sorted: true }) });
}
export const moveToYear = (port: StaffPort, entry: string, year: string): Promise<Row> => port.update("entries", entry, { year_id: year });
export const addPhoto = async (port: StaffPort, entry: string, file: Blob, name: string): Promise<Row> => port.update("entries", entry, { photo: await port.upload("entries", "photo", file, name, entry) });

// ── putting right ──
/** The day a line that puts another one right is written on: today, as long as the wrong one's year is open for it; never in a month that is shut. */
export function dayOfRight(book: Book): { day: string; year: Row } | null {
  const [to, open] = [day(book.year["to_on"])!, book.year["state"] !== "closed"];
  const last = book.today < to ? book.today : to;
  if (open && last >= day(book.year["from_on"])! && (book.shut === null || last > book.shut)) return { day: last, year: book.year };
  if (book.open === null || book.today < day(book.open["from_on"])! || book.today > day(book.open["to_on"])!) return null;
  return { day: book.today, year: book.open };
}
export interface Right { cents: number; accountId: string; categoryId: string; text: string }
/**
 * The wrong line stays as it is. A second one takes it back and says why; a third one, if there is something right to write, holds
 * it. Each names the one before it, and each line can be named once: pressed twice, nothing is written twice.
 */
export async function putRight(port: StaffPort, book: Book, wrong: Entry, right: Right | null, why: string, at: { day: string; year: Row } | null = dayOfRight(book)): Promise<void> {
  if (at === null) throw new Error("no year is open for this day");
  const after = async (of: string): Promise<Row | null> => (await port.rows("entries", { where: [{ column: "corrects_id", op: "eq", value: of }] }))[0] ?? null;
  const common = { year_id: at.year["id"], day: at.day, sorted: true };
  const back = (await after(wrong.id)) ?? (await port.save("entries", { ...common, account_id: wrong.accountId, category_id: wrong.categoryId, amount: fromCents(-wrong.cents), text: why.slice(0, 200), corrects_id: wrong.id, ...(wrong.betweenKey === null ? {} : { between_key: wrong.betweenKey }) }));
  if (right !== null && (await after(id(back["id"]))) === null) await port.save("entries", { ...common, account_id: right.accountId, category_id: right.categoryId, amount: fromCents(right.cents), text: right.text.slice(0, 200), corrects_id: back["id"] });
  if (!wrong.sorted) await port.update("entries", wrong.id, { sorted: true });
}
/** While its month is open, a line may still get another category or other words; its day and its sum never change. */
export const changeInPlace = (port: StaffPort, entry: string, patch: { category?: string; text?: string }): Promise<Row> => port.update("entries", entry, { ...(patch.category === undefined ? {} : { category_id: patch.category }), ...(patch.text === undefined ? {} : { text: patch.text.slice(0, 200) }) });

// ── a month ──
/** Shut with a line of its own: nought on the bank's account, on the month's last day, with what each account held then. */
export async function closeMonth(port: StaffPort, book: Book, month: string, text: string): Promise<void> {
  const checks = checksOf(book, month);
  if (!checks.ok || book.main === null) throw new Error("this month is not ready");
  if (book.closed.has(month)) return;
  const last = lastOf(month);
  const [between] = book.between;
  try {
    await port.save("entries", { year_id: book.year["id"], account_id: book.main["id"], ...(between === undefined ? {} : { category_id: between }), day: last, amount: fromCents(0), text: text.slice(0, 200), sorted: true, count_day: last });
  } catch (error) {
    // Somebody else has closed it in the same moment.
    if ((await port.rows("entries", { where: [{ column: "account_id", op: "eq", value: book.main["id"] }, { column: "count_day", op: "eq", value: last }] })).length === 0) throw error;
  }
}
export const heldOn = (book: Book, on: string): Map<string, number> => holds(book.entries, book.openings, on);
export { lastOf, monthOf };

// ── a year ──
async function balanceOf(port: StaffPort, year: string, account: string, patch: Row): Promise<void> {
  const [row] = await port.rows("year_balances", { where: [{ column: "year_id", op: "eq", value: year }, { column: "account_id", op: "eq", value: account }] });
  if (row === undefined) await port.save("year_balances", { year_id: year, account_id: account, ...patch });
  else if (Object.entries(patch).some(([c, v]) => (c === "difference_note" ? str(row[c]) !== str(v) : row[c] === null || cents(row[c]) !== cents(v)))) await port.update("year_balances", id(row["id"]), patch);
}
export const setOpening = (port: StaffPort, year: string, account: string, sum: number): Promise<void> => balanceOf(port, year, account, { opening: fromCents(sum) });
export const setCounted = (port: StaffPort, year: string, account: string, sum: number, note: string | null): Promise<void> => balanceOf(port, year, account, { counted: fromCents(sum), difference_note: note });
/** The year after this one, open from now on: what comes in next goes there, and it begins with what the accounts hold. */
export async function openNext(port: StaffPort, book: Book): Promise<Row> {
  const next = yearAfter(book.year);
  const there = (await port.rows("book_years")).find((y) => day(y["from_on"]) === next.from) ?? (await port.save("book_years", { name: next.name, from_on: next.from, to_on: next.to }));
  await carry(port, book, id(there["id"]));
  if (idOf(book.settings["open_year_id"]) !== id(there["id"])) await port.update("settings", id(book.settings["id"]), { open_year_id: there["id"] });
  return there;
}
async function carry(port: StaffPort, book: Book, next: string): Promise<void> {
  for (const c of carriedOver(accountsOf(book))) await setOpening(port, next, c.account, c.cents);
}
export const toAuditors = (port: StaffPort, year: string): Promise<Row> => port.update("book_years", year, { state: "checking" });
export const fromAuditors = (port: StaffPort, year: string): Promise<Row> => port.update("book_years", year, { state: "open" }, { state: "checking" });
/** For good: Adminium takes it only from the board, and only with every line sorted and in its own year. */
export const close = (port: StaffPort, year: string): Promise<Row> => port.update("book_years", year, { state: "closed" });
/** First the new year gets its first day's sums from the old one's last, then the old one is shut: afterwards nobody could look them up in an open year. */
export async function closeYear(port: StaffPort, book: Book, next: string): Promise<void> {
  await carry(port, book, next);
  if ((await port.row("book_years", id(book.year["id"])))?.["state"] !== "closed") await close(port, id(book.year["id"]));
}
export async function letRead(port: StaffPort, year: string, person: string, from: string | null, to: string): Promise<void> {
  const [mine] = await port.rows("auditors", { where: [{ column: "year_id", op: "eq", value: year }, { column: "user_id", op: "eq", value: person }] });
  await (mine === undefined ? port.save("auditors", { year_id: year, user_id: person, from_on: from, to_on: to }) : port.update("auditors", id(mine["id"]), { from_on: from, to_on: to }));
}

// ── gifts ──
export interface Gifts { settings: Row; gifts: Row[]; receipts: Row[]; lines: Row[]; people: Map<string, Row>; entries: Entry[]; bank: Map<string, BankLine>; today: string }
/** Every gift with its receipts, and the lines of the book that say "gift" and name nobody. */
export async function readGifts(port: StaffPort): Promise<Gifts> {
  const [[settings = {}], gifts, receipts, receiptLines] = await Promise.all([port.rows("settings"), port.rows("donations", { order: "day.desc" }), port.rows("receipts"), port.rows("receipt_lines")]);
  const category = idOf(settings["gifts_category_id"]);
  const entries = category === null || !port.me().can("entries", "read") ? [] : (await port.rows("entries", { where: [{ column: "category_id", op: "eq", value: category }] })).map(entryOf);
  const unnamed = unnamedGifts(entries, gifts);
  const bank = port.me().can("bank_lines", "read") ? await byIds(port, "bank_lines", "id", unnamed.map((e) => e.bankLineId)) : [];
  return { settings, gifts, receipts, lines: receiptLines, people: byId(await byIds(port, "people", "id", [...gifts.map((g) => g["person_id"]), ...receipts.flatMap((r) => [r["person_id"], r["signer_id"]])])), entries, bank: new Map(bank.map((l) => [id(l["id"]), bankLineOf(l)])), today: today(port) };
}
/** Sorted as gifts from the bank's list, with nobody's name on them: without one there is no receipt, and no thanks. */
export function unnamedGifts(entries: readonly Entry[], gifts: readonly Row[]): Entry[] {
  const back = new Set(entries.map((e) => e.correctsId));
  const noted = new Set(gifts.map((g) => idOf(g["bank_line_id"])));
  return entries.filter((e) => e.sorted && e.bankLineId !== null && e.from === null && e.cents > 0 && !back.has(e.id) && !noted.has(e.bankLineId));
}
/** No more than a receipt and a thank-you need. */
export const saveGiver = (port: StaffPort, one: { name: string; street: string; zip: string; town: string; email: string; country: string | null; language: string | null }): Promise<Row> => {
  const parts = one.name.trim().split(/\s+/);
  const clean = (s: string) => (s.trim() === "" ? null : s.trim());
  // A shop has one name: it stands whole in the last one, and a dash would stand on its receipt.
  return port.save("people", { first_name: parts.length > 1 ? parts.slice(0, -1).join(" ").slice(0, 80) : null, last_name: (parts.at(-1) ?? "").slice(0, 80), street: clean(one.street), zip: clean(one.zip), town: clean(one.town), email: clean(one.email), country: one.country, language: one.language });
};
export interface Gift { person: string; day: string; cents: number; way: "bank" | "online" | "cash_counted" | "waived_expense"; purpose: string | null; bankLine?: string }
/** A gift written down. Adminium writes its line into the book by itself, if money came. */
export async function noteGift(port: StaffPort, one: Gift, above: number): Promise<Row> {
  const values = { person_id: one.person, day: one.day, amount: fromCents(one.cents), way: one.way, purpose: one.purpose, ...(one.bankLine === undefined ? {} : { bank_line_id: one.bankLine }) };
  const same = (r: Row) => cents(r["amount"]) === one.cents && r["way"] === one.way && str(r["purpose"]) === str(one.purpose) && Number(r["id"]) > above;
  const there = one.bankLine === undefined ? (await port.rows("donations", { where: [{ column: "person_id", op: "eq", value: one.person }, { column: "day", op: "eq", value: one.day }] })).find(same) : (await port.rows("donations", { where: [{ column: "bank_line_id", op: "eq", value: one.bankLine }] }))[0];
  return there ?? port.save("donations", values);
}
export async function lastGift(port: StaffPort): Promise<number> {
  return num((await port.rows("donations", { order: "id.desc", limit: 1 }))[0]?.["id"]) ?? 0;
}
/**
 * Adminium writes a gift's line on the gift's own day, even into a month that is shut. The line it stands for is taken back on that
 * same day: the two are nought together, and the month still holds what its closing says and what the bank had.
 */
const sameDay = (book: Book, entry: Entry): { day: string; year: Row } | null =>
  book.year["state"] !== "closed" && entry.day >= day(book.year["from_on"])! && entry.day <= day(book.year["to_on"])! ? { day: entry.day, year: book.year } : dayOfRight(book);
/**
 * A gift that came by the bank's list has a line in the book already, and Adminium writes one for every gift. The first is taken
 * back, so that the money stands there once.
 */
export async function nameGiver(port: StaffPort, book: Book, entry: Entry, one: Gift, why: string): Promise<Row> {
  const gift = await noteGift(port, { ...one, bankLine: entry.bankLineId! }, 0);
  await putRight(port, book, entry, null, why, sameDay(book, entry));
  return gift;
}
/** Sent back: refused while it stands on a receipt. `entry` is the bank's own line of it, if the book has one: it would stand there twice. */
export async function returnGift(port: StaffPort, book: Book | null, gift: string, on: string, entry: Entry | null, why: string): Promise<void> {
  if ((await port.row("donations", gift))?.["state"] !== "returned") await port.update("donations", gift, { state: "returned", returned_on: on });
  if (entry !== null && book !== null) await putRight(port, book, entry, null, why, sameDay(book, entry));
}

// ── receipts ──
/**
 * A receipt for some gifts of one person: written with its lines, then issued, and shut from that moment. Its number is taken as
 * it is written. If the line breaks before it is issued, the next press finds that one and issues it, instead of taking another.
 */
export async function issue(port: StaffPort, receipt: Row, gifts: readonly string[]): Promise<Row> {
  const mine = [...gifts].sort();
  const [held = null] = (await byIds(port, "receipt_lines", "donation_id", mine)).map((l) => idOf(l["receipt_id"]));
  const there = held === null ? null : await port.row("receipts", held);
  // Begun for other gifts: that one is finished or withdrawn first.
  if (there !== null && (await port.rows("receipt_lines", { where: [{ column: "receipt_id", op: "eq", value: held }] })).map((l) => idOf(l["donation_id"])).sort().join() !== mine.join()) throw new Error("one of these gifts stands on another receipt");
  if (there !== null && there["state"] === "issued") return there;
  const made = there ?? (await port.save("receipts", receipt, { children: { receipt_lines: mine.map((g) => ({ donation_id: g })) }, clientKey: await receiptKey(port, receipt, mine) }));
  if (made["state"] === "issued") return made;
  try {
    return await port.update("receipts", id(made["id"]), { state: "issued" });
  } catch (error) {
    const now = await port.row("receipts", id(made["id"])).catch(() => null);
    if (now?.["state"] === "issued") return now;
    throw error;
  }
}
/** The same gifts after the same withdrawn ones are the same press; after another was withdrawn they are a new receipt. */
async function receiptKey(port: StaffPort, receipt: Row, gifts: readonly string[]): Promise<string> {
  const gone = await port.rows("receipts", { where: [{ column: "person_id", op: "eq", value: receipt["person_id"] }, { column: "state", op: "eq", value: "withdrawn" }] });
  return keyOf("gift-receipt", gifts, gone.map((r) => id(r["id"])).sort());
}
/** Taken back, with its reason; its gifts can stand on a new one. */
export async function withdraw(port: StaffPort, receipt: string, reason: string): Promise<void> {
  if ((await port.row("receipts", receipt))?.["state"] !== "withdrawn") await port.update("receipts", receipt, { state: "withdrawn", reason: reason.slice(0, 300) });
  for (const line of await port.rows("receipt_lines", { where: [{ column: "receipt_id", op: "eq", value: receipt }] })) if (idOf(line["donation_id"]) !== null) await port.update("receipt_lines", id(line["id"]), { donation_id: null });
}
export type { AccountLine, Beside, Entry, Link, Missing };

// ── the accounts and the categories ──
export const saveAccount = (port: StaffPort, account: string | null, patch: Row): Promise<Row> => (account === null ? port.save("accounts", patch) : port.update("accounts", account, patch));
export const saveCategory = (port: StaffPort, category: string | null, patch: Row): Promise<Row> => (category === null ? port.save("categories", patch) : port.update("categories", category, patch));
/** The usual categories of a club, in its own language: those that are there by name are left as they are. */
export async function usualCategories(port: StaffPort, list: readonly { name: string; area: string; way: string }[]): Promise<number> {
  const there = await port.rows("categories");
  const last = Math.max(0, ...there.filter((c) => c["area"] !== BETWEEN).map((c) => num(c["position"]) ?? 0));
  const fresh = list.filter((c) => !there.some((x) => str(x["name"])?.toLowerCase() === c.name.toLowerCase()));
  for (const [i, c] of fresh.entries()) await port.save("categories", { ...c, position: last + i + 1 });
  return fresh.length;
}
/** The club keeps cash: its box is an account of its own, and the pages of the box appear. */
export async function keepCash(port: StaffPort, book: Book, on: boolean, name: string): Promise<void> {
  if (on && !(await port.rows("accounts")).some((a) => a["kind"] === "cash_box")) await port.save("accounts", { name, kind: "cash_box" });
  if (yes(book.settings["cash_box_on"]) !== on) await port.update("settings", id(book.settings["id"]), { cash_box_on: on });
}

// ── what somebody paid in fees: a statement, never a receipt for a gift ──
export interface Paid { day: string; cents: number; way: "bank" | "till" | "online" | "debit" | "refund"; bill: string; lines: { text: string; who: string | null; cents: number }[] }
/** Everything a payer paid in a year, and what went back to them, each on its day with what it was for. */
export async function paidIn(port: StaffPort, payer: string, year: string): Promise<Paid[]> {
  const mine: Condition = { column: "payer_id", op: "eq", value: payer };
  const [payments, debits, bills, dues] = await Promise.all([port.rows("payments", { where: [mine] }), port.rows("debit_lines", { where: [mine] }), port.rows("bills", { where: [mine] }), port.rows("dues", { where: [mine] })]);
  const refunds = await byIds(port, "refunds", "bill_id", bills.map((b) => b["id"]));
  const members = byId(await byIds(port, "members", "id", dues.map((d) => d["member_id"])));
  const people = byId(await byIds(port, "people", "id", [...members.values()].map((m) => m["person_id"])));
  const of = (bill: unknown) => ({ bill: str(bills.find((b) => id(b["id"]) === id(bill))?.["number_seq"]) ?? "–", lines: dues.filter((d) => id(d["bill_id"]) === id(bill)).map((d) => ({ text: str(d["text"]) ?? "", who: str(people.get(id(members.get(id(d["member_id"]))?.["person_id"]))?.["name"]), cents: cents(d["amount"]) })) });
  const all: Paid[] = [
    ...payments.filter((p) => !yes(p["voided"])).flatMap((p): Paid[] => {
      const on = day(p["paid_on"] ?? p["paid_at"])!;
      return [{ day: on, cents: cents(p["amount"]), way: String(p["method"]) as Paid["way"], ...of(p["bill_id"]) }, ...(cents(p["refunded"]) > 0 ? [{ day: on, cents: -cents(p["refunded"]), way: "refund" as const, ...of(p["bill_id"]) }] : [])];
    }),
    ...debits.filter((d) => d["state"] === "booked").map((d) => ({ day: day(d["due_on"])!, cents: cents(d["amount"]), way: "debit" as const, ...of(d["bill_id"]) })),
    ...refunds.filter((r) => r["state"] === "paid").map((r) => ({ day: day(r["paid_on"])!, cents: -cents(r["amount"]), way: "refund" as const, ...of(r["bill_id"]) })),
  ];
  return all.filter((p) => p.day.startsWith(year)).sort((a, b) => a.day.localeCompare(b.day));
}
/** The person who signs: whoever is at work, as the register knows them. */
export async function signerOf(port: StaffPort): Promise<Row | null> {
  const me = port.me().id;
  return me === null ? null : ((await port.rows("people", { where: [{ column: "user_id", op: "eq", value: me }], limit: 1 }))[0] ?? null);
}
