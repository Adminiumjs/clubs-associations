/**
 * Who is told of a meeting, how, and who may vote at it. Everybody who is a member on the day is told: whoever has no vote may
 * still come and speak. A vote is judged for the day of the meeting, not for the day of the invitation.
 */
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays } from "../../../sepa/days.ts";
import type { InviteWay } from "./days.ts";

export interface VoteRules {
  /** Null until the club has said it. */
  fromAge: number | null;
  /** Parents vote for a child that is too young; null until the club has said it. */
  parents: boolean | null;
  /** Whoever owes for longer than so many days has no vote; null: nobody loses it. */
  lostAfter: number | null;
  /** So many other members' votes one person may cast; 0: none. */
  proxies: number;
  /** So many of a hundred votes have to be there. */
  quorum: number | null;
  /** The majority is taken of everybody who is there, abstentions included. */
  abstentions: boolean;
  way: InviteWay;
}
export const voteRules = (club: Row): VoteRules => ({
  fromAge: num(club["vote_from_age"]),
  parents: club["guardian_votes"] === null || club["guardian_votes"] === undefined ? null : yes(club["guardian_votes"]),
  lostAfter: num(club["vote_lost_after"]),
  proxies: num(club["proxies_most"]) ?? 0,
  quorum: num(club["quorum"]),
  abstentions: yes(club["abstentions_count"]),
  way: club["invite_way"] === "post" ? "post" : club["invite_way"] === "both" ? "both" : "mail",
});
export const questionsOpen = (rules: VoteRules): number => Number(rules.fromAge === null) + Number(rules.parents === null);

/** What is known of everybody, as the office reads it. */
export interface Club {
  members: readonly Row[];
  people: ReadonlyMap<string, Row>;
  kinds: ReadonlyMap<string, Row>;
  /** Checked parents, by the child. */
  parents: ReadonlyMap<string, readonly string[]>;
  /** Who pays for the households somebody lives or lived in, and until when, by the person. */
  homes: ReadonlyMap<string, readonly { payer: string; to: string | null }[]>;
  /** What is still owed for a member: when it was due and who the bill went to, by the member. */
  owes: ReadonlyMap<string, readonly { due: string; payer: string }[]>;
}
export function clubOf(rows: { members: readonly Row[]; people: readonly Row[]; kinds: readonly Row[]; links: readonly Row[]; households: readonly Row[]; householdPeople: readonly Row[]; bills: readonly Row[]; dues: readonly Row[] }): Club {
  const payers = new Map(rows.households.map((h) => [String(h["id"]), idOf(h["payer_id"])]));
  const open = byId(rows.bills.filter((b) => b["state"] === "announced" && !yes(b["is_paid"]) && idOf(b["payer_id"]) !== null && str(b["due_on"]) !== null));
  const owes = new Map<string, { due: string; payer: string }[]>();
  // Only what stands on a bill for the member themselves is theirs: what a payer owes for others costs nobody else a vote.
  for (const line of rows.dues) {
    const [bill, member] = [open.get(String(line["bill_id"])), idOf(line["member_id"])];
    if (bill !== undefined && member !== null) owes.set(member, [...(owes.get(member) ?? []), { due: String(bill["due_on"]).slice(0, 10), payer: String(bill["payer_id"]) }]);
  }
  return {
    members: rows.members,
    people: byId(rows.people),
    kinds: byId(rows.kinds),
    parents: new Map([...groupBy(rows.links.filter((l) => l["state"] === "active"), "person_id")].map(([child, links]) => [child, links.map((l) => String(l["guardian_id"]))])),
    homes: new Map([...groupBy(rows.householdPeople, "person_id")].map(([person, lines]) => [person, lines.flatMap((p) => { const payer = payers.get(String(p["household_id"])); return payer === null || payer === undefined ? [] : [{ payer, to: str(p["to_on"])?.slice(0, 10) ?? null }]; })])),
    owes,
  };
}

