/**
 * What the public pages may read and do, one entry a door. Four browser keys: the club's page, and three that open one row each
 * by a private link in a mail: a bill to pay, a mandate somebody else may have typed, and why the board ended a membership.
 *
 * A stranger sees the club, its departments and prices, and may ask to join. Everything about a person needs a sign-in by
 * mail, and then reaches that person and the children on a link the office has checked. An account number typed never comes back.
 */
import { l } from "./labels.ts";
import { noTo } from "./tables/members.ts";
import { GENDERS, PHOTO_PURPOSES } from "./tables/people.ts";

type Word = Record<string, unknown>;
export const BILL = "bill";
export const MANDATE = "mandate";
export const DECISION = "decision";
export const PUBLIC_KEYS = { [BILL]: {}, [MANDATE]: {}, [DECISION]: {} };

const only = (column: string, value: unknown) => ({ column, op: "eq", value });
const oneOf = (column: string, ...value: string[]) => ({ column, op: "in", value });
const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"];
const GET = { methods: ["GET"] };
const SIGNED_IN = { level: "verified" };
/** The row names the signed-in person themselves. */
const mine = (column: string) => ({ claimedBy: { table: "people", column }, ...SIGNED_IN });
/** Read by a checked parent for the child too, who is named with each call; what a parent writes carries their own key. */
const FAMILY = { guardian: true };
const parentWrites = (stamp: string, ...writes: string[]) => ({ guardian: { writes, stamp } });

// ── what a stranger reads ──
const CLUB = ["id", "club_name", "short_name", "kind", "street", "zip", "town", "country", "email", "phone", "logo", "color", "page_look", "currency", "year_starts_month", "joining_from", "parent_check_days", "notice_months", "only_at_year_end"];
const OPEN: Word[] = [
  { table: "settings", ...GET, everySurface: true, select: CLUB, pictures: ["logo"] },
  { table: "departments", ...GET, select: ["id", "name", "strip", "position"], filters: [only("active", true)] },
  { table: "groups", ...GET, module: "sport", select: ["id", "department_id", "name", "born_from", "born_to", "place_text", "position"], filters: [only("active", true)] },
  { table: "training_slots", ...GET, module: "sport", select: ["id", "group_id", "weekday", "starts", "minutes", "place"], filters: [only("active", true)] },
  { table: "member_kinds", ...GET, select: ["id", "name", "pays", "position"], filters: [only("active", true)] },
  { table: "fee_rules", ...GET, select: ["id", "code", "name", "for_what", "replaces_code", "department_id", "kind_id", "every", "amount", "part_year", "age_on", "from_on", "to_on", "position"] },
  { table: "fee_bands", ...GET, select: ["id", "rule_id", "age_from", "age_to", "with_proof", "people_from", "people_to", "adults_from", "adults_to", "children_from", "children_to", "amount"] },
];

// ── joining: written, and never read back ──
const JOIN: Word = {
  table: "applications",
  methods: ["POST"],
  humanCheck: true,
  select: ["id"],
  writable: [
    "first_name", "last_name", "email", "phone", "street", "zip", "town", "language", "payer_is", "payer_name", "payer_email", "payer_promise_at",
    "mandate_wanted", "iban", "last4", "holder", "typed_at", "statutes_version", "wanted_from", "client_key",
  ],
  writableValues: { language: LANGUAGES, payer_is: ["applicant", "other"] },
  requires: ["first_name", "last_name", "email"],
  anonymous: { perValue: { columns: ["email"], n: 3 }, perIpHour: 20, perKeyHour: 60, plainText: ["first_name", "last_name", "payer_name", "holder"] },
  children: {
    application_people: {
      via: "application_id",
      writable: ["first_name", "last_name", "born_on", "gender", "kind_id", "departments_wanted", "consents"],
      writableValues: { gender: Object.keys(GENDERS) },
      select: ["id"],
      requires: ["first_name", "last_name", "born_on"],
      min: 1,
      max: 10,
      plainText: ["first_name", "last_name"],
    },
  },
  clientKey: "client_key",
};

