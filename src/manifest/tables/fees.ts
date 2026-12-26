/**
 * The fee sheet, a run, its bills and what is paid on them. One bill a payer in a run, a line a member and fee under it.
 *
 * Every total is Adminium's: a run is complete only when its bills add up to what the screen said it would save, and a
 * balance is what is owed less what was debited and paid. `charge_key` is one a member, fee and term in the whole club, so
 * nobody is billed twice for the same half-year, in whatever run.
 */
import { asked, askedWhen, at, bool, choice, count, createdAt, date, decimal, fk, flag, followed, fromSettings, id, int, json, money, opt, pressKey, running, staffUser, stampDay, stampNow, sum, table, taken, text, turned, who, worked, type Table } from "../columns.ts";

/** Never what a proof is about when that would say something about health: the club gives such a price its own name. */
export const PROOF_KINDS = { student: "Student or trainee", unemployed: "Without work", other: "Other proof" };

export const FEE_RULES: Table = table(
  "fee_rules",
  "Fee",
  "Fee sheet",
  [
    id,
    createdAt,
    // Stays when next year's sheet is copied: a fee billed once is known by it, whatever row it came from.
    // Small letters, digits, "-" and "_" only, as the sheet's check asks: "Swim" and "swim" are one key on MySQL and two elsewhere.
    text("code", 20, "Code"),
    text("name", 80, "Name"),
    choice("for_what", "What for", { club: "Membership", department: "A department", joining: "Joining", hours: "Hours not done", household: "A household" }),
    text("replaces_code", 20, "Stands in for", opt),
    fk("department_id", "departments", "Department", true),
    fk("kind_id", "member_kinds", "Kind of member", true),
    choice("every", "Billed", { year: "Each year", half: "Each half-year", quarter: "Each quarter", month: "Each month", once: "Once" }, { default: "year" }),
    money("amount", "Amount", { default: 0 }),
    int("minutes_owed", "Minutes owed a season", { ...opt, rules: askedWhen("for_what", "hours") }),
    decimal("tax_rate", "Tax in percent", 2, opt),
    choice("part_year", "Joined in mid-year", { full: "The whole fee", months: "By months", quarters: "By quarters", half_after_half: "Half after the half-year", none_after_half: "Nothing after the half-year" }, { default: "full" }),
    // Work is often owed "from the year somebody turns 16": then the age reached within the year counts.
    choice("age_on", "Age counts", { start: "On the first day", year: "As reached within the year" }, { default: "start" }),
    date("from_on", "From"),
    date("to_on", "Until", opt),
    int("position", "Order", { default: 0 }),
  ],
  { keyField: "name", unique: [["code", "from_on"]] },
);
export const FEE_BANDS: Table = table("fee_bands", "Step of a fee", "Steps of a fee", [
  id, createdAt, fk("rule_id", "fee_rules", "Fee"), int("age_from", "Age from", opt), int("age_to", "Age until", opt), choice("with_proof", "With a proof", PROOF_KINDS, opt), text("name", 60, "What the club calls it", { ...opt, rules: { personal: false } }), int("people_from", "People from", opt), int("people_to", "People until", opt),
  int("adults_from", "Adults from", opt), int("adults_to", "Adults until", opt), int("children_from", "Children from", opt), int("children_to", "Children until", opt), money("amount", "Amount"),
]);
/** That a proof was seen and how long it is good. Never the paper. */
export const PROOFS: Table = table("proofs", "Proof seen", "Proofs seen", [
  id,
  createdAt,
  fk("member_id", "members", "Member"),
  fk("person_id", "people", "Person", true, { rules: taken("member_id", "person_id") }),
  choice("what", "Proof", PROOF_KINDS),
  date("valid_until", "Good until"),
  date("remind_on", "Remind on"),
  date("seen_on", "Seen on", { ...opt, rules: { stamp: { set: "today", on: "create" } } }),
  staffUser("seen_by", "Seen by", { ...opt, maxLength: 36, rules: who("create") }),
  int("still_here", "Is a member now", { ...opt, rules: followed("member_id", "stands") }),
]);
export const FEE_EXCEPTIONS: Table = table("fee_exceptions", "Exception", "Exceptions", [
  id, createdAt, fk("member_id", "members", "Member"), fk("rule_id", "fee_rules", "Fee", true), text("term", 12, "Term", opt), date("until", "Until", opt), money("amount", "Pays instead", opt), text("reason", 300, "Why", { rules: { required: true } }), staffUser("made_by", "Made by", { ...opt, maxLength: 36, rules: who("create") }),
]);

