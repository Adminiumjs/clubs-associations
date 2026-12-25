/** Majorities: how many yes a question needs, and whether it was passed. Nothing here rounds in anybody's favour. */
export type Needs = "simple" | "two_thirds" | "three_quarters";
export const NEEDS: readonly Needs[] = ["simple", "two_thirds", "three_quarters"];
export interface Count { yes: number; no: number; abstained: number }

/** The votes the share is taken of. Whoever abstains counts for nobody, unless the statutes say "of those present". */
export const castOf = (c: Count, abstentions = false): number => c.yes + c.no + (abstentions ? c.abstained : 0);
/** The fewest yes that pass it. */
export function neededOf(needs: Needs, cast: number): number {
  if (cast === 0) return 1;
  if (needs === "two_thirds") return Math.ceil((2 * cast) / 3);
  if (needs === "three_quarters") return Math.ceil((3 * cast) / 4);
  return Math.floor(cast / 2) + 1;
}
export const isPassed = (needs: Needs, c: Count, abstentions = false): boolean => c.yes > 0 && c.yes >= neededOf(needs, castOf(c, abstentions));

export type CountFault = "empty" | "over" | "none" | null;
/** What cannot be written down: a field left open, more votes than there are votes in the room, no vote at all. */
export function faultOf(c: { yes: number | null; no: number | null; abstained: number | null }, here: number): CountFault {
  if (c.yes === null || c.no === null || c.abstained === null) return "empty";
  const all = c.yes + c.no + c.abstained;
  return all > here ? "over" : all === 0 ? "none" : null;
}

export interface Candidate { id: string; votes: number }
export interface Election {
  /** Elected with more than half; null when nobody was. */
  elected: string | null;
  /** The two (or more, level on votes) who stand again. */
  again: string[];
  cast: number;
  needed: number;
}
/** Several stand for one office: each vote goes to one of them, or to nobody (`against`). More than half is needed, or the two in front stand again. */
export function electionOf(list: readonly Candidate[], against = 0, abstained = 0, abstentions = false): Election {
  const cast = list.reduce((n, c) => n + c.votes, against) + (abstentions ? abstained : 0);
  const needed = neededOf("simple", cast);
  const order = [...list].sort((a, b) => b.votes - a.votes);
  const first = order[0];
  if (first !== undefined && first.votes > 0 && first.votes >= needed) return { elected: first.id, again: [], cast, needed };
  if (list.length < 2) return { elected: null, again: [], cast, needed };
  const second = order[1]!.votes;
  return { elected: null, again: order.filter((c) => c.votes >= second).map((c) => c.id), cast, needed };
}

/** How many votes have to be there; null where the statutes ask for none. */
export const quorumOf = (percent: number | null, votes: number): number | null => (percent === null || percent <= 0 ? null : Math.ceil((percent * votes) / 100));
