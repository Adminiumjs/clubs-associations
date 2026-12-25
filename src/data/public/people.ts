/** Whoever is signed in and the children they act for: who they are, what they belong to, and what still waits for a yes. */
import { byId, idOf, num, str, type Row } from "../rows.ts";
import { ageOn, birthday } from "../../fees/days.ts";
import { dayIn } from "../../i18n/format.ts";
import { familyFirst } from "../../lib/names.ts";
import type { FamilyLink, PublicPort } from "./port.ts";

export const today = (port: Pick<PublicPort, "now" | "zone">): string => dayIn(new Date(port.now()).toISOString(), port.zone());
export const dayOf = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;

export interface Someone {
  /** How a call names them: null for whoever is signed in. */
  child: string | null;
  first: string;
  name: string;
  /** Only of whoever is signed in: no page tells a parent's phone the birthday of a child. */
  year: string | null;
  member: Row;
  departments: Row[];
}
export interface Family {
  me: Row;
  /** Members this page shows: oneself first, then the children on a checked link. */
  people: Someone[];
  /** Somebody who only pays, or whose membership is over. */
  self: Someone | null;
  /** Links to a child that do not reach yet. */
  waiting: FamilyLink[];
  /** The parents who act for whoever is signed in. */
  parents: FamilyLink[];
}
const BELONGS = ["active", "leaving"];
export const belongs = (member: Row): boolean => BELONGS.includes(String(member["state"]));
/** The membership that counts: the one that goes on, else the last one there was. */
export function current(members: readonly Row[]): Row | null {
  const newest = [...members].sort((a, b) => String(b["joined_on"]).localeCompare(String(a["joined_on"])));
  return newest.find(belongs) ?? newest[0] ?? null;
}
/** "Mila" of "Mila Brandt": what stands before the family's own name, or before the last word. */
export function firstOf(name: string, last: string): string {
  const whole = name.trim();
  if (last !== "" && whole.toLowerCase().endsWith(` ${last.toLowerCase()}`)) return whole.slice(0, whole.length - last.length).trim();
  if (last !== "" && whole !== last && familyFirst("", whole) && whole.startsWith(last)) return whole.slice(last.length);
  return whole.includes(" ") ? whole.slice(0, whole.lastIndexOf(" ")) : whole;
}

async function someone(port: PublicPort, child: string | null, called: { first: string; name: string; year: string | null }, departments: ReadonlyMap<string, Row>): Promise<Someone | null> {
  const [members, mine] = await Promise.all([port.rows("members", { child }), port.rows("my_departments", { child })]);
  const member = current(members);
  if (member === null) return null;
  const day = today(port);
  const there = mine.filter((d) => idOf(d["member_id"]) === idOf(member["id"]) && (dayOf(d["to_on"]) === null || dayOf(d["to_on"])! >= day));
  return { child, ...called, member, departments: there.map((d) => departments.get(String(d["department_id"]))).filter((d) => d !== undefined) };
}
export async function readFamily(port: PublicPort): Promise<Family | null> {
  const [me] = await port.rows("me", { limit: 1 });
  if (me === undefined) return null;
  const [links, departments] = await Promise.all([port.family(), port.rows("departments").then(byId)]);
  const last = str(me["last_name"]) ?? "";
  const [self, ...children] = await Promise.all([
    someone(port, null, { first: str(me["first_name"]) ?? last, name: str(me["name"]) ?? last, year: str(me["birth_year"]) }, departments),
    ...links.children.filter((l) => l.reaches && !l.ended).map((l) => someone(port, l.person, { first: firstOf(l.name, last), name: l.name, year: null }, departments)),
  ]);
  return {
    me,
    self: self ?? null,
    people: [self, ...children].filter((p): p is Someone => p != null),
    waiting: links.children.filter((l) => !l.reaches && !l.ended),
    parents: [...links.parents],
  };
}
export const keyOf = (one: Someone): string => String(one.member["id"]);
export const numberOf = (one: Someone): string => str(one.member["number_seq"]) ?? "";

// ── of age ──
export const ADULT = 18;
export const isMinor = (bornOn: string | null, day: string): boolean => bornOn !== null && ageOn(bornOn, day) < ADULT;
/** The day somebody came of age, for the first three months after it; null before, later, and when nobody knows. */
export function cameOfAge(me: Row, day: string): string | null {
  const born = dayOf(me["born_on"]);
  if (born === null) return null;
  const on = birthday(born, ADULT);
  const months = (Number(day.slice(0, 4)) - Number(on.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(on.slice(5, 7));
  return on <= day && months <= 3 ? on : null;
}
/** Days in which the office mostly looks at a parent. */
export const checkDays = (port: PublicPort): number => num(port.company()["parent_check_days"]) ?? 3;
export const clubName = (port: PublicPort): string => str(port.company()["short_name"]) ?? str(port.company()["club_name"]) ?? "";
export const clubMail = (port: PublicPort): string | null => str(port.company()["email"]);
