/** Gifts with their receipts, and the cash book: one line a movement, in a year that is closed for good. */
import { asked, askedWhen, at, bool, choice, count, createdAt, date, decided, fk, flag, followed, fromSettings, id, int, json, listed, money, opt, personal, pressKey, running, SPAN, staffUser, stampDay, stampNow, sum, table, taken, text, turned, who, type Column, type Table } from "../columns.ts";
import { BOOK, GIFTS } from "../parts.ts";

export const DONATIONS: Table = table(
  "donations",
  "Gift",
  "Gifts",
  [
    id,
    createdAt,
    fk("person_id", "people", "From whom", true, asked()),
    text("person_name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    date("day", "Day"),
    money("amount", "Amount", { rules: { validation: { min: 0 } } }),
    turned("Out of the book"),
    choice("way", "Came by", { bank: "Transfer", online: "Online", cash_counted: "Cash, counted", thing: "A thing", waived_expense: "Expense not claimed" }, { default: "bank" }),
    fk("account_id", "accounts", "Into account", true, { rules: askedWhen("way", "cash_counted") }),
    text("purpose", 160, "What for", opt),
    // Without it nobody can check what a thing was worth.
    text("value_source", 80, "Where the value comes from", { ...opt, rules: askedWhen("way", "thing") }),
    choice("state", "State", { received: "Received", returned: "Sent back" }, { default: "received", tones: { received: "pos", returned: "neutral" } }),
    date("returned_on", "Sent back on", { ...opt, rules: askedWhen("state", "returned") }),
    fk("back_account_id", "accounts", "Out of account", true),
    fk("bank_line_id", "bank_lines", "Line of the bank", true, { unique: true }),
    fk("back_line_id", "bank_lines", "Line of the bank, sent back", true, { unique: true }),
    decided("listed", "The bank's list has it", { if: [{ isNull: "bank_line_id" }, 0, 1] }),
    decided("back_listed", "The bank's list has it, sent back", { if: [{ isNull: "back_line_id" }, 0, 1] }),
    staffUser("written_by", "Written by", { ...opt, maxLength: 36, rules: who("create") }),
    pressKey,
    count("receipted", "On a receipt", "receipt_lines", "donation_id"),
  ],
  { module: GIFTS },
);
export const RECEIPT_FORMS = { de_single: "One gift", de_yearly: "All gifts of a year", letter: "A letter of thanks" };
/**
 * Saved with its gifts, then issued, in one press: Adminium shuts it the moment it is issued, so its gifts have to stand on it
 * before. Its number is taken as it is made; one that stopped in between is issued or withdrawn, and never deleted.
 */
export const RECEIPTS: Table = table(
  "receipts",
  "Gift receipt",
  "Gift receipts",
  [
    id,
    createdAt,
    running("Number", true),
    fk("person_id", "people", "Made out to", true, asked()),
    text("name", 160, "Name|person", { ...opt, rules: personal }),
    text("address", 300, "Address", { ...opt, rules: personal }),
    choice("form", "Form", RECEIPT_FORMS),
    date("issued_on", "Issued on", { ...opt, rules: stampDay("state", "issued") }),
    fk("signer_id", "people", "Signed by", true),
    // Everything that stood on the paper beside the gifts and the giver: its words, the notice, who signed and as what. A copy is drawn from this.
    json("printed", "As it was printed", { rules: askedWhen("form", "de_single", "de_yearly") }),
    choice("state", "State", { making: "Being made", issued: "Issued", withdrawn: "Withdrawn|receipt" }, { default: "making", tones: { making: "info", issued: "pos", withdrawn: "neutral" } }),
    fk("settings_id", "settings", "Tax notice", true, { rules: { linkable: { where: [{ column: "receipts_ok", eq: 1 }] }, ...askedWhen("form", "de_single", "de_yearly") } }),
    text("reason", 300, "Why withdrawn", { ...opt, rules: askedWhen("state", "withdrawn") }),
    sum("total", "Sum", "receipt_lines", "receipt_id", "amount"),
    pressKey,
  ],
  { keyField: "number_seq", module: GIFTS },
);
export const RECEIPT_LINES: Table = table(
  "receipt_lines",
  "Gift on a receipt",
  "Gifts on receipts",
  [
    id,
    createdAt,
    fk("receipt_id", "receipts", "Gift receipt"),
    fk("donation_id", "donations", "Gift", true, { unique: true, rules: { linkable: { where: [{ column: "state", eq: "received" }] } } }),
    // Of the gift itself: nobody types a sum for the tax office.
    date("day", "Day", { ...opt, rules: taken("donation_id", "day") }),
    money("amount", "Amount", { ...opt, rules: taken("donation_id", "amount") }),
  ],
  { module: GIFTS },
);

export const ACCOUNTS: Table = table("accounts", "Account", "Accounts", [id, createdAt, text("name", 80, "Name"), choice("kind", "Kind", { bank: "Bank", cash_box: "Cash box", provider: "Payment service" }), text("iban_last4", 4, "Last four of the IBAN", opt), date("list_until", "The bank's list was read until", opt), bool("active", "In use", true)], { keyField: "name", module: BOOK });
export const AREAS = { purpose: "The club's purpose", assets: "Assets", purpose_business: "Events for the purpose", taxable_business: "Other business", between_own: "Between own accounts" };
export const CATEGORIES: Table = table("categories", "Category", "Categories", [id, createdAt, text("name", 80, "Name"), choice("area", "Area", AREAS), text("code", 20, "Code of the accountant", opt), choice("way", "Money", { in: "Comes in", out: "Goes out", both: "Both" }, { default: "both" }), int("position", "Order", { default: 0 }), bool("active", "In use", true)], { keyField: "name", module: BOOK });
/** Empty as long as the year has no month: also in the moment it is made, when nothing is counted yet. */
const HAS_MONTHS = { ceil: { div: [1, "months"] } };
const NO_MONTHS = { while: { column: "has_months", isNull: true } };
export const BOOK_YEARS: Table = table(
  "book_years",
  "Book year",
  "Book years",
  [
    id,
    createdAt,
    text("name", 20, "Year", { unique: true }),
    // The months are counted from the first day: once they are there, it stays.
    date("from_on", "From", { rules: { changes: [NO_MONTHS] } }),
    date("to_on", "Until", { rules: { changes: [NO_MONTHS] } }),
    choice("state", "State", { open: "Open", checking: "With the auditors", closed: "Closed" }, { default: "open", tones: { open: "info", checking: "warn", closed: "neutral" } }),
    // Only the sample writes it: the club's own book is never made on a year that goes again with the sample.
    bool("example", "From the sample", false),
    count("months", "Months", "book_months", "year_id"),
    int("has_months", "Has its months", { ...opt, rules: { formula: HAS_MONTHS } }),
    count("unsorted", "Still to sort", "entries", "year_id", { where: { column: "sorted", eq: false } }),
    count("wrong_year", "In the wrong year", "entries", "year_id", { where: { column: "day_fits", eq: 0 } }),
    staffUser("closed_by", "Closed by", { ...opt, maxLength: 36, rules: who({ column: "state", values: ["closed"] }) }),
    at("closed_at", "Closed on", { ...opt, rules: stampNow("state", ["closed"]) }),
  ],
  { keyField: "name", module: BOOK, belongs: [listed("auditors", "year_id")] },
);
/** The days from the start of the year to another day: a month takes the lines whose number lies between its first and its last. */
const since = (day: string) => ({ daysBetween: ["year_from", day] });
/** A month lies within its year and is no longer than a month is. A year that starts in the middle of one begins with a short one. */
const IN_PLACE = {
  and: [
    { gte: ["first_no", 0] },
    { gte: ["last_no", "first_no"] },
    { lte: [{ sub: ["last_no", "first_no"] }, 30] },
    { lte: ["last_no", since("year_to")] },
  ],
};
/**
 * The months of a year, made with it. A line belongs to the month its day lies in: Adminium finds it, nobody types it. Once a
 * month is closed Adminium takes no line into it, changes none and lets none out, whoever asks; and it is never opened again.
 */
export const BOOK_MONTHS: Table = table(
  "book_months",
  "Month of the book",
  "Months of the book",
  [
    id,
    createdAt,
    fk("year_id", "book_years", "Book year"),
    date("year_from", "The year starts", { ...opt, rules: taken("year_id", "from_on") }),
    date("year_to", "The year ends", { ...opt, rules: taken("year_id", "to_on") }),
    int("n", "Which of the year", { rules: { validation: { min: 1, max: 24 } } }),
    text("name", 7, "Month"),
    date("from_on", "From"),
    date("to_on", "Until"),
    decided("first_no", "First day, counted", since("from_on")),
    decided("last_no", "Last day, counted", since("to_on")),
    flag("in_place", "Lies where it should", IN_PLACE),
    choice("state", "State", { open: "Open", closed: "Closed" }, { default: "open", tones: { open: "info", closed: "neutral" } }),
    count("unsorted", "Still to sort", "entries", "month_id", { where: { column: "sorted", eq: false } }),
    // What each account held at its end, written down before it is closed and never after.
    text("held", 400, "In the accounts at its end", { ...opt, rules: { changes: [{ while: { column: "state", in: ["open"] } }] } }),
    staffUser("closed_by", "Closed by", { ...opt, maxLength: 36, rules: who({ column: "state", values: ["closed"] }) }),
    at("closed_at", "Closed on", { ...opt, rules: stampNow("state", ["closed"]) }),
  ],
  {
    module: BOOK, unique: [["year_id", "n"], ["year_id", "name"]], belongs: [{ via: "year_id" }],
    // No month lies over another: a second one over a closed one would take its lines.
    occupies: { resource: "year_id", day: "from_on", until: "to_on" },
  },
);
export const YEAR_BALANCES: Table = table(
  "year_balances",
  "Balance of an account",
  "Balances of accounts",
  [id, createdAt, fk("year_id", "book_years", "Book year"), fk("account_id", "accounts", "Account"), money("opening", "On the first day", { default: 0 }), money("counted", "On the statement", opt), text("difference_note", 300, "Why they differ", opt)],
  { module: BOOK, unique: [["year_id", "account_id"]], belongs: [{ via: "year_id" }] },
);
export const AUDITORS: Table = table("auditors", "Auditor", "Auditors", [id, createdAt, fk("year_id", "book_years", "Book year"), staffUser("user_id", "Person", { maxLength: 36 }), ...SPAN], { module: BOOK, belongs: [{ column: "user_id" }] });

/** A photo or a scan of a bill. */
const SLIP = { accept: ["jpeg", "png", "pdf"], maxBytes: 5_000_000 };
/** The row a line of the book comes from, each once: money noted twice cannot stand in the book twice. */
const FROM: Column[] = ([
  ["payment_id", "payments", "Payment"],
  ["voided_id", "payments", "Payment taken out"],
  ["file_id", "debit_files", "Bank file"],
  ["line_id", "debit_lines", "Returned debit"],
  ["refund_id", "refunds", "Money given back"],
  ["event_id", "money_events", "Word of the payment service"],
  ["donation_id", "donations", "Gift"],
  ["donation_back_id", "donations", "Gift sent back"],
] as const).map(([ref, to, label]) => fk(ref, to, label, true, { unique: true }));
const days = (from: string, to: string) => ({ gte: [{ coalesce: [{ daysBetween: [from, to] }, -1] }, 0] });
export const ENTRIES: Table = table(
  "entries",
  "Line of the book",
  "Cash book",
  [
    id,
    createdAt,
    running("Number", true),
    fk("year_id", "book_years", "Book year", true, { rules: fromSettings("open_year_id") }),
    date("year_from", "The year starts", { ...opt, rules: taken("year_id", "from_on") }),
    date("year_to", "The year ends", { ...opt, rules: taken("year_id", "to_on") }),
    fk("account_id", "accounts", "Account", true, { rules: fromSettings("main_account_id") }),
    fk("category_id", "categories", "Category", true, { rules: fromSettings("dues_category_id") }),
    date("day", "Day"),
    int("day_fits", "The day is in the year", { default: 1, rules: { formula: { if: [{ or: [{ isNull: "year_id" }, { and: [days("year_from", "day"), days("day", "year_to")] }] }, 1, 0] } } }),
    int("day_no", "Day, counted", { ...opt, rules: { formula: since("day") } }),
    fk("month_id", "book_months", "Month", true, { rules: { band: { table: "book_months", min: "first_no", max: "last_no", value: "day_no", scope: [{ column: "year_id", equals: "year_id" }], over: "empty" } } }),
    // Plus comes in, minus goes out.
    money("amount", "Amount"),
    text("text", 200, "Text", opt),
    text("photo", 64, "Voucher", { ...opt, rules: { file: SLIP } }),
    bool("sorted", "Sorted", false),
    // A cash box is counted once a day, as one sum.
    date("count_day", "Counted on", opt),
    fk("corrects_id", "entries", "Corrects", true, { unique: true }),
    text("between_key", 40, "Moved between accounts", opt),
    fk("bank_line_id", "bank_lines", "Line of the bank", true, { unique: true }),
    ...FROM,
    staffUser("written_by", "Written by", { ...opt, maxLength: 36, rules: who("create") }),
    pressKey,
  ],
  { keyField: "number_seq", module: BOOK, unique: [["account_id", "count_day"]], belongs: [{ via: "year_id" }] },
);
/** A slip that was found after its line's month was closed: the line stays as it is, and its slip lies beside it, once and for good. */
export const ENTRY_SLIPS: Table = table(
  "entry_slips",
  "Slip found later",
  "Slips found later",
  [
    id,
    createdAt,
    fk("entry_id", "entries", "Entry", false, { unique: true }),
    fk("year_id", "book_years", "Book year", true, { rules: taken("entry_id", "year_id") }),
    text("photo", 64, "Voucher", { rules: { file: SLIP } }),
    staffUser("written_by", "Written by", { ...opt, maxLength: 36, rules: who("create") }),
  ],
  { module: BOOK, belongs: [{ via: "year_id" }] },
);
