/**
 * The lines of the cash book Adminium writes by itself, each from one row and only once: money noted twice cannot stand in the
 * book twice. They come a few seconds after the row; `book_years` counts what is still to be sorted. Into a month that is closed
 * none comes: the book names the money as missing, and the treasurer writes its line on the first open day. What was taken out
 * again within those seconds still came first: it gets both its lines, so money in is heard in either state.
 */

type Where = Record<string, unknown>[];
const entry = (key: string, table: string, column: string, to: (string | boolean)[], link: string, from: Record<string, string>, where?: Where) => ({
  key,
  when: { table, column, to },
  ...(where === undefined ? {} : { where }),
  make: "entries",
  link,
  values: Object.fromEntries(Object.entries(from).map(([target, source]) => [target, { from: source }])),
});
/** Money that moved, and that the bank's list has not brought already: an expense not claimed is a gift, and no money came in. */
const moneyBy = (listed: string): Where => [{ column: "way", in: ["bank", "online", "cash_counted"] }, { column: listed, in: [0] }];

export const ISSUES = [
  entry("entry-of-payment", "payments", "voided", [false, true], "payment_id", { day: "paid_on", amount: "amount", text: "till_receipt", account_id: "account_id" }),
  entry("entry-of-voided-payment", "payments", "voided", [true], "voided_id", { day: "paid_on", amount: "back", text: "till_receipt", account_id: "account_id" }),
  entry("entry-of-file", "debit_files", "state", ["booked"], "file_id", { day: "due_on", amount: "booked_total", text: "bank_ref" }),
  entry("entry-of-returned-debit", "debit_lines", "state", ["returned"], "line_id", { day: "returned_on", amount: "back", text: "end_to_end" }),
  entry("entry-of-refund", "refunds", "state", ["paid"], "refund_id", { day: "paid_on", amount: "back", text: "reason", account_id: "account_id" }),
  entry("entry-of-online-refund", "money_events", "kind", ["refund", "refund_undone", "dispute_lost"], "event_id", { day: "day", amount: "into_book", text: "ref", account_id: "online_account_id" }),
  entry("entry-of-gift", "donations", "state", ["received", "returned"], "donation_id", { day: "day", amount: "amount", text: "purpose", account_id: "account_id" }, moneyBy("listed")),
  entry("entry-of-returned-gift", "donations", "state", ["returned"], "donation_back_id", { day: "returned_on", amount: "back", text: "purpose", account_id: "back_account_id" }, moneyBy("back_listed")),
];
