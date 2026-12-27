/**
 * The club's roles, kept by Adminium on every read and write; no screen decides what somebody may see.
 *
 *   board             everything about members and meetings; of the money the bills, and of an account its last four. Announces a
 *                     run somebody else made, closes a year, and is the only one to strike a member or change the settings.
 *   treasurer         fees, bank, gifts and the book, who pays for whom and what a household pays. Nobody else reads an account number.
 *   secretary         people, members, applications, proofs, meetings. Whether a bill is paid, and no amount.
 *   head              their own departments: groups, training, helpers, hours.
 *   trainer           their own groups: names, years of birth, the phone a family gave for this, marks, and whom a family named to call.
 *   child-protection  that a certificate was looked at, and who trains which group. Of the first the board, the office and a head see until when it counts.
 *   auditor           the book of the years they are named for.
 *   set-up            installs, imports and switches parts; taken away once the club runs.
 *
 * Whoever reaches many people's details or the money signs in with a second factor. Trainers and heads do not: somebody who
 * cannot sign in beside the pool keeps a list on paper instead, and that is worse.
 */
import type { Column } from "./columns.ts";
import { PAGE_TABLES } from "./pages.ts";
import { BOOK, SPORT } from "./parts.ts";
import { AUDITOR, BOARD, CHILD_PROTECTION, HEAD, SECRETARY, SET_UP, TRAINER, TREASURER } from "./role-keys.ts";
import { TABLES, tableOf } from "./tables.ts";

type Limit = Record<string, unknown>;
type Action = "read" | "create" | "update" | "delete" | "read_pii" | "export" | "import";

const grant = (tables: string[], ...actions: Action[]) => tables.flatMap((table) => actions.map((action) => `table:@${table}:${action}`));
const columnsOf = (table: string): Column[] => tableOf(table).columns;
const known = (table: string, columns: string[]) => {
  for (const c of columns) if (!columnsOf(table).some((column) => column.ref === c)) throw new Error(`${table} has no column "${c}"`);
  return columns;
};
/** Every column of a table but some: a new one with an account in it must be named here before anybody else reads it. */
const allBut = (table: string, hidden: string[]) => {
  known(table, hidden);
  return columnsOf(table).map((c) => c.ref).filter((c) => !hidden.includes(c));
};
const pagesFor = (tables: string[]) => Object.entries(PAGE_TABLES).filter(([, table]) => tables.includes(table)).map(([ref]) => `page:@${ref}:view`);
const EVERYTHING = TABLES.map((t) => t.ref);

// ── what nobody types ────────────────────────────────────────────────────────
const WORKED_OUT = new Set(["copy", "formula", "rollup", "stamp", "sequence", "format", "lookup", "band"]);
/** A copy that only fills a gap may be typed over; one that always wins may not. */
const workedOut = (c: Column) => Object.entries(c.rules ?? {}).some(([rule, says]) => WORKED_OUT.has(rule) && !(rule === "copy" && (says as { mode?: string }).mode !== "always"));
/** Written by Adminium: with what a payment service says, or as the rest of a sum. */
const ANSWERED: Record<string, string[]> = {
  agenda_items: ["late"],
  bills: ["balance", "link_token"],
  bank_lines: ["left"],
  mandates: ["link_token"],
  members: ["link_token"],
  payments: ["payment_ref", "provider", "currency", "refunded", "fee"],
  trainings: ["slot_id", "slot_on"],
  trainings_not_made: ["slot_id", "slot_on", "reason", "detail"],
};
const typed = (table: string, but: string[] = []) =>
  columnsOf(table)
    .filter((c) => c.role === undefined && !workedOut(c) && !(ANSWERED[table] ?? []).includes(c.ref) && !known(table, but).includes(c.ref))
    .map((c) => c.ref);

// ── the tables, by what they are about ───────────────────────────────────────
const HUMANS = ["people", "households", "household_people", "guardian_links", "consents", "photo_noes"];
const JOINING = ["members", "applications", "application_people", "notices"];
const PLACES = ["departments", "department_staff", "department_members", "groups", "group_staff", "group_members"];
const TRAINING = ["training_slots", "trainings", "trainings_not_made", "attendance", "training_guests"];
/** Until when somebody's last look counts, by their sign-in: no name, no day of issue, nobody who looked. */
const STANDING: Limit = { readable: ["id", "user_id", "next_on", "last_duty_on"] };
const HELP = ["duties", "duty_people", "hours"];
const ASSEMBLY = ["meetings", "agenda_items", "meeting_people", "results", "minutes", "motions", "offices", "office_terms"];
const SHEET = ["fee_rules", "fee_bands", "fee_exceptions", "proofs"];
const RUN = ["fee_runs", "fee_run_parts", "bills", "dues", "payments", "refunds", "reminder_rounds", "reminders"];
const BANK = ["mandates", "debit_files", "debit_lines", "bank_lines"];
const GIVEN = ["donations", "receipts", "receipt_lines"];
const LEDGER = ["accounts", "categories", "book_years", "book_months", "year_balances", "auditors", "entries"];

