/**
 * The general meeting: calling it, telling everybody who belongs there, the evening itself, and the minutes. Its screens read
 * and save through here. The rules it follows are worked out in `screens/meetings/logic`, without a server, as tables of cases.
 */
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { dayIn } from "../../i18n/format.ts";
import { faultOf, type Needs } from "../../screens/meetings/logic/count.ts";
import { callRules, lastCall, lastForMotions, nextDay, type CallRules, type LastCall } from "../../screens/meetings/logic/days.ts";
import { guardOf, meet, type Press } from "../../screens/meetings/logic/door.ts";
import { clubOf, listFor, questionsOpen, voteRules, type Club, type Listed, type VoteRules } from "../../screens/meetings/logic/rights.ts";
import { isWhole, wordingOf } from "../../screens/meetings/logic/sheet.ts";
import { addDays } from "../../sepa/days.ts";
import { refusalOf, today, type Condition, type StaffPort } from "../port.ts";
import { needAgain } from "./office.ts";

const is = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const among = (column: string, value: readonly unknown[]): Condition => ({ column, op: "in", value });
const moment = (port: StaffPort): string => new Date(port.now()).toISOString();

export interface Rules {
  club: Row;
  call: CallRules;
  vote: VoteRules;
}
export async function rulesOf(port: StaffPort): Promise<Rules> {
  const [settings, closures] = await Promise.all([port.rows("settings", { limit: 1 }), port.rows("closures").catch(() => [])]);
  const club = settings[0] ?? {};
  return { club, call: callRules(club, closures), vote: voteRules(club) };
}
/** The switches of the settings, and Adminium's own mail server: whether an invitation by mail goes out at all. */
export const mailsGo = async (port: StaffPort, club: Row): Promise<boolean> => yes(club["mails_on"]) && yes(club["invitation_on"]) && (await port.mails().catch(() => null)) !== false;

// ── who belongs there ──
export async function everybody(port: StaffPort, rules: Rules): Promise<Club> {
  const [members, people, kinds, links, households, householdPeople, bills] = await Promise.all([
    port.rows("members", { where: [among("state", ["active", "leaving"])] }), port.rows("people"), port.rows("member_kinds"), port.rows("guardian_links", { where: [is("state", "active")] }), port.rows("households"), port.rows("household_people"),
    rules.vote.lostAfter === null ? [] : port.rows("bills", { where: [is("state", "announced"), is("is_paid", 0)] }),
  ]);
  const dues = bills.length === 0 ? [] : await port.rows("dues", { where: [among("bill_id", bills.map((b) => b["id"]))] });
  return clubOf({ members, people, kinds, links, households, householdPeople, bills, dues });
}
export const dayOf = (port: Pick<StaffPort, "zone">, meeting: Row): string => dayIn(String(meeting["starts_at"]), port.zone());

export interface Plan {
  day: string;
  today: string;
  list: Listed[];
  votes: number;
  mails: number;
  letters: number;
  last: LastCall;
  motions: string | null;
  /** Too late for this day: the first one that still keeps the time. */
  move: string | null;
  /** Nobody wrote down when they were born: taken as old enough. */
  unknown: Listed[];
  /** From the first line of the list to the last mail. */
  minutes: { list: number; mails: number };
  /** It is the last day, and so late that the last mails would leave on the next one. */
  midnight: boolean;
}
/** Adminium takes three hundred questions a minute from one person: a larger club is written down at that pace. */
const A_MINUTE = 240;
/** Adminium sends fifty mails of an app a minute. */
const MAILS_A_MINUTE = 50;
export function planOf(club: Club, rules: Rules, day: string, on: string, clock: Pick<StaffPort, "now" | "zone">): Plan {
  const list = listFor(club, rules.vote, day);
  const letters = list.filter((l) => l.told.how !== "mail").length;
  const mails = list.filter((l) => l.told.how !== "post").length;
  const ways = { mail: mails > 0, post: letters > 0 };
  const last = lastCall(day, rules.call, ways);
  const minutes = { list: Math.ceil(list.length / A_MINUTE), mails: Math.ceil(new Set(list.filter((l) => l.told.how !== "post").map((l) => l.told.person)).size / MAILS_A_MINUTE) };
  const done = dayIn(new Date(clock.now() + (minutes.list + minutes.mails) * 60_000).toISOString(), clock.zone());
  const midnight = last.last >= on && last.mail !== null && last.mail < done;
  return { day, today: on, minutes, midnight, list, votes: list.filter((l) => l.right.vote).length, mails, letters, last, motions: lastForMotions(day, rules.call), move: last.last < on || midnight ? nextDay(day, midnight ? done : on, rules.call, ways) : null, unknown: list.filter((l) => l.right.vote && l.right.unknown) };
}

