/**
 * Which gifts the club may certify, and why not. The rules are the club's own country's and stand in its settings; this file
 * only holds a receipt to them. It is no tax advice: whether the notice and the wording are right, the tax office says.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { cents, day } from "../../../staff/ports/money.ts";
import { MOVED } from "./missing.ts";

export type Form = "de_single" | "de_yearly" | "letter";
/** A thing somebody gave, or an expense they did not claim, moved no money: noted, thanked for, and never certified as a gift of money. */
export const MARK = " ◇ ";
export const isThing = (gift: Row): boolean => gift["way"] === "waived_expense" && (str(gift["purpose"]) ?? "").includes(MARK);
/** What was given, and where its value comes from. */
export function thingOf(gift: Row): { what: string; source: string } {
  const [what = "", source = ""] = (str(gift["purpose"]) ?? "").split(MARK);
  return { what, source };
}
export const thingText = (what: string, source: string): string => {
  const clean = (s: string) => s.replaceAll("◇", " ").replace(/\s+/g, " ").trim();
  const from = clean(source).slice(0, 80);
  return `${clean(what).slice(0, 160 - MARK.length - from.length)}${MARK}${from}`;
};

export const NOTICE = ["tax_office", "tax_number", "tax_notice_on", "tax_notice_kind", "purposes_text"] as const;
export type Detail = (typeof NOTICE)[number];
export type Hurdle =
  /** Another country: a letter of thanks, no form. */
  | { why: "country" }
  /** Details of the tax office's notice are missing. */
  | { why: "notice"; missing: Detail[] }
  /** The notice was good until a day that is over. */
  | { why: "ended"; until: string }
  /** The notice is older than the law lets it be on the day of issue. */
  | { why: "old"; since: string }
  /** Nobody has compared the wording with the tax office's own. */
  | { why: "wording" }
  /** No money: a thing, or an expense not claimed. */
  | { why: "noMoney" }
  | { why: "returned" }
  | { why: "receipted" }
  /** A receipt for a year holds the gifts of that one year, of one person. */
  | { why: "years" }
  | { why: "givers" }
  | { why: "nobody" }
  | { why: "nothing" }
  /** The year is not over: another gift may still come. */
  | { why: "early"; year: string };

export const yearOf = (gift: Row): string => (day(gift["day"]) ?? "").slice(0, 4);
export function hurdles(settings: Row, gifts: readonly Row[], form: Form, today: string): Hurdle[] {
  const out: Hurdle[] = [];
  if (form !== "letter") {
    if (settings["country"] !== "DE") out.push({ why: "country" });
    else {
      const missing = NOTICE.filter((c) => str(settings[c]) === null);
      const until = day(settings["tax_notice_until"]);
      if (missing.length > 0) out.push({ why: "notice", missing });
      else if (until !== null && until < today) out.push({ why: "ended", until });
      else if (noticeAge(settings, today)!.old) out.push({ why: "old", since: noticeAge(settings, today)!.until });
      else if (!yes(settings["receipts_ok"])) out.push({ why: "wording" });
    }
    if (gifts.some((g) => !MOVED.includes(String(g["way"])))) out.push({ why: "noMoney" });
    if (gifts.some((g) => (num(g["receipted"]) ?? 0) > 0)) out.push({ why: "receipted" });
    if (new Set(gifts.map(yearOf)).size > 1 || (form === "de_single" && gifts.length > 1)) out.push({ why: "years" });
    if (form === "de_yearly" && gifts.length > 0 && yearOf(gifts[0]!) >= today.slice(0, 4)) out.push({ why: "early", year: yearOf(gifts[0]!) });
  }
  if (gifts.some((g) => g["state"] === "returned")) out.push({ why: "returned" });
  if (new Set(gifts.map((g) => idOf(g["person_id"]))).size > 1) out.push({ why: "givers" });
  if (gifts.some((g) => idOf(g["person_id"]) === null)) out.push({ why: "nobody" });
  if (gifts.length === 0 || gifts.some((g) => cents(g["amount"]) <= 0)) out.push({ why: "nothing" });
  return out;
}
/** Gifts of one person in one year that can stand on a receipt together. */
export const certifiable = (gifts: readonly Row[], person: string, year: string): Row[] =>
  gifts.filter((g) => idOf(g["person_id"]) === person && yearOf(g) === year && g["state"] === "received" && MOVED.includes(String(g["way"])) && (num(g["receipted"]) ?? 0) === 0 && cents(g["amount"]) > 0).sort((a, b) => String(a["day"]).localeCompare(String(b["day"])));
export const waitsForReceipt = (g: Row): boolean => idOf(g["person_id"]) !== null && g["state"] === "received" && MOVED.includes(String(g["way"])) && (num(g["receipted"]) ?? 0) === 0 && cents(g["amount"]) > 0;

/** "Z-2027-0003": the year is the day's of issue, the number runs on through the years and never skips one. */
export const paperNumber = (no: number, issued: string): string => `Z-${issued.slice(0, 4)}-${String(no).padStart(4, "0")}`;
/** A made-up receipt that somebody added to try the app has none. */
export const numberOf = (receipt: Row, today: string): string => num(receipt["number_seq"]) === null ? "–" : paperNumber(num(receipt["number_seq"])!, day(receipt["issued_on"]) ?? day(receipt["created_at"]) ?? today);
export const nextNumber = (receipts: readonly Row[], today: string): string => paperNumber(Math.max(0, ...receipts.map((r) => num(r["number_seq"]) ?? 0)) + 1, today);
/** The finding that the statutes are in order is another notice than the one that frees from tax, and is quoted in other words. */
export const isStatutes = (kind: unknown): boolean => /60\s*a|satzung|statut|feststellung/i.test(str(kind) ?? "");
export const addressOf = (person: Row): string => [str(person["street"]), [str(person["zip"]), str(person["town"])].filter((x) => x !== null).join(" ")].filter((x): x is string => x !== null && x !== "").join(", ");
/** How long a notice counts, from its day: five years, three for the finding of the statutes. The law says so in Germany; no other country's club gets this far. */
export function noticeAge(settings: Row, today: string): { old: boolean; until: string } | null {
  const on = day(settings["tax_notice_on"]);
  if (on === null) return null;
  const until = `${String(Number(on.slice(0, 4)) + (isStatutes(settings["tax_notice_kind"]) ? 3 : 5))}${on.slice(4)}`;
  return { old: until < today, until };
}