/** An account, whose it is, and the traces of how it was typed. */
const OF_THE_ACCOUNT = ["iban", "holder", "typed_from"];
const MAIL_LOG: Limit = { readable: ["id", "kind", "state", "person_id", "application_id", "meeting_id", "sent_at", "accepted_at", "due_at", "error", "skip_reason", "created_at"] };
const WHO_TRAINS: Limit = { readable: ["id", "group_id", "user_id", "task", "from_on", "to_on"] };
/** What was noted about somebody, their gender, and why the board ended a membership: the office's alone. */
const PEOPLE_PLAIN = allBut("people", ["note", "gender"]);
const MEMBERS_PLAIN = allBut("members", ["left_reason", "board_reason"]);
/** The board excluded them and knows that it did; the reason it reads only where the club's statutes send an appeal to it. */
const MEMBERS_BOARD = allBut("members", ["left_reason"]);
const OWN = { reach: "own" };
/** Only whoever is in the group now: name, year and phone of a child that has left are nobody's in the hall. */
const NOW = { reach: "own", while: { column: "active", in: [true] } };
const theirs = (...tables: string[]): Record<string, Limit> => Object.fromEntries(tables.map((table) => [table, { rows: { read: OWN, update: OWN } }]));
const read = (...tables: string[]): Record<string, Limit> => Object.fromEntries(tables.map((table) => [table, { rows: { read: OWN } }]));

// ── board ────────────────────────────────────────────────────────────────────
const OF_THE_BOARD = [...HUMANS, ...JOINING, ...PLACES, ...HELP, ...ASSEMBLY, "member_kinds", "closures"];
const BOARD_LEDGER = ["accounts", "categories", "book_years", "book_months", "year_balances", "auditors"];
const BOARD_READS = [...OF_THE_BOARD, "settings", ...TRAINING, ...SHEET, "lookers", "fee_runs", "fee_run_parts", "arrears", "bills", "dues", "payments", "refunds", "reminder_rounds", "reminders", "mandates", "debit_files", "debit_lines", "money_events", ...GIVEN, ...LEDGER, "entry_slips", "messages"];
const BOARD_PERMISSIONS = [
  "app:@:staff",
  "privacy:@:people",
  "legal:@:edit",
  ...grant([...BOARD_READS, "certificate_notes"], "read"),
  ...grant([...OF_THE_BOARD, "settings"], "read_pii", "create", "update", "export"),
  ...grant(BOARD_LEDGER, "create", "update"),
  ...grant(["fee_runs", "bills"], "update"),
  // What to do about somebody who still owes after two reminders. A decision is not changed: the next one counts.
  ...grant(["arrears"], "create"),
  ...grant(["agenda_items"], "delete"),
  ...pagesFor([...OF_THE_BOARD, "settings", ...LEDGER, ...SHEET, "bills", "fee_runs", "messages"]),
];
/** A month is made with its days, and after that only closed. */
const MONTHS: Limit = { creatable: ["year_id", "n", "name", "from_on", "to_on"], writable: ["state", "held"] };
/** A count is written once: a wrong one is put right by a second row that names it. */
const COUNTED: Limit = { writable: ["accepted"] };
/** Whether an item came in at the meeting is known by the meeting. */
const ITEMS: Limit = { creatable: typed("agenda_items"), writable: typed("agenda_items") };
const BOARD_LIMITS: Record<string, Limit> = {
  results: COUNTED,
  agenda_items: ITEMS,
  // What it can't read it doesn't write over either.
  people: { readable: PEOPLE_PLAIN, creatable: typed("people"), writable: typed("people", ["note", "gender"]) },
  // An application it reads whole: it may take it in, and what the form says goes with the person.
  members: { readable: MEMBERS_BOARD },
  certificate_notes: STANDING,
  applications: { readable: allBut("applications", OF_THE_ACCOUNT), writable: typed("applications", OF_THE_ACCOUNT), creatable: typed("applications", OF_THE_ACCOUNT) },
  mandates: { readable: ["id", "payer_id", "last4", "state", "signed_on", "how", "lapses_on"] },
  bills: { writable: ["state"], writableValues: { state: ["announced"] } },
  fee_runs: { writable: ["state", "looked", "sent_back_note"], writableValues: { state: ["announced", "writing"] } },
  messages: MAIL_LOG,
  // Enough to see that no money is missing in the book before the board closes a year: no names, no accounts.
  debit_files: { readable: ["id", "state", "due_on", "booked_total"] },
  debit_lines: { readable: ["id", "file_id", "state", "returned_on", "amount"] },
  money_events: { readable: ["id", "kind", "day", "into_book"] },
  book_months: MONTHS,
};

