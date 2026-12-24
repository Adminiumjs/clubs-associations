/** What is owed: a bill as it stands today, where the money comes from or goes to, and paying it online. */
import { bankDayFrom, dueAfterNotice, NOTICE_DAYS } from "../../sepa/days.ts";
import { checkIban, type IbanFault } from "../../sepa/iban.ts";
import { groupBy, idOf, num, str, yes, type Row } from "../rows.ts";
import { dayOf, today } from "./people.ts";
import type { Door, PublicPort } from "./port.ts";

export type Standing =
  /** taken off the list by the club */
  | "cancelled"
  /** more was paid than was owed */
  | "credit"
  | "paid"
  /** with the bank: paying by another way is closed */
  | "in_file"
  /** the bank sent the money back, or never gave it */
  | "back"
  | "late"
  /** to be debited, and nobody may debit: there is no account */
  | "no_account"
  | "debit"
  | "transfer";
export interface BillOf {
  row: Row;
  id: string;
  standing: Standing;
  /** What is open; below zero it is the payer's. */
  open: number;
  due: string;
  lines: Row[];
  /** When it was paid, for one that is. */
  paidOn: string | null;
  /** The debit that came back last. */
  back: Row | null;
}
export interface Owing {
  bills: BillOf[];
  mandate: Row | null;
  /** The club's own account and the words a bank wants. */
  club: Row;
}
export function standingOf(bill: Row, { back, mandate, day }: { back: boolean; mandate: boolean; day: string }): Standing {
  const open = num(bill["balance"]) ?? 0;
  if (bill["state"] === "cancelled") return "cancelled";
  if (open < 0) return "credit";
  if (yes(bill["is_paid"])) return "paid";
  if (yes(bill["in_file"]) || (num(bill["in_file"]) ?? 0) > 0) return "in_file";
  if (back) return "back";
  if (bill["way"] === "debit") return mandate ? "debit" : "no_account";
  return (dayOf(bill["due_on"]) ?? "9999") < day ? "late" : "transfer";
}
const URGENT: readonly Standing[] = ["back", "late", "no_account", "transfer", "in_file", "debit", "credit", "paid", "cancelled"];
export const isOpen = (b: Pick<BillOf, "standing">): boolean => !["credit", "paid", "cancelled"].includes(b.standing);

export const activeMandate = (me: Row | undefined, mandates: readonly Row[]): Row | null => mandates.find((m) => m["state"] === "active" && idOf(m["id"]) === idOf(me?.["mandate_id"])) ?? null;
export async function readOwing(port: PublicPort): Promise<Owing> {
  const [[me], bills, lines, debits, payments, mandates, [club]] = await Promise.all([
    port.rows("me", { limit: 1 }), port.rows("bills"), port.rows("lines"), port.rows("debits"), port.rows("payments"), port.rows("mandates"), port.rows("club_account", { limit: 1 }),
  ]);
  const mandate = activeMandate(me, mandates);
  const [linesOf, debitsOf, paymentsOf] = [groupBy(lines, "bill_id"), groupBy(debits, "bill_id"), groupBy(payments, "bill_id")];
  const day = today(port);
  const all = bills.map((row): BillOf => {
    const id = String(row["id"]);
    const tries = [...(debitsOf.get(id) ?? [])].sort((a, b) => Number(a["id"]) - Number(b["id"]));
    const last = tries.at(-1);
    const back = last !== undefined && ["returned", "refused"].includes(String(last["state"])) ? last : null;
    const paid = [...(paymentsOf.get(id) ?? []).filter((p) => !yes(p["voided"])).map((p) => dayOf(p["paid_on"])), ...tries.filter((t) => t["state"] === "booked").map((t) => dayOf(t["due_on"]))].filter((d): d is string => d !== null).sort();
    return { row, id, standing: standingOf(row, { back: back !== null, mandate: mandate !== null, day }), open: num(row["balance"]) ?? 0, due: dayOf(row["due_on"]) ?? day, lines: linesOf.get(id) ?? [], paidOn: paid.at(-1) ?? null, back };
  });
  return { bills: all.sort((a, b) => b.due.localeCompare(a.due) || Number(b.id) - Number(a.id)), mandate, club: club ?? {} };
}
/** The one to show first: what came back, then what is late, then what falls due next, and with nothing open the latest. */
export function first(bills: readonly BillOf[]): BillOf | null {
  const open = bills.filter(isOpen).sort((a, b) => URGENT.indexOf(a.standing) - URGENT.indexOf(b.standing) || a.due.localeCompare(b.due));
  return open[0] ?? bills.find((b) => b.standing === "credit") ?? bills.find((b) => b.standing === "paid") ?? null;
}
/** What a transfer says, so that the club's list finds the bill. */
export const referenceOf = (bill: Row): string => `B-${str(bill["number_seq"]) ?? ""}`;
export const yearOfBill = (b: Pick<BillOf, "due">): string => b.due.slice(0, 4);

// ── another account ──
export type AccountFault = `iban.${IbanFault}` | "holder" | "tick";
export interface NewAccount { iban: string; holder: string; tick: boolean }
export function accountFaults(a: NewAccount): AccountFault[] {
  const iban = checkIban(a.iban);
  return [...(iban.ok ? [] : [`iban.${iban.fault}` as const]), ...(a.holder.trim() === "" ? (["holder"] as const) : []), ...(a.tick ? [] : (["tick"] as const))];
}
/**
 * A new account is a new mandate, and then the one this person pays by. `made`: the mandate of a try that broke off between
 * the two, so that nobody is asked for a second one. Bills that are with the bank keep the old account.
 */
export async function useAccount(port: PublicPort, me: string, a: NewAccount, made: string | null, onMade: (id: string) => void): Promise<string> {
  let id = made;
  if (id === null) {
    const iban = checkIban(a.iban);
    if (!iban.ok) throw new Error("an account that was not checked");
    id = String((await port.make("mandates", { typed_holder: a.holder.trim(), typed_iban: iban.iban, typed_last4: iban.last4, signed_on: today(port), how: "typed" }))["id"]);
    onMade(id);
  }
  await port.change("me", me, { mandate_id: id });
  return id;
}
/** The first day a bank may be asked for money from an account it was told of today. */
export const earliestDebit = (day: string): string => dueAfterNotice(day, NOTICE_DAYS);
export const collectedOn = (due: string): string => bankDayFrom(due);

// ── paying online ──
/** The bill on show: signed in, or by the link in its mail. */
export type BillDoor = Extract<Door, "bills" | "bill">;
export type Paying = "none" | "open" | "confirming" | "paid" | "failed" | "expired";
export const payingOf = (port: PublicPort, door: BillDoor, id: string): Promise<Paying> => port.payment(door, id).catch((): Paying => "none");