// ── the agenda ──
export const call = (port: StaffPort, meeting: Row, agenda: readonly Row[]): Promise<Row> =>
  port.save("meetings", meeting, { children: { agenda_items: agenda.map((a, i) => ({ position: i + 1, ...a })) } });
export const agendaOf = async (port: StaffPort, meeting: string): Promise<Row[]> => (await port.rows("agenda_items", { where: [is("meeting_id", meeting)] })).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || Number(a["id"]) - Number(b["id"]));
export async function saveItem(port: StaffPort, meeting: string, item: Row | null, typed: Row): Promise<Row> {
  if (item !== null) return port.update("agenda_items", String(item["id"]), typed);
  const list = await agendaOf(port, meeting);
  return port.save("agenda_items", { meeting_id: meeting, position: (num(list.at(-1)?.["position"]) ?? 0) + 1, ...typed });
}
/** The items in the order they are given here, numbered from one: only those that move are written. */
export async function putInOrder(port: StaffPort, items: readonly Row[]): Promise<void> {
  for (const [i, item] of items.entries()) if (num(item["position"]) !== i + 1) await port.update("agenda_items", String(item["id"]), { position: i + 1 });
}
export async function dropItem(port: StaffPort, meeting: string, item: string): Promise<void> {
  // A motion that stood there is open again, never lost with its item.
  for (const m of await port.rows("motions", { where: [is("agenda_item_id", item)] })) await port.update("motions", String(m["id"]), { state: "new", agenda_item_id: null });
  await port.remove("agenda_items", item);
  await putInOrder(port, await agendaOf(port, meeting));
}
/** What an item still needs before anybody can be asked to come for it: a change of the statutes says the words of today and the new ones. */
export const missingIn = (items: readonly Row[]): Row[] => items.filter((i) => i["kind"] === "statutes" && !isWhole(wordingOf(str(i["text"]))));
/** So many items stand in a mail; what came after them would be left out of it without a word. */
export const MOST_ITEMS = 50;

// ── motions ──
export const motionsOf = (port: StaffPort, meeting: string): Promise<Row[]> => port.rows("motions", { where: [is("meeting_id", meeting)] });
/** Onto the agenda, in the words it is given there. The motion names its item, so it is seen what became of it. */
export async function takeMotion(port: StaffPort, motion: Row, typed: Row = { title: motion["title"], text: motion["text"], kind: "decision" }): Promise<Row> {
  // Asked again first: somebody else may have put it there while this one was typing.
  const now = await port.row("motions", String(motion["id"]));
  if (idOf(now?.["agenda_item_id"]) !== null) return (await port.row("agenda_items", String(now!["agenda_item_id"])))!;
  const item = await saveItem(port, String(motion["meeting_id"]), null, typed);
  await port.update("motions", String(motion["id"]), { state: "on_agenda", agenda_item_id: item["id"] });
  return item;
}