/** Whoever was ever asked to look at a run, each once: a mail goes to the address they sign in with, which no page of this app knows. */
export const LOOKERS: Table = table("lookers", "Somebody who looks at runs", "People who look at runs", [id, createdAt, staffUser("user_id", "Signs in as", { maxLength: 36, unique: true })]);

/** Count and sum are the ones expected, to the cent. */
const COMPLETE = [{ gte: ["payers", "payers_wanted"] }, { lte: ["payers", "payers_wanted"] }, { gte: ["total", "wanted"] }, { lte: ["total", "wanted"] }];
export const FEE_RUN_STATES = { writing: "Being saved", checked: "Waits for a second look", announced: "Announced", closed: "Closed|fee run" };
export const FEE_RUNS: Table = table(
  "fee_runs",
  "Fee run",
  "Fee runs",
  [
    id,
    createdAt,
    text("title", 80, "Name"),
    // What was open before the club came here, brought in with its list: no run to compare another one with.
    fk("import_id", "imports", "Came with a list", true, { unique: true }),
    text("term", 12, "Term"),
    date("due_on", "Due on"),
    date("file_from", "Bank file from"),
    date("file_until", "Bank file until"),
    date("file_last_call", "Last call for the bank file", opt),
    // Closed, and out again: only from announced, so a mark set by hand never reopens a run.
    choice("state", "State", FEE_RUN_STATES, { default: "writing", rules: { changes: [{ to: ["closed"], from: ["announced"] }] }, tones: { writing: "info", checked: "warn", announced: "pos", closed: "neutral" } }),
    int("second_look", "A second person looks", { ...opt, rules: fromSettings("second_look") }),
    int("looked", "Looked at", { default: 0, rules: { changes: [{ to: [1], notBy: ["made_by"] }], validation: { min: 0, max: 1 } } }),
    staffUser("made_by", "Made by", { ...opt, maxLength: 36, rules: who("create") }),
    staffUser("announced_by", "Announced by", { ...opt, maxLength: 36, rules: who({ column: "state", values: ["announced"] }) }),
    at("announced_at", "Announced on", { ...opt, rules: stampNow("state", ["announced"]) }),
    // What was answered before saving, by the numbers of payers and lines: on another device the run goes on with the same bills.
    json("answers", "Answered before saving"),
    fk("asked_id", "lookers", "Asked for a second look", true),
    at("asked_at", "Asked on", opt),
    text("sent_back_note", 1_000, "What is wrong", { ...opt, rules: { personal: false } }),
    staffUser("sent_back_by", "Sent back by", { ...opt, maxLength: 36, rules: who({ column: "state", values: ["writing"] }) }),
    int("payers_wanted", "Bills expected"),
    money("wanted", "Sum expected"),
    count("payers", "Bills", "bills", "run_id"),
    sum("total", "Sum", "bills", "run_id", "total"),
    count("unsent", "Bills not announced", "bills", "run_id", { where: { column: "state", eq: "draft" } }),
    count("files_sent", "Bank files uploaded", "debit_files", "run_id", { where: { column: "state", eq: "sent" } }),
    flag("complete", "All bills are there", { and: COMPLETE }),
    flag("ready", "Can be announced", { and: [...COMPLETE, { or: [{ gte: ["looked", 1] }, { lte: ["second_look", 0] }] }] }),
  ],
  { keyField: "title" },
);
export const FEE_RUN_PARTS: Table = table("fee_run_parts", "Part of a run", "Parts of a run", [id, createdAt, fk("run_id", "fee_runs", "Run"), int("part_no", "Part"), pressKey], { unique: [["run_id", "part_no"]] });

