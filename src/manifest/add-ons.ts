/**
 * The add-ons the app works with. None is required: a club collects by debit and by transfer with the app alone.
 *
 *   Stripe, PayPal   a bill paid online, on the club's own account.
 *   Public holidays  days without training.
 */
import { l } from "./labels.ts";

export const RANGE = "^1.0.58";
export const HOLIDAYS = "holiday-calendars";

export const ADD_ONS = {
  suggests: [
    { key: "payments-stripe", range: RANGE, checked: false, reason: l("Bills paid online by card") },
    { key: "payments-paypal", range: RANGE, checked: false, reason: l("Bills paid online through PayPal") },
    { key: HOLIDAYS, range: RANGE, checked: false, reason: l("Public holidays without training") },
  ],
};
