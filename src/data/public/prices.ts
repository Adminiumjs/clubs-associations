/** The club's fee sheet as a stranger may read it, and what it says about somebody who joins. The sums are `src/fees`. */
import { ageOn, joinPrice, spanOf, termAt, toCents, type Club, type FeeRule, type Joiner, type JoinPrice, type Kind } from "../../fees/index.ts";
import { groupBy, idOf, num, str, yes, type Row } from "../rows.ts";
import { ADULT, dayOf } from "./people.ts";
import type { Door, PublicPort } from "./port.ts";

export interface Group { id: string; name: string; from: number | null; to: number | null; weekday: string | null; starts: string | null; place: string | null }
export interface Department { id: string; row: Row; groups: Group[] }
export interface Prices {
  club: Club;
  sheet: FeeRule[];
  kinds: (Kind & { name: string })[];
  departments: Department[];
  /** What a missing hour of helping costs, in cents, where the club counts hours. */
  hour: number | null;
}
const cents = (v: unknown): number => toCents((num(v) ?? 0).toFixed(2));

export async function readPrices(port: PublicPort): Promise<Prices> {
  const sport = port.has("sport");
  // The doors take no order from a page: the club's own is worked out here.
  const inOrder = async (door: Door) => (await port.rows(door)).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));
  const [rules, steps, kinds, departments, groups, slots] = await Promise.all([
    inOrder("fees"), port.rows("steps"), inOrder("kinds"), inOrder("departments"), sport ? inOrder("groups") : [], sport ? port.rows("slots") : [],
  ]);
  const bands = groupBy(steps, "rule_id");
  const [groupsOf, slotsOf] = [groupBy(groups, "department_id"), groupBy(slots, "group_id")];
  const hours = rules.find((r) => r["for_what"] === "hours");
  const club = port.company();
  return {
    club: { yearStartsMonth: num(club["year_starts_month"]) ?? 1, joiningFrom: dayOf(club["joining_from"]) },
    // Hours are owed later, by whoever did not help: no part of the price of joining.
    sheet: rules.filter((r) => r["for_what"] !== "hours").map((r): FeeRule => ({
      id: String(r["id"]), code: String(r["code"]), name: str(r["name"]) ?? "", for: r["for_what"] as FeeRule["for"], replaces: str(r["replaces_code"]), departmentId: idOf(r["department_id"]), kindId: idOf(r["kind_id"]), every: r["every"] as FeeRule["every"],
      amount: cents(r["amount"]), partYear: r["part_year"] as FeeRule["partYear"], ageOn: r["age_on"] as FeeRule["ageOn"], from: dayOf(r["from_on"])!, to: dayOf(r["to_on"]), position: num(r["position"]),
      bands: (bands.get(String(r["id"])) ?? []).map((b) => ({
        ageFrom: num(b["age_from"]), ageTo: num(b["age_to"]), withProof: str(b["with_proof"]) as "student" | null, peopleFrom: num(b["people_from"]), peopleTo: num(b["people_to"]), adultsFrom: num(b["adults_from"]), adultsTo: num(b["adults_to"]),
        childrenFrom: num(b["children_from"]), childrenTo: num(b["children_to"]), amount: cents(b["amount"]),
      })),
    })),
    kinds: kinds.map((k) => ({ id: String(k["id"]), pays: yes(k["pays"]), name: str(k["name"]) ?? "" })),
    departments: departments.map((row) => ({
      id: String(row["id"]), row,
      groups: (groupsOf.get(String(row["id"])) ?? []).map((g) => {
        const [slot] = slotsOf.get(String(g["id"])) ?? [];
        return { id: String(g["id"]), name: str(g["name"]) ?? "", from: num(g["born_from"]), to: num(g["born_to"]), weekday: str(slot?.["weekday"]), starts: str(slot?.["starts"])?.slice(0, 5) ?? null, place: str(slot?.["place"]) ?? str(g["place_text"]) };
      }),
    })),
    hour: hours === undefined ? null : cents(hours["amount"]),
  };
}

/** The group a department has for somebody of this year; `young`: every group is for older ones, and the first year that may. */
export type Place = { group: Group | null; young: null } | { group: null; young: number };
export function placeIn(department: Department, born: number): Place {
  const group = department.groups.find((g) => (g.from === null || born >= g.from) && (g.to === null || born <= g.to));
  if (group !== undefined) return { group, young: null };
  const youngest = department.groups.reduce((y, g) => Math.max(y, g.to ?? 9_999), 0);
  return department.groups.length > 0 && born > youngest ? { group: null, young: youngest } : { group: null, young: null };
}