export const BILL_STATES = { draft: "Draft", announced: "Announced", cancelled: "Cancelled" };
/** What brings the payer a word: that it is told, another day, or telling it once more. */
const TOLD = ["state", "due_on", "told_again_at"];
export const BILLS: Table = table(
  "bills",
  "Bill",
  "Bills",
  [
    id,
    createdAt,
    running("Number"),
    fk("part_id", "fee_run_parts", "Part", true),
    fk("run_id", "fee_runs", "Run", true, { rules: taken("part_id", "run_id") }),
    fk("payer_id", "people", "Payer", true, asked()),
    text("payer_email", 254, "Email of the payer", { ...opt, rules: followed("payer_id", "email") }),
    choice("way", "How it is paid", { debit: "Debit", transfer: "Transfer" }),
    fk("mandate_id", "mandates", "Mandate", true, { rules: followed("payer_id", "mandate_id") }),
    date("due_on", "Due on"),
    date("noticed_on", "Told on", { ...opt, rules: { stamp: { set: "today", on: { columns: TOLD } } } }),
    // A press that tells the payer once more where the day stays: another account, or the mail before it never went out.
    at("told_again_at", "Told again", opt),
    date("posted_on", "Letter posted on", opt),
    choice("state", "State", BILL_STATES, { default: "draft", tones: { draft: "neutral", announced: "info", cancelled: "neutral" } }),
    text("cancel_reason", 200, "Why cancelled", { ...opt, rules: askedWhen("state", "cancelled") }),
    fk("online_account_id", "accounts", "Account of online payments", true, { rules: fromSettings("online_account_id") }),
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    sum("total", "Total", "dues", "bill_id", "amount"),
    sum("refunded", "Paid back by hand", "refunds", "bill_id", "amount", { where: { column: "state", eq: "paid" } }),
    sum("refunded_online", "Paid back online", "payments", "bill_id", "refunded", { where: { column: "voided", eq: false } }),
    worked("owed", "To pay in all", { add: ["total", "refunded", "refunded_online"] }, opt),
    sum("debited", "Debited", "debit_lines", "bill_id", "amount", { where: { column: "state", eq: "booked" } }),
    count("in_file", "In a bank file", "debit_lines", "bill_id", { where: { column: "state", eq: "sent" } }),
    count("tries", "Debits tried", "debit_lines", "bill_id"),
    sum("paid", "Paid so far", "payments", "bill_id", "amount", { where: { column: "voided", eq: false }, balance: { column: "balance", of: "owed", minus: ["debited"] } }),
    money("balance", "Still open", { default: 0 }),
    // What the payer was told last. A bill that grows afterwards is debited with this, and the rest stays open.
    money("noticed_sum", "Sum told", { ...opt, rules: { stamp: { set: { copy: "balance" }, on: { columns: TOLD } } } }),
    worked("to_debit", "To debit", { min: ["balance", { coalesce: ["noticed_sum", "balance"] }] }, opt),
    flag("is_paid", "Paid in full", { lte: ["balance", 0] }),
    flag("has_credit", "Paid too much", { lt: ["balance", 0] }),
    // Total less what is open: what came in and was not given back.
    flag("holds_money", "Money lies on it", { gt: [{ sub: ["total", "balance"] }, 0] }),
    flag("tried", "Debited before", { gt: ["tries", 0] }),
    flag("can_pay", "Can be paid now", { and: [{ eq: ["state", "announced"] }, { eq: ["in_file", 0] }, { gt: ["balance", 0] }] }),
  ],
  { keyField: "number_seq", unique: [["run_id", "payer_id"]] },
);
export const DUES: Table = table("dues", "Line of a bill", "Lines of bills", [
  id,
  createdAt,
  // Never while the bill is in a bank file: the debited sum was fixed when the file was made.
  fk("bill_id", "bills", "Bill", false, { rules: { linkable: { where: [{ column: "in_file", eq: 0 }] } } }),
  fk("run_id", "fee_runs", "Run", true, { rules: taken("bill_id", "run_id") }),
  fk("payer_id", "people", "Payer", true, { rules: taken("bill_id", "payer_id") }),
  fk("member_id", "members", "Member", true),
  // Whoever pays reads for whom it is, also where that person's own page is not theirs to see.
  text("member_name", 160, "Name|person", { ...opt, rules: { ...taken("member_id", "person_name"), personal: false } }),
  fk("rule_id", "fee_rules", "Fee", true),
  text("charge_key", 80, "Billed once as", { ...opt, unique: true, rules: { personal: false } }),
  choice("kind", "Kind", { fee: "Fee", joining: "Joining", hours: "Hours not done", returned: "Returned debit", reminder: "Reminder", correction: "Correction" }, { default: "fee" }),
  text("text", 160, "Text", asked()),
  money("amount", "Amount"),
  decimal("tax_rate", "Tax in percent", 2, opt),
  fk("returned_line_id", "debit_lines", "Returned debit", true, { unique: true }),
  fk("reminder_id", "reminders", "Reminder", true, { unique: true }),
  pressKey,
]);

