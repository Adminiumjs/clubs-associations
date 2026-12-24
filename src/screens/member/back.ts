/** What the bank gave as its reason for a debit that came back, where it says something a payer can act on. */
import { reasonOf, type Reason } from "../../bank-list/reasons.ts";
import { str, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";

const SAID: Partial<Record<Reason["meaning"], MessageKey>> = {
  "no-money": "mb.back.money",
  "account-wrong": "mb.back.account",
  "account-closed": "mb.back.account",
  "account-blocked": "mb.back.account",
  "no-mandate": "mb.back.mandate",
  objected: "mb.back.objected",
  "refused-by-payer": "mb.back.objected",
};
export const whyBack = (line: Row | null): MessageKey | null => (line === null ? null : (SAID[reasonOf(str(line["reason"])).meaning] ?? null));
