/** What a bank file is made of: the bills of one day that may be in it, those that need a later day, and the files there are already. */
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { dayIn } from "../../../i18n/format.ts";
import { addDays, checkCreditorId, checkFile, checkIban, dueAfterNotice, fileDays, isDay, nextDue, NOTICE_DAYS, write } from "../../../sepa/index.ts";
import { cents, cleanIban, day, toDebit, undecided } from "../../../staff/ports/money.ts";
import { hasDied } from "../../../staff/ports/office.ts";
import { today, type StaffPort } from "../../../staff/port.ts";
import { byPost } from "./behind.ts";

const id = (v: unknown): string => String(v);

export interface Apart {
  bill: Row;
  /**
   * A new account since the last mail; a mail, or a letter, that is not old enough; a mail that never went out; a letter nobody
   * has posted yet, as far as the app knows.
   */
  why: "account" | "notice" | "unsent" | "letter";
  since: string;
  /** The day that works for it. */
  due: string;
}
/** A bill that grew after the payer was told: the file takes the sum they know. */
export interface Raised { bill: Row; told: number; now: number; due: string }
export interface Unfit { bill: Row; why: "no-mandate" | "holder" | "iban" | "own" | "reference" | "signed" | "died" }
export interface Ready {
  due: string;
  run: Row | null;
  bills: Row[];
  total: number;
  apart: Apart[];
  raised: Raised[];
  unfit: Unfit[];
  /** Bills of the same run whose debit is on another day by now. */
  others: { due: string; count: number; total: number }[];
  /** Files of the same day that were not withdrawn. */
  files: Row[];
  people: Map<string, Row>;
  /** Names a bank could not read, and how the file writes them. */
  written: { from: string; to: string }[];
}
/** Each line looked at as the file will be: one that a bank sends back would send back all the others with it, and is found before anything is saved. */
function spoiling(bills: readonly Row[], mandates: ReadonlyMap<string, Row>, into: string): Map<string, Unfit["why"]> {
  const held = bills.filter((b) => mandates.get(id(b["mandate_id"]))?.["state"] === "active");
  const lines = held.map((b) => {
    const m = mandates.get(id(b["mandate_id"]))!;
    return { endToEnd: `B${id(b["id"])}`, cents: toDebit(b), mandateRef: id(m["reference"]), signedOn: day(m["signed_on"]) ?? "", holder: write(str(m["holder"]) ?? "", 70).text, iban: cleanIban(m["iban"]), text: "Fees" };
  });
  const out = new Map<string, Unfit["why"]>();
  for (const p of checkFile({ messageId: "CHECK", madeAt: "", dueOn: "", creditorName: "", creditorIban: into, creditorId: "", lines })) {
    if (p.line === undefined) continue;
    const why = p.code === "own-account" ? "own" : p.field === "mandateRef" ? "reference" : p.field === "iban" ? "iban" : p.field === "holder" ? "holder" : p.field === "signedOn" ? "signed" : null;
    if (why !== null) out.set(p.line.slice(1), why);
  }
  return out;
}
const NOTICES = ["notice", "notice_again", "try_again"];
/**
 * On which day each payer heard of the debit as it stands now: the mail server took a mail, or somebody posted a letter. Null: as far
 * as anybody knows, not yet. The day a bill was announced says nothing about that.
 */