export interface Wanting { bornOn: string; kind: string | null; departments: readonly string[] }
const joiner = (p: Prices, one: Wanting, on: string): Joiner => ({ as: ageOn(one.bornOn, on) < ADULT ? "child" : "adult", bornOn: one.bornOn, kindId: one.kind ?? p.kinds[0]?.id ?? "", departmentIds: one.departments });
/** What so many people cost who join on a day under one payer; null while the club has no sheet that holds. */
export function priceFor(p: Prices, people: readonly Wanting[], from: string): JoinPrice | null {
  if (p.sheet.length === 0 || p.kinds.length === 0) return null;
  try {
    const price = joinPrice(p.club, p.sheet, p.kinds, from, people.map((one) => joiner(p, one, from)));
    return price.problems.some((x) => x.level === "error") ? null : price;
  } catch {
    // A sheet nobody can add up is the treasurer's to mend; whoever joins is told the price by the club.
    return null;
  }
}
const yearOf = (p: Prices, day: string) => spanOf(termAt("year", day, p.club.yearStartsMonth), p.club.yearStartsMonth)!;
/** What one department costs somebody for a whole year, on its own; null where it cannot be said. */
export function departmentPrice(p: Prices, one: Wanting, department: string, from: string): number | null {
  const start = yearOf(p, from).from;
  const [without, withIt] = [priceFor(p, [{ ...one, departments: [] }], start), priceFor(p, [{ ...one, departments: [department] }], start)];
  return without === null || withIt === null ? null : withIt.fees - without.fees;
}
/** "2027", or "2027/28" where the club's year does not begin in January. */
export function yearName(p: Pick<Prices, "club">, day: string): string {
  const span = spanOf(termAt("year", day, p.club.yearStartsMonth), p.club.yearStartsMonth)!;
  return span.from.slice(0, 4) === span.to.slice(0, 4) ? span.from.slice(0, 4) : `${span.from.slice(0, 4)}/${span.to.slice(2, 4)}`;
}
export const nextYearStart = (p: Pick<Prices, "club">, day: string): string => new Date(Date.parse(`${spanOf(termAt("year", day, p.club.yearStartsMonth), p.club.yearStartsMonth)!.to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The price put into the lines a person reads: one for a family, one for each fee of each person, and joining. */
export interface Told {
  family: { code: string; pays: number; singles: number; all: boolean } | null;
  lines: { who: number; code: string; name: string; department: string | null; amount: number }[];
  joining: { count: number; each: number | null; sum: number };
  /** "9 of 12 months": the part of the year that is billed. */
  part: { parts: number; of: number; what: "months" | "quarters" } | null;
}
export function tell(p: Prices, price: JoinPrice, people: number): Told {
  const ruleOf = (id: string) => p.sheet.find((r) => r.id === id);
  // A club that bills by the half year or the month has a price for each: a person reads the sum of the year.
  const taken = price.households.flatMap((h) => h.options.filter((o) => o.taken).map((o) => ({ ...h, members: o.members })));
  const inFamily = (l: { code: string; memberId: string; term: string }): boolean => taken.some((h) => h.code === l.code && h.term === l.term && h.members.includes(l.memberId));
  const of = taken.filter((h) => h.code === taken[0]!.code);
  const fees = price.lines.filter((l) => l.kind === "fee");
  const joining = price.lines.filter((l) => l.kind === "joining" && l.amount > 0);
  const part = fees.flatMap((l) => l.why).find((w) => w.step === "part" && ((w.how === "months" && w.of === 12) || (w.how === "quarters" && w.of === 4)) && w.parts < w.of);
  const lines = new Map<string, Told["lines"][number]>();
  for (const l of fees.filter((x) => !inFamily(x))) {
    const key = `${l.memberId} ${l.code}`;
    lines.set(key, { who: Number(l.memberId), code: l.code, name: ruleOf(l.ruleId)?.name ?? "", department: ruleOf(l.ruleId)?.departmentId ?? null, amount: (lines.get(key)?.amount ?? 0) + l.amount });
  }
  return {
    family: of.length === 0 ? null : { code: of[0]!.code, pays: of.reduce((n, h) => n + h.pays, 0), singles: of.reduce((n, h) => n + h.singles, 0), all: of[0]!.members.length === people },
    lines: [...lines.values()],
    joining: { count: joining.length, each: joining.every((l) => l.amount === joining[0]!.amount) ? (joining[0]?.amount ?? null) : null, sum: joining.reduce((n, l) => n + l.amount, 0) },
    part: part?.step === "part" ? { parts: part.parts, of: part.of, what: part.how as "months" | "quarters" } : null,
  };
}
/** What a student's proof would make of somebody's fee for a year; null where it changes nothing. */
export function withProof(p: Prices, one: Wanting, from: string): { pays: number; instead: number } | null {
  const start = yearOf(p, from).from;
  const plain = priceFor(p, [{ ...one, departments: [] }], start);
  if (plain === null) return null;
  const proved = joinPrice(p.club, p.sheet, p.kinds, start, [{ ...joiner(p, { ...one, departments: [] }, start), proofs: ["student"] }]);
  return proved.fees < plain.fees ? { pays: proved.fees, instead: plain.fees } : null;
}