// ── calling it ──
/** The invitation cannot go: too late for the day, a question about voting open, words missing. The page says it before; this is the last look. */
export class NotYet extends Error {
  readonly why: "late" | "voting" | "missing" | "agenda" | "many";
  constructor(why: NotYet["why"]) {
    super(`the meeting cannot be called: ${why}`);
    this.why = why;
  }
}
/** One message to each of many reaches two thousand; nobody is told twice because two of their children stand in two parts. */
const BLOCK = 1_900;
/** Somebody else has written the same row a moment ago. */
const isTaken = (error: unknown): boolean => { const no = refusalOf(error); return no !== null && (no.reason === "taken" || no.code === "UNIQUE_VIOLATION"); };
const onlyTaken = (error: unknown): null => { if (isTaken(error)) return null; throw error; };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const PAUSES: readonly number[] = [2_000, 5_000, 10_000, 15_000, 30_000, 30_000, 30_000, 60_000, 60_000];
/**
 * A save of the meeting that tells everybody. Adminium writes a mail for each of them before it answers, and with two thousand
 * that is longer than a page waits. The meeting itself then says whether it was kept: it is read until it does.
 */
async function saveAndTell(port: StaffPort, id: string, patch: Row, from: Row, pauses: readonly number[] = PAUSES): Promise<Row> {
  try {
    return await port.update("meetings", id, patch, undefined, from);
  } catch (error) {
    if (refusalOf(error) !== null) throw error;
    const same = (now: unknown, wanted: unknown): boolean => String(now ?? "") === String(wanted ?? "") || (typeof wanted === "string" && /^\d{4}-\d\d-\d\dT/.test(wanted) && Date.parse(String(now)) === Date.parse(wanted));
    for (const pause of pauses) {
      await wait(pause);
      const now = await port.row("meetings", id).catch(() => null);
      if (now !== null && Object.entries(patch).every(([column, wanted]) => same(now[column], wanted))) return now;
    }
    throw error;
  }
}

export interface Progress { done: number; of: number }
/**
 * Writes down who is invited and how, then invites. The mails go out with the word "invited", never before, and to nobody who
 * is not on the list. Broken off, it goes on where it stopped; what has changed since is written again.
 */
export async function invite(port: StaffPort, meeting: string, onPart?: (p: Progress) => void, pauses?: readonly number[]): Promise<Row> {
  const rules = await rulesOf(port);
  const [row, items, there, club] = await Promise.all([port.row("meetings", meeting), agendaOf(port, meeting), port.rows("meeting_people", { where: [is("meeting_id", meeting)] }), everybody(port, rules)]);
  // Somebody else was quicker: the list is written, and what is written on it stays.
  if (row!["state"] !== "planned") return row!;
  if (questionsOpen(rules.vote) > 0) throw new NotYet("voting");
  if (items.length === 0) throw new NotYet("agenda");
  if (items.length > MOST_ITEMS) throw new NotYet("many");
  if (missingIn(items).length > 0) throw new NotYet("missing");
  const on = today(port);
  const plan = planOf(club, rules, dayOf(port, row!), on, port);
  if (plan.move !== null) throw new NotYet("late");

  const told = [...new Set(plan.list.map((l) => l.told.person))];
  const block = new Map(told.map((person, i) => [person, 1 + Math.floor(i / BLOCK)]));
  const listed = new Map(there.map((r) => [String(r["member_id"]), r]));
  const wanted = plan.list.map(({ member, right, told: to }) => ({
    member: String(member["id"]),
    row: {
      member_no: member["number_seq"], told_id: to.person, invited_how: to.how, invited_on: to.how === "post" ? null : on, posted_on: null, mail_block: block.get(to.person)!, has_vote: right.vote, no_vote_why: right.why,
    },
  }));
  const same = (was: Row, now: Row) => Object.entries(now).every(([c, v]) => (typeof v === "boolean" ? yes(was[c]) === v : String(was[c] ?? "") === String(v ?? "")));
  const work = [
    ...wanted.filter((w) => !listed.has(w.member)).map((w) => () => port.save("meeting_people", { meeting_id: meeting, member_id: w.member, ...w.row }).catch(onlyTaken)),
    ...wanted.filter((w) => listed.has(w.member) && !same(listed.get(w.member)!, w.row)).map((w) => () => port.update("meeting_people", String(listed.get(w.member)!["id"]), w.row)),
    // On the list of an attempt that broke off, and no member any more.
    ...there.filter((r) => !plan.list.some((l) => String(l.member["id"]) === String(r["member_id"]))).map((r) => () => port.update("meeting_people", String(r["id"]), { invited_how: null, invited_on: null, has_vote: false })),
  ];
  let since = Date.now();
  for (const [i, one] of work.entries()) {
    if (port.source === "live" && i > 0 && i % A_MINUTE === 0) {
      await wait(Math.max(0, 60_000 - (Date.now() - since)));
      since = Date.now();
    }
    await one();
    onPart?.({ done: i + 1, of: work.length });
  }
  return saveAndTell(port, meeting, { state: "invited", settings_id: rules.club["id"], invite_by: plan.last.last }, { state: "planned", starts_at: row!["starts_at"] }, pauses).catch(async (error: unknown) => {
    const now = refusalOf(error)?.code === "ROW_CHANGED" ? await port.row("meetings", meeting) : null;
    if (now?.["state"] !== "invited" || now["starts_at"] !== row!["starts_at"]) throw error;
    return now;
  });
}

