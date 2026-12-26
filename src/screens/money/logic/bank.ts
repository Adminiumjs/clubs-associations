/**
 * The bank's own list: read on this page, compared with what the club knows, and kept line by line where each belongs.
 *
 * Nothing here moves money. A line is known by its mark, a payment by the line and the bill it is for, so the same list read
 * twice, a save that lost its answer and a second treasurer at the same moment all end in one row each.
 */
import { notInBook } from "../../../staff/ports/book.ts";
import { compare, match, readBankList, reasonOf, type AccountList, type Booking, type BankList, type CsvWish, type OpenBill, type Part, type Proposal, type Reason, type SentFile } from "../../../bank-list/index.ts";
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { referenceOf } from "../../../lib/reference.ts";
import { addDays, dueAfterNotice } from "../../../sepa/index.ts";
import { booked, cameBack, cents, day, keyOf, moveDue, noteRefund, tellAnew } from "../../../staff/ports/money.ts";
import { needAgain, noMail } from "../../../staff/ports/office.ts";
import { refusalOf, today, type StaffPort } from "../../../staff/port.ts";

const euros = (c: number): string => (c / 100).toFixed(2);
const id = (v: unknown): string => String(v);

/** A line of the list, new or kept from another day without a place yet. */
export interface Found {
  booking: Booking;
  proposal: Proposal;
  /** Its row, once it is kept. */
  row: Row | null;
  /** There is another booking of the same day and sum from another kind of list. */
  maybe: boolean;
}
export type Next = "again" | "transfer" | "new-mandate" | "stop" | "later";
/** Where a line goes. */
export type Answer =
  /** `back`: what is too much is noted to be paid back, and does not wait as a credit. */
  | { do: "pay"; parts: readonly Part[]; back?: { billId: string; cents: number } }
  | { do: "file"; fileId: string; refused: readonly string[] }
  | { do: "debit"; lineId: string }
  | { do: "returned"; lineId: string; fileId: string; reason: string; charge: number; next: Next }
  /** What the bank took for a debit that came back, booked on its own: on the payer's bill, or the club's to bear. */
  | { do: "charge"; lineId: string; cents: number; ask: boolean }
  /** No fee: a line of the book, to be sorted there. */
  | { do: "entry" }
  /** Read already from another kind of list, or nothing the club keeps. */
  | { do: "ignore" }
  /** The club has put it down by hand already: the line finds its place, and nothing is written. */
  | { do: "noted" }
  | { do: "later" };

