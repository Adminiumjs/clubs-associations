/**
 * Who is behind, and what comes next for each: a first reminder, a last one, then the board. Nobody is struck by a list, and
 * nobody is reminded whose debit has a new day or whose money may have come in since the bank's list was read.
 */
import { byId, groupBy, num, str, yes, type Row } from "../../../data/rows.ts";
import { fromCents } from "../../../fees/index.ts";
import { addDays, daysBetween } from "../../../sepa/index.ts";
import { cents, day, keyOf } from "../../../staff/ports/money.ts";
import { hasDied } from "../../../staff/ports/office.ts";
import { today, type StaffPort } from "../../../staff/port.ts";

const id = (v: unknown): string => String(v);
/** A list older than this says too little about who has paid. */
export const FRESH_DAYS = 3;

export interface OpenOne {
  bill: Row;
  open: number;
  /** Reminders so far, 0 to 2, and the day of the last. */
  level: number;
  told: string | null;
  /** A debit of it came back. */
  back: boolean;
  /** The first day the next reminder can go out. */
  from: string;
  /** The day of a new try, still ahead. */
  again: string | null;
}
export interface Late {
  payer: Row;
  bills: OpenOne[];
  open: number;
  since: string;
  /** What the board decided last about this payer; it counts until its day. */
  decided: Row | null;
}
export interface Behind {
  /** The next reminder may go out today. */
  remind: Late[];
  /** Reminded a short while ago, or due only days ago. */
  soon: Late[];
  /** A new day for the debit is told already. */
  again: Late[];
  /** Two reminders: a third one would not help, the board decides. */
  board: Late[];
  /** The board has decided, and the day it named is still ahead: nobody reminds them. */
  waiting: Late[];
  /** The payer has died. Nothing goes out for them by itself; the treasurer decides by hand what becomes of the sum. */
  dead: Late[];
  credits: { payer: Row; bill: Row; sum: number; refund: Row | null; other: Row | null }[];
  payers: number;
  bills: number;
  open: number;
  /** Reminders that went out today. */
  today: number;
  /** The next day somebody can be reminded, when there is nobody today. */
  next: string | null;
}
export async function whoIsBehind(port: StaffPort, club: Row): Promise<Behind> {
  const now = today(port);
  const [bills, off, reminders, rounds, refunds, arrears] = await Promise.all([
    port.rows("bills", { where: [{ column: "state", op: "eq", value: "announced" }, { column: "balance", op: "neq", value: 0 }], order: "due_on.asc" }),
    // Paid online in the moment somebody cancelled it: that money is the payer's.
    port.rows("bills", { where: [{ column: "state", op: "eq", value: "cancelled" }, { column: "holds_money", op: "eq", value: 1 }] }),
    port.rows("reminders"), port.rows("reminder_rounds"), port.rows("refunds", { where: [{ column: "state", op: "eq", value: "noted" }] }), port.rows("arrears", { order: "id.asc" }),
  ]);
  const [people, extra, tried] = await Promise.all([
    port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set([...bills, ...off].map((b) => b["payer_id"]))] }] }),
    port.rows("dues", { where: [{ column: "kind", op: "eq", value: "returned" }] }),
    // Only the treasurer reads the debits themselves; the board sees one that came back by its charge.
    port.me().can("debit_lines", "read") ? port.rows("debit_lines", { where: [{ column: "state", op: "in", value: ["returned", "refused"] }] }) : [],
  ]);
  const [person, round, remindersOf] = [byId(people), byId(rounds), groupBy(reminders, "bill_id")];
  const cameBack = new Set([...extra, ...tried].map((d) => id(d["bill_id"])));
  const [first, second] = [num(club["first_after_days"]) ?? 14, num(club["second_after_days"]) ?? 28];
  const open = (b: Row): OpenOne => {
    const mine = (remindersOf.get(id(b["id"])) ?? []).sort((x, y) => (num(x["level"]) ?? 0) - (num(y["level"]) ?? 0));
    const level = num(mine.at(-1)?.["level"]) ?? 0;
    const told = level === 0 ? null : day(round.get(id(mine.at(-1)!["round_id"]))?.["day"]);
    const due = day(b["due_on"])!;
    return { bill: b, open: cents(b["balance"]), level, told, back: cameBack.has(id(b["id"])), from: level === 0 ? addDays(due, first) : addDays(told ?? due, second), again: b["way"] === "debit" && (num(b["tries"]) ?? 0) > 0 && due >= now ? due : null };
  };
  const decision = new Map(arrears.map((a) => [id(a["payer_id"]), a]));
  const byPayer = groupBy(bills.filter((b) => cents(b["balance"]) > 0 && (num(b["in_file"]) ?? 0) === 0), "payer_id");
  const out: Behind = { remind: [], soon: [], again: [], board: [], waiting: [], dead: [], credits: [], payers: 0, bills: 0, open: 0, today: rounds.filter((r) => day(r["day"]) === now).reduce((n, r) => n + reminders.filter((x) => id(x["round_id"]) === id(r["id"])).length, 0), next: null };
  for (const [payer, list] of byPayer) {
    const gone = hasDied(person.get(payer));
    const mine = list.map(open).filter((o) => gone || day(o.bill["due_on"])! < now || o.again !== null);
    if (mine.length === 0) continue;
    const late: Late = { payer: person.get(payer) ?? { id: payer }, bills: mine, open: mine.reduce((n, o) => n + o.open, 0), since: day(mine[0]!.bill["due_on"])!, decided: decision.get(payer) ?? null };
    out.payers += 1;
    out.bills += mine.length;
    out.open += late.open;
    if (gone) out.dead.push(late);
    else if (stands(late.decided, now)) out.waiting.push(late);
    else if (mine.some((o) => o.level >= 2 && addDays(o.told ?? now, first) <= now)) out.board.push(late);
    else if (mine.some((o) => mayRemind(o, now))) out.remind.push(late);
    else if (mine.every((o) => o.again !== null)) out.again.push(late);
    else out.soon.push(late);
  }
  const soon = out.soon.flatMap((l) => l.bills.filter((b) => b.again === null && b.level < 2).map((b) => b.from)).sort();
  out.next = soon[0] ?? null;
  const noted = groupBy(refunds, "bill_id");
  const credit = (b: Row): number => (b["state"] === "cancelled" ? cents(b["total"]) : 0) - cents(b["balance"]);
  for (const b of [...bills, ...off].filter((x) => credit(x) > 0))
    out.credits.push({ payer: person.get(id(b["payer_id"])) ?? {}, bill: b, sum: credit(b), refund: noted.get(id(b["id"]))?.[0] ?? null, other: b["state"] === "cancelled" ? null : (byPayer.get(id(b["payer_id"]))?.[0] ?? null) });
  return out;
}
/** Whether a decision of the board still counts. */
export const stands = (decided: Row | null, now: string): boolean => decided !== null && day(decided["until_on"])! >= now;
export type Decided = "wait" | "parts" | "meeting";
/** The board's word about somebody who still owes. It replaces the one before; nothing is written over. */
export const decide = (port: StaffPort, { payer, decided }: Pick<Late, "payer" | "decided">, what: Decided, until: string, note: string): Promise<Row> =>
  port.save("arrears", { payer_id: payer["id"], what, until_on: until, note: note.trim() || null }, { clientKey: keyOf("arrears", payer["id"], decided?.["id"] ?? null, what, until, note.trim()) });