// ── who was told, when and how ──
export interface Letter { person: Row | undefined; /** Everybody this one letter invites. */ rows: Row[] }
const byPost = (r: Row): boolean => r["invited_how"] === "post" || r["invited_how"] === "both";
export const isPosted = (r: Row): boolean => str(r["posted_on"]) !== null;
/** One letter to one address: a mother of two gets one that names both. */
export function lettersOf(list: readonly Row[], people: ReadonlyMap<string, Row>, all = false): Letter[] {
  const open = list.filter((r) => byPost(r) && (all || !isPosted(r)));
  return [...groupBy(open.map((r) => ({ ...r, to: idOf(r["told_id"]) ?? idOf(r["person_id"]) })), "to")].map(([to, rows]) => ({ person: people.get(to), rows }));
}
/** The letters are in the post box: the day stands in the list from now on. */
export async function posted(port: StaffPort, letters: readonly Letter[], day: string): Promise<void> {
  const rows = letters.flatMap((l) => l.rows);
  const ids = (list: readonly Row[]) => list.map((r) => String(r["id"]));
  // Whoever was called before, and is only told of another place now, was called on the day that stands there.
  const [first, more] = [rows.filter((r) => str(r["invited_on"]) === null), rows.filter((r) => str(r["invited_on"]) !== null)];
  if (first.length > 0) await port.updateMany("meeting_people", ids(first), { invited_on: day, posted_on: day });
  if (more.length > 0) await port.updateMany("meeting_people", ids(more), { posted_on: day });
}
/** The letters that went out say something else now: they are printed once more. */
async function lettersAgain(port: StaffPort, list: readonly Row[], calledAgain: boolean): Promise<void> {
  const post = list.filter(byPost).map((r) => String(r["id"]));
  if (post.length > 0) await port.updateMany("meeting_people", post, { posted_on: null, ...(calledAgain ? { invited_on: null } : {}) });
}
export type MailState = "waiting" | "sent" | "failed";
export interface Proof { state: MailState; at: string | null }
/** What became of the mail of everybody who was told by mail, from the log of the messages. */
export async function proofsOf(port: StaffPort, meeting: string): Promise<Map<string, Proof>> {
  const out = new Map<string, Proof>();
  for (const m of await port.rows("messages", { where: [is("meeting_id", meeting), is("kind", "invitation")] })) {
    const who = idOf(m["person_id"]);
    if (who === null) continue;
    // "Sent" is said once the mail server has taken it, which is a moment after Adminium has handed it over.
    const taken = str("accepted_at" in m ? m["accepted_at"] : m["sent_at"]);
    const state: MailState = m["state"] === "sent" ? (taken === null ? "waiting" : "sent") : m["state"] === "failed" || m["state"] === "skipped" ? "failed" : "waiting";
    if (out.get(who)?.state !== "sent") out.set(who, { state, at: taken });
  }
  return out;
}
export const toldId = (r: Row): string => idOf(r["told_id"]) ?? String(r["person_id"]);
/** Mails that did not go: these members get a letter instead. */
export const letterInstead = (port: StaffPort, rows: readonly Row[]): Promise<void> => port.updateMany("meeting_people", rows.map((r) => String(r["id"])), { invited_how: "post", invited_on: null });