// ── treasurer ────────────────────────────────────────────────────────────────
const OF_THE_TREASURER = [...SHEET, ...RUN, ...BANK, ...GIVEN, ...LEDGER];
const TREASURER_SETTINGS = [
  "creditor_name", "creditor_id", "creditor_iban", "creditor_bic", "bank_name", "treasurer_email", "upload_days", "notice_days",
  "first_after_days", "second_after_days", "charge_1", "charge_2", "return_charge", "return_charge_amount",
  "tax_office", "tax_number", "tax_notice_kind", "tax_notice_on", "tax_notice_until", "purposes_text", "fees_deductible", "machine_receipts_told_on", "receipt_wording_checked_on", "receipt_wording_checked_by",
  "joining_from", "cash_box_on", "open_year_id", "dues_category_id", "gifts_category_id", "main_account_id", "online_account_id",
];
const TREASURER_READS = [...HUMANS, "members", "notices", ...PLACES, ...HELP, "member_kinds", "settings", "messages", "money_events", "arrears", "lookers", "applications", "application_people", "entry_slips"];
const TREASURER_PERMISSIONS = [
  "app:@:staff",
  ...grant([...OF_THE_TREASURER, ...TREASURER_READS], "read"),
  ...grant([...OF_THE_TREASURER, ...HUMANS, "members", "department_members", "applications", "application_people", "settings", "messages"], "read_pii"),
  ...grant(OF_THE_TREASURER, "create", "update", "export"),
  ...grant(["people"], "create", "update"),
  // A slip found after its month was closed is laid beside its line once, and never taken away.
  ...grant(["lookers", "entry_slips"], "create"),
  // Who pays, and the price of a household: a member and a household are the office's otherwise.
  ...grant(["members", "households", "settings"], "update"),
  // A run that is not announced can be taken apart, and a step of a fee that is wrong.
  ...grant(["dues", "bills", "fee_run_parts", "fee_runs", "fee_bands"], "delete"),
  ...pagesFor([...OF_THE_TREASURER, "messages"]),
];
const RUN_TYPED = ["title", "term", "due_on", "file_from", "file_until", "file_last_call", "payers_wanted", "wanted", "answers"];
const TREASURER_LIMITS: Record<string, Limit> = {
  // What was billed, paid, sent to the bank or put in the book is put right by a second row, never written over.
  dues: { writable: ["charge_key"] },
  payments: { writable: ["voided", "bank_line_id"] },
  refunds: { writable: ["state", "paid_on", "account_id"] },
  mandates: { writable: ["state", "last_used_on"] },
  debit_files: { writable: ["state", "fingerprint"] },
  debit_lines: { writable: ["state", "reason", "returned_on", "bank_charge"] },
  bank_lines: { writable: ["state"] },
  donations: { writable: ["person_id", "purpose", "state", "returned_on", "back_account_id", "bank_line_id", "back_line_id"] },
  entries: { writable: ["year_id", "account_id", "category_id", "text", "photo", "sorted", "between_key", "bank_line_id"] },
  bills: { writable: ["state", "cancel_reason", "due_on", "way", "told_again_at", "posted_on"] },
  fee_runs: { creatable: RUN_TYPED, writable: ["state", "looked", "asked_id", "asked_at", "sent_back_note", ...RUN_TYPED] },
  people: { readable: PEOPLE_PLAIN, creatable: ["first_name", "last_name", "name", "email", "street", "zip", "town", "country", "language"], writable: ["mandate_id", "mandate_asked_at", "no_mail_since", "no_mail_reason", "gets_mail", "email", "done_on"] },
  members: { readable: MEMBERS_PLAIN, writable: ["payer_id"] },
  application_people: { readable: allBut("application_people", ["gender"]) },
  households: { writable: ["payer_id", "price_rule_id", "price_reason", "price_until"] },
  settings: { writable: TREASURER_SETTINGS },
  book_months: MONTHS,
  book_years: { writable: ["name", "from_on", "to_on", "state"], writableValues: { state: ["open", "checking"] } },
};

