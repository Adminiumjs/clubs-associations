/** What the bank credited, against the debits that still wait: who is missing, when only one line explains it. */
import { settle, type Settled } from "../../../bank-list/index.ts";
import type { Row } from "../../../data/rows.ts";
import { cents } from "../../../staff/ports/money.ts";

export const settleBy = (lines: readonly Row[], credited: number): Settled =>
  settle({ id: "", messageId: "", dueOn: "", state: "sent", lines: lines.map((l) => ({ id: String(l["id"]), endToEnd: "", mandateRef: "", iban: "", holder: "", cents: cents(l["amount"]), state: "sent" as const })) }, credited);