const peopleOf = (port: StaffPort, meeting: string): Promise<Row[]> => port.rows("meeting_people", { where: [is("meeting_id", meeting)] });
/** Another day, time or place. Whoever was told is told again: by mail at once, by letter once more. A new day is a new call: its time runs from now. */
export async function move(port: StaffPort, rules: Rules, meeting: Row, patch: Row): Promise<Row> {
  const id = String(meeting["id"]);
  const newDay = patch["starts_at"] !== undefined && dayIn(String(patch["starts_at"]), port.zone()) !== dayOf(port, meeting);
  let last: Row = {};
  if (meeting["state"] === "invited") {
    const list = await peopleOf(port, id);
    const on = today(port);
    if (newDay) {
      const plan = planOf(await everybody(port, rules), rules, dayIn(String(patch["starts_at"]), port.zone()), on, port);
      if (plan.move !== null) throw new NotYet("late");
      last = { invite_by: plan.last.last };
    }
    // The letters first: were the second save lost, they would only be printed once more.
    await lettersAgain(port, list, newDay);
    const mail = newDay ? list.filter((r) => (r["invited_how"] === "mail" || r["invited_how"] === "both") && String(r["invited_on"] ?? "").slice(0, 10) !== on).map((r) => String(r["id"])) : [];
    if (mail.length > 0) await port.updateMany("meeting_people", mail, { invited_on: on });
  }
  return saveAndTell(port, id, { ...patch, ...last }, { state: meeting["state"], starts_at: meeting["starts_at"] });
}
export async function callOff(port: StaffPort, meeting: Row, why: string): Promise<Row> {
  if (meeting["state"] === "invited") await lettersAgain(port, await peopleOf(port, String(meeting["id"])), false);
  return saveAndTell(port, String(meeting["id"]), { state: "called_off", why }, { state: meeting["state"] });
}

// ── the list on the day ──
export interface Changed { row: Row | null; member: Row; patch: Row; what: "joined" | "left" | "gained" | "lost"; why: string | null }
/** What has changed since the invitation: who joined, who is no member any more, who may or may not vote today. A vote set by hand stays. */
export function changedSince(club: Club, rules: Rules, list: readonly Row[], day: string): Changed[] {
  const now = new Map(listFor(club, rules.vote, day).map((l) => [String(l.member["id"]), l]));
  const there = new Set(list.map((r) => String(r["member_id"])));
  const out: Changed[] = [];
  for (const row of list) {
    if (str(row["vote_note"]) !== null) continue;
    const l = now.get(String(row["member_id"]));
    const had = yes(row["has_vote"]);
    if (l === undefined) {
      if (had) out.push({ row, member: { id: row["member_id"], person_id: row["person_id"] }, patch: { has_vote: false, no_vote_why: null, votes_here: false, vote_note: null }, what: "left", why: null });
    } else if (l.right.vote !== had) out.push({ row, member: l.member, patch: { has_vote: l.right.vote, no_vote_why: l.right.why, ...(l.right.vote ? {} : { votes_here: false }) }, what: l.right.vote ? "gained" : "lost", why: l.right.why });
  }
  for (const [id, l] of now) if (!there.has(id)) out.push({ row: null, member: l.member, patch: { member_no: l.member["number_seq"], has_vote: l.right.vote, no_vote_why: l.right.why }, what: "joined", why: l.right.why });
  return out;
}
export async function bringUpToDate(port: StaffPort, meeting: string, list: readonly Changed[]): Promise<void> {
  for (const { row, member, patch } of list) {
    if (row !== null) await port.update("meeting_people", String(row["id"]), patch);
    // Two at the door: the other one may have written them down a moment ago.
    else await port.save("meeting_people", { meeting_id: meeting, member_id: member["id"], ...patch }).catch(onlyTaken);
  }
}
/** Somebody shows that they have paid, or are old enough: a person decides it, and says why. */
export const voteByHand = (port: StaffPort, row: string, vote: boolean, note: string): Promise<Row> =>
  port.update("meeting_people", row, { has_vote: vote, no_vote_why: null, vote_note: note, ...(vote ? {} : { votes_here: false }) });