/** Who pays for the household somebody lives in on a day: whoever moved out of it has nothing to do with its payer any more. */
export const payerOn = (club: Club, person: string, day: string): string | undefined => club.homes.get(person)?.find((h) => h.to === null || h.to >= day)?.payer;
const canMail = (person: Row | undefined): boolean => person !== undefined && str(person["email"]) !== null && idOf(person["no_mail_since"]) === null && idOf(person["bounced_at"]) === null;
/** Years on a day; null when nobody wrote down when they were born. With the year alone, the birthday is taken as still to come. */
export function yearsOn(person: Row | undefined, day: string): number | null {
  const born = str(person?.["born_on"])?.slice(0, 10);
  if (born !== undefined) return Number(day.slice(0, 4)) - Number(born.slice(0, 4)) - (day.slice(5) < born.slice(5) ? 1 : 0);
  const year = num(person?.["birth_year"]);
  return year === null ? null : Number(day.slice(0, 4)) - year - 1;
}

export type NoVote = "kind" | "age" | "owes";
export interface Right {
  vote: boolean;
  why: NoVote | null;
  /** Whoever may cast it instead of the member: checked parents, for a child that is too young. */
  through: readonly string[];
  /** Nobody wrote down how old they are: taken as old enough, and said. */
  unknown: boolean;
}
export function rightOf(club: Club, member: Row, rules: VoteRules, day: string): Right {
  const person = String(member["person_id"]);
  const no = (why: NoVote): Right => ({ vote: false, why, through: [], unknown: false });
  if (!yes(club.kinds.get(String(member["kind_id"]))?.["votes"])) return no("kind");
  const years = yearsOn(club.people.get(person), day);
  const from = rules.fromAge ?? 18;
  // Only the year is known, and in that year they come of age: nobody loses a vote over a birthday that was not written down.
  const unsure = years === null || (str(club.people.get(person)?.["born_on"]) === null && years === from - 1);
  const young = !unsure && years < from;
  if (young && rules.parents !== true) return no("age");
  if (rules.lostAfter !== null) {
    const payer = idOf(member["payer_id"]) ?? payerOn(club, person, day) ?? person;
    if ((club.owes.get(String(member["id"])) ?? []).some((o) => o.payer === payer && addDays(o.due, rules.lostAfter!) < day)) return no("owes");
  }
  return { vote: true, why: null, through: young ? (club.parents.get(person) ?? []) : [], unknown: unsure };
}

export interface Told {
  /** Who reads it: the member, or for a child whoever answers for it. */
  person: string;
  how: InviteWay;
}
/**
 * How a member is told. A child without an address of its own is told through a checked parent, or whoever pays for its
 * household; a grandmother who pays for one child alone is not its parent. Nobody without an address is left out: a letter.
 */
export function toldOf(club: Club, member: Row, way: InviteWay, day: string): Told {
  const own = String(member["person_id"]);
  const years = yearsOn(club.people.get(own), day);
  const child = years !== null && years < 18;
  const grown = [...(club.parents.get(own) ?? []), payerOn(club, own, day)].filter((p): p is string => p !== undefined && p !== own && club.people.get(p)?.["no_mail_reason"] !== "died");
  // Who answers for a child comes first, its own address last.
  const list = child ? [...grown, own] : [own];
  const mail = list.find((p) => canMail(club.people.get(p)));
  if (way === "post" || mail === undefined) return { person: child ? (grown[0] ?? own) : own, how: "post" };
  return { person: mail, how: way };
}

export interface Listed { member: Row; right: Right; told: Told }
/** Who belongs on the list: members on the day, whoever has given notice until their last day. */
export const isMemberOn = (member: Row, day: string): boolean => (member["state"] === "active" || member["state"] === "leaving") && (str(member["leaves_on"])?.slice(0, 10) ?? "9999") >= day;
export const listFor = (club: Club, rules: VoteRules, day: string): Listed[] => club.members.filter((m) => isMemberOn(m, day)).map((member) => ({ member, right: rightOf(club, member, rules, day), told: toldOf(club, member, rules.way, day) }));
