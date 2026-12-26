/**
 * Mandates, the files a bank collects from, their lines, and the lines of the bank's own list.
 *
 * What stands in a file is frozen on its line by Adminium when the line is made: mandate, holder, account and the balance of
 * the bill at that moment. The same file can be written again later, and a stale screen cannot debit a wrong sum.
 */
import { asked, askedWhen, at, choice, count, createdAt, date, daysAfter, fk, followed, fromSettings, id, int, longText, money, opt, personal, pressKey, running, stampDay, sum, table, taken, text, turned, worked, type Table } from "../columns.ts";
import { FROM_LIST } from "./imports.ts";

const P = { ...opt, rules: personal };
/**
 * An account reaches a mandate one of two ways: typed here, or from the application it was typed on, which Adminium copies so
 * that whoever accepts it never reads it. The mandate's own is whichever of the two is there.
 */
const fromForm = (from: string) => taken("application_id", from);
const eitherOf = (what: string) => ({ formula: { join: [`typed_${what}`, `form_${what}`] } });
const typedHere = { ...askedWhen("how", "paper", "typed", "imported"), ...personal };

export const MANDATES: Table = table(
  "mandates",
  "Mandate",
  "Mandates",
  [
    id,
    createdAt,
    fk("payer_id", "people", "Payer"),
    text("payer_email", 254, "Email of the payer", { ...opt, rules: followed("payer_id", "email") }),
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    // Made here where none is given. One from before is what the payer signed and what the bank knows: it is kept as it is.
    text("made_reference", 16, "Reference made here", { ...opt, unique: true, rules: { code: { length: 10, prefix: "M-" } } }),
    text("old_reference", 35, "Reference from before", { ...opt, unique: true }),
    text("reference", 35, "Reference", { ...opt, unique: true, rules: { formula: { if: [{ isNull: "old_reference" }, { join: ["made_reference", "old_reference"] }, "old_reference"] } } }),
    text("typed_holder", 70, "Account holder typed", { ...opt, rules: typedHere }),
    text("typed_iban", 34, "IBAN typed", { ...opt, rules: typedHere }),
    text("typed_last4", 4, "Last four typed", { ...opt, rules: askedWhen("how", "paper", "typed", "imported") }),
    text("form_holder", 70, "Account holder on the application", { ...opt, rules: { ...fromForm("holder"), ...personal } }),
    text("form_iban", 34, "IBAN on the application", { ...opt, rules: { ...fromForm("iban"), ...personal } }),
    text("form_last4", 4, "Last four on the application", { ...opt, rules: fromForm("last4") }),
    text("holder", 70, "Account holder", { ...opt, rules: { ...eitherOf("holder"), ...personal } }),
    text("iban", 34, "IBAN", { ...opt, rules: { ...eitherOf("iban"), ...personal } }),
    text("last4", 4, "Last four of the IBAN", { ...opt, rules: eitherOf("last4") }),
    date("signed_on", "Signed on"),
    choice("how", "How it was signed", { paper: "On paper", typed: "On our page", form: "On the application", imported: "Before" }),
    at("typed_at", "Typed", { ...opt, rules: fromForm("typed_at") }),
    text("typed_from", 64, "Typed from", { ...opt, rules: { ...fromForm("typed_from"), ...personal } }),
    fk("application_id", "applications", "Application", true, { rules: askedWhen("how", "form") }),
    choice("state", "State", { active: "Good", ended: "Ended", lapsed: "Run out" }, { default: "active", tones: { active: "pos", ended: "neutral", lapsed: "warn" } }),
    date("last_used_on", "Last debit", opt),
    // A mandate nobody used for three years is none.
    date("lapses_on", "Runs out on", { ...opt, rules: daysAfter("last_used_on", 1_095) }),
    date("warn_on", "Told from", { ...opt, rules: daysAfter("last_used_on", 1_035) }),
    date("over_on", "Over since", { ...opt, rules: stampDay("state", "ended", "lapsed") }),
    FROM_LIST,
  ],
  { keyField: "reference" },
);