// ── the door ──
export type Sent = "sent" | "same" | "theirs";
/** One press on its way. `seen` is the row as the page last read it; when somebody else was quicker, the later moment counts. */
export async function sendPress(port: StaffPort, press: Press, seen: Row | undefined): Promise<Sent> {
  let guard = seen === undefined ? undefined : guardOf(seen);
  for (let tries = 0; ; tries += 1) {
    try {
      await port.update("meeting_people", press.row, press.patch, undefined, guard);
      return "sent";
    } catch (error) {
      if (refusalOf(error)?.code !== "ROW_CHANGED" || tries >= 3) throw error;
      const now = await port.row("meeting_people", press.row);
      if (now === null) throw error;
      const who = meet(now, press);
      if (who !== "mine") return who;
      guard = guardOf(now);
    }
  }
}

// ── counting ──
export const begin = (port: StaffPort, meeting: Row): Promise<Row> => (str(meeting["began_at"]) !== null ? Promise.resolve(meeting) : port.update("meetings", String(meeting["id"]), { began_at: moment(port) }));
/** The results that count: one that was corrected gave way to the one that names it. */
export function inForce(results: readonly Row[]): Row[] {
  const gone = new Set(results.flatMap((r) => idOf(r["corrects_id"]) ?? []));
  return [...results].sort((a, b) => Number(a["id"]) - Number(b["id"])).filter((r) => !gone.has(String(r["id"])));
}
/** What stood there before, the oldest first. */
export function traceOf(results: readonly Row[], result: Row): Row[] {
  const all = byId(results);
  const out: Row[] = [];
  for (let at = all.get(idOf(result["corrects_id"]) ?? ""); at !== undefined; at = all.get(idOf(at["corrects_id"]) ?? "")) out.unshift(at);
  return out;
}
export const votesNow = async (port: StaffPort, meeting: string): Promise<number> => (await port.rows("meeting_people", { where: [is("meeting_id", meeting), is("votes_here", true)] })).length;

export interface Typed {
  item: Row;
  question: string;
  yes: number;
  no: number;
  abstained: number;
  needs: Needs;
  secret?: boolean;
  /** Who stood for the office. */
  elected?: string | null;
  accepted?: boolean | null;
  round?: number;
}
/** Somebody has written this result down already: theirs stands, and is shown. */
export class Already extends Error {
  readonly row: Row;
  constructor(row: Row) {
    super("the result is written down already");
    this.row = row;
  }
}
/** More votes than are in the room: somebody left while they were counted. */
export class TooMany extends Error {
  readonly here: number;
  constructor(here: number) {
    super("more votes than there are in the room");
    this.here = here;
  }
}
const sameCount = (row: Row, t: Pick<Typed, "yes" | "no" | "abstained">): boolean => num(row["yes"]) === t.yes && num(row["no"]) === t.no && num(row["abstained"]) === t.abstained;
const valuesOf = (rules: Rules, t: Typed, here: number): Row => ({ agenda_item_id: t.item["id"], question: t.question, yes: t.yes, no: t.no, abstained: t.abstained, needs: t.needs, abstentions: rules.vote.abstentions, votes_here: here, by_ballot: t.secret === true, round: t.round ?? 1, elected_id: t.elected ?? null, accepted: t.accepted ?? null });
/** Saves a count in its own place of the item: when it is taken, by oneself a moment ago or by somebody else, that one is read. */
async function put(port: StaffPort, t: Typed, slot: string, values: Row): Promise<Row> {
  const row = await port.save("results", { ...values, slot }).catch(async (error: unknown) => {
    const there = isTaken(error) ? (await port.rows("results", { where: [is("agenda_item_id", t.item["id"])] })).find((r) => r["slot"] === slot) : undefined;
    if (there === undefined) throw error;
    return there;
  });
  if (!sameCount(row, t)) throw new Already(row);
  return row;
}
/**
 * Writes a count down once. Its place is made of the round and who stood, so a press sent twice, or by two people at once, leaves
 * one row; whoever came second is told what the first one wrote.
 */