// ── signed in ──
const PURPOSES = Object.keys(PHOTO_PURPOSES);
/** The first is what Adminium calls them by in its own mails: "Hi Selin", not "Hi 1". */
const PERSON = ["first_name", "id", "last_name", "name", "email", "phone", "street", "zip", "town", "country", "born_on", "birth_year", "gender", "language", "has_mandate", "mandate_id", "help_ok", "sign_in_email"];
const BILL_OF_MINE = ["id", "number_seq", "way", "due_on", "state", "total", "owed", "paid", "debited", "balance", "to_debit", "is_paid", "can_pay", "in_file"];
const MEMBER = ["id", "number_seq", "person_id", "person_name", "kind_id", "state", "joined_on", "leaves_on", "hours_open", "trainer_phone", ...PURPOSES, ...PURPOSES.map(noTo)];
const TRAINING = ["id", "group_id", "starts_at", "ends_at", "place", "state", "why"];

const MEMBER_DOORS: Word[] = [
  {
    table: "people",
    methods: ["GET", "PATCH"],
    select: PERSON,
    writable: ["email", "phone", "street", "zip", "town", "gender", "language", "mandate_id", "help_ok"],
    writableValues: { language: LANGUAGES, gender: Object.keys(GENDERS) },
    claim: { verify: "email-link", email: "sign_in_email" },
    guardians: {
      table: "guardian_links",
      guardian: "guardian_id",
      student: "person_id",
      state: { column: "state", active: "active", ended: "ended", invited: "waiting" },
      proofs: { guardian: "guardian_proved_at", student: "child_accepted_at", office: "office_confirmed_at" },
      ended: "ended_at",
      endedBy: "ended_by",
      minor: { born: "born_on", age: 18 },
      comesOfAge: { asked: "of_age_asked_at", days: 1, endedBy: "age" },
    },
    humanCheck: true,
    // A mail that asks for help is wanted only with a yes, which counts in the EU once it is pressed in a mail of its own.
    consent: { column: "help_ok", purpose: "newsletter", confirm: "by-country", wording: { version: 1, text: l("Ask me by mail when my departments need help") } },
    download: true,
  },
  { table: "members", methods: ["GET", "PATCH"], ...mine("person_id"), ...parentWrites("changed_by_id", "PATCH"), select: MEMBER, writable: ["trainer_phone", ...PURPOSES], writableValues: Object.fromEntries(PURPOSES.map((purpose) => [purpose, [false]])) },
  { table: "department_members", ...GET, ...mine("person_id"), ...FAMILY, select: ["id", "member_id", "department_id", "from_on", "to_on"] },
  { table: "group_members", ...GET, ...mine("person_id"), ...FAMILY, module: "sport", select: ["id", "group_id", "active"], filters: [only("active", true)] },
  {
    table: "consents",
    methods: ["GET", "POST"],
    ...mine("person_id"),
    ...parentWrites("given_by_id", "POST"),
    select: ["id", "purpose", "state", "given_at", "withdrawn_at", "text_version"],
    writable: ["purpose", "member_id", "state", "text_version"],
    writableValues: { state: ["given"], purpose: Object.keys(PHOTO_PURPOSES) },
    // Without the membership it was said for, a yes would not end with it.
    requires: ["member_id", "purpose"],
  },
  { table: "consents", name: "take_back", methods: ["PATCH"], ...mine("person_id"), ...parentWrites("taken_by_id", "PATCH"), select: ["id"], writable: ["state"], writableValues: { state: ["withdrawn"] } },
  {
    table: "notices",
    methods: ["GET", "POST"],
    ...mine("person_id"),
    ...parentWrites("guardian_id", "POST"),
    select: ["id", "created_at", "member_id", "received_on", "wanted_on", "last_day", "state"],
    writable: ["member_id", "from_whom", "wanted_on", "last_day", "reason"],
    writableValues: { from_whom: ["member", "guardian"] },
  },
  // ── training: the days ahead of the group asked for, and one's own marks ──
  { table: "groups", name: "my_groups", ...GET, ...SIGNED_IN, ...FAMILY, module: "sport", select: ["id", "name", "department_id", "place_text"], visibleWith: { table: "group_members", via: "group_id" } },
  { table: "trainings", ...GET, ...SIGNED_IN, ...FAMILY, module: "sport", select: TRAINING, visibleWith: { table: "groups", via: "group_id", entry: "my_groups" }, filterable: ["starts_at"], orderable: ["starts_at"], pagination: { defaultLimit: 50, maxLimit: 100, order: "starts_at.asc" } },
  {
    table: "attendance",
    methods: ["GET", "POST"],
    ...mine("person_id"),
    ...parentWrites("guardian_id", "POST"),
    module: "sport",
    select: ["id", "training_id", "group_member_id", "mark", "said_by"],
    writable: ["training_id", "group_member_id", "mark"],
    writableValues: { mark: ["excused"] },
    defaults: { said_by: "member" },
  },
  // Their own word, and only until it begins: what the trainer wrote down stays.
  { table: "attendance", name: "say_again", methods: ["PATCH"], ...mine("person_id"), ...parentWrites("guardian_id", "PATCH"), module: "sport", select: ["id"], writable: ["mark"], writableValues: { mark: ["excused"] }, writableWhen: { said_by: ["member"], training_id: { before: { column: "starts_at" } } } },
  // ── helping and hours ──
  { table: "duties", ...GET, ...SIGNED_IN, module: "hours", select: ["id", "title", "day", "starts_at", "ends_at", "place", "people_wanted", "coming", "department_id"], filters: [only("open", true)] },
  { table: "duty_people", methods: ["GET", "POST"], ...mine("person_id"), ...parentWrites("guardian_id", "POST"), module: "hours", select: ["id", "duty_id", "member_id", "state"], writable: ["duty_id", "member_id", "state"], writableValues: { state: ["coming"] } },
  { table: "hours", methods: ["GET", "POST"], ...mine("person_id"), ...parentWrites("guardian_id", "POST"), module: "hours", select: ["id", "member_id", "department_id", "season", "day", "minutes", "what", "state", "refused_why"], writable: ["member_id", "department_id", "season", "day", "minutes", "what"] },
  // ── money: only of whoever pays ──
  { table: "bills", ...GET, ...mine("payer_id"), select: BILL_OF_MINE, filters: [oneOf("state", "announced", "cancelled")] },
  { table: "dues", ...GET, ...SIGNED_IN, visibleWith: { table: "bills", via: "bill_id" }, select: ["id", "bill_id", "member_id", "member_name", "kind", "text", "amount"] },
  { table: "payments", ...GET, ...SIGNED_IN, visibleWith: { table: "bills", via: "bill_id" }, select: ["id", "bill_id", "amount", "method", "paid_on", "voided", "refunded"] },
  { table: "debit_lines", ...GET, ...SIGNED_IN, visibleWith: { table: "bills", via: "bill_id" }, select: ["id", "bill_id", "amount", "state", "due_on", "returned_on", "reason"] },
  // A new account is a new mandate; the number typed is never read back.
  {
    table: "mandates",
    methods: ["GET", "POST"],
    ...mine("payer_id"),
    select: ["id", "reference", "last4", "signed_on", "how", "state", "lapses_on"],
    writable: ["typed_holder", "typed_iban", "typed_last4", "signed_on", "how"],
    writableValues: { how: ["typed"] },
    requires: ["typed_holder", "typed_iban", "typed_last4", "signed_on", "how"],
  },
  { table: "settings", name: "club_account", ...GET, ...SIGNED_IN, select: ["id", "creditor_name", "creditor_iban", "creditor_bic", "bank_name", "creditor_id", "first_after_days"] },
  { table: "proofs", ...GET, ...mine("person_id"), ...FAMILY, select: ["id", "member_id", "what", "valid_until"] },
  // ── papers and meetings ──
  { table: "donations", ...GET, ...mine("person_id"), module: "gifts", select: ["id", "day", "amount", "purpose", "state"] },
  { table: "receipts", ...GET, ...mine("person_id"), module: "gifts", select: ["id", "number_seq", "name", "address", "form", "issued_on", "state", "total"], filters: [oneOf("state", "issued", "withdrawn")] },
  { table: "receipt_lines", ...GET, ...SIGNED_IN, module: "gifts", visibleWith: { table: "receipts", via: "receipt_id" }, select: ["id", "receipt_id", "day", "amount"] },
  { table: "meeting_people", ...GET, ...mine("person_id"), ...FAMILY, module: "meetings", select: ["id", "meeting_id", "member_id", "has_vote", "invited_on", "invited_how"] },
  { table: "meetings", ...GET, ...SIGNED_IN, ...FAMILY, module: "meetings", visibleWith: { table: "meeting_people", via: "meeting_id" }, select: ["id", "title", "starts_at", "place", "way", "how_to_join", "state", "why"], filters: [oneOf("state", "invited", "held", "signed", "called_off")] },
  { table: "agenda_items", ...GET, ...SIGNED_IN, ...FAMILY, module: "meetings", visibleWith: { table: "meetings", via: "meeting_id" }, select: ["id", "meeting_id", "position", "title", "text", "kind", "question", "needs", "late"] },
  // ── a no to photos: each parent has one of their own, and takes back only that one. The others learn that a no stands, not whose. ──
  // A yes is taken only while nobody's no stands.
  ...PURPOSES.map((purpose) => ({ table: "members", name: purpose, methods: ["PATCH"], ...mine("person_id"), ...parentWrites("changed_by_id", "PATCH"), select: ["id"], writable: [purpose], writableValues: { [purpose]: [true] }, writableWhen: { [noTo(purpose)]: [0] } })),
  { table: "photo_noes", methods: ["POST"], ...mine("person_id"), ...parentWrites("by_id", "POST"), select: ["id"], writable: ["member_id", "purpose"], writableValues: { purpose: PURPOSES } },
  { table: "photo_noes", name: "said_for_child", methods: ["GET", "PATCH"], ...mine("by_id"), select: ["id", "person_id", "purpose", "state"], writable: ["state"], writableValues: { state: ["taken_back"] } },
  { table: "photo_noes", name: "said_myself", methods: ["GET", "PATCH"], ...mine("person_id"), filters: [only("own", 1)], select: ["id", "purpose", "state"], writable: ["state"], writableValues: { state: ["taken_back"] } },
];