export const PAYMENTS: Table = table("payments", "Payment", "Payments", [
  id,
  createdAt,
  fk("bill_id", "bills", "Bill"),
  fk("payer_id", "people", "Payer", true, { rules: taken("bill_id", "payer_id") }),
  money("amount", "Amount"),
  text("currency", 3, "Currency", { ...opt, rules: fromSettings("currency") }),
  choice("method", "How it is paid", { online: "Online", bank: "Transfer", till: "Cash box" }),
  at("paid_at", "Paid on", {}),
  // Said by whoever saves it: worked out from the moment it would be the server's day, not the club's.
  date("paid_on", "Day", asked()),
  fk("account_id", "accounts", "Into account", true, { rules: { copy: { via: "bill_id", from: "online_account_id", mode: "default" } } }),
  text("till_receipt", 40, "Receipt number", { ...opt, rules: { personal: false } }),
  money("refunded", "Paid back", opt),
  money("fee", "Fee of the service", opt),
  text("payment_ref", 120, "Payment reference", { ...opt, unique: true }),
  text("provider", 40, "Service", opt),
  bool("voided", "Entered by mistake", false),
  date("voided_on", "Taken out on", { ...opt, rules: stampDay("voided", true) }),
  turned("Out of the book"),
  // Several may name one line: a couple pays both bills in one transfer.
  fk("bank_line_id", "bank_lines", "Line of the bank", true),
  pressKey,
]);
export const REFUNDS: Table = table("refunds", "Money given back", "Money given back", [
  id,
  createdAt,
  fk("bill_id", "bills", "Bill"),
  fk("payer_id", "people", "Payer", true, { rules: taken("bill_id", "payer_id") }),
  fk("payment_id", "payments", "Payment", true),
  money("amount", "Amount"),
  turned("Out of the book"),
  text("reason", 200, "Why", { rules: { required: true } }),
  choice("state", "State", { noted: "To pay out", paid: "Paid out", dropped: "Dropped" }, { default: "noted", tones: { noted: "warn", paid: "pos", dropped: "neutral" } }),
  date("paid_on", "Paid out on", { ...opt, rules: askedWhen("state", "paid") }),
  fk("account_id", "accounts", "Out of account", true),
  pressKey,
]);

export const REMINDER_ROUNDS: Table = table("reminder_rounds", "Round of reminders", "Rounds of reminders", [id, createdAt, date("day", "Day"), date("bank_list_until", "The bank's list was read until", opt), pressKey]);
export const REMINDERS: Table = table(
  "reminders",
  "Reminder",
  "Reminders",
  [id, createdAt, fk("round_id", "reminder_rounds", "Round of reminders"), fk("bill_id", "bills", "Bill"), fk("person_id", "people", "Payer", true, { rules: taken("bill_id", "payer_id") }), int("level", "First or last", { rules: { validation: { min: 1, max: 2 } } }), money("open_then", "Open on that day", { default: 0 })],
  { unique: [["bill_id", "level"]] },
);
/** What the board decided about somebody who still owes after two reminders. The last one counts, until its day. */
export const ARREARS: Table = table("arrears", "Decision about what is owed", "Decisions about what is owed", [
  id,
  createdAt,
  fk("payer_id", "people", "Payer"),
  choice("what", "Decided", { wait: "Wait", parts: "Pays in parts", meeting: "Next meeting of the board" }),
  date("until_on", "Until"),
  text("note", 300, "Note", { ...opt, rules: { personal: false } }),
  staffUser("decided_by", "Decided by", { ...opt, maxLength: 36, rules: who("create") }),
  pressKey,
]);
/** What the payment service said about money that went back, as Adminium writes it. */
export const MONEY_EVENTS: Table = table("money_events", "Word of the payment service", "Words of the payment service", [
  id,
  createdAt,
  fk("payment_id", "payments", "Payment"),
  text("ref", 200, "Reference", { unique: true }),
  choice("kind", "What", { refund: "Paid back", refund_undone: "Paying back failed", dispute_opened: "Disputed", dispute_won: "Dispute won", dispute_lost: "Dispute lost" }),
  money("amount", "Amount"),
  worked("into_book", "Into the book", { if: [{ eq: ["kind", "refund_undone"] }, "amount", { mul: ["amount", -1] }] }, opt),
  at("at", "When"),
  // Its own day by the club's clock: the service says it within minutes.
  date("day", "Day", { ...opt, rules: { stamp: { set: "today", on: "create" } } }),
  text("currency", 3, "Currency", opt),
  choice("source", "Where it came from", { staff: "Staff", member: "The member", app: "The app", auto: "By itself", provider: "The service", dispute: "A dispute" }, opt),
  fk("bill_id", "bills", "Bill", true, { rules: taken("payment_id", "bill_id") }),
  fk("online_account_id", "accounts", "Account of online payments", true, { rules: taken("bill_id", "online_account_id") }),
]);