// ── secretary ────────────────────────────────────────────────────────────────
const OF_THE_SECRETARY = [...HUMANS, ...JOINING, ...PLACES, ...HELP, ...ASSEMBLY, "member_kinds", "closures"];
const SECRETARY_PERMISSIONS = [
  "app:@:staff",
  ...grant([...OF_THE_SECRETARY, ...TRAINING, ...SHEET, "settings", "bills", "dues", "messages", "pickups"], "read"),
  ...grant(["pickups"], "read_pii", "create", "update"),
  ...grant(OF_THE_SECRETARY, "read_pii", "create", "update", "export"),
  ...grant(["mandates", "proofs"], "create"),
  ...grant(["agenda_items"], "delete"),
  ...pagesFor([...OF_THE_SECRETARY, "messages"]),
];
const SECRETARY_LIMITS: Record<string, Limit> = {
  results: COUNTED,
  agenda_items: ITEMS,
  // Only the board takes back what the board decided.
  members: { writable: typed("members", ["taken_back_at"]), creatable: typed("members", ["taken_back_at"]) },
  applications: { readable: allBut("applications", OF_THE_ACCOUNT), writable: typed("applications", OF_THE_ACCOUNT), creatable: typed("applications", OF_THE_ACCOUNT) },
  bills: { readable: ["id", "number_seq", "run_id", "payer_id", "way", "due_on", "state", "is_paid"] },
  // For whom something is open, which may cost them their vote. Not what, and not how much.
  dues: { readable: ["id", "bill_id", "member_id"] },
  // Copied from the application, or typed from paper; never read back.
  mandates: { creatable: ["payer_id", "old_reference", "typed_holder", "typed_iban", "typed_last4", "signed_on", "how", "application_id"], creatableValues: { how: ["paper", "form"] } },
  messages: MAIL_LOG,
};

/** What the frame around every page shows: the club's name and its look, and nothing of its settings beyond that. */
const FRAME: Limit = { readable: ["id", "club_name", "short_name", "logo", "color"] };

// ── head and trainer ─────────────────────────────────────────────────────────
const HEAD_PERMISSIONS = [
  "app:@:staff",
  ...grant([...PLACES, ...TRAINING, ...HELP, "certificate_notes", "pickups"], "read"),
  ...grant(["department_members", "group_members", "training_guests", "pickups"], "read_pii"),
  ...grant(["groups", "group_members", "group_staff", "training_slots", "trainings", "attendance", "training_guests", "pickups", ...HELP], "create", "update"),
  ...grant(["trainings_not_made"], "update"),
  ...grant(["settings"], "read"),
];
const HEAD_LIMITS: Record<string, Limit> = {
  settings: FRAME,
  ...read("departments", "department_members", "department_staff"),
  ...theirs("groups", "group_members", "group_staff", "pickups", ...TRAINING, ...HELP),
  certificate_notes: STANDING,
};
const TRAINER_PERMISSIONS = [
  "app:@:staff",
  ...grant(["groups", "group_members", "group_staff", "trainings", "attendance", "training_guests", "pickups"], "read"),
  ...grant(["group_members", "training_guests", "pickups"], "read_pii"),
  // A training nobody planned is made in the hall, and one that moves is moved there.
  ...grant(["trainings", "attendance", "training_guests", "pickups"], "create", "update"),
  ...grant(["group_members"], "update"),
  ...grant(["settings"], "read"),
];
const TRAINER_LIMITS: Record<string, Limit> = {
  settings: FRAME,
  ...read("groups"),
  // Who trains what, and until when, without names: whoever is no longer listed can then be told since when.
  group_staff: WHO_TRAINS,
  ...theirs("trainings", "attendance", "training_guests", "pickups"),
  group_members: { rows: { read: NOW, update: NOW }, writable: ["has_pickup"] },
  trainings: { rows: { read: OWN, update: OWN }, creatable: ["group_id", "starts_at", "ends_at", "place", "time_by_hand", "place_by_hand"], writable: ["state", "why", "starts_at", "ends_at", "place", "time_by_hand", "place_by_hand", "told_at"] },
};

