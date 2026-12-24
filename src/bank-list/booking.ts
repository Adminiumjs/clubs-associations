import { sha256 } from "../sepa/sha256.ts";

/** What a booking is, as far as the bank says. */
export type BookingKind =
  /** money from somebody: a transfer, a deposit */
  | "in"
  /** the bank credits debits the club handed in, one by one or a whole file */
  | "debits-in"
  /** a debit came back: the bank takes money away again */
  | "back"
  /** the bank's own charges */
  | "charge"
  /** money the club paid */
  | "out";

/** What the bank says about a debit that came back. */
export interface CameBack {
  /** the bank's reason, "AM04" for example; `reasonOf()` explains it */
  reason: string | null;
  /** what was debited at first */
  originalCents: number | null;
  /** what the banks charge for it, when it is inside this booking's amount */
  chargeCents: number | null;
}

/** One line of the bank's list. All texts are cleaned (`plain()`); whoever shows them needs no further care. */
export interface Booking {
  /** the day it was booked */
  day: string;
  /** above zero: money came in; below: it went out */
  cents: number;
  kind: BookingKind;
  /** the other side */
  name: string;
  /** the other side's account; only when it is a real account number */
  iban: string | null;
  text: string;
  endToEnd: string | null;
  mandateRef: string | null;
  /** the club's own number of a file (message or block), or the bank's of a collected booking */
  batchRef: string | null;
  back: CameBack | null;
  /** how many payments the bank booked as one without listing them; null when it is a single one or unknown */
  payments: number | null;
  /** fingerprint for "read already"; the same booking has the same one in every list of this kind that holds its whole day */
  mark: string;
}

export interface Unread {
  /** the row in the file, or the number of the booking */
  place: number;
  why: "day" | "amount";
}

/** The bookings of one account. */
export interface AccountList {
  /** the club's account, when the file names it: compare it with the one the club chose */
  iban: string | null;
  /** first and last day the list speaks for */
  from: string | null;
  to: string | null;
  openingCents: number | null;
  closingCents: number | null;
  /** opening + bookings = closing; null when the file doesn't say enough to tell */
  adds: boolean | null;
  bookings: Booking[];
  /** rows that hold a booking the reader could not understand: show them, they are missing above */
  unread: Unread[];
  /** left out because the bank has only noted, not booked them */
  pending: number;
  /** left out because they are not in euro */
  foreign: number;
}

export type RawBooking = Omit<Booking, "mark">;

/** Gives every booking its mark. Two equal bookings on one day differ by their place among each other. */
export function marked(account: string | null, bookings: readonly RawBooking[]): Booking[] {
  const seen = new Map<string, number>();
  return bookings.map((one) => {
    const facts = JSON.stringify([account, one.day, one.cents, one.iban, one.name, one.text, one.endToEnd]);
    const nth = (seen.get(facts) ?? 0) + 1;
    seen.set(facts, nth);
    return { ...one, mark: sha256(`${facts}#${nth}`) };
  });
}

export interface KnownBooking {
  mark: string;
  day: string;
  cents: number;
  iban?: string | null;
}

/**
 * Which bookings the club has already. "maybe": another mark, but a booking of the same day and amount is there that no
 * line of this list accounts for: the same time was read before from another kind of file. Ask before adding those.
 */
export function compare(bookings: readonly Booking[], known: readonly KnownBooking[]): ("new" | "known" | "maybe")[] {
  const marks = new Set(known.map((one) => one.mark));
  const here = new Set(bookings.map((one) => one.mark));
  const spare = new Map<string, KnownBooking[]>();
  for (const one of known) {
    if (here.has(one.mark)) continue;
    const key = `${one.day}/${one.cents}`;
    spare.set(key, [...(spare.get(key) ?? []), one]);
  }
  return bookings.map((one) => {
    if (marks.has(one.mark)) return "known";
    const like = spare.get(`${one.day}/${one.cents}`);
    const at = like?.findIndex((other) => !other.iban || !one.iban || other.iban === one.iban) ?? -1;
    if (at < 0) return "new";
    like!.splice(at, 1);
    return "maybe";
  });
}
