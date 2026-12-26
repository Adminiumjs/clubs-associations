/**
 * How a bill is paid by its payer: online on the club's own account, or written down by hand as a transfer or the cash box's
 * receipt. Debits are not here: the bank collects them from the file, and their lines tell the bill.
 */
export const PAYMENTS = {
  handWays: ["bank-transfer", "till-receipt"],
  payables: [
    {
      table: "bills",
      label: "number_seq",
      amount: { column: "total" },
      currency: { setting: { table: "settings", column: "currency" } },
      due: { column: "balance" },
      payments: {
        kind: "table",
        table: "payments",
        link: "bill_id",
        amount: "amount",
        date: "paid_on",
        paidAt: "paid_at",
        method: { column: "method", values: { "*": "online", "bank-transfer": "bank", "till-receipt": "till" } },
        receipt: "till_receipt",
        reference: "payment_ref",
        refunded: "refunded",
        provider: "provider",
        currency: "currency",
        voided: "voided",
        fee: "fee",
        events: { table: "money_events", payment: "payment_id", ref: "ref", kind: "kind", amount: "amount", at: "at", currency: "currency", source: "source" },
      },
      customerEmail: "payer_email",
      // Closed while a debit of it is under way, so nobody pays twice.
      payableWhen: [{ column: "can_pay", eq: 1 }],
      returnTo: "/bill",
      receipt: "engine",
    },
  ],
};