async function heardOn(port: StaffPort, bills: readonly Row[], people: ReadonlyMap<string, Row>): Promise<Map<string, string | null>> {
  const live = port.source === "live";
  const mails = !live || bills.length === 0 ? [] : await port.rows("messages", { where: [{ column: "kind", op: "in", value: NOTICES }, { column: "bill_id", op: "in", value: bills.map((b) => b["id"]) }], order: "id.asc" });
  const last = new Map(mails.map((m) => [id(m["bill_id"]), m]));
  return new Map(bills.map((bill) => {
    const since = day(bill["noticed_on"]) ?? today(port);
    const posted = day(bill["posted_on"]);
    if (posted !== null && posted >= since) return [id(bill["id"]), posted];
    if (byPost(people.get(id(bill["payer_id"])))) return [id(bill["id"]), null];
    // The made-up club has nobody to write to.
    if (!live) return [id(bill["id"]), since];
    const mail = last.get(id(bill["id"]));
    const taken = str(mail?.["accepted_at"]);
    const on = taken === null ? null : dayIn(taken, port.zone());
    return [id(bill["id"]), on !== null && on >= since ? on : null];
  }));
}
/** `run-7` and `due-2027-02-22`: a file that does not exist yet is known by the day it is for. */
export async function readyFor(port: StaffPort, asked: { run?: string; due?: string }): Promise<Ready | null> {
  const named = asked.run === undefined ? null : await port.row("fee_runs", asked.run);
  const due = asked.due ?? day(named?.["due_on"]);
  if (due === null || due === undefined || !isDay(due)) return null;
  const [all, files] = await Promise.all([
    port.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }, { column: "state", op: "eq", value: "announced" }, { column: "balance", op: "gt", value: 0 }] }),
    port.rows("debit_files", { where: [{ column: "due_on", op: "eq", value: due }] }),
  ]);
  const back = await undecided(port, all);
  const open = all.filter((b) => yes(b["can_pay"]) && !back.has(id(b["id"])));
  const mine = open.filter((b) => day(b["due_on"]) === due);
  const mandates = byId(mine.length === 0 ? [] : await port.rows("mandates", { where: [{ column: "id", op: "in", value: [...new Set(mine.flatMap((b) => idOf(b["mandate_id"]) ?? []))] }] }));
  const people = byId(mine.length === 0 ? [] : await port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set(mine.map((b) => b["payer_id"]))] }] }));
  // Asked for by its day alone, it is still the file of a run when all of its bills are from one.
  const from = [...new Set(mine.map((b) => idOf(b["run_id"])))];
  const run = named ?? (from.length === 1 && from[0] != null ? await port.row("fee_runs", from[0]) : null);
  const out: Ready = { due, run, bills: [], total: 0, apart: [], raised: [], unfit: [], others: [], files: files.filter((f) => f["state"] !== "withdrawn"), people, written: [] };
  const bad = mine.length === 0 ? new Map<string, Unfit["why"]>() : spoiling(mine, mandates, cleanIban((await port.rows("settings"))[0]?.["creditor_iban"]));
  const heard = await heardOn(port, mine, people);
  const seen = new Set<string>();
  for (const bill of mine) {
    const mandate = mandates.get(id(bill["mandate_id"]));
    const holder = write(str(mandate?.["holder"]) ?? "", 70);
    if (hasDied(people.get(id(bill["payer_id"])))) { out.unfit.push({ bill, why: "died" }); continue; }
    if (mandate === undefined || mandate["state"] !== "active") { out.unfit.push({ bill, why: "no-mandate" }); continue; }
    if (holder.text === "") { out.unfit.push({ bill, why: "holder" }); continue; }
    if (!checkIban(str(mandate["iban"]) ?? "").ok) { out.unfit.push({ bill, why: "iban" }); continue; }
    if ((day(mandate["signed_on"]) ?? "9999") > today(port)) { out.unfit.push({ bill, why: "signed" }); continue; }
    const why = bad.get(id(bill["id"]));
    if (why !== undefined) { out.unfit.push({ bill, why }); continue; }
    const told = heard.get(id(bill["id"])) ?? null;
    const since = dayIn(id(mandate["created_at"]), port.zone());
    const anew = dueAfterNotice(today(port), NOTICE_DAYS);
    if (told === null) {
      const letter = byPost(people.get(id(bill["payer_id"])));
      // A letter that goes today may still be in time.
      out.apart.push({ bill, why: letter ? "letter" : "unsent", since: day(bill["noticed_on"]) ?? today(port), due: letter && addDays(today(port), NOTICE_DAYS) <= due ? due : anew });
    }
    // The mail named an account that is not the one any more, or left less than two weeks: the payer hears of it again.
    else if (since > told) out.apart.push({ bill, why: "account", since, due: anew });
    else if (addDays(told, NOTICE_DAYS) > due) out.apart.push({ bill, why: "notice", since: told, due: dueAfterNotice(told, NOTICE_DAYS) });
    else {
      out.bills.push(bill);
      out.total += toDebit(bill);
      if (toDebit(bill) < cents(bill["balance"])) out.raised.push({ bill, told: toDebit(bill), now: cents(bill["balance"]), due: anew });
      if (holder.changed && !seen.has(holder.text)) { seen.add(holder.text); out.written.push({ from: str(mandate["holder"]) ?? "", to: holder.text }); }
    }
  }
  if (run !== null) for (const [other, list] of groupBy(open.filter((b) => idOf(b["run_id"]) === id(run["id"]) && day(b["due_on"]) !== due).map((b) => ({ ...b, on: day(b["due_on"]) })), "on")) out.others.push({ due: other, count: list.length, total: list.reduce((n, b) => n + cents(b["balance"]), 0) });
  return out;
}

