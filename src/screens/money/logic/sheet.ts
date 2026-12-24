/** The fee sheet as a page shows it: which rows hold on a day, their lines, and what a change to one of them looks like. */
import { addDays, joinPrice, spanOf, termAt, type FeeBand, type FeeInput, type FeeRule } from "../../../fees/index.ts";

/** A row of a sheet that may not be saved yet. */
export type Fee = Omit<FeeRule, "id"> & { id?: string };
export const withId = (rows: readonly Fee[]): FeeRule[] => rows.map((r) => ({ ...r, id: r.id ?? r.code }));

/** The rows in force on a day, each fee once. A fee that starts later in the same year is shown from its first day on. */
export function sheetOn(sheet: readonly FeeRule[], day: string): FeeRule[] {
  const found = new Map<string, FeeRule>();
  for (const r of [...sheet].sort((a, b) => (a.from < b.from ? -1 : 1))) if (r.from <= day && (r.to === null || r.to === undefined || r.to >= day)) found.set(r.code, r);
  return [...found.values()].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}
/** The years there is a sheet for: this one, and every later one that has rows of its own. */
export function yearsOf(sheet: readonly FeeRule[], today: string, startMonth: number): { term: string; from: string }[] {
  const from = (term: string) => spanOf(term, startMonth)!.from;
  const now = termAt("year", today, startMonth);
  const later = [...new Set(sheet.filter((r) => r.from > spanOf(now, startMonth)!.to).map((r) => termAt("year", r.from, startMonth)))].sort();
  return [now, ...later].map((term) => ({ term, from: from(term) }));
}
export const nextYear = (after: string, startMonth: number): { term: string; from: string } => {
  const day = addDays(spanOf(after, startMonth)!.to, 1);
  return { term: termAt("year", day, startMonth), from: day };
};
export type Group = "club" | "departments" | "once";
export const groupOf = (r: Pick<FeeRule, "for" | "every">): Group => (r.for === "department" ? "departments" : r.for === "joining" || r.for === "hours" || r.every === "once" ? "once" : "club");

/** One price of a fee: its own, or that of one of its steps. A household price with one step is one price. */
export interface Price { band: number | null; amount: number; of: FeeBand | null }
export function pricesOf(r: Fee): Price[] {
  const bands = r.bands ?? [];
  if (r.for === "household") return bands.length === 0 ? [{ band: null, amount: r.amount, of: null }] : bands.map((of, band) => ({ band, amount: of.amount, of }));
  return [{ band: null, amount: r.amount, of: null }, ...bands.map((of, band) => ({ band, amount: of.amount, of }))];
}
export function setPriceOf(r: Fee, band: number | null, amount: number): Fee {
  if (band === null) return { ...r, amount };
  const bands = (r.bands ?? []).map((b, i) => (i === band ? { ...b, amount } : b));
  return { ...r, bands, ...(r.for === "household" && band === 0 ? { amount } : {}) };
}
/** A gap between two ages is closed by the step below it. */
export function closeGap(r: Fee, age: number): Fee {
  const below = (r.bands ?? []).findIndex((b) => !b.withProof && b.ageTo === age - 1);
  const above = (r.bands ?? []).findIndex((b) => !b.withProof && b.ageFrom === age + 1);
  const at = below >= 0 ? below : above;
  return { ...r, bands: (r.bands ?? []).map((b, i) => (i !== at ? b : below >= 0 ? { ...b, ageTo: age } : { ...b, ageFrom: age })) };
}
/** Small letters, digits and hyphens, and no code that is there. */
export function codeFor(name: string, taken: readonly string[]): string {
  const plain = name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 16).replace(/-+$/, "") || "fee";
  for (let n = 1; ; n += 1) {
    const code = n === 1 ? plain : `${plain}-${String(n)}`;
    if (!taken.includes(code)) return code;
  }
}
/** What somebody who joins in the fourth month pays for this fee in the year, so that "by months" is a sum and not a word. */
export function fromApril(r: Fee, startMonth: number, kinds: FeeInput["kinds"]): { day: string; cents: number } {
  const span = spanOf(termAt("year", r.from, startMonth), startMonth)!;
  const day = `${addDays(span.from, 95).slice(0, 7)}-01`;
  const one: FeeRule = { ...r, id: "one", bands: [], replaces: null, kindId: null, from: span.from, to: null };
  const kind = kinds.find((k) => k.pays)?.id ?? "kind";
  const price = joinPrice({ yearStartsMonth: startMonth }, [one], [{ id: kind, pays: true }], day, [{ as: "adult", bornOn: "1980-01-01", kindId: kind, departmentIds: r.departmentId ? [r.departmentId] : [] }]);
  return { day, cents: price.now };
}
