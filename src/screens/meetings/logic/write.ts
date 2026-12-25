/**
 * The minutes, written from what is there: when and where, who was called and how, how many votes were in the room, and for every
 * item its question and its numbers. Whoever writes them only adds what was said. Nothing here is decided, it is only put into words.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import type { Format } from "../../../i18n/format.ts";
import type { T } from "../../../i18n/index.tsx";
import type { Evening } from "../../../staff/ports/meetings.ts";
import { castOf, isPassed, neededOf, quorumOf, type Count, type Needs } from "./count.ts";
import { notesOf, wordingOf, type Block } from "./sheet.ts";

export interface Writing { t: T; f: Format; list: (rows: readonly string[]) => string; /** Between two sentences. */ gap: string }
export interface Part { item: Row; no: string; blocks: Block[]; note: string | null; /** A question without a result, and nobody has said why. */ missing: boolean }
export interface Written { head: Block[]; parts: Part[]; signs: Block[] }

const countIn = (r: Row): Count => ({ yes: num(r["yes"]) ?? 0, no: num(r["no"]) ?? 0, abstained: num(r["abstained"]) ?? 0 });
const needsIn = (r: Row): Needs => (r["needs"] === "two_thirds" || r["needs"] === "three_quarters" ? r["needs"] : "simple");
/** Whose vote was in the room at any time of the evening, whether they stayed or not. */
export const cameIn = (list: readonly Row[]): Row[] => list.filter((r) => yes(r["has_vote"]) && (yes(r["votes_here"]) || str(r["left_at"]) !== null));

export function resultLine(w: Writing, item: Row, r: Row, people: ReadonlyMap<string, Row>, before: readonly Row[], several = false): string {
  const { t } = w;
  const c = countIn(r);
  const cast = castOf(c, yes(r["abstentions"]));
  const needs = needsIn(r);
  const passed = isPassed(needs, c, yes(r["abstentions"]));
  const who = idOf(r["elected_id"]) === null ? null : str(people.get(idOf(r["elected_id"])!)?.["name"]);
  // Several on one ballot: a vote for another one is no "no".
  const parts = [several && who !== null ? t("gm.p.numbersFor", { name: who, yes: c.yes, cast, abstained: c.abstained }) : t("gm.p.numbers", { yes: c.yes, no: c.no, abstained: c.abstained })];
  if (needs !== "simple") parts.push(t(`gm.p.share.${needs}`, { cast, n: neededOf(needs, cast) }));
  if (who === null) parts.push(t(item["kind"] === "statutes" ? (passed ? "gm.p.statutes" : "gm.p.statutesNot") : passed ? "gm.p.passed" : "gm.p.notPassed"));
  else if (!passed) parts.push(t("gm.p.notElected", { name: who }));
  else {
    const said = r["accepted"];
    parts.push(t(said === null || said === undefined ? "gm.p.elected" : yes(said) ? "gm.p.electedYes" : "gm.p.electedNo", { name: who }));
  }
  if (yes(r["by_ballot"])) parts.push(t("gm.p.secret"));
  // Every correction stands in the minutes, with what was read out first.
  for (const was of before) { const b = countIn(was); parts.push(several ? t("gm.p.beforeFor", { yes: b.yes }) : t("gm.p.before", { yes: b.yes, no: b.no, abstained: b.abstained })); }
  if (before.length > 0 && str(r["correct_why"]) !== null) parts.push(t("gm.p.why", { why: str(r["correct_why"])! }));
  return parts.join(w.gap);
}

