import { str, type Row } from "../data/rows.ts";

/** A bill as everybody writes it who pays it: the same on the page, in the mail, on the letter, and what the bank's list is read for. */
export const referenceOf = (bill: Row): string => `B-${str(bill["number_seq"]) ?? ""}`;