// ── child protection, auditor, set-up ────────────────────────────────────────
const CHILD_PERMISSIONS = ["app:@:staff", ...grant(["certificate_notes"], "read", "create", "update"), ...grant(["people", "settings", "groups", "group_staff"], "read")];
const CHILD_LIMITS: Record<string, Limit> = {
  people: { readable: ["id", "name", "user_id"] },
  settings: FRAME,
  groups: { readable: ["id", "name", "active"] },
  group_staff: WHO_TRAINS,
};
const AUDITOR_READS = ["settings", "book_years", "book_months", "auditors", "year_balances", "entries", "entry_slips", "bank_lines", "accounts", "categories"];
const AUDITOR_LIMITS: Record<string, Limit> = {
  // And whom to write to with a remark.
  settings: { readable: [...(FRAME["readable"] as string[]), "board_email"] },
  ...read("book_years", "auditors", "year_balances", "entries", "entry_slips"),
  book_months: { readable: allBut("book_months", ["unsorted"]), rows: { read: OWN } },
  bank_lines: { readable: allBut("bank_lines", ["name", "text", "details", "mark"]), rows: { read: OWN } },
};
/** What comes in with a list of members, and goes again when that list is taken back. */
const OF_A_LIST = ["people", "households", "household_people", "members", "department_members", "proofs", "fee_exceptions", "mandates", "fee_runs", "fee_run_parts", "bills", "dues", "messages", "import_parts"];
/** A club that comes with its members keeps their numbers: only here somebody types one. */
const SET_UP_LIMITS: Record<string, Limit> = { results: COUNTED, agenda_items: ITEMS, people: { readable: PEOPLE_PLAIN }, members: { readable: MEMBERS_PLAIN, creatable: [...typed("members"), "number_seq"] }, application_people: { readable: allBut("application_people", ["gender"]) } };
const SET_UP_PERMISSIONS = [
  "app:@:staff",
  "legal:@:edit",
  ...grant(EVERYTHING.filter((t) => t !== "certificate_notes" && t !== "pickups"), "read", "read_pii"),
  ...grant(EVERYTHING.filter((t) => !["certificate_notes", "pickups", "messages", "money_events", "trainings_not_made"].includes(t)), "create", "update", "import"),
  ...grant(OF_A_LIST, "delete"),
  ...pagesFor(EVERYTHING),
];

/** The public holidays without training, where that add-on is there. */
const FROM_THE_CALENDAR = [{ addOn: "holiday-calendars", table: "holidays", actions: ["read"] }];
interface Role { key: string; name: string; secondFactor?: true; modules?: string[]; permissions: string[]; limits: Record<string, Limit>; tables?: unknown[] }
const WRITTEN: Role[] = [
  { key: BOARD, name: "Board", secondFactor: true, permissions: BOARD_PERMISSIONS, limits: BOARD_LIMITS, tables: FROM_THE_CALENDAR },
  { key: TREASURER, name: "Treasurer", secondFactor: true, permissions: TREASURER_PERMISSIONS, limits: TREASURER_LIMITS },
  { key: SECRETARY, name: "Secretary", secondFactor: true, permissions: SECRETARY_PERMISSIONS, limits: SECRETARY_LIMITS, tables: FROM_THE_CALENDAR },
  { key: HEAD, name: "Head of department", permissions: HEAD_PERMISSIONS, limits: HEAD_LIMITS },
  { key: TRAINER, name: "Trainer", modules: [SPORT], permissions: TRAINER_PERMISSIONS, limits: TRAINER_LIMITS },
  { key: CHILD_PROTECTION, name: "Child protection", secondFactor: true, permissions: CHILD_PERMISSIONS, limits: CHILD_LIMITS },
  { key: AUDITOR, name: "Auditor", modules: [BOOK], permissions: ["app:@:staff", ...grant(AUDITOR_READS, "read")], limits: AUDITOR_LIMITS },
  { key: SET_UP, name: "Set-up", secondFactor: true, permissions: SET_UP_PERMISSIONS, limits: SET_UP_LIMITS },
];

/** Whoever writes a table whole writes every column but those Adminium works out. */
export const ROLES = WRITTEN.map((role) => {
  const limits: Record<string, Limit> = { ...role.limits };
  for (const { ref } of TABLES) {
    for (const [action, list] of [["create", "creatable"], ["update", "writable"]] as const) {
      if (!role.permissions.includes(`table:@${ref}:${action}`) || limits[ref]?.[list] !== undefined) continue;
      limits[ref] = { ...limits[ref], [list]: typed(ref) };
    }
  }
  return { ...role, permissions: [...new Set(role.permissions)], limits };
});
