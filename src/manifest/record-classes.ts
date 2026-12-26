/**
 * What the club keeps, and for how long. Each table is in one class at most. The board may change a period, never what happens
 * at its end. Money papers keep their sums and lose the names; the periods are a proposal, listed among the points to check.
 */
import { l } from "./labels.ts";
import { ADDRESS_YEARS } from "./periods.ts";

type Unit = "days" | "months" | "years";
interface Class { key: string; label: unknown; tables: string[]; keep: { n: number; unit: Unit; from: string[] }; then: "delete" | "empty"; [more: string]: unknown }
const keep = (key: string, label: string, tables: string[], person: string | null, n: number, unit: Unit, from: string[], more: Record<string, unknown> = {}): Class => ({
  key,
  label: l(label),
  tables,
  ...(person === null ? {} : { person: Object.fromEntries(tables.map((table) => [table, person])) }),
  keep: { n, unit, from },
  then: "delete",
  ...more,
});
/** The row stays, for the sums; these columns are emptied. */
const but = (...empties: string[]) => ({ then: "empty", empties });
const TAX = { law: "tax" };

/** Ten years from the end of the year: eleven from the day cover ten whole ones, whenever the club's year ends. */
export const RECORD_CLASSES = [
  keep("bills", "Bills", ["bills"], "payer_id", 11, "years", ["due_on"], { ...but("payer_email", "payer_id", "mandate_id"), ...TAX }),
  keep("bill-lines", "Lines of bills", ["dues"], "payer_id", 11, "years", ["bill_id", "due_on"], { ...but("text", "member_name", "member_id", "payer_id"), ...TAX }),
  keep("reminders", "Reminders", ["reminders"], "person_id", 11, "years", ["bill_id", "due_on"], { ...but("person_id"), ...TAX }),
  keep("payments", "Payments", ["payments"], "payer_id", 11, "years", ["paid_on"], { ...but("payment_ref", "payer_id"), ...TAX }),
  keep("refunds", "Money given back", ["refunds"], "payer_id", 11, "years", ["paid_on"], { ...but("payer_id"), ...TAX }),
  keep("debits", "Debits", ["debit_lines"], "payer_id", 11, "years", ["due_on"], { ...but("holder", "iban", "mandate_ref", "text", "mandate_id", "payer_id"), ...TAX }),
  keep("gifts", "Gifts", ["donations"], "person_id", 11, "years", ["day"], { ...but("purpose", "person_id"), ...TAX }),
  keep("receipts", "Gift receipts", ["receipts"], "person_id", 11, "years", ["issued_on"], { ...but("name", "address", "person_id"), ...TAX }),
  keep("bank-lists", "Lists of the bank", ["bank_lines"], null, 11, "years", ["day"], but("name", "text", "details")),
  keep("book", "Cash book", ["entries"], null, 11, "years", ["day"], but("text", "photo")),
  // A slip found after the closing has a row of its own, and nothing in it but the picture.
  keep("late-slips", "Slips found later", ["entry_slips"], null, 11, "years", ["entry_id", "day"]),
  // Thirteen months a payer may object, and whoever collected has to show the mandate.
  keep("mandates", "Mandates", ["mandates"], "payer_id", 3, "years", ["over_on"], { ...but("typed_holder", "typed_iban", "form_holder", "form_iban", "holder", "iban", "typed_from"), law: "contract" }),
  keep("membership-papers", "Proofs, exceptions, notices", ["proofs", "fee_exceptions", "notices"], "member_id", 3, "years", ["member_id", "leaves_on"]),
  keep("arrears", "Decisions about what is owed", ["arrears"], "payer_id", 3, "years", ["until_on"]),
  keep("members", "Former members", ["members"], "person_id", 3, "years", ["leaves_on"], but("left_reason", "board_reason", "payer_id", "trainer_phone", "person_email")),
  keep("contact", "Contact data", ["people"], null, ADDRESS_YEARS, "years", ["done_on"], but("email", "sign_in_email", "phone", "street", "zip", "town", "born_on", "gender", "note")),
  keep("application-people", "People on applications", ["application_people"], null, 6, "months", ["application_id", "closed_on"], but("first_name", "last_name", "born_on", "gender")),
  keep("applications", "Applications", ["applications"], null, 6, "months", ["closed_on"], but("first_name", "last_name", "email", "phone", "street", "zip", "town", "payer_name", "payer_email", "iban", "last4", "holder", "typed_from", "answer_text")),
  // Asked for by the family, for one group: gone a month after the child has left it.
  keep("pickups", "Whom to call for a child", ["pickups"], "person_id", 1, "months", ["group_member_id", "left_on"]),
  keep("training-guests", "Guests at trainings", ["training_guests"], null, 3, "months", ["created_at"]),
  keep("attendance", "Marks at trainings", ["attendance"], "person_id", 1, "years", ["training_id", "starts_at"]),
  keep("hours", "Hours helped", ["hours"], "person_id", 3, "years", ["day"]),
  keep("helpers", "Lists of helpers", ["duty_people"], "person_id", 1, "years", ["duty_id", "day"]),
  keep("certificates", "Certificates looked at", ["certificate_notes"], "person_id", 3, "months", ["last_duty_on"]),
  keep("consents", "Consents", ["consents"], "person_id", 3, "years", ["withdrawn_at"]),
  keep("photo-noes", "Noes to photos", ["photo_noes"], "person_id", 3, "years", ["over_at"]),
  keep("guardians", "Parents and children", ["guardian_links"], "person_id", 1, "years", ["ended_at"]),
  keep("household-people", "People of households", ["household_people"], "person_id", 1, "years", ["to_on"]),
  keep("meeting-lists", "Lists of a meeting", ["meeting_people", "motions"], "person_id", 3, "years", ["meeting_id", "starts_at"]),
  keep("mail-log", "Messages sent", ["messages"], "person_id", 14, "months", ["created_at"]),
];
