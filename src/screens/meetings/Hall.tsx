/**
 * In the hall: one page for each item, with its question in large. Hands or ballots are counted by people; here the three numbers
 * are typed, and the page says at once what they make. Who voted how is asked nowhere and kept nowhere.
 */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Next, Shirt } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, classes, Go, Say, TextArea } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { close, correct, dayOf, inForce, takesOffice, TooMany, traceOf, Already, type Typed } from "../../staff/ports/meetings.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { Sect, useRows } from "../money/parts.tsx";
import { Ballot, countOf, DigitField, lineOf } from "./Ballot.tsx";
import { ItemSheet } from "./ItemSheet.tsx";
import { castOf, faultOf, isPassed, neededOf, type Count, type Needs } from "./logic/count.ts";
import { lastForMotions } from "./logic/days.ts";
import { votesHere } from "./logic/door.ts";
import { fromText } from "./logic/sheet.ts";
import { restOf, type DayProps } from "./MeetingDay.tsx";
import { Ask, isVote, MeetingPage, Rule, Trouble } from "./parts.tsx";

export const countIn = (r: Row): Count => ({ yes: num(r["yes"]) ?? 0, no: num(r["no"]) ?? 0, abstained: num(r["abstained"]) ?? 0 });
export const needsIn = (r: Row): Needs => (r["needs"] === "two_thirds" || r["needs"] === "three_quarters" ? r["needs"] : "simple");
export const castIn = (r: Row): number => castOf(countIn(r), yes(r["abstentions"]));
/** Worked out here from the three numbers, as Adminium works it out from the same: the page does not wait for it. */
export const passedIn = (r: Row): boolean => isPassed(needsIn(r), countIn(r), yes(r["abstentions"]));
const nameIn = (people: ReadonlyMap<string, Row>, r: Row): string => str(people.get(idOf(r["elected_id"]) ?? "")?.["name"]) ?? "–";
export const roundOf = (r: Row): number => num(r["round"]) ?? 1;
export const resultsOf = (results: readonly Row[], item: Row): Row[] => inForce(results).filter((r) => String(r["agenda_item_id"]) === String(item["id"])).sort((a, b) => roundOf(a) - roundOf(b) || (num(b["yes"]) ?? 0) - (num(a["yes"]) ?? 0));
/** Several stood on one ballot: the votes against one of them are votes for the others, and nobody said no. */
export const rivals = (r: Row, results: readonly Row[]): boolean => idOf(r["elected_id"]) !== null && results.some((x) => x !== r && idOf(x["elected_id"]) !== null && String(x["elected_id"]) !== String(r["elected_id"]) && String(x["agenda_item_id"]) === String(r["agenda_item_id"]) && roundOf(x) === roundOf(r));
/** What an item came to, for the list beside it. */
export function shortOf(t: T, item: Row, results: readonly Row[], heard: boolean): string | null {
  const own = resultsOf(results, item);
  if (own.length === 0) return !isVote(item) && heard ? t("gm.v.heard") : null;
  const last = own.filter((r) => roundOf(r) === roundOf(own.at(-1)!));
  const best = last[0]!;
  return t(last.length > 1 ? "gm.v.shortOf" : "gm.v.short", { yes: num(best["yes"]) ?? 0, cast: castIn(best) });
}

