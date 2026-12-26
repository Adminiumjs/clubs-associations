/** The club itself: its one settings row, departments and groups with the people who lead them, offices, closed days. */
import { addOnLink, at, bool, choice, count, createdAt, date, fk, flag, followed, id, int, json, listed, money, opt, photo, SPAN, staffUser, table, text, who, type Table } from "../columns.ts";
import { switchOf, SWITCHED } from "../message-kinds.ts";
import { SPORT } from "../parts.ts";

/** Filled in, not merely there: an emptied field holds the empty text. */
const filled = (column: string) => ({ neq: [column, ""] });
/** Two days that are both there: the days between them are a number, and nothing where one is missing. */
const bothDated = (from: string, to: string) => ({ gt: [{ coalesce: [{ daysBetween: [from, to] }, -1_000_000] }, -1_000_000] });
const from0 = (max: number) => ({ rules: { validation: { min: 0, max } } });
const between = (min: number, max: number) => ({ rules: { validation: { min, max } } });

/**
 * German gift receipts go out only while this is 1: every field of the tax notice is there, and somebody has checked the
 * wording. A receipt has to name this row, and Adminium takes that link only then, so no screen can go round it.
 */
const RECEIPTS_OK = {
  and: [{ eq: ["country", "DE"] }, filled("tax_office"), filled("tax_number"), filled("tax_notice_kind"), filled("purposes_text"), bothDated("tax_notice_on", "receipt_wording_checked_on"), filled("receipt_wording_checked_by")],
};
/** Who may vote is the statutes' to say. Until the club has looked both up, no meeting is invited to. */
const VOTING_SAID = { and: [{ gte: [{ coalesce: ["vote_from_age", -1] }, 0] }, { or: [{ eq: ["guardian_votes", true] }, { eq: ["guardian_votes", false] }] }] };

/** The club's own details stand on its page: they are nobody's personal data. */
const CLUBS_OWN = { ...opt, rules: { personal: false } };