export interface ClubAccount {
  /** What the club has not filled in yet, or what can't be right. */
  missing: ("name" | "iban" | "creditor" | "euro")[];
  last4: string;
  /** The account the bank booked the last file into, when it is another one. */
  before: string | null;
  changedAt: string | null;
  changedBy: string | null;
  /** The year since when files go into this account. */
  since: string | null;
}
export async function clubAccount(port: StaffPort, club: Row): Promise<ClubAccount> {
  const iban = checkIban(str(club["creditor_iban"]) ?? "");
  const missing: ClubAccount["missing"] = [];
  if (write(str(club["creditor_name"]) ?? "", 70).text === "") missing.push("name");
  if (!iban.ok) missing.push("iban");
  if (!checkCreditorId(str(club["creditor_id"]) ?? "").ok) missing.push("creditor");
  // A bank collects debits in euros only: a sum in another currency must not go out with the same number.
  if (port.currency() !== "EUR") missing.push("euro");
  const gone = await port.rows("debit_files", { where: [{ column: "state", op: "in", value: ["sent", "booked"] }], order: "id.desc" });
  const last = str(gone[0]?.["creditor_iban"]);
  const now = iban.ok ? iban.iban : null;
  const same = gone.filter((f) => f["creditor_iban"] === now).at(-1);
  return { missing, last4: now?.slice(-4) ?? "–", before: last !== null && now !== null && last !== now ? last.slice(-4) : null, changedAt: str(club["account_changed_at"]), changedBy: str(club["account_changed_by"]), since: day(same?.["created_at"]) };
}
/** Numbers of files that no other installation of this club has used: the day the app was set up is part of them. */
export const installOf = (club: Row): string => {
  const at = Date.parse(id(club["created_at"]));
  return Number.isNaN(at) ? "1" : Math.floor(at / 1000).toString(36).toUpperCase();
};
/** "SEPA-TSV-Ahornfeld-2027-02-15.xml", the second of a day with a number behind it. */
export const nameOfFile = (club: Row, file: Row, same: readonly Row[]): string => {
  const plain = write(str(club["short_name"]) ?? str(club["club_name"]) ?? "", 70).text.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
  const at = [...same].sort((a, b) => (num(a["number_seq"]) ?? 0) - (num(b["number_seq"]) ?? 0)).findIndex((f) => id(f["id"]) === id(file["id"]));
  return `SEPA-${plain === "" ? "" : `${plain}-`}${day(file["due_on"])!}${same.length > 1 && at >= 0 ? `-${String(at + 1)}` : ""}.xml`;
};
/** A day that works after the first one has passed: two weeks for the mail and time enough for the bank. */
export const newDay = (port: StaffPort): string => nextDue(today(port), today(port));

export interface Waits { key: string; due: string; count: number; total: number; from: string; until: string }
/** Every day for which debits wait without a file, the nearest first; and how many came back and wait for an answer. */
export async function waitsFor(port: StaffPort): Promise<{ days: Waits[]; back: number }> {
  const open = (await port.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }, { column: "state", op: "eq", value: "announced" }, { column: "balance", op: "gt", value: 0 }] })).filter((b) => yes(b["can_pay"]));
  const back = await undecided(port, open);
  const bills = open.filter((b) => !back.has(id(b["id"])));
  const days = [...groupBy(bills.map((b) => ({ ...b, on: day(b["due_on"]) })), "on")].map(([due, list]) => ({ key: `due-${due}`, due, count: list.length, total: list.reduce((n, b) => n + cents(b["balance"]), 0), ...fileDays(due) })).sort((a, b) => (a.due < b.due ? -1 : 1));
  return { days, back: back.size };
}