export function Hall({ port, desk, state, evening, id, item, top }: DayProps & { item: Row; top: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  const { items, results, rules, meeting, people } = evening;
  const here = votesHere(desk.seats(state));
  const at = num(item["position"]) ?? 1;
  const next = items.find((i) => (num(i["position"]) ?? 0) > at);
  const own = resultsOf(results, item);
  const [again, setAgain] = useState(false);
  const [fix, setFix] = useState<Row | null>(null);
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState(false);
  const [motion, setMotion] = useState<Row | null>(null);
  const saving = useSaving();
  const motions = useRows(() => (rules.full ? port.rows("motions", { where: [{ column: "meeting_id", op: "eq", value: id }, { column: "state", op: "eq", value: "urgent" }] }) : Promise.resolve([])), [port, id]);
  const offices = useRows(() => port.rows("offices"), [port]);
  const far = Math.max(at, ...items.filter((i) => resultsOf(results, i).length > 0).map((i) => num(i["position"]) ?? 0));
  const go = (n?: number) => goStaff("meetingday", restOf(id, n));
  const last = own.length === 0 ? 0 : roundOf(own.at(-1)!);
  const voting = isVote(item) && (own.length === 0 || again);
  const closed = meeting["state"] !== "invited";
  const back = () => (closed ? goStaff("minutes", id) : go());
  const onward = closed ? <Next line={t("nav.minutes")} onPress={back}>{t("gm.v.toMinutes")}</Next> : next === undefined ? <Next icon="check" line={t("gm.v.allDone")} onPress={() => setEnding(true)}>{t("gm.v.end")}</Next>
    : <Next line={t("gm.itemNo", { n: String(next["position"]) })} onPress={() => go(num(next["position"]) ?? 1)}>{str(next["title"])}</Next>;
  const more = closed ? null : (
    <>
        <Btn wide icon="users-round" onClick={() => go()}>{t("gm.v.toDoor")}</Btn>
        {rules.full ? <Btn wide kind="quiet" icon="plus" onClick={() => setAdding(true)}>{t("gm.lateItem")}</Btn> : null}
        {next === undefined ? null : <Btn wide kind="quiet" onClick={() => setEnding(true)}>{t("gm.v.end")}</Btn>}
      </>
  );
  const side = (
    <nav className="gm-side" aria-label={t("gm.v.items")}>
      <h2 className="gm-side-h">{t("gm.v.here", { n: here })}</h2>
      <ol>
        {items.map((i) => {
          const n = num(i["position"]) ?? 0;
          const short = shortOf(t, i, results, n < far);
          return (
            <li key={String(i["id"])}>
              <Go href={hrefOf("meetingday", restOf(id, n))} onGo={() => go(n)} className={classes(n === at && "now")} {...(n === at ? { "aria-current": "step" as const } : {})}>
                <b>{n}</b><span><bdi>{str(i["title"])}</bdi>{short === null ? null : <><br /><span className="u">{short}</span></>}</span>
              </Go>
            </li>
          );
        })}
      </ol>
    </nav>
  );
  const head = <p className={classes("gm-item", !isVote(item) && "alone")}><b className="n">{t("gm.itemNo", { n: String(at) })}</b>{isVote(item) ? <><span className="n">, </span><bdi>{str(item["title"])}</bdi></> : null}</p>;
  const accept = (r: Row, accepted: boolean) => void saving.run(async () => { await takesOffice(port, String(r["id"]), accepted); changed(); });
  const open = motions.status === "ready" && !closed ? motions.value : [];
  const until = lastForMotions(dayOf(port, meeting), rules.call);
  const inTime = (m: Row) => until !== null && String(m["received_on"]).slice(0, 10) <= until;
  const extra = (
    <>
      {open.map((m) => (
        <Say key={String(m["id"])} tone="info" icon="gavel" title={t(inTime(m) ? "gm.v.inTime" : "gm.v.urgent", { title: str(m["title"]) ?? "" })} act={<div className="row wrap" style={{ gap: 8 }}><Btn icon="check" onClick={() => setMotion(m)}>{t("gm.v.urgentYes")}</Btn><Btn busy={saving.busy} onClick={() => void saving.run(async () => { await port.update("motions", String(m["id"]), { state: "not_taken", why: t("gm.v.urgentWhy") }, undefined, { state: "urgent" }); changed(); })}>{t("gm.v.urgentNo")}</Btn></div>}>{t(inTime(m) ? "gm.v.inTimeSay" : "gm.v.urgentSay")}</Say>
      ))}
      {adding ? <ItemSheet port={port} rules={rules} meeting={id} item={null} offices={[]} late onClose={() => setAdding(false)} /> : null}
      {motion === null ? null : <ItemSheet port={port} rules={rules} meeting={id} item={null} motion={motion} offices={[]} late onClose={() => setMotion(null)} />}
      {ending ? <EndSheet evening={evening} onClose={() => setEnding(false)} onEnd={async () => { if (!(await desk.settled())) throw new TypeError("offline"); await close(port, rules, meeting); changed(); goStaff("minutes", id); }} /> : null}
      {fix === null ? null : <Correct port={port} rules={rules} item={item} result={fix} rival={rivals(fix, own) ? nameIn(people, fix) : null} onClose={() => setFix(null)} />}
    </>
  );
  if (voting) return <Ballot port={port} desk={desk} evening={evening} item={item} offices={offices.status === "ready" ? offices.value : []} here={here} round={last + 1} before={own} head={head} side={side} more={more} top={top} extra={extra} onBack={back} onDone={() => { setAgain(false); void desk.refresh(); changed(); }} />;

  if (!isVote(item)) return (
    <MeetingPage title={t("gm.itemNo", { n: String(at) })} onBack={back} top={top} side={side} next={onward} more={more}>
      {extra}
      <Trouble saving={saving} />
      <div>
        {head}
        <h2 className="gm-q">{str(item["title"])}</h2>
        <p className="gm-talk">{t("gm.v.talk")}</p>
      </div>
      {str(item["text"]) === null ? null : <TextOf item={item} />}
    </MeetingPage>
  );

  const shown = own.filter((r) => roundOf(r) === last);
  const best = shown[0]!;
  const won = shown.find(passedIn);
  const election = item["kind"] === "election" && idOf(best["elected_id"]) !== null;
  const main = won ?? best;
  const c = countIn(main);
  const cast = castIn(main);
  const several = shown.length > 1;
  const nameOf = (r: Row) => nameIn(people, r);
  const old = shown.flatMap((r) => traceOf(results, r).map((was) => ({ was, r })));
  return (
    <MeetingPage title={t("gm.itemNo", { n: String(at) })} onBack={back} top={top} side={side} next={election && won === undefined ? <Next line={t("gm.v.nobody")} onPress={() => setAgain(true)}>{t("gm.v.runoff")}</Next> : onward} more={<>{shown.length === 1 && !(election && won === undefined) ? <Btn wide onClick={() => setFix(main)}>{t("gm.v.correct")}</Btn> : null}{more}</>}>
      {extra}
      <Trouble saving={saving} />
      <div>
        {head}
        <div className="gm-count big">
          <Shirt name={t(won !== undefined ? (election ? "gm.v.elected" : "gm.v.passed") : election ? "gm.v.notElected" : "gm.v.notPassed")} no={String(c.yes)} size={270} hollow={won === undefined} />
          <span className="of">{t(several ? "gm.v.ofVotes" : "gm.v.ofYes", { n: cast })}</span>
        </div>
        <p className="gm-line">{election ? <b><bdi>{nameOf(main)}</bdi>. </b> : null}{t(`gm.v.share.${needsIn(main)}`, { n: neededOf(needsIn(main), cast) })} {t(several ? "gm.v.onlyAbs" : "gm.v.others", { no: c.no, abstained: c.abstained })} {t(yes(main["abstentions"]) ? "gm.v.absCount" : "gm.v.absNot")}</p>
      </div>
      <div className="rule" style={{ paddingTop: 16 }}>
        {several ? (
          <ul className="rows">{shown.map((r) => <li key={String(r["id"])} className="row wrap"><b className="grow"><bdi>{nameOf(r)}</bdi></b><span>{t("gm.v.votes", { n: num(r["yes"]) ?? 0 })}</span><Btn kind="quiet" aria-label={t("gm.v.correctOf", { name: nameOf(r) })} onClick={() => setFix(r)}>{t("gm.v.correct")}</Btn></li>)}</ul>
        ) : <p className="gm-asked"><bdi>{str(main["question"])}</bdi></p>}
        {item["kind"] === "statutes" ? <><Quotes item={item} />{won === undefined ? null : <p className="mut">{t("gm.v.register")}</p>}</> : null}
        {yes(main["by_ballot"]) ? <p className="mut">{t("gm.v.wasSecret")}</p> : null}
        {old.length === 0 ? null : <ul className="col mut" style={{ gap: 4, paddingTop: 10 }}>{old.map(({ was, r }) => { const x = countIn(was); return <li key={String(was["id"])}>{several ? t("gm.v.beforeOf", { name: nameOf(r), yes: x.yes }) : t("gm.v.before", { yes: x.yes, no: x.no, abstained: x.abstained })}{str(r["correct_why"]) === null ? null : ` ${str(r["correct_why"])!}`}</li>; })}</ul>}
      </div>
      {election && won !== undefined ? <Accepts row={won} name={nameOf(won)} busy={saving.busy} onSay={(v) => accept(won, v)} /> : null}
      {own.some((r) => roundOf(r) < last) ? <Sect small title={t("gm.v.earlier")}><ul className="rows rule">{own.filter((r) => roundOf(r) < last).map((r) => <li key={String(r["id"])} className="row wrap"><span className="grow"><bdi>{str(r["question"])}</bdi></span><b>{rivals(r, own) ? t("gm.v.votes", { n: countIn(r).yes }) : lineOf(t, countIn(r))}</b></li>)}</ul></Sect> : null}
      {election && won === undefined ? null : <p><Btn kind="quiet" icon="rotate-ccw" onClick={() => setAgain(true)}>{t("gm.v.again")}</Btn></p>}
      <p className="mut">{t("gm.v.written", { time: f.time(String(main["created_at"] ?? new Date(port.now()).toISOString())) })}</p>
    </MeetingPage>
  );
}
function Accepts({ row, name, busy, onSay }: { row: Row; name: string; busy: boolean; onSay: (v: boolean) => void }) {
  const { t } = useI18n();
  const said = row["accepted"];
  if (said === null || said === undefined) return <Say tone="warn" icon="hand" title={t("gm.v.asks", { name })} act={<div className="row wrap" style={{ gap: 8 }}><Btn icon="check" busy={busy} onClick={() => onSay(true)}>{t("gm.v.accepts")}</Btn><Btn busy={busy} onClick={() => onSay(false)}>{t("gm.v.declines")}</Btn></div>}>{t("gm.v.asksSay")}</Say>;
  return <p className="row" style={{ gap: 9 }}><b>{t(yes(said) ? "gm.v.accepted" : "gm.v.declined", { name })}</b><Btn kind="quiet" busy={busy} onClick={() => onSay(!yes(said))}>{t("gm.i.change")}</Btn></p>;
}
const Quotes = ({ item }: { item: Row }) => <>{fromText(str(item["text"]) ?? "").map((b, i) => ("text" in b ? <p key={i} className={b.kind === "quote" ? "gm-quote" : "sm mut"}><bdi>{b.text}</bdi></p> : null))}</>;
export const TextOf = ({ item }: { item: Row }) => <div className="rule col gm-textof"><Quotes item={item} /></div>;

function EndSheet({ evening, onEnd, onClose }: { evening: DayProps["evening"]; onEnd: () => Promise<void>; onClose: () => void }) {
  const { t, list } = useI18n();
  const saving = useSaving();
  const without = evening.items.filter((i) => isVote(i) && resultsOf(evening.results, i).length === 0);
  return (
    <Ask title={t("gm.v.endTitle")} go={t("gm.v.end")} saving={saving} onGo={() => void saving.run(onEnd)} onClose={onClose}>
      {without.length === 0 ? null : <Say tone="warn" icon="circle-alert" title={t("gm.v.endWithout", { n: without.length })}>{list(without.map((i) => `${String(i["position"])} ${str(i["title"]) ?? ""}`))}</Say>}
      <p>{t("gm.v.endSay")}</p>
    </Ask>
  );
}
/** The wrong number stays readable under the right one, with the reason. */
export function Correct({ port, rules, item, result, rival, onClose }: { port: DayProps["port"]; rules: DayProps["evening"]["rules"]; item: Row; result: Row; /** Whose votes these are, where others stood too. */ rival: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const was = countIn(result);
  const [v, setV] = useState({ yes: String(was.yes), no: String(was.no), abstained: String(was.abstained) });
  const [why, setWhy] = useState("");
  const typed = countOf(v);
  const here = num(result["votes_here"]);
  const fault = faultOf(typed, here ?? Number.MAX_SAFE_INTEGER);
  const same = typed.yes === was.yes && typed.no === was.no && typed.abstained === was.abstained;
  const go = () => void saving.run(async () => {
    const t0: Typed = { item, question: String(result["question"]), yes: typed.yes!, no: typed.no!, abstained: typed.abstained!, needs: needsIn(result), secret: yes(result["by_ballot"]), elected: idOf(result["elected_id"]), accepted: result["accepted"] === null || result["accepted"] === undefined ? null : yes(result["accepted"]), round: roundOf(result) };
    await correct(port, rules, result, t0, why.trim());
    tell(t("gm.v.corrected"));
    changed();
    onClose();
  });
  return (
    <Ask title={t("gm.v.correct")} go={t("gm.v.correctGo")} saving={saving} off={fault !== null || same || (rules.full && why.trim() === "")} onGo={go} onClose={onClose}>
      {saving.error instanceof TooMany ? <Say tone="danger" icon="circle-x">{t("gm.v.over", { all: (typed.yes ?? 0) + (typed.no ?? 0) + (typed.abstained ?? 0), n: saving.error.here })}</Say> : saving.error instanceof Already ? <Say tone="warn" icon="users-round">{t("gm.v.already", { count: lineOf(t, countIn(saving.error.row)) })}</Say> : null}
      <p>{rival === null ? t("gm.v.correctSay", { yes: was.yes, no: was.no, abstained: was.abstained }) : t("gm.v.correctSayOf", { name: rival, yes: was.yes })}</p>
      <div className="gm-digits">{(["yes", "no", "abstained"] as const).map((k) => <DigitField key={k} label={rival === null || k === "abstained" ? t(`gm.v.${k}`) : k === "yes" ? rival : t("gm.v.notFor")} value={v[k]} onChange={(x) => setV((old) => ({ ...old, [k]: x }))} />)}</div>
      {fault === "over" ? <p className="bad">{t("gm.v.over", { all: typed.yes! + typed.no! + typed.abstained!, n: here ?? 0 })}</p> : fault === null ? <p>{t(isPassed(needsIn(result), typed as Count, yes(result["abstentions"])) ? "gm.v.isPassed" : "gm.v.isNot")}</p> : null}
      {rules.full ? <TextArea label={t("gm.v.correctWhy")} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /> : null}
      <Rule>{t("gm.v.correctRule")}</Rule>
    </Ask>
  );
}