export interface Known {
  bills: OpenBill[];
  /** The bills as they stand, by id. */
  rows: Map<string, Row>;
  files: SentFile[];
  lines: Row[];
  people: Map<string, Row>;
}
/** What a line of the list may be about: the bills that are open or were paid lately, and the files the bank has had. */
export async function known(port: StaffPort): Promise<Known> {
  const since = addDays(today(port), -420);
  const bills = await port.rows("bills", { where: [{ column: "state", op: "eq", value: "announced" }] });
  const near = bills.filter((b) => !yes(b["is_paid"]) || day(b["due_on"])! >= since);
  const files = await port.rows("debit_files", { where: [{ column: "state", op: "in", value: ["sent", "booked"] }, { column: "due_on", op: "gte", value: since }] });
  const [people, dues, members, mandates, lines] = await Promise.all([
    port.rows("people"),
    port.rows("dues", { where: [{ column: "bill_id", op: "in", value: near.map((b) => b["id"]) }] }),
    port.rows("members"),
    port.rows("mandates"),
    port.rows("debit_lines", { where: [{ column: "file_id", op: "in", value: files.map((f) => f["id"]) }] }),
  ]);
  const [persons, member, duesOf, mandatesOf, linesOf] = [byId(people), byId(members), groupBy(dues, "bill_id"), groupBy(mandates, "payer_id"), groupBy(lines, "file_id")];
  return {
    rows: byId(bills),
    people: persons,
    lines,
    bills: near.map((b) => ({
      id: id(b["id"]), number: referenceOf(b), openCents: Math.max(0, cents(b["balance"])), payerId: id(b["payer_id"]), payerName: str(persons.get(id(b["payer_id"]))?.["name"]) ?? "",
      ibans: (mandatesOf.get(id(b["payer_id"])) ?? []).flatMap((m) => str(m["iban"]) ?? []),
      memberNumbers: [...new Set((duesOf.get(id(b["id"])) ?? []).flatMap((d) => str(member.get(id(d["member_id"]))?.["number_seq"]) ?? []))],
      memberNames: [...new Set((duesOf.get(id(b["id"])) ?? []).flatMap((d) => str(persons.get(id(member.get(id(d["member_id"]))?.["person_id"]))?.["name"]) ?? []))],
      dueOn: day(b["due_on"])!, inFile: yes(b["in_file"]) || (num(b["in_file"]) ?? 0) > 0,
    })),
    files: files.map((f) => ({
      id: id(f["id"]), messageId: id(f["bank_ref"]), dueOn: day(f["due_on"])!, state: f["state"] as SentFile["state"],
      lines: (linesOf.get(id(f["id"])) ?? []).map((l) => ({ id: id(l["id"]), endToEnd: id(l["end_to_end"]), mandateRef: str(l["mandate_ref"]) ?? "", iban: str(l["iban"]) ?? "", holder: str(l["holder"]) ?? "", cents: cents(l["amount"]), state: l["state"] as SentFile["state"] })),
    })),
  };
}
type Rest = Omit<Booking, "day" | "cents" | "name" | "text" | "mark">;
/** What a kept line was, as it was read: its own columns, and the rest beside them. */
export function bookingOf(row: Row): Booking {
  let rest: Partial<Rest> = {};
  try {
    rest = JSON.parse(str(row["details"]) ?? "{}") as Partial<Rest>;
  } catch {
    // Kept by another version: what stands in the columns is enough to look at it.
  }
  const sum = cents(row["amount"]);
  return { kind: sum >= 0 ? "in" : "out", iban: null, endToEnd: null, mandateRef: null, batchRef: null, back: null, payments: null, ...rest, day: day(row["day"])!, cents: sum, name: str(row["name"]) ?? "", text: str(row["text"]) ?? "", mark: id(row["mark"]) };
}
const restOf = ({ kind, iban, endToEnd, mandateRef, batchRef, back, payments }: Booking): string => JSON.stringify({ kind, iban, endToEnd, mandateRef, batchRef, back, payments } satisfies Rest);

export type Read =
  | { ok: false; list: Extract<BankList, { ok: false }> }
  | {
      ok: true;
      account: AccountList;
      /** How many lines the list holds that the club has already. */
      again: number;
      found: Found[];
    };
