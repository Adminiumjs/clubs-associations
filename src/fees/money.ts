/** Money is a whole number of cents, everywhere. */
export type Cents = number;

/** The largest amount one line may have: ten million euros. */
export const MOST: Cents = 1_000_000_000;

export function isCents(value: unknown): value is Cents {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export const sum = (values: Iterable<Cents>): Cents => {
  let all = 0;
  for (const value of values) all += value;
  return all;
};

/** `amount × parts ÷ of`, to the nearest cent; half a cent goes up. Not for sums below zero. */
export function portion(amount: Cents, parts: number, of: number): Cents {
  if (!isCents(amount) || amount < 0 || !Number.isSafeInteger(parts) || parts < 0 || !Number.isSafeInteger(of) || of <= 0) {
    throw new RangeError(`no portion of ${amount}: ${parts} of ${of}`);
  }
  if (parts === of) return amount;
  return Number((BigInt(amount) * BigInt(parts) * 2n + BigInt(of)) / (2n * BigInt(of)));
}

/**
 * Shares a sum in proportion to the weights. Every share is rounded down to the cent and the cents left over go to the
 * first that has a weight, so the shares always add up to the sum. When all weights are 0 the shares are equal.
 */
export function share(total: Cents, weights: readonly number[]): Cents[] {
  if (!isCents(total) || total < 0) throw new RangeError(`cannot share ${total}`);
  if (weights.length === 0) {
    if (total === 0) return [];
    throw new RangeError("nobody to share with");
  }
  if (weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)) throw new RangeError("a weight is no whole number");
  const all = weights.reduce((a, b) => a + BigInt(b), 0n);
  const use = all === 0n ? weights.map(() => 1n) : weights.map((weight) => BigInt(weight));
  const by = all === 0n ? BigInt(weights.length) : all;
  const shares = use.map((weight) => Number((BigInt(total) * weight) / by));
  shares[Math.max(0, weights.findIndex((weight) => weight > 0))]! += total - sum(shares);
  return shares;
}

/** Reads a stored amount ("120.00", "-3.5", "120.0000"). Anything else, or a part of a cent, is refused. */
export function toCents(text: string): Cents {
  const found = /^(-?)(\d{1,9})(?:\.(\d{1,2})0*)?$/.exec(text.trim());
  if (!found) throw new RangeError(`not an amount: ${text}`);
  const cents = Number(found[2]) * 100 + Number((found[3] ?? "").padEnd(2, "0"));
  return found[1] && cents !== 0 ? -cents : cents;
}

/** Writes an amount the way it is stored: "120.00". */
export function fromCents(cents: Cents): string {
  if (!isCents(cents)) throw new RangeError(`not cents: ${cents}`);
  const plain = Math.abs(cents);
  return `${cents < 0 ? "-" : ""}${Math.floor(plain / 100)}.${String(plain % 100).padStart(2, "0")}`;
}
