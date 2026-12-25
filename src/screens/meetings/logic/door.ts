/**
 * The door of a meeting: who is here, and whose votes that makes. Each press is one small change of one row. The presses wait in
 * the browser until Adminium has them, in their order, so a bad connection at the door loses none; and two people at the door
 * who mark the same member meet: the later moment counts, whoever's phone was quicker to send it.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";

export type Here = "hall" | "online" | "no";
export interface Seat {
  /** The row of the list. */
  id: string;
  member: string;
  no: string;
  person: string;
  name: string;
  here: Here;
  /** Has a vote today. */
  vote: boolean;
  /** Their vote is in the room now. */
  votes: boolean;
  /** Who casts it instead of them. */
  through: string | null;
  /** Which of the votes in that hand; null for a child's, which a parent casts by right. */
  proxy: number | null;
  /** Too young: only a parent casts it. */
  young: boolean;
  parents: readonly string[];
  why: string | null;
  came: string | null;
  left: string | null;
}
export function seatOf(row: Row, more: { name: string; young: boolean; parents: readonly string[] }): Seat {
  const here = row["here"];
  return {
    id: String(row["id"]), member: String(row["member_id"]), no: str(row["member_no"]) ?? "–", person: String(row["person_id"]), ...more,
    here: here === "hall" || here === "online" ? here : "no",
    vote: yes(row["has_vote"]), votes: yes(row["votes_here"]), through: idOf(row["votes_through_id"]), proxy: num(row["proxy_no"]),
    why: str(row["no_vote_why"]), came: str(row["came_at"]), left: str(row["left_at"]),
  };
}

// ── whose votes are here ──
export const votesHere = (seats: readonly Seat[]): number => seats.filter((s) => s.votes).length;
export const votesIn = (seats: readonly Seat[], where: Here): number => seats.filter((s) => s.votes && s.here === where).length;
export const votesOf = (seats: readonly Seat[]): number => seats.filter((s) => s.vote).length;
/** Somebody who is in the room or online themselves; a vote in another's hand is not the member. */
export const isThere = (s: Seat): boolean => s.here !== "no" && s.proxy === null && (!s.young || s.came !== null || s.through === null);
/** Every vote this person casts for somebody else, children and proxies alike: it comes and goes with them. */
export const heldBy = (seats: readonly Seat[], person: string): Seat[] => seats.filter((s) => s.through === person && s.person !== person);
/** The free place for one more vote in somebody's hand; null when they hold as many as the statutes allow. */
export function freeProxy(seats: readonly Seat[], person: string, most: number): number | null {
  const taken = new Set(seats.filter((s) => s.through === person && s.proxy !== null).map((s) => s.proxy));
  for (let n = 1; n <= most; n += 1) if (!taken.has(n)) return n;
  return null;
}
/** Who may be asked to vote for others: whoever is here and votes for themselves. */
export const mayHold = (s: Seat): boolean => s.votes && s.through === null && !s.young;
/** Whose vote may be given into another's hand: it is theirs to give, and they are not here. */
export const mayGive = (s: Seat): boolean => s.vote && !s.young && !s.votes && s.here === "no";

// ── a press, as the change it makes ──
export interface Press { row: string; patch: Row; at: string }
const press = (seat: Seat, at: string, patch: Row): Press => ({ row: seat.id, patch, at });
/** Somebody comes in, or is back. A vote they had given away is theirs again. */
export function comes(seats: readonly Seat[], seat: Seat, here: "hall" | "online", at: string): Press[] {
  const own = press(seat, at, { here, votes_here: seat.vote && !seat.young, came_at: seat.came ?? at, left_at: null, ...(seat.proxy === null ? {} : { votes_through_id: null, proxy_no: null }) });
  // A child in the room does not vote; its parent's vote for it stays as it is.
  if (seat.young) return [press(seat, at, { ...(seat.votes ? {} : { here }), came_at: seat.came ?? at, left_at: null })];
  return [own, ...heldBy(seats, seat.person).filter((h) => h.left !== null && h.vote).map((h) => press(h, at, { here, votes_here: true, left_at: null }))];
}
/** Somebody goes, and every vote in their hand with them. */
export const leaves = (seats: readonly Seat[], seat: Seat, at: string): Press[] =>
  [seat, ...heldBy(seats, seat.person)].map((s) => press(s, at, { here: "no", votes_here: false, left_at: at }));
/** A parent is here and votes for a child that is too young. */
export const parentComes = (seat: Seat, parent: string, here: "hall" | "online", at: string): Press => press(seat, at, { here, votes_here: seat.vote, votes_through_id: parent, proxy_no: null, left_at: null });
export const parentLeaves = (seat: Seat, at: string): Press => press(seat, at, { here: "no", votes_here: false, left_at: at });
export const gives = (seat: Seat, holder: Seat, no: number, at: string): Press => press(seat, at, { here: holder.here, votes_here: true, votes_through_id: holder.person, proxy_no: no, left_at: null });
export const takesBack = (seat: Seat, at: string): Press => press(seat, at, { here: "no", votes_here: false, votes_through_id: null, proxy_no: null, left_at: null });
/** Pressed by mistake: as if they had never come. */
export const never = (seats: readonly Seat[], seat: Seat, at: string): Press[] => [press(seat, at, { here: "no", votes_here: false, came_at: null, left_at: null, ...(seat.proxy === null ? {} : { votes_through_id: null, proxy_no: null }) }), ...heldBy(seats, seat.person).map((h) => takesBack(h, at))];

/** The seats as they will be once every press has arrived. */
export function after(seats: readonly Seat[], waiting: readonly Press[]): Seat[] {
  if (waiting.length === 0) return [...seats];
  const by = new Map<string, Press[]>();
  for (const p of waiting) by.set(p.row, [...(by.get(p.row) ?? []), p]);
  return seats.map((seat) => {
    let s = seat;
    for (const { patch } of by.get(seat.id) ?? [])
      s = {
        ...s,
        ...("here" in patch ? { here: patch["here"] as Here } : {}),
        ...("votes_here" in patch ? { votes: yes(patch["votes_here"]) } : {}),
        ...("has_vote" in patch ? { vote: yes(patch["has_vote"]), why: str(patch["no_vote_why"]) } : {}),
        ...("votes_through_id" in patch ? { through: idOf(patch["votes_through_id"]) } : {}),
        ...("proxy_no" in patch ? { proxy: num(patch["proxy_no"]) } : {}),
        ...("came_at" in patch ? { came: str(patch["came_at"]) } : {}),
        ...("left_at" in patch ? { left: str(patch["left_at"]) } : {}),
      };
    return s;
  });
}

// ── two at the door ──
const DOOR = ["here", "votes_here", "votes_through_id"] as const;
const said = (v: unknown): string => (v === null || v === undefined || v === "" || v === false || v === 0 ? "" : v === true || v === 1 ? "1" : String(v));
/** What the row has to look like still, for a press to be meant for it. */
export const guardOf = (row: Row): Row => Object.fromEntries(DOOR.map((c) => [c, row[c] ?? null]));
export type Meeting = "same" | "mine" | "theirs";
/** Somebody else changed the row in between. `same`: they pressed what I pressed. Otherwise the later moment counts. */
export function meet(row: Row, p: Press): Meeting {
  if (DOOR.every((c) => !(c in p.patch) || said(p.patch[c]) === said(row[c]))) return "same";
  const theirs = Math.max(...["came_at", "left_at"].map((c) => (str(row[c]) === null ? 0 : Date.parse(String(row[c])))));
  return theirs > Date.parse(p.at) ? "theirs" : "mine";
}
