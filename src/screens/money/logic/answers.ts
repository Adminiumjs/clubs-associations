/** Which lines of a bank's list need a person, and what is saved for each of them. */
import type { Booking } from "../../../bank-list/index.ts";
import { byItself, type Answer, type Found } from "./bank.ts";

const GIFT = /(^|[^\p{L}])(geld)?(spende|zuwendung|donation)/iu;
/** Which part of the page a line stands in. */
export type Place = "back" | "look" | "other" | "fits";
export function placeOf(one: Found): Place {
  if (byItself(one) !== null) return "fits";
  if (one.proposal.kind === "returned" && !one.maybe) return "back";
  // A gift says so itself. It is no fee, and the book's keeper sorts it.
  if (one.proposal.kind === "none" && !one.maybe && GIFT.test(one.booking.text)) return "other";
  // Money that went out and has nothing to do with a fee: rent, a referee. Money that came in from nobody known is looked at.
  if (one.proposal.kind === "none" && one.booking.cents < 0 && !one.maybe) return "other";
  return "look";
}
export const keyOfLine = (b: Booking): string => b.mark;
/** What is saved: what somebody said, else what the line says by itself. A payment out goes to the book unless somebody leaves it open. */
export function answerOf(one: Found, said: ReadonlyMap<string, Answer>): Answer | null {
  return said.get(one.booking.mark) ?? byItself(one) ?? (placeOf(one) === "other" ? { do: "entry" } : null);
}
/** A proposal that needs no more than a look: payer or member and the whole sum fit, and only the number of the bill is missing. */
export function likely(one: Found): Extract<Answer, { do: "pay" }> | null {
  const p = one.proposal;
  if (one.maybe || p.kind !== "bills" || p.leftCents !== 0 || p.alsoInFile || !p.why.includes("amount")) return null;
  return p.why.some((why) => why === "name" || why === "account" || why === "member-number") ? { do: "pay", parts: p.parts } : null;
}