export const mayRemind = (o: OpenOne, now: string): boolean => o.again === null && o.level < 2 && o.from <= now;
/** Whether the bank's list is new enough to say who has not paid. */
export const isFresh = (until: string | null, now: string): boolean => until !== null && daysBetween(until, now) <= FRESH_DAYS;

/** The bills a round takes, each with its step: one reminder a bill and step, whoever presses. */
export const roundOf = (late: readonly Late[], now: string): { bill: Row; payer: Row; level: 1 | 2; open: number }[] =>
  late.flatMap((l) => l.bills.filter((o) => mayRemind(o, now)).map((o) => ({ bill: o.bill, payer: l.payer, level: (o.level + 1) as 1 | 2, open: o.open })));
export const chargeOf = (club: Row, level: 1 | 2): number => cents(club[`charge_${String(level)}`]);
const PART = 40;
/**
 * Reminds, in saves of forty. Every save is the round, its reminders and their charges, all or nothing; its key is made of the bills
 * and their steps, so that a second press, or a second treasurer, finds the same round.
 */
export async function remind(port: StaffPort, club: Row, late: readonly Late[], { charge, until, words, onPart }: { charge: boolean; until: string | null; words: (level: 1 | 2) => string; onPart?: (done: number, of: number) => void }): Promise<number> {
  const now = today(port);
  const all = roundOf(late, now);
  for (let at = 0; at < all.length; at += PART) {
    const part = all.slice(at, at + PART);
    await port.save("reminder_rounds", { day: now, bank_list_until: until }, {
      clientKey: keyOf("reminders", part.map((r) => [r.bill["id"], r.level])),
      children: {
        reminders: part.map((r) => {
          const costs = charge ? chargeOf(club, r.level) : 0;
          return {
            bill_id: r.bill["id"], level: r.level, open_then: fromCents(r.open + costs),
            ...(costs > 0 ? { children: { dues: [{ bill_id: r.bill["id"], kind: "reminder", text: words(r.level), amount: fromCents(costs) }] } } : {}),
          };
        }),
      },
    });
    onPart?.(Math.min(at + PART, all.length), all.length);
  }
  return all.length;
}
/** Cannot be written to by mail: a letter to print. */
export const byPost = (person: Row | undefined): boolean => str(person?.["email"]) === null || day(person?.["no_mail_since"]) !== null;
export const paid = (bill: Row): boolean => yes(bill["is_paid"]);