/** The account of the club the list speaks of: the one whose last four figures fit, or the only one. */
const mineOf = (accounts: readonly AccountList[], last4: string | null): AccountList | undefined => accounts.find((a) => last4 !== null && a.iban?.endsWith(last4) === true) ?? accounts[0];
export async function read(port: StaffPort, bytes: Uint8Array, account: Row, wish?: CsvWish): Promise<Read> {
  const list = readBankList(bytes, wish);
  if (!list.ok) return { ok: false, list };
  const mine = mineOf(list.accounts, str(account["iban_last4"]));
  if (mine === undefined) return { ok: false, list: { ok: false, fault: "empty" } };
  const days = mine.bookings.map((b) => b.day).sort();
  const there = days.length === 0 ? [] : await port.rows("bank_lines", { where: [{ column: "day", op: "gte", value: days[0] }, { column: "day", op: "lte", value: days.at(-1) }] });
  const says = compare(mine.bookings, there.map((r) => ({ mark: id(r["mark"]), day: day(r["day"])!, cents: cents(r["amount"]), iban: bookingOf(r).iban })));
  const fresh = mine.bookings.filter((_, i) => says[i] !== "known");
  const maybe = new Set(mine.bookings.filter((_, i) => says[i] === "maybe").map((b) => b.mark));
  const know = await known(port);
  const proposals = match(fresh, know.bills, know.files);
  return { ok: true, account: mine, again: mine.bookings.length - fresh.length, found: fresh.map((booking, i) => ({ booking, proposal: proposals[i]!, row: null, maybe: maybe.has(booking.mark) })) };
}
/** The accounts a bank keeps for the club, the main one first. */
export async function bankAccounts(port: StaffPort, club: Row): Promise<Row[]> {
  const main = idOf(club["main_account_id"]);
  return (await port.rows("accounts")).filter((a) => a["kind"] === "bank" && yes(a["active"])).sort((a, b) => Number(id(b["id"]) === main) - Number(id(a["id"]) === main));
}
export type ReadOf = { account: Row; read: Read } | { stranger: string };
/** Reads a list for the account it names. A list of an account the club has not entered is not put on another one. */
export async function readFor(port: StaffPort, bytes: Uint8Array, banks: readonly Row[], wish?: CsvWish): Promise<ReadOf> {
  const list = readBankList(bytes, wish);
  const named = list.ok ? list.accounts.flatMap((a) => a.iban?.slice(-4) ?? []) : [];
  const fits = banks.find((b) => named.includes(str(b["iban_last4"]) ?? "")) ?? (named.length === 0 ? banks[0] : banks.find((b) => str(b["iban_last4"]) === null));
  return fits === undefined ? { stranger: named[0] ?? "" } : { account: fits, read: await read(port, bytes, fits, wish) };
}
/** What lies on bills already from these lines of the bank, in hundredths, by the line. */
async function placedOf(port: StaffPort, lines: readonly unknown[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (lines.length === 0) return out;
  for (const p of await port.rows("payments", { where: [{ column: "bank_line_id", op: "in", value: [...lines] }] })) if (!yes(p["voided"])) out.set(id(p["bank_line_id"]), (out.get(id(p["bank_line_id"])) ?? 0) + cents(p["amount"]));
  return out;
}
/**
 * Lines that were kept and still have no place, matched again with what is open today. Of a line whose saving broke off between two
 * bills only the rest is left to place; one that lies on its bills whole, and only was not marked, is not asked about again.
 */
export async function waiting(port: StaffPort, know: Known): Promise<Found[]> {
  const kept = await port.rows("bank_lines", { where: [{ column: "state", op: "eq", value: "new" }], order: "day.asc" });
  const placed = await placedOf(port, kept.filter((r) => cents(r["amount"]) > 0).map((r) => r["id"]));
  const rows = kept.filter((r) => cents(r["amount"]) <= 0 || cents(r["amount"]) > (placed.get(id(r["id"])) ?? 0));
  const bookings = rows.map(bookingOf).map((b, i) => ({ ...b, cents: b.cents - (placed.get(id(rows[i]!["id"])) ?? 0) }));
  const proposals = match(bookings, know.bills, know.files);
  return rows.map((row, i) => ({ booking: bookings[i]!, proposal: proposals[i]!, row, maybe: false }));
}

/** What a line does without anybody asked: only where the bank's words leave no other reading. */
export function byItself(one: Found): Answer | null {
  const p = one.proposal;
  if (one.maybe) return null;
  if (p.kind === "bills" && p.sure) return { do: "pay", parts: p.parts };
  if (p.kind === "file" && p.sure && p.missingCents === 0) return { do: "file", fileId: p.fileId, refused: [] };
  // Marked already, by hand or from an earlier list: the line only finds its place.
  if (p.kind === "returned" && p.state === "already") return { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next: "later" };
  if (p.kind === "debit" && p.sure) return { do: "debit", lineId: p.lineId };
  // The bank's own charge has no payer and no bill.
  if (one.booking.kind === "charge" && p.kind === "none") return { do: "entry" };
  return null;
}
/** What the payer is asked for on top, by the club's own rule. */
export function chargeOn(club: Row, bankTook: number): number {
  if (club["return_charge"] === "bank") return bankTook;
  return club["return_charge"] === "fixed" ? cents(club["return_charge_amount"]) : 0;
}
/** The first day a debit can be tried again: whoever pays hears of it as long before as the club has settled. */
export const againOn = (port: StaffPort, club: Row): string => dueAfterNotice(today(port), Math.max(14, num(club["notice_days"]) ?? 21));

export interface GiveBack {
  line: Row;
  reason: string;
  on: string;
  /** What the bank took for it. */
  took: number;
  next: Next;
  /** What the line on the bill says. */
  words: string;
}
/** A debit that came back: its charge on the bill first, so that the one mail names the whole sum; then the debit, then what comes next. */
export async function giveBack(port: StaffPort, club: Row, { line, reason, on, took, next, words }: GiveBack): Promise<void> {
  let now = (await port.row("debit_lines", id(line["id"])))!;
  // Money a bank takes back it had booked before, whether the club has said so or not.
  if (now["state"] === "sent") now = await port.update("debit_lines", id(line["id"]), { state: "booked" }, { state: "sent" });
  if (now["state"] === "booked") {
    await putCharge(port, line, chargeOn(club, took), words);
    await cameBack(port, id(line["id"]), reason, on, took);
    await closeFile(port, id(line["file_id"]));
  } else if (now["state"] === "returned" && took > 0 && cents(now["bank_charge"]) !== took) {
    // Put down by hand before the bank's list came: what the bank kept is what its own line says.
    await port.update("debit_lines", id(line["id"]), { bank_charge: euros(took) });
  }
  await comesNext(port, club, { ...now, reason }, next, on);
}
async function putCharge(port: StaffPort, line: Row, charge: number, words: string): Promise<void> {
  if (charge > 0 && (await port.rows("dues", { where: [{ column: "returned_line_id", op: "eq", value: line["id"] }] })).length === 0)
    await port.save("dues", { bill_id: line["bill_id"], kind: "returned", text: words, amount: euros(charge), returned_line_id: line["id"] });
}
/** What follows a debit that came back. Each step looks first whether it is done. */
export async function comesNext(port: StaffPort, club: Row, line: Row, next: Next, on: string): Promise<void> {
  // The bank says that the account or the permission is no good: no debit from it again, whatever comes next.
  if (["new-mandate", "stop"].includes(reasonOf(str(line["reason"])).next)) await endMandate(port, id(line["payer_id"]), idOf(line["mandate_id"]));
  if (next === "later") return;
  const bill = (await port.row("bills", id(line["bill_id"])))!;
  if (next === "again") return moveDue(port, [bill], againOn(port, club));
  if (next !== "transfer") await endMandate(port, id(line["payer_id"]), idOf(line["mandate_id"]));
  if (bill["way"] === "debit") await port.update("bills", id(bill["id"]), { way: "transfer" });
  if (next === "stop") await port.update("people", id(line["payer_id"]), noMail(on, "died"));
}
/** The account is no good any more: no debit from it, whoever presses next. */
export async function endMandate(port: StaffPort, payer: string, mandate: string | null): Promise<void> {
  const person = await port.row("people", payer);
  if (mandate === null) return;
  if (idOf(person?.["mandate_id"]) === mandate) await port.update("people", payer, { mandate_id: null });
  if ((await port.row("mandates", mandate))?.["state"] === "active") await port.update("mandates", mandate, { state: "ended" });
}
/** A new account, from the paper the payer signed: the old mandate ends by itself, and what is open is debited from the new one, told in time. */
export async function newAccount(port: StaffPort, club: Row, payer: string, account: { holder: string; iban: string; signedOn: string }): Promise<Row> {
  await needAgain(port, payer);
  const mandate = await port.save("mandates", { payer_id: payer, typed_holder: account.holder, typed_iban: account.iban, typed_last4: account.iban.slice(-4), signed_on: account.signedOn, how: "paper" });
  await port.update("people", payer, { mandate_id: mandate["id"] });
  const open = await port.rows("bills", { where: [{ column: "payer_id", op: "eq", value: payer }, { column: "state", op: "eq", value: "announced" }, { column: "balance", op: "gt", value: 0 }] });
  const soonest = againOn(port, club);
  for (const bill of open) if ((num(bill["in_file"]) ?? 0) === 0) {
    // Whoever was asked for a transfer goes on with it. What a debit once failed for is debited again.
    if (bill["way"] !== "debit" && (num(bill["tries"]) ?? 0) === 0) continue;
    if (bill["way"] !== "debit") await port.update("bills", id(bill["id"]), { way: "debit" });
    // A later day stays as it was told: only the account is another one.
    await tellAnew(port, bill, day(bill["due_on"])! > soonest ? day(bill["due_on"])! : soonest);
  }
  return mandate;
}

export interface Keep {
  club: Row;
  account: Row;
  /** What stands on the bill of a debit that came back, and in the book. */
  words: { returned: (on: string) => string; tooMuch: string };
  onLine?: (done: number, of: number) => void;
}
/**
 * Keeps the lines with their answers. What the bank credited goes first, so that a debit which came back in the same list
 * finds its file booked. Broken off, the rest is still there: a line that has its row and its place is passed over.
 */
export async function keep(port: StaffPort, lines: readonly { found: Found; answer: Answer }[], { club, account, words, onLine }: Keep): Promise<void> {
  // Placed whole, and the last step broke off: nothing is left of it but its mark. One that is placed by this press goes its whole
  // way below, or what was too much on it would never be paid back.
  const pressed = new Set(lines.filter((l) => l.answer.do === "pay").map((l) => l.found.booking.mark));
  const open = await port.rows("bank_lines", { where: [{ column: "state", op: "eq", value: "new" }, { column: "amount", op: "gt", value: 0 }] });
  const placed = await placedOf(port, open.map((r) => r["id"]));
  for (const r of open) if (!pressed.has(id(r["mark"])) && placed.get(id(r["id"])) === cents(r["amount"])) await port.update("bank_lines", id(r["id"]), { state: "matched" });
  const rank = { file: 0, debit: 1, returned: 2, pay: 3, noted: 4, ignore: 5, charge: 6, entry: 7, later: 8 } as const;
  const order = [...lines].sort((a, b) => rank[a.answer.do] - rank[b.answer.do]);
  let done = 0;
  // What goes into the book is looked for there first, all of it together: money written down by hand is not written twice.
  let fresh: Map<string, number> | null = null;
  const forBook = async (): Promise<Map<string, number>> => {
    const rows: Row[] = [];
    for (const { found, answer } of order) if (answer.do === "entry" || answer.do === "charge") rows.push(await rowOf(port, found, account));
    return notInBook(port, rows.filter((r) => r["state"] === "new"));
  };
  for (const { found, answer } of order) {
    if (fresh === null && (answer.do === "entry" || answer.do === "charge") && idOf(club["open_year_id"]) !== null) fresh = await forBook();
    await keepOne(port, found, answer, club, account, words, fresh);
    onLine?.((done += 1), order.length);
  }
}
async function rowOf(port: StaffPort, { row, booking }: Found, account: Row): Promise<Row> {
  if (row !== null) return row;
  const there = async () => (await port.rows("bank_lines", { where: [{ column: "mark", op: "eq", value: booking.mark }] }))[0];
  try {
    return (await there()) ?? (await port.save("bank_lines", { account_id: account["id"], day: booking.day, amount: euros(booking.cents), name: booking.name.slice(0, 140), text: booking.text.slice(0, 400), details: restOf(booking), mark: booking.mark }));
  } catch (error) {
    // Somebody else kept it a moment ago, or the answer got lost on its way here.
    const found = await there();
    if (found === undefined) throw error;
    return found;
  }
}
async function keepOne(port: StaffPort, found: Found, answer: Answer, club: Row, account: Row, words: Keep["words"], fresh: ReadonlyMap<string, number> | null): Promise<void> {
  const row = await rowOf(port, found, account);
  if (row["state"] !== "new" || answer.do === "later") return;
  const { booking } = found;
  if (answer.do === "pay") {
    await place(port, row, answer.parts, booking.day, account, booking.cents);
    if (answer.back !== undefined) {
      const there = await port.rows("refunds", { where: [{ column: "bill_id", op: "eq", value: answer.back.billId }] });
      if (!there.some((r) => r["state"] === "noted")) await noteRefund(port, answer.back.billId, answer.back.cents, words.tooMuch, keyOf("too-much", row["mark"], answer.back.billId, there.length));
    }
  }
  if (answer.do === "file" && (await port.row("debit_files", answer.fileId))?.["state"] === "sent") await booked(port, answer.fileId, answer.refused, booking.day);
  if (answer.do === "debit") {
    const line = await port.row("debit_lines", answer.lineId);
    if (line?.["state"] === "sent") await port.update("debit_lines", answer.lineId, { state: "booked" }, { state: "sent" });
    await closeFile(port, id(line?.["file_id"]));
  }
  if (answer.do === "returned") {
    const line = await port.row("debit_lines", answer.lineId);
    if (line !== null) await giveBack(port, club, { line, reason: answer.reason, on: booking.day, took: answer.charge, next: answer.next, words: words.returned(booking.day) });
  }
  if (answer.do === "charge" && answer.ask) {
    const line = await port.row("debit_lines", answer.lineId);
    if (line !== null) await putCharge(port, line, answer.cents, words.returned(booking.day));
  }
  const sum = fresh?.get(id(row["id"]));
  if ((answer.do === "entry" || answer.do === "charge") && sum !== undefined && (await port.rows("entries", { where: [{ column: "bank_line_id", op: "eq", value: row["id"] }] })).length === 0)
    await port.save("entries", { account_id: account["id"], day: booking.day, amount: euros(sum), text: [booking.name, booking.text].filter((x) => x !== "").join(", ").slice(0, 200), bank_line_id: row["id"], sorted: false });
  const left = answer.do === "pay" ? booking.cents - answer.parts.reduce((all, p) => all + p.cents, 0) : 0;
  // What is left of a transfer keeps it on the list until somebody has said where it goes.
  if (left === 0) await port.update("bank_lines", id(row["id"]), { state: answer.do === "ignore" ? "ignored" : "matched" });
}
/** A file of which each debit was credited on its own is booked with the last of them. */
async function closeFile(port: StaffPort, file: string): Promise<void> {
  const row = await port.row("debit_files", file);
  if (row?.["state"] === "sent" && num(row["still_sent"]) === 0) await port.update("debit_files", file, { state: "booked" });
}
/**
 * One transfer on the bills it is for. A payment is known by line, bill and turn, so a couple's transfer never lands twice on one of
 * them. `left` is what the page knew to be left of the line: whatever more lies on bills by now came from this same press, broken off,
 * and is passed over; a payment that was there before is no reason to pass over another one for the same bill.
 */
export async function place(port: StaffPort, line: Row, parts: readonly Part[], on: string, account: Row, left = cents(line["amount"])): Promise<void> {
  const there = await port.rows("payments", { where: [{ column: "bank_line_id", op: "eq", value: line["id"] }] });
  const stands = there.filter((p) => !yes(p["voided"]));
  let since = stands.reduce((all, p) => all + cents(p["amount"]), 0) - (cents(line["amount"]) - left);
  const rest = parts.filter(({ billId, cents: sum }) => {
    if (since < sum || !stands.some((p) => id(p["bill_id"]) === billId && cents(p["amount"]) === sum)) return true;
    since -= sum;
    return false;
  });
  // Somebody else has placed it meanwhile, and otherwise.
  if (since > 0 && rest.length > 0) throw Object.assign(new Error("This line was placed a moment ago."), { status: 409, code: "ROW_CHANGED" });
  for (const { billId, cents: sum } of rest) {
    const mine = there.filter((p) => id(p["bill_id"]) === billId);
    await port.save("payments", { bill_id: billId, amount: euros(sum), method: "bank", paid_on: on, paid_at: `${on}T12:00:00.000Z`, account_id: account["id"], bank_line_id: line["id"] }, { clientKey: keyOf("bank-line", line["mark"], billId, mine.length) });
  }
}
/** Taken back: its payments are marked as entered by mistake, and the line waits again. Only a transfer can be; what the bank did to a debit stays. */
export async function takeBackLine(port: StaffPort, line: string): Promise<number> {
  const payments = (await port.rows("payments", { where: [{ column: "bank_line_id", op: "eq", value: line }] })).filter((p) => !yes(p["voided"]));
  for (const p of payments) {
    await port.update("payments", id(p["id"]), { voided: true });
    // What was to be paid back came from this transfer.
    for (const r of await port.rows("refunds", { where: [{ column: "bill_id", op: "eq", value: p["bill_id"] }, { column: "state", op: "eq", value: "noted" }] })) await port.update("refunds", id(r["id"]), { state: "dropped" });
  }
  await port.update("bank_lines", line, { state: "new" });
  return payments.reduce((all, p) => all + cents(p["amount"]), 0);
}
/** The list was read up to this day: what "who is behind" goes by. */
export async function readUntil(port: StaffPort, account: Row, until: string | null): Promise<void> {
  if (until !== null && until > (day(account["list_until"]) ?? "")) await port.update("accounts", id(account["id"]), { list_until: until });
}
/** The account the bank's list belongs to: the club's main one, or its first at a bank. */
export async function bankAccount(port: StaffPort, club: Row): Promise<Row | null> {
  return (await bankAccounts(port, club))[0] ?? null;
}
/** The club's bank in the list of accounts, made from its settings: a list has to belong to one. */
export const addAccount = (port: StaffPort, name: string, last4: string | null): Promise<Row> => port.save("accounts", { name, kind: "bank", ...(last4 === null ? {} : { iban_last4: last4 }) });
/** The day until which the bank's list has been read, on whichever account that was last. */
export const readTo = (account: Row | null): string | null => (account === null ? null : day(account["list_until"]));
export const reasonFor = (code: string | null): Reason => reasonOf(code);
/** What a page asks first, so that the usual answer is one press away: nobody is told off for a debit the bank sent back. */
export const usualNext = (reason: Reason): Next => (reason.next === "again" ? "again" : reason.next === "stop" ? "stop" : reason.next === "new-mandate" ? "new-mandate" : "later");
/** Nothing was refused by Adminium: the answer is missing, and the same press may be sent again. */
export const silent = (error: unknown): boolean => refusalOf(error) === null;