export function write(w: Writing, e: Evening, draft: string | null, who: { leader: string | null; writer: string | null }, inForce: (rows: readonly Row[]) => Row[], traceOf: (rows: readonly Row[], r: Row) => Row[]): Written {
  const { t, f, list, gap } = w;
  const { meeting, rules, items, people } = e;
  const at = String(meeting["starts_at"]);
  const nameOf = (id: string | null) => str(people.get(id ?? "")?.["name"]) ?? "…";
  const began = str(meeting["began_at"]) ?? at;
  const ended = str(meeting["ended_at"]);
  const online = meeting["way"] === "online";
  const place = online ? t("gm.p.online") : [str(meeting["place"]), meeting["way"] === "both" ? t("gm.p.andOnline") : null].filter((x) => x !== null).join(" ");
  const called = e.list.filter((r) => str(r["invited_how"]) !== null);
  const days = called.map((r) => str(r["invited_on"])?.slice(0, 10)).filter((d): d is string => d !== undefined).sort();
  const last = days.at(-1);
  const before = last === undefined ? null : Math.round((Date.parse(f.dayOf(at)) - Date.parse(last)) / 86_400_000);
  const ways = [called.some((r) => r["invited_how"] !== "post") ? t("gm.by.mail") : null, called.some((r) => r["invited_how"] !== "mail") ? t("gm.by.post") : null].filter((x): x is string => x !== null);
  const votes = e.list.filter((r) => yes(r["has_vote"])).length;
  const came = cameIn(e.list);
  const far = came.filter((r) => r["here"] === "online").length;
  const written = came.filter((r) => num(r["proxy_no"]) !== null).length;
  const need = quorumOf(rules.vote.quorum, votes);
  const own = items.filter((i) => !yes(i["late"]));
  const head: Block[] = [
    { kind: "club", text: str(rules.club["club_name"]) ?? "" },
    { kind: "title", text: t("gm.p.title", { title: str(meeting["title"]) ?? "" }) },
    { kind: "text", text: [t(ended === null ? "gm.p.whenOpen" : "gm.p.when", { day: f.dayYear(at), from: f.time(began), to: ended === null ? "" : f.time(ended), place }), t("gm.p.chair", { name: nameOf(who.leader) }), t("gm.p.writer", { name: nameOf(who.writer) })].join(gap) },
    { kind: "text", text: [
      ...(last === undefined ? [] : [t(days[0] === last ? "gm.p.invited" : "gm.p.invitedTo", { first: f.day(days[0]!), day: f.day(last), ways: list(ways), before: f.count(before!, "day"), items: own.length })]),
      t("gm.p.came", { votes, n: came.length }), ...(meeting["way"] === "both" && far > 0 ? [t("gm.p.far", { n: far })] : []), ...(written > 0 ? [t("gm.p.proxies", { n: written })] : []),
      ...(need === null ? [] : [t(came.length >= need ? "gm.p.quorum" : "gm.p.noQuorum", { need })]), t("gm.p.names"),
    ].join(gap) },
  ];
  const notes = notesOf(draft);
  const valid = inForce(e.results);
  const parts = items.map((item): Part => {
    const no = String(num(item["position"]) ?? "");
    const results = valid.filter((r) => String(r["agenda_item_id"]) === String(item["id"])).sort((a, b) => (num(a["round"]) ?? 1) - (num(b["round"]) ?? 1) || (num(b["yes"]) ?? 0) - (num(a["yes"]) ?? 0));
    const note = notes.get(no) ?? null;
    const blocks: Block[] = [{ kind: "item", no, title: str(item["title"]) ?? "" }];
    if (yes(item["late"])) blocks.push({ kind: "text", text: t("gm.p.late") });
    if (note !== null) blocks.push({ kind: "text", text: note });
    const wording = item["kind"] === "statutes" ? wordingOf(str(item["text"])) : null;
    if (wording !== null && wording.new !== "") {
      if (wording.old !== "") blocks.push({ kind: "text", text: t("gm.wording.today") }, { kind: "quote", text: wording.old });
      blocks.push({ kind: "text", text: t("gm.wording.proposed") }, { kind: "quote", text: wording.new });
    }
    let asked: string | null = null;
    for (const r of results) {
      const question = str(r["question"]);
      // One question for each who stands: the name in the line says it, so only a question of its own is written out.
      if (question !== null && question !== asked && idOf(r["elected_id"]) === null) blocks.push({ kind: "text", text: question });
      asked = question;
      const office = (num(r["round"]) ?? 1) > 1 ? `${t("gm.v.ballot", { n: num(r["round"]) ?? 1 })} ` : "";
      blocks.push({ kind: "text", text: office + resultLine(w, item, r, people, traceOf(e.results, r), results.filter((x) => (num(x["round"]) ?? 1) === (num(r["round"]) ?? 1) && idOf(x["elected_id"]) !== null).length > 1) });
    }
    const won = results.find((r) => idOf(r["elected_id"]) !== null && yes(r["accepted"]));
    const until = str(item["until_on"])?.slice(0, 10);
    if (won !== undefined && until !== undefined) blocks.push({ kind: "text", text: t("gm.p.until", { day: f.dayYear(until) }) });
    return { item, no, blocks, note, missing: item["kind"] !== "report" && results.length === 0 && note === null };
  });
  return { head, parts, signs: [{ kind: "sign", name: nameOf(who.leader), as: t("gm.p.inChair") }, { kind: "sign", name: nameOf(who.writer), as: t("gm.p.minutes") }] };
}
/** A later sheet: what was wrong and what is right, in the words of whoever writes it; the first one stays as it was signed. */
export function writeNext(w: Writing, e: Evening, draft: string | null, no: number, who: { leader: string | null; writer: string | null }, on: string): Written {
  const { t, f } = w;
  const nameOf = (id: string | null) => str(e.people.get(id ?? "")?.["name"]) ?? "…";
  const note = notesOf(draft).get("0") ?? null;
  return {
    head: [{ kind: "club", text: str(e.rules.club["club_name"]) ?? "" }, { kind: "title", text: t("gm.p.sheet", { no: no + 1, day: f.date(String(e.meeting["starts_at"])) }) }],
    parts: [{ item: {}, no: "0", note, missing: note === null, blocks: [...(note === null ? [] : [{ kind: "text" as const, text: note }]), { kind: "text", text: t("gm.p.stays", { day: f.dayYear(on) }) }] }],
    signs: [{ kind: "sign", name: nameOf(who.leader), as: t("gm.p.inChair") }, { kind: "sign", name: nameOf(who.writer), as: t("gm.p.minutes") }],
  };
}