export async function writeResult(port: StaffPort, rules: Rules, t: Typed): Promise<Row> {
  const [item, meeting] = [String(t.item["id"]), String(t.item["meeting_id"])];
  const [there, here] = await Promise.all([port.rows("results", { where: [is("agenda_item_id", item)] }), votesNow(port, meeting)]);
  if (faultOf(t, here) === "over") throw new TooMany(here);
  const mine = (r: Row) => (num(r["round"]) ?? 1) === (t.round ?? 1) && String(r["elected_id"] ?? "") === String(t.elected ?? "");
  const found = inForce(there).find(mine);
  if (found !== undefined) {
    if (sameCount(found, t)) return found;
    throw new Already(found);
  }
  return put(port, t, [t.round ?? 1, ...(t.elected == null ? [] : [t.elected])].join("-"), valuesOf(rules, t, here));
}
/**
 * One ballot with several candidates, a row for each. Always in the order of the persons, whatever order they were typed in: of two
 * who write it down at once the second stops at the first row, and no count is put together from both.
 */
export async function writeElection(port: StaffPort, rules: Rules, rows: readonly Typed[]): Promise<void> {
  const no = (t: Typed) => Number(t.elected ?? 0);
  for (const t of [...rows].sort((a, b) => no(a) - no(b))) await writeResult(port, rules, t);
}
/** A wrong count stays where it is; the right one names it and says why. Two corrections of one count cannot both stand. */
export async function correct(port: StaffPort, rules: Rules, old: Row, t: Typed, why: string): Promise<Row> {
  const here = num(old["votes_here"]) ?? (await votesNow(port, String(t.item["meeting_id"])));
  if (faultOf(t, here) === "over") throw new TooMany(here);
  return put(port, t, `for-${String(old["id"])}`, { ...valuesOf(rules, t, here), corrects_id: old["id"], correct_why: why });
}
export const takesOffice = (port: StaffPort, result: string, accepted: boolean): Promise<Row> => port.update("results", result, { accepted });
/** The meeting is over: nobody is let in any more, and the minutes can be written. */
export const close = (port: StaffPort, meeting: Row): Promise<Row> => port.update("meetings", String(meeting["id"]), { state: "held", ended_at: moment(port) }, undefined, { state: "invited" });

// ── the minutes ──
/** The sheets of a meeting, the first one first: each later one names the one before. */
export async function minutesOf(port: StaffPort, meeting: string): Promise<Row[]> {
  const rows = await port.rows("minutes", { where: [is("meeting_id", meeting)] });
  const next = new Map(rows.map((r) => [idOf(r["corrects_id"]), r]));
  const out: Row[] = [];
  for (let at = next.get(null); at !== undefined && out.length < rows.length; at = next.get(String(at["id"]))) out.push(at);
  return out;
}
/** One sheet of a number: two who begin it at once write on the same one. */
const sheet = (port: StaffPort, values: Row, no: number): Promise<Row> =>
  port.save("minutes", { ...values, sheet_no: no }).catch(async (error: unknown) => {
    const there = isTaken(error) ? (await minutesOf(port, String(values["meeting_id"])))[no - 1] : undefined;
    if (there === undefined) throw error;
    return there;
  });
export const startMinutes = (port: StaffPort, meeting: string, who: { leader: string | null; writer: string | null }): Promise<Row> =>
  sheet(port, { meeting_id: meeting, leader_id: who.leader, writer_id: who.writer }, 1);
