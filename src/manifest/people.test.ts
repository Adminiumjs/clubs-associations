/** Somebody is erased: every column that could hold a name, an address or a word about them goes with them, or stands here with the reason it stays. */
import { describe, expect, it } from "vitest";

import { PEOPLE } from "./people.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { TABLES } from "./tables.ts";

const CLUB = "the club's own words, about nobody";
const KEY = "a key, a mark or a version, no word about anybody";
const BOOK = "the books: ten years, then the words are emptied";
const MINUTES = "what the meeting decided: the minutes are kept whole";
/** A table, or one column of it. Whatever a law keeps (bills, payments, gifts, receipts, debits, mandates) is told by its class and needs no word here. */
const STAYS: Readonly<Record<string, string>> = {
  settings: CLUB, departments: CLUB, groups: CLUB, offices: CLUB, closures: CLUB, member_kinds: CLUB, fee_rules: CLUB, fee_bands: CLUB, fee_runs: CLUB,
  training_slots: CLUB, trainings: CLUB, trainings_not_made: CLUB, duties: CLUB, meetings: CLUB, accounts: CLUB, categories: CLUB, book_years: CLUB, book_months: CLUB, year_balances: CLUB,
  imports: "fingerprints of a list and who of the staff brought it in; never the list",
  import_parts: KEY, fee_run_parts: KEY, reminder_rounds: KEY, money_events: KEY, debit_files: "the club's own account, as the bank's file has it",
  "office_terms.handover": "which steps of a handover are ticked",
  "people.country": "two letters, with no address beside them",
  "consents.text_version": KEY, "photo_noes.against": KEY, "arrears.client_key": KEY, "fee_exceptions.term": KEY,
  "applications.last4": "four digits with no name beside them; emptied half a year after the decision",
  "applications.statutes_version": KEY, "applications.client_key": KEY,
  "applications.member_numbers": "numbers, with no name beside them",
  "applications.answer_text": "the office's own line, sent with the refusal; emptied half a year after it",
  "application_people.departments_wanted": KEY, "application_people.consents": KEY,
  "bank_lines.name": BOOK, "bank_lines.text": BOOK, "bank_lines.details": BOOK, "bank_lines.mark": KEY,
  "entries.text": BOOK, "entries.photo": BOOK, "entries.between_key": KEY, "entries.client_key": KEY, "entry_slips.photo": BOOK,
  "training_guests.name": "typed by a trainer for one training, linked to nobody; gone after three months", "training_guests.client_key": KEY,
  "hours.season": KEY, "hours.client_key": KEY, "hours.what": "what was done for the club; gone with the row after three years",
  agenda_items: MINUTES, results: MINUTES, minutes: MINUTES,
  motions: "put before the members in writing; gone with the lists of the meeting after three years",
  messages: "a mail's own words and marks: Adminium empties what a mail to them said by itself",
};

type Class = { tables: string[]; law?: string };
const kept = new Set((RECORD_CLASSES as unknown as Class[]).filter((c) => c.law !== undefined).flatMap((c) => c.tables));
const WORDS = new Set(["text", "json"]);

/** What erasing somebody leaves as it was, table by table. */
function left(): string[] {
  return TABLES.flatMap((table) => {
    const entry = PEOPLE.find((p) => p.table === table.ref);
    const copies = PEOPLE.flatMap((p) => p.copies).filter((c) => c.table === table.ref);
    // On a row that links to one person only, everything marked personal goes with the first copy.
    const ways = new Set(copies.map((c) => (Array.isArray(c.via) ? null : c.via)));
    return table.columns.flatMap((c) => {
      const rules = (c.rules ?? {}) as Record<string, unknown>;
      const personal = rules["personal"] === true;
      if (!personal && (!WORDS.has(c.type) || rules["staff"] === true || rules["code"] !== undefined || rules["enumLabels"] !== undefined)) return [];
      const goes = entry === undefined ? copies.some((x) => x.column === c.ref) || (personal && ways.size === 1 && !ways.has(null)) : personal || Object.values(entry).includes(c.ref);
      return goes || kept.has(table.ref) ? [] : [`${table.ref}.${c.ref}`];
    });
  });
}

describe("somebody who is erased", () => {
  it("is named to Adminium wherever a word about them stands, or it says here why it stays", () => {
    expect(left().filter((at) => STAYS[at] === undefined && STAYS[at.split(".")[0]!] === undefined)).toEqual([]);
  });
  it("leaves nothing in this list that goes by now", () => {
    const stays = left();
    expect(Object.keys(STAYS).filter((key) => !stays.some((at) => at === key || at.startsWith(`${key}.`)))).toEqual([]);
  });
  it("first and last name go, and so does all of an application", () => {
    const personal = (table: string) => TABLES.find((t) => t.ref === table)!.columns.filter((c) => (c.rules as Record<string, unknown> | undefined)?.["personal"] === true).map((c) => c.ref);
    expect(personal("people")).toEqual(expect.arrayContaining(["first_name", "last_name", "street", "born_on", "gender", "note"]));
    expect(personal("applications")).toEqual(expect.arrayContaining(["first_name", "last_name", "email", "phone", "street", "iban", "payer_name"]));
    expect(personal("application_people")).toEqual(["first_name", "last_name", "born_on", "gender"]);
  });
});