export const SETTINGS: Table = table("settings", "Club settings", "Club settings", [
  id,
  createdAt,
  // ── who the club is ──
  text("club_name", 120, "Name of the club", opt),
  text("short_name", 40, "Short name", opt),
  choice("kind", "Kind of club", { sport: "Sports club", music: "Music", support: "Friends' association", other: "Something else" }, { default: "sport" }),
  text("street", 120, "Street", CLUBS_OWN),
  text("zip", 12, "Postcode", CLUBS_OWN),
  text("town", 80, "Town", CLUBS_OWN),
  text("country", 2, "Country", CLUBS_OWN),
  text("email", 254, "Email", CLUBS_OWN),
  text("phone", 32, "Phone", CLUBS_OWN),
  photo("logo", "Logo"),
  text("color", 7, "The club's colour", opt),
  choice("page_look", "Look of the members' page", { jersey: "Jersey", soft: "Soft", poster: "Poster" }, { default: "jersey" }),
  text("currency", 3, "Currency", { default: "EUR" }),
  int("year_starts_month", "The club's year starts in month", { default: 1, ...between(1, 12) }),
  date("joining_from", "Joining fee for whoever joined from", opt),
  int("parent_check_days", "Days in which a parent is confirmed", { default: 3, ...between(1, 60) }),
  int("weeks_ahead", "Weeks of training made ahead", { default: 6, ...between(1, 52) }),
  // ── where the office's own mails go ──
  text("office_email", 254, "Email of the secretary", opt),
  text("treasurer_email", 254, "Email of the treasurer", opt),
  text("board_email", 254, "Email of the board", opt),
  // ── leaving ──
  int("notice_months", "Months of notice", { default: 3, ...from0(24) }),
  bool("only_at_year_end", "Members leave only at the end of the year", true),
  // Never filled: a rule empties a day by writing this one into it, and has no other word for "none".
  date("no_day", "Stays empty", opt),
  bool("appeal_to_board", "An appeal against an exclusion goes to the board", false),
  // ── voting: no answer beforehand ──
  int("vote_from_age", "Votes from the age of", { ...opt, ...between(6, 30) }),
  bool("guardian_votes", "Parents vote for their children", null, opt),
  flag("voting_said", "The voting rules are answered", VOTING_SAID),
  int("invite_days", "Days between invitation and meeting", { default: 14, ...from0(120) }),
  choice("invite_way", "Invitations go by", { mail: "Mail", post: "Post", both: "Mail and post" }, { default: "mail" }),
  // The careful way until the club says otherwise: whole days, from the day the invitation arrives.
  bool("invite_whole_days", "Neither the day of the invitation nor the day of the meeting counts", true),
  choice("invite_counts", "The time runs from", { arrived: "The day it arrives", sent: "The day it goes out" }, { default: "arrived" }),
  int("post_days", "Days a letter takes", { default: 3, ...between(1, 10) }),
  int("motion_days", "Motions so many days before the meeting", { ...opt, ...from0(120) }),
  int("proxies_most", "Other members' votes one person may cast", { default: 0, ...from0(20) }),
  int("vote_lost_after", "No vote for whoever owes longer than so many days", { ...opt, ...from0(730) }),
  int("quorum", "So many of a hundred votes have to be there", { ...opt, ...between(1, 100) }),
  bool("abstentions_count", "Abstentions count as votes given", false),
  // ── the bank ──
  text("creditor_name", 70, "Account holder as the bank knows it", opt),
  text("creditor_id", 35, "Creditor number", { ...opt, rules: { personal: false } }),
  text("creditor_iban", 34, "The club's IBAN", { ...opt, rules: { personal: false } }),
  text("creditor_bic", 11, "The club's BIC", { ...opt, rules: { personal: false } }),
  text("bank_name", 80, "Bank", opt),
  text("account_changed_by", 64, "The IBAN was changed by", { ...opt, rules: { staff: true, ...who({ columns: ["creditor_iban"] }) } }),
  at("account_changed_at", "The IBAN was changed", { ...opt, rules: { stamp: { set: "now", on: { columns: ["creditor_iban"] } } } }),
  int("upload_days", "Bank days the file needs", { default: 3, ...between(1, 14) }),
  int("notice_days", "Days a payer is told before a debit", { default: 21, ...between(14, 60) }),
  int("second_look", "A second person looks at each run", { default: 1, ...between(0, 1) }),
  // ── paid late ──
  int("first_after_days", "First reminder after days", { default: 14, ...between(1, 365) }),
  int("second_after_days", "Last reminder after further days", { default: 28, ...between(1, 365) }),
  money("charge_1", "Charge of the first reminder", { default: 0 }),
  money("charge_2", "Charge of the last reminder", { default: 0 }),
  choice("return_charge", "A returned debit costs the payer", { none: "Nothing", bank: "What the bank took", fixed: "A fixed amount" }, { default: "none" }),
  money("return_charge_amount", "The fixed amount", { default: 0 }),
  // ── gifts ──
  text("tax_office", 120, "Tax office", opt),
  text("tax_number", 30, "Tax number", { ...opt, rules: { personal: false } }),
  choice("tax_notice_kind", "Kind of tax notice", { exempt: "Notice of exemption", annex: "Annex to the corporation tax notice", statutes: "Finding that the statutes are in order" }, opt),
  date("tax_notice_on", "Notice of", opt),
  date("tax_notice_until", "Notice good until", opt),
  text("purposes_text", 400, "Purposes the notice names", opt),
  bool("fees_deductible", "Fees count as gifts", false),
  date("machine_receipts_told_on", "Tax office told of receipts without a signature", opt),
  date("receipt_wording_checked_on", "Wording of the receipt checked on", opt),
  text("receipt_wording_checked_by", 120, "Wording of the receipt checked by", { ...opt, rules: { personal: false } }),
  flag("receipts_ok", "Receipts can be issued", RECEIPTS_OK),
  // ── the book ──
  bool("cash_box_on", "The club has a cash box", false),
  fk("open_year_id", "book_years", "Open book year", true),
  fk("dues_category_id", "categories", "Category of fees", true),
  fk("gifts_category_id", "categories", "Category of gifts", true),
  fk("main_account_id", "accounts", "Main account", true),
  fk("online_account_id", "accounts", "Account of online payments", true),
  // ── mails ──
  bool("mails_on", "Mails go out", true),
  ...SWITCHED.map(({ kind, name, starts }) => bool(switchOf(kind), name.startsWith("Text") ? name : `Mail: ${name}`, starts)),
]);

