/** Tells from the bank's own words what a booking is. Free text by the payer counts only where nobody else writes it. */
import type { BookingKind } from "./booking.ts";

const CAME_BACK = /r(ü|ue)ck ?(lastschrift|belastung|rechnung)|lastschrift ?r(ü|ue)ck|retoure|r(ü|ue)ckgabe|unpaid|return|refund|reject/i;
const CHARGE = /entgelt|geb(ü|ue)hr|abschluss|kontof(ü|ue)hrung|auslagen|zinsen|charge|fee/i;
const DEBITS_IN = /lastschrift|direct debit|sepa-?(ls|elv)|einzug|einreichung/i;

/**
 * `bankSays` is the bank's name for the booking ("RUECKLASTSCHRIFT"), `text` the rest. In the text only the full word
 * for a returned debit counts, and only for money that went out.
 */
export function kindOf(cents: number, bankSays: string, text: string): BookingKind {
  if (cents >= 0) return DEBITS_IN.test(bankSays) && !CAME_BACK.test(bankSays) ? "debits-in" : "in";
  if (/entgelt|geb(ü|ue)hr|auslagen/i.test(bankSays)) return "charge";
  if (CAME_BACK.test(bankSays)) return "back";
  if (/^\W*(sepa.?)?r(ü|ue)cklastschrift|^\W*retoure sepa/i.test(text)) return "back";
  return CHARGE.test(bankSays) ? "charge" : "out";
}