export const nextSheet = async (port: StaffPort, before: Row): Promise<Row> =>
  sheet(port, { meeting_id: before["meeting_id"], corrects_id: before["id"], leader_id: before["leader_id"], writer_id: before["writer_id"] }, (num(before["sheet_no"]) ?? 1) + 1);
export const keepDraft = (port: StaffPort, sheet: Row, patch: Row): Promise<Row> => port.update("minutes", String(sheet["id"]), patch, undefined, Object.fromEntries(Object.keys(patch).map((c) => [c, sheet[c] ?? null])));

/** Locks a sheet with the words it was signed with, then the meeting. Broken off in between, `finish` goes on from there. */
export async function lock(port: StaffPort, sheet: Row, text: string, signedOn: string): Promise<void> {
  await port.update("minutes", String(sheet["id"]), { text, state: "signed", signed_on: signedOn }, undefined, { state: "draft", text: sheet["text"] ?? null });
  if (idOf(sheet["corrects_id"]) === null) await finish(port, String(sheet["meeting_id"]));
}
/** What follows from signed minutes: the meeting is shut, and whoever was elected and said yes holds the office. Done twice, it changes nothing. */
export async function finish(port: StaffPort, meeting: string): Promise<void> {
  const [row, items, results] = await Promise.all([port.row("meetings", meeting), agendaOf(port, meeting), port.rows("results", { where: [is("meeting_id", meeting)] })]);
  await fillOffices(port, dayOf(port, row!), items, inForce(results));
  if (row!["state"] === "held") await port.update("meetings", meeting, { state: "signed" });
}
async function fillOffices(port: StaffPort, day: string, items: readonly Row[], results: readonly Row[]): Promise<void> {
  const office = new Map(items.map((i) => [String(i["id"]), i]));
  const won = results.filter((r) => yes(r["passed"]) && yes(r["accepted"]) && idOf(r["elected_id"]) !== null && idOf(office.get(String(r["agenda_item_id"]))?.["office_id"]) !== null);
  if (won.length === 0) return;
  const terms = await port.rows("office_terms");
  for (const r of won) {
    if (terms.some((x) => String(x["elected_at_id"] ?? "") === String(r["id"]))) continue;
    const item = office.get(String(r["agenda_item_id"]))!;
    // The old term ends first: were the second save lost, the office would stand empty, never with two in it.
    for (const old of terms.filter((x) => String(x["office_id"]) === String(item["office_id"]) && (str(x["to_on"])?.slice(0, 10) ?? "9999") >= day && String(x["from_on"]).slice(0, 10) < day)) await port.update("office_terms", String(old["id"]), { to_on: addDays(day, -1) });
    const until = str(item["until_on"])?.slice(0, 10) ?? null;
    await needAgain(port, r["elected_id"]);
    await port.save("office_terms", { office_id: item["office_id"], person_id: r["elected_id"], from_on: day, elected_at_id: r["id"], ...(until === null ? {} : { to_on: until, warn_on: addDays(until, -90) }) });
  }
}

// ── the evening, read at once ──
export interface Evening { rules: Rules; meeting: Row; items: Row[]; list: Row[]; results: Row[]; people: Map<string, Row>; parents: ReadonlyMap<string, readonly string[]> }
export async function evening(port: StaffPort, meeting: string): Promise<Evening | null> {
  const row = await port.row("meetings", meeting);
  if (row === null) return null;
  const [rules, items, list, results, people, links] = await Promise.all([
    rulesOf(port), agendaOf(port, meeting), port.rows("meeting_people", { where: [is("meeting_id", meeting)] }), port.rows("results", { where: [is("meeting_id", meeting)] }), port.rows("people"), port.rows("guardian_links", { where: [is("state", "active")] }),
  ]);
  return { rules, meeting: row, items, list, results, people: byId(people), parents: new Map([...groupBy(links, "person_id")].map(([child, l]) => [child, l.map((x) => String(x["guardian_id"]))])) };
}
