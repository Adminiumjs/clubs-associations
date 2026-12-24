/** Account and creditor numbers for tests: the check digits fit, but bank code 99999999 belongs to nobody. For tests and the made-up club. */
import { rest97 } from "./iban.ts";
import type { DebitFile, DebitLine } from "./file.ts";

const withDigits = (country: string, rest: string, counted = rest): string =>
  `${country}${String(98 - rest97(`${counted}${country}00`)).padStart(2, "0")}${rest}`;

export const madeUpIban = (number: number): string => withDigits("DE", `99999999${String(number).padStart(10, "0")}`);
export const madeUpAccount = (country: string, rest: string): string => withDigits(country, rest);
/** The number the Bundesbank publishes for tests. */
export const TEST_CREDITOR = "DE98ZZZ09999999999";

export const madeUpLine = (n: number, more: Partial<DebitLine> = {}): DebitLine => ({
  endToEnd: `B${1000 + n}-1`,
  cents: 12_000,
  mandateRef: `M-${1000 + n}`,
  signedOn: "2024-05-17",
  holder: `Test Person ${n}`,
  iban: madeUpIban(n),
  text: `Beitrag 2027-H1, Mitglied ${1000 + n}`,
  ...more,
});

export const madeUpFile = (lines: readonly DebitLine[], more: Partial<DebitFile> = {}): DebitFile => ({
  messageId: "C7f3a-12",
  madeAt: "2027-02-22T18:30:00.000Z",
  dueOn: "2027-03-01",
  creditorName: "Beispiel-Turnverein 1901 e.V.",
  creditorIban: madeUpIban(9_000_001),
  creditorId: TEST_CREDITOR,
  lines,
  ...more,
});