const STRIPS = { bars: "Bars", diagonal: "Diagonal", steps: "Steps", hoops: "Hoops" };
export const DEPARTMENTS: Table = table(
  "departments",
  "Department",
  "Departments",
  [
    id,
    createdAt,
    text("name", 80, "Name"),
    text("sport_code", 12, "Code at the association", opt),
    choice("strip", "Stripe", STRIPS, opt),
    text("head_note", 200, "Who to ask", opt),
    int("position", "Order", { default: 0 }),
    bool("active", "In use", true),
  ],
  { keyField: "name", belongs: [listed("department_staff", "department_id")] },
);
const TASK = { head: "Leads it", helper: "Helps" };
export const DEPARTMENT_STAFF: Table = table("department_staff", "Person in charge", "People in charge", [
  id, createdAt, fk("department_id", "departments", "Department"), staffUser("user_id", "Person", { maxLength: 36 }), choice("task", "Task", TASK, { default: "head" }), ...SPAN,
], { belongs: [{ via: "department_id" }] });

export const GROUPS: Table = table(
  "groups",
  "Group",
  "Groups",
  [
    id,
    createdAt,
    fk("department_id", "departments", "Department"),
    text("name", 80, "Name"),
    int("born_from", "Born from", { ...opt, ...between(1900, 2100) }),
    int("born_to", "Born until", { ...opt, ...between(1900, 2100) }),
    text("place_text", 120, "Where", opt),
    // Of the department, for a trainer, who reads no departments: its name, its stripe and whom to ask.
    text("department_name", 80, "Name of the department", { ...opt, rules: followed("department_id", "name") }),
    choice("strip", "Stripe", STRIPS, { ...opt, rules: followed("department_id", "strip") }),
    text("head_note", 200, "Who to ask", { ...opt, rules: followed("department_id", "head_note") }),
    int("position", "Order", { default: 0 }),
    bool("active", "In use", true),
    count("size", "People", "group_members", "group_id", { where: { column: "active", eq: true } }),
  ],
  { keyField: "name", module: SPORT, belongs: [listed("group_staff", "group_id"), listed("department_staff", "department_id", "department_id")] },
);
export const GROUP_STAFF: Table = table(
  "group_staff",
  "Trainer",
  "Trainers",
  [id, createdAt, fk("group_id", "groups", "Group"), staffUser("user_id", "Person", { maxLength: 36 }), choice("task", "Task", TASK, { default: "head" }), ...SPAN],
  { module: SPORT, belongs: [{ via: "group_id" }] },
);

export const OFFICES: Table = table(
  "offices",
  "Office",
  "Offices",
  [id, createdAt, text("name", 80, "Name"), bool("board_member", "On the board", true), text("public_contact", 254, "Public address", { ...opt, rules: { personal: false } }), int("position", "Order", { default: 0 }), bool("active", "In use", true)],
  { keyField: "name" },
);
export const OFFICE_TERMS: Table = table("office_terms", "Term of office", "Terms of office", [
  id,
  createdAt,
  fk("office_id", "offices", "Office"),
  fk("person_id", "people", "Person"),
  date("from_on", "From"),
  date("to_on", "Until", opt),
  flag("stands", "Has no last day", { isNull: "to_on" }),
  date("warn_on", "Say so from", opt),
  fk("elected_at_id", "results", "Elected by", true),
  // Which of the steps is ticked, by whom and when.
  json("handover", "Steps of the hand-over"),
  date("handed_over_on", "Handed over on", opt),
]);

export const CLOSURES: Table = table("closures", "Closed days", "Closed days", [
  id, createdAt, date("from_on", "From"), date("to_on", "Until"), text("reason", 120, "Why", opt), addOnLink("holiday_id", "holiday-calendars", "holidays", "Public holiday"), bool("active", "In use", true),
]);
