/** Every table of the app, with its states. */
import type { Table } from "./columns.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { STATES } from "./states.ts";
import { BANK_LINES, DEBIT_FILES, DEBIT_LINES, MANDATES } from "./tables/bank.ts";
import { ACCOUNTS, AUDITORS, BOOK_MONTHS, BOOK_YEARS, CATEGORIES, DONATIONS, ENTRIES, ENTRY_SLIPS, RECEIPT_LINES, RECEIPTS, YEAR_BALANCES } from "./tables/book.ts";
import { CLOSURES, DEPARTMENT_STAFF, DEPARTMENTS, GROUP_STAFF, GROUPS, OFFICE_TERMS, OFFICES, SETTINGS } from "./tables/club.ts";
import { ARREARS, BILLS, DUES, FEE_BANDS, FEE_EXCEPTIONS, FEE_RULES, FEE_RUN_PARTS, FEE_RUNS, LOOKERS, MONEY_EVENTS, PAYMENTS, PROOFS, REFUNDS, REMINDER_ROUNDS, REMINDERS } from "./tables/fees.ts";
import { IMPORT_PARTS, IMPORTS } from "./tables/imports.ts";
import { AGENDA_ITEMS, MEETING_PEOPLE, MEETINGS, MINUTES, MOTIONS, RESULTS } from "./tables/meetings.ts";
import { APPLICATION_PEOPLE, APPLICATIONS, PICKUPS, DEPARTMENT_MEMBERS, GROUP_MEMBERS, MEMBER_KINDS, MEMBERS, NOTICES } from "./tables/members.ts";
import { MESSAGES } from "./tables/messages.ts";
import { CERTIFICATE_NOTES, CONSENTS, GUARDIAN_LINKS, HOUSEHOLD_PEOPLE, HOUSEHOLDS, PEOPLE, PHOTO_NOES } from "./tables/people.ts";
import { ATTENDANCE, DUTIES, DUTY_PEOPLE, HOURS_DONE, TRAINING_GUESTS, TRAINING_SLOTS, TRAININGS, TRAININGS_NOT_MADE } from "./tables/sport.ts";

const ALL: Table[] = [
  SETTINGS, DEPARTMENTS, DEPARTMENT_STAFF, GROUPS, GROUP_STAFF, OFFICES, OFFICE_TERMS, CLOSURES,
  IMPORTS, IMPORT_PARTS,
  PEOPLE, HOUSEHOLDS, HOUSEHOLD_PEOPLE, GUARDIAN_LINKS, CONSENTS, PHOTO_NOES, CERTIFICATE_NOTES,
  MEMBER_KINDS, MEMBERS, DEPARTMENT_MEMBERS, GROUP_MEMBERS, PICKUPS, APPLICATIONS, APPLICATION_PEOPLE, NOTICES,
  FEE_RULES, FEE_BANDS, PROOFS, FEE_EXCEPTIONS, LOOKERS, FEE_RUNS, FEE_RUN_PARTS, BILLS, DUES, PAYMENTS, REFUNDS, REMINDER_ROUNDS, REMINDERS, ARREARS, MONEY_EVENTS,
  MANDATES, DEBIT_FILES, DEBIT_LINES, BANK_LINES,
  TRAINING_SLOTS, TRAININGS, TRAININGS_NOT_MADE, ATTENDANCE, TRAINING_GUESTS, DUTIES, DUTY_PEOPLE, HOURS_DONE,
  MEETINGS, AGENDA_ITEMS, MEETING_PEOPLE, RESULTS, MINUTES, MOTIONS,
  DONATIONS, RECEIPTS, RECEIPT_LINES, ACCOUNTS, CATEGORIES, BOOK_YEARS, BOOK_MONTHS, YEAR_BALANCES, AUDITORS, ENTRIES, ENTRY_SLIPS,
  MESSAGES,
];

/** Every link a total is added up by, with an index: without one each bill that moves reads all bills to add up its run. */
const ADDED_BY = new Set(ALL.flatMap((t) => t.columns.flatMap((c) => {
  const total = c.rules?.["rollup"] as { from: string; via: string } | undefined;
  return total === undefined ? [] : [`${total.from}.${total.via}`];
})));
const indexed = (t: Table): Table => ({ ...t, columns: t.columns.map((c) => (ADDED_BY.has(`${t.ref}.${c.ref}`) && c.unique !== true ? { ...c, index: true } : c)) });

for (const name of Object.keys(STATES)) if (!ALL.some((t) => t.ref === name)) throw new Error(`states of no table "${name}"`);
/** What a class keeps by law says so on each of its tables too: erasing somebody reads it there, the nights read it at the class. */
const LAWS = new Map((RECORD_CLASSES as { tables: string[]; law?: NonNullable<Table["keep"]>["law"] }[]).flatMap((c) => (c.law === undefined ? [] : c.tables.map((t) => [t, { law: c.law! }] as const))));
export const TABLES: Table[] = ALL.map(indexed).map((t) => {
  const [states, keep] = [STATES[t.ref], LAWS.get(t.ref)];
  return { ...t, ...(states === undefined ? {} : { states }), ...(keep === undefined ? {} : { keep }) };
});
/** Every table by its name. */
export const tableOf = (ref: string): Table => {
  const found = TABLES.find((t) => t.ref === ref);
  if (found === undefined) throw new Error(`no table "${ref}"`);
  return found;
};
