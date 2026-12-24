/** Money is counted in whole cents. A sum of cents never rounds; a sum of euros does. */

/** The most one debit may ask for: 999,999,999.99. */
export const MOST_CENTS = 99_999_999_999;

/** "120", "120.5", "120.00" and "120.0000" (as some databases write it) in cents; null for anything else. */
export function centsOf(value: string | number): number | null {
  const found = /^(-?)(\d{1,12})(?:\.(\d{1,2})0*)?$/.exec(String(value).trim());
  if (!found) return null;
  const cents = Number(found[2]) * 100 + Number((found[3] ?? "").padEnd(2, "0"));
  return found[1] && cents !== 0 ? -cents : cents;
}

/** 12050 as "120.50", with a point and always two places, as the bank file wants it. */
export function euros(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError("not a whole number of cents");
  const plain = String(Math.abs(cents)).padStart(3, "0");
  return `${cents < 0 ? "-" : ""}${plain.slice(0, -2)}.${plain.slice(-2)}`;
}

export function sumOf(cents: Iterable<number>): number {
  let sum = 0;
  for (const one of cents) sum += one;
  if (!Number.isSafeInteger(sum)) throw new RangeError("the sum is too large to count exactly");
  return sum;
}
