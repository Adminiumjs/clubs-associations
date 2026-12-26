/** Which of the club's accounts money moves in, where nobody says so: cash in the box, a transfer at the bank, and what goes back out of where it came in. */
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

/** Accounts somebody can take money out of, or put it into, by hand. */
export const inHand = (accounts: readonly Row[]): Row[] => accounts.filter((a) => yes(a["active"] ?? true) && a["kind"] !== "provider");
export const mainOf = (accounts: readonly Row[], club: Row): Row | null => accounts.find((a) => String(a["id"]) === idOf(club["main_account_id"])) ?? accounts.find((a) => a["kind"] === "bank") ?? null;
/** Where a gift lies: counted money in the box, if the club keeps one, everything else at the bank. A thing is in no account. */
export function accountOfGift(accounts: readonly Row[], club: Row, way: string): string | null {
  if (way === "thing" || way === "waived_expense") return null;
  const box = way === "cash_counted" ? inHand(accounts).find((a) => a["kind"] === "cash_box") : undefined;
  return idOf((box ?? mainOf(accounts, club))?.["id"]);
}
/** Where money for a bill goes back out of: the account its last payment went into. What the bank debited, or a payment service took, goes back from the bank. */
export function accountOfRefund(accounts: readonly Row[], club: Row, payments: readonly Row[]): string | null {
  const [last] = payments.filter((p) => !yes(p["voided"])).sort((a, b) => (str(b["paid_at"]) ?? "").localeCompare(str(a["paid_at"]) ?? ""));
  const into = inHand(accounts).find((a) => String(a["id"]) === idOf(last?.["account_id"]));
  return idOf((into ?? mainOf(accounts, club))?.["id"]);
}
export async function clubAccounts(port: StaffPort): Promise<{ accounts: Row[]; club: Row }> {
  const [accounts, [club = {}]] = await Promise.all([port.rows("accounts"), port.rows("settings")]);
  return { accounts, club };
}