const LINKED: Word[] = [
  // ── one bill by the link in its mail: number, day and sum, no name and no line, since a mail is passed on ──
  { table: "bills", key: BILL, ...GET, claim: { by: "token", column: "link_token", own: true, address: "payer_email" }, select: ["id", "number_seq", "due_on", "way", "state", "balance", "is_paid", "can_pay", "in_file"] },
  { table: "settings", key: BILL, ...GET, ...SIGNED_IN, select: ["id", "club_name", "short_name", "logo", "color", "page_look", "currency", "email", "phone", "country", "creditor_name", "creditor_iban", "creditor_bic", "bank_name"] },
  // ── "that was not me": stops a mandate, and can do nothing else ──
  { table: "mandates", key: MANDATE, methods: ["GET", "PATCH"], claim: { by: "token", column: "link_token", own: true, address: "payer_email" }, select: ["id", "reference", "last4", "signed_on", "state"], writable: ["state"], writableValues: { state: ["ended"] }, writableWhen: { state: ["active"] } },
  { table: "settings", key: MANDATE, ...GET, ...SIGNED_IN, select: ["id", "club_name", "short_name", "logo", "color", "page_look", "email", "phone", "country"] },
  // ── why the board ended a membership: Adminium puts no personal detail of a row into a mail, so the reason stands here, for them alone ──
  { table: "members", key: DECISION, ...GET, claim: { by: "token", column: "link_token", own: true, address: "person_email" }, select: ["id", "state", "leaves_on", "left_reason"], filters: [oneOf("state", "struck", "excluded")] },
  { table: "settings", key: DECISION, ...GET, ...SIGNED_IN, select: ["id", "club_name", "short_name", "logo", "color", "page_look", "email", "phone", "country"] },
];

export const PUBLIC_ACCESS: Word[] = [...OPEN, JOIN, ...MEMBER_DOORS, ...LINKED];
