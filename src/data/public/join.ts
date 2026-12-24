/**
 * Joining: what is typed on three steps, what is still wrong with it, and the application it becomes. One payer for all of
 * them. A child joins by a parent's yes; whoever is under age and alone names a parent, and no account is taken from them.
 */
import { addDays } from "../../sepa/days.ts";
import { checkIban, type IbanFault } from "../../sepa/iban.ts";
import { ageOn, isDay } from "../../fees/index.ts";
import { firstOf, lastOf, monthOf } from "../../fees/days.ts";
import type { Row } from "../rows.ts";
import { ADULT, today } from "./people.ts";
import { PHOTO_PURPOSES, type PhotoPurpose } from "./photos.ts";
import type { PublicPort } from "./port.ts";
import { departmentPrice, priceFor, type Prices, type Wanting } from "./prices.ts";

export type WhoJoins = "me" | "child" | "several";
export interface JoiningPerson {
  key: string;
  first: string;
  last: string;
  /** As it was typed: day, month, year. */
  born: string;
  gender: string | null;
  kind: string | null;
  departments: string[];
  /** Nothing is answered beforehand. */
  photos: Record<PhotoPurpose, boolean | null>;
}
export interface Applicant { first: string; last: string; street: string; zip: string; town: string; email: string; phone: string }
export interface Draft {
  who: WhoJoins | null;
  people: JoiningPerson[];
  me: Applicant;
  /** "I join too": whoever fills this in is one of several. */
  meToo: JoiningPerson | null;
  /** For somebody under age who fills this in alone. */
  parent: { name: string; email: string };
  /** When the parent said yes; the tick is theirs alone and never set beforehand. */
  promisedAt: string | null;
  way: "debit" | "transfer" | null;
  iban: string;
  holder: string;
  /** When the club was allowed to debit the account. */
  mandateAt: string | null;
}
export const nobody = (key: string, last = ""): JoiningPerson => ({ key, first: "", last, born: "", gender: null, kind: null, departments: [], photos: { photo_website: null, photo_press: null, photo_social: null } });
export const emptyDraft = (): Draft => ({
  who: null, people: [], me: { first: "", last: "", street: "", zip: "", town: "", email: "", phone: "" }, meToo: null, parent: { name: "", email: "" }, promisedAt: null, way: null, iban: "", holder: "", mandateAt: null,
});

/** "14.5.2016", "14/5/2016", "14 5 2016", "14052016" or the calendar's own "2016-05-14": day, month, year. Null for no day. */
export function birthdayOf(typed: string): string | null {
  const text = typed.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (isDay(text)) return text;
  const found = /^(\d{1,2})[\s./-]+(\d{1,2})[\s./-]+(\d{4})$/.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  if (found === null) return null;
  const day = `${found[3]!}-${found[2]!.padStart(2, "0")}-${found[1]!.padStart(2, "0")}`;
  return isDay(day) ? day : null;
}
export const isMail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Everybody who joins, whoever fills it in first: they are the first member of the family and its payer. */
export const joining = (d: Draft): JoiningPerson[] => {
  if (d.who === "me") return d.people.slice(0, 1).map((p) => ({ ...p, first: d.me.first, last: d.me.last }));
  if (d.who === "child") return d.people.slice(0, 1);
  return [...(d.meToo === null ? [] : [{ ...d.meToo, first: d.me.first, last: d.me.last }]), ...d.people];
};
const applies = (d: Draft): boolean => d.who === "me" || (d.who === "several" && d.meToo !== null);
const under = (p: JoiningPerson, day: string): boolean => {
  const born = birthdayOf(p.born);
  return born !== null && ageOn(born, day) < ADULT;
};
/** Under age and on their own: a parent is asked, and only the parent may allow a debit. */
export const alone = (d: Draft, day: string): boolean => d.who === "me" && d.people[0] !== undefined && under(d.people[0], day);
/** Whom the applicant speaks for: the children, and grown-ups they bring along. */
export function speaksFor(d: Draft, day: string): { children: JoiningPerson[]; others: JoiningPerson[] } {
  const rest = d.who === "me" ? [] : d.who === "child" ? d.people.slice(0, 1) : d.people;
  return { children: rest.filter((p) => birthdayOf(p.born) === null || under(p, day)), others: rest.filter((p) => birthdayOf(p.born) !== null && !under(p, day)) };
}

/** Photos are answered for oneself and for one's children: another grown-up answers on their own page, somebody under age through a parent. */
export const answersFor = (d: Draft, p: JoiningPerson, day: string): boolean => (d.who === "me" ? !under(p, day) : under(p, day) || p.key === d.meToo?.key);