export const DEBIT_FILES: Table = table(
  "debit_files",
  "Bank file",
  "Bank files",
  [
    id,
    createdAt,
    running("Number"),
    fk("run_id", "fee_runs", "Run", true),
    text("bank_ref", 35, "Name at the bank", { unique: true }),
    date("due_on", "Collected on"),
    text("creditor_name", 70, "Account holder", { ...opt, rules: fromSettings("creditor_name") }),
    text("creditor_iban", 34, "Into IBAN", { ...opt, rules: { ...fromSettings("creditor_iban"), personal: false } }),
    text("creditor_id", 35, "Creditor number", { ...opt, rules: { ...fromSettings("creditor_id"), personal: false } }),
    choice("state", "State", { made: "Made", sent: "Uploaded", booked: "Booked", withdrawn: "Withdrawn" }, { default: "made", tones: { made: "neutral", sent: "info", booked: "pos", withdrawn: "neutral" } }),
    count("count", "Debits", "debit_lines", "file_id"),
    sum("total", "Sum", "debit_lines", "file_id", "amount"),
    count("still_sent", "Not yet answered", "debit_lines", "file_id", { where: { column: "state", eq: "sent" } }),
    // What the bank credited: a debit that comes back later stays in it, for its return is a line of its own in the book.
    sum("booked_total", "Sum booked", "debit_lines", "file_id", "credited"),
    text("fingerprint", 64, "Fingerprint", opt),
    pressKey,
  ],
  { keyField: "bank_ref" },
);
export const DEBIT_LINES: Table = table(
  "debit_lines",
  "Debit",
  "Debits",
  [
    id,
    createdAt,
    fk("file_id", "debit_files", "Bank file"),
    fk("bill_id", "bills", "Bill", false, { rules: { linkable: { where: [{ column: "in_file", eq: 0 }, { column: "way", eq: "debit" }, { column: "balance", gt: 0 }] } } }),
    fk("payer_id", "people", "Payer", true, { rules: taken("bill_id", "payer_id") }),
    int("attempt", "Try"),
    // Good, and of whoever the bill is for.
    fk("mandate_id", "mandates", "Mandate", true, asked({ linkable: { where: [{ column: "state", eq: "active" }], same: [{ column: "payer_id", as: "bill_id.payer_id" }] } })),
    text("mandate_ref", 35, "Reference of the mandate", { ...opt, rules: taken("mandate_id", "reference") }),
    date("signed_on", "Mandate signed on", { ...opt, rules: taken("mandate_id", "signed_on") }),
    text("holder", 70, "Account holder", { ...opt, rules: { ...taken("mandate_id", "holder"), ...personal } }),
    text("iban", 34, "IBAN", { ...opt, rules: { ...taken("mandate_id", "iban"), ...personal } }),
    money("amount", "Amount", { ...opt, rules: taken("bill_id", "to_debit") }),
    text("end_to_end", 35, "Reference of the debit", { unique: true }),
    text("text", 140, "Text on the statement", opt),
    choice("state", "State", { sent: "In the file", booked: "Booked", refused: "Refused", returned: "Came back", withdrawn: "Withdrawn" }, { default: "sent", tones: { sent: "info", booked: "pos", refused: "danger", returned: "danger", withdrawn: "neutral" } }),
    // Returned is money the bank took back, refused is money missing from what it credited, whatever word the bank writes.
    // Only what went back names a reason; a line that is simply missing may have none.
    text("reason", 8, "Reason of the bank", { ...opt, rules: askedWhen("state", "returned") }),
    date("returned_on", "Came back on", { ...opt, rules: askedWhen("state", "refused", "returned") }),
    turned("Out of the book"),
    worked("credited", "Sum booked", { if: [{ or: [{ eq: ["state", "booked"] }, { eq: ["state", "returned"] }] }, "amount", 0] }, { nullable: true }),
    money("bank_charge", "Charge of the bank", opt),
    date("due_on", "Collected on", { ...opt, rules: taken("file_id", "due_on") }),
    date("back_until", "Can come back until", { ...opt, rules: daysAfter("due_on", 56) }),
  ],
  { keyField: "end_to_end", unique: [["bill_id", "attempt"]] },
);
export const BANK_LINES: Table = table(
  "bank_lines",
  "Line of the bank",
  "Lines of the bank",
  [
    id,
    createdAt,
    fk("account_id", "accounts", "Account"),
    fk("year_id", "book_years", "Book year", true, { rules: fromSettings("open_year_id") }),
    date("day", "Day"),
    money("amount", "Amount"),
    text("name", 140, "Name at the bank", P),
    text("text", 400, "Text", P),
    // The rest of the booking as it was read, so that the line can be matched again another day.
    longText("details", "Rest of the line", { rules: personal }),
    // A line read twice is one line.
    text("mark", 64, "Mark", { unique: true }),
    sum("matched", "Found a place", "payments", "bank_line_id", "amount", { where: { column: "voided", eq: false }, balance: { column: "left", of: "amount" } }),
    money("left", "Still without a place", { default: 0 }),
    choice("state", "State", { new: "New", matched: "Sorted", ignored: "Left out" }, { default: "new", tones: { new: "info", matched: "pos", ignored: "neutral" } }),
  ],
  { belongs: [{ via: "year_id" }] },
);