/** What is wrong, by the field it is about: `people.<key>.born`, `me.email`. */
export type Fault = "missing" | "digits" | "born" | "future" | "old" | "mail" | "adult" | "promise" | "way" | "mandate" | `iban.${IbanFault}`;
export type Faults = Record<string, Fault>;
/** Adminium takes no digits in a name, so that nobody mails an advertisement in the club's. */
const named = (v: string): Fault | null => (v.trim() === "" ? "missing" : /\d|https?:|www\./i.test(v) ? "digits" : null);
export function whoFaults(d: Draft, day: string): Faults {
  const out: Faults = {};
  const put = (at: string, fault: Fault | null) => {
    if (fault !== null) out[at] = fault;
  };
  const bornFault = (p: JoiningPerson): Fault | null => {
    if (p.born.trim() === "") return "missing";
    const born = birthdayOf(p.born);
    if (born === null) return "born";
    return born > day ? "future" : ageOn(born, day) > 120 ? "old" : null;
  };
  if (d.who === null) return { who: "missing" };
  for (const p of d.who === "several" ? d.people : d.people.slice(0, 1)) {
    if (d.who !== "me") {
      put(`people.${p.key}.first`, named(p.first));
      put(`people.${p.key}.last`, named(p.last));
    }
    put(`people.${p.key}.born`, bornFault(p));
  }
  if (d.who === "several" && d.meToo !== null) put("meToo.born", bornFault(d.meToo) ?? (under(d.meToo, day) ? "adult" : null));
  put("me.first", named(d.me.first));
  put("me.last", named(d.me.last));
  for (const field of ["street", "zip", "town"] as const) put(`me.${field}`, d.me[field].trim() === "" ? "missing" : null);
  put("me.email", d.me.email.trim() === "" ? "missing" : isMail(d.me.email) ? null : "mail");
  if (alone(d, day)) {
    put("parent.name", named(d.parent.name));
    put("parent.email", d.parent.email.trim() === "" ? "missing" : isMail(d.parent.email) ? null : "mail");
  } else if (d.who !== "me" && d.promisedAt === null) put("promise", "promise");
  return out;
}
export function payFaults(d: Draft, day: string): Faults {
  if (alone(d, day)) return {};
  if (d.way === null) return { way: "way" };
  if (d.way === "transfer") return {};
  const out: Faults = {};
  const iban = checkIban(d.iban);
  if (!iban.ok) out["iban"] = `iban.${iban.fault}`;
  if (d.holder.trim() === "") out["holder"] = "missing";
  if (d.mandateAt === null) out["mandate"] = "mandate";
  return out;
}

/** The first of the next month, or today when that is one. */
export function startOf(day: string): string {
  return day.endsWith("-01") ? day : firstOf(monthOf(day) + 1);
}
/** Two weeks from today, and never before the membership begins. */
export const firstDebit = (day: string): string => [addDays(day, 14), startOf(day)].sort().at(-1)!;
export const wanting = (p: JoiningPerson): Wanting => ({ bornOn: birthdayOf(p.born) ?? "1990-01-01", kind: p.kind, departments: p.departments });
export const draftPrice = (p: Prices, d: Draft, day: string) => priceFor(p, joining(d).map(wanting), startOf(day));
export const priceIn = (p: Prices, one: JoiningPerson, department: string, day: string) => departmentPrice(p, wanting(one), department, startOf(day));
/** A year with whoever fills this in as one more member, where that makes a family's price of it. */
export function withMe(p: Prices, d: Draft, day: string): { all: number; now: number; people: number } | null {
  if (d.who === "me" || d.meToo !== null) return null;
  const people = joining(d).map(wanting);
  const next = firstOf(monthOf(lastOf(monthOf(startOf(day)))) + 1);
  const [without, more] = [priceFor(p, people, next), priceFor(p, [...people, { bornOn: "1980-01-01", kind: null, departments: [] }], next)];
  const taken = more?.households.find((h) => h.options.some((o) => o.taken));
  if (without === null || more === null || taken === undefined || without.households.some((h) => h.options.some((o) => o.taken))) return null;
  return { all: more.year, now: without.year, people: people.length + 1 };
}

/** The application as Adminium takes it. */
export function applicationOf(d: Draft, { day, now, language, statutes }: { day: string; now: string; language: string; statutes?: string | null }): { values: Row; people: Row[] } {
  const self = applies(d);
  const young = alone(d, day);
  const full = `${d.me.first.trim()} ${d.me.last.trim()}`.trim();
  const iban = checkIban(d.iban);
  const debit = !young && d.way === "debit" && iban.ok && d.mandateAt !== null;
  const text = (v: string) => (v.trim() === "" ? {} : v.trim());
  const maybe = (column: string, v: string): Row => (typeof text(v) === "string" ? { [column]: v.trim() } : {});
  return {
    values: {
      first_name: d.me.first.trim(), last_name: d.me.last.trim(), email: d.me.email.trim(), ...maybe("phone", d.me.phone), ...maybe("street", d.me.street), ...maybe("zip", d.me.zip), ...maybe("town", d.me.town),
      language, wanted_from: startOf(day), payer_is: young || !self ? "other" : "applicant",
      ...(young ? { payer_name: d.parent.name.trim(), payer_email: d.parent.email.trim() } : self ? {} : { payer_name: full, payer_email: d.me.email.trim() }),
      ...(d.promisedAt === null || young ? {} : { payer_promise_at: d.promisedAt }),
      ...(debit ? { mandate_wanted: true, iban: iban.iban, last4: iban.last4, holder: d.holder.trim(), typed_at: now } : {}),
      ...(statutes == null ? {} : { statutes_version: statutes }),
    },
    people: joining(d).map((p) => ({
      first_name: p.first.trim(), last_name: p.last.trim(), born_on: birthdayOf(p.born), ...(p.gender === null ? {} : { gender: p.gender }), ...(p.kind === null ? {} : { kind_id: p.kind }),
      departments_wanted: p.departments, consents: answersFor(d, p, day) ? PHOTO_PURPOSES.filter((x) => p.photos[x] === true) : [],
    })),
  };
}
/** `key` belongs to this press: sent again after an answer that got lost, it is the same application. */
export async function apply(port: PublicPort, d: Draft, language: string, key: string): Promise<Row> {
  const { values, people } = applicationOf(d, { day: today(port), now: new Date(port.now()).toISOString(), language });
  return port.make("join", values, { children: { application_people: people }, clientKey: key });
}
