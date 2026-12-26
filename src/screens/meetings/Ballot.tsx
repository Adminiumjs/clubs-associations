/** Counting: the three numbers of a question, or the votes of everybody who stands for an office. */
import { useRef, useState, type ReactNode } from "react";

import { Next } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Field, IconBtn, Say, TextField, Tick } from "../../components/ui.tsx";
import { idOf, str, wordsIn, type Row } from "../../data/rows.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { Already, TooMany, writeElection, writeResult, type Evening } from "../../staff/ports/meetings.ts";
import { kept, keepHere } from "../money/parts.tsx";
import type { Desk } from "./desk.ts";
import { castOf, electionOf, faultOf, isPassed, neededOf, quorumOf, type Count } from "./logic/count.ts";
import { votesOf } from "./logic/door.ts";
import { countIn, passedIn, roundOf, TextOf } from "./Hall.tsx";
import { FindSomebody, MeetingPage, needsOf, Rule, Trouble } from "./parts.tsx";

const digits = (s: string): number | null => (/^\d{1,5}$/.test(s) ? Number(s) : null);
export const countOf = (v: { yes: string; no: string; abstained: string }) => ({ yes: digits(v.yes), no: digits(v.no), abstained: digits(v.abstained) });
export const lineOf = (t: T, c: Count): string => t("gm.v.line", { yes: c.yes, no: c.no, abstained: c.abstained });
export const DigitField = ({ label, value, onChange, ...rest }: { label: ReactNode; value: string; onChange: (v: string) => void; "data-first"?: boolean }) => (
  <Field label={label}>{(p) => <input className="gm-digit" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={value} onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))} {...rest} {...p} />}</Field>
);

interface Props { port: StaffPort; desk: Desk; evening: Evening; item: Row; offices: readonly Row[]; here: number; round: number; /** What stands there from the ballots before. */ before: readonly Row[]; head: ReactNode; side: ReactNode; more: ReactNode; top: ReactNode; extra: ReactNode; onBack: () => void; onDone: () => void }
const EMPTY = { yes: "", no: "", abstained: "" };
export function Ballot(props: Props) {
  const { port, desk, evening, item, offices, here, round, before, head, side, more, top, extra, onBack, onDone } = props;
  const { t, rich, locale, gap, comma } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const form = useRef<HTMLDivElement>(null);
  const { rules, people } = evening;
  const needs = needsOf(item);
  const election = item["kind"] === "election";
  const key = `ballot-${String(item["id"])}-${String(round)}`;
  const standing = (): string[] => {
    const saved = kept<{ list: string[] }>(key, { list: [] }).list;
    if (saved.length > 0 || !election) return saved;
    // Nobody had more than half: whoever was in front stands again.
    const last = before.filter((r) => roundOf(r) === round - 1 && idOf(r["elected_id"]) !== null);
    if (last.length === 0 || last.some(passedIn)) return [];
    const again = electionOf(last.map((r) => ({ id: idOf(r["elected_id"])!, votes: countIn(r).yes }))).again;
    return again.length > 0 ? again : last.map((r) => idOf(r["elected_id"])!);
  };
  const [who, setWho] = useState<string[]>(standing);
  const [v, setV] = useState(EMPTY);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [secret, setSecret] = useState(false);
  const [accepts, setAccepts] = useState(false);
  const [wording, setWording] = useState<string | null>(null);
  const set = (list: string[]) => { setWho(list); keepHere(key, list.length === 0 ? null : { list }); };
  const nameOf = (id: string) => str(people.get(id)?.["name"]) ?? "–";
  const office = offices.find((o) => String(o["id"]) === String(item["office_id"]));
  const until = str(item["until_on"])?.slice(0, 10);
  const asks = (id: string): string => {
    const more = round > 1 ? `${gap}${t("gm.v.ballot", { n: round })}` : "";
    const post = office === undefined ? null : wordsIn(office["name"], locale);
    return (post === null ? t("gm.v.askItem", { name: nameOf(id), title: str(item["title"]) ?? "" }) : until === undefined ? t("gm.v.askOffice", { name: nameOf(id), office: post }) : t("gm.v.askUntil", { name: nameOf(id), office: post, year: until.slice(0, 4) })) + more;
  };
  const asked = str(item["question"]) ?? t(item["kind"] === "statutes" ? "gm.v.askStatutes" : "gm.v.askTitle", { title: str(item["title"]) ?? "" });
  const several = election && who.length > 1;
  const question = several ? t("gm.v.askWho", { title: str(item["title"]) ?? "" }) + (round > 1 ? `${gap}${t("gm.v.ballot", { n: round })}` : "") : election && who.length === 1 ? asks(who[0]!) : (wording ?? asked);

  // ── what was typed, and what it makes ──
  const typed = countOf(v);
  const per = who.map((id) => ({ id, votes: digits(votes[id] ?? "") }));
  const sum = several ? { yes: per.some((p) => p.votes === null) ? null : per.reduce((n, p) => n + p.votes!, 0), no: typed.no, abstained: typed.abstained } : typed;
  const fault = faultOf(sum, here);
  const all = (sum.yes ?? 0) + (sum.no ?? 0) + (sum.abstained ?? 0);
  const count = fault === null || fault === "over" ? (sum as Count) : null;
  const abstentions = rules.vote.abstentions;
  const cast = count === null ? 0 : castOf(count, abstentions);
  const out = several && count !== null ? electionOf(per.map((p) => ({ id: p.id, votes: p.votes! })), count.no, count.abstained, abstentions) : null;
  const passed = count !== null && !several && isPassed(needs, count, abstentions);
  const need = quorumOf(rules.vote.quorum, votesOf(desk.seats(desk.store.get())));
  const settledNot = saving.error instanceof TypeError;

  const write = () => {
    if (fault !== null) {
      const fields = [...(form.current?.querySelectorAll<HTMLInputElement>(".gm-digit") ?? [])];
      return (fields.find((x) => x.value === "") ?? fields[0])?.focus();
    }
    return void saving.run(async () => {
      // The count is held against the list as Adminium has it: what the door still holds goes first.
      if (!(await desk.settled())) throw new TypeError("offline");
      const same = { item, needs: election ? "simple" as const : needs, secret, round };
      if (several) await writeElection(port, rules, per.map((p) => ({ ...same, question: asks(p.id), yes: p.votes!, no: sum.yes! + sum.no! - p.votes!, abstained: sum.abstained!, elected: p.id })));
      else await writeResult(port, rules, { ...same, question, ...(typed as Count), elected: election ? who[0]! : null, accepted: election && accepts ? true : null });
      keepHere(key, null);
      onDone();
    });
  };
  const says = fault === "empty" ? "gm.v.typeAll" : fault === "none" ? "gm.v.noVotes" : fault === "over" ? "gm.v.countAgain" : null;
  const act = (
    <Next icon={fault === null ? "check" : "arrow-down"} busy={saving.busy} onPress={write} line={says !== null ? t(says) : several ? (out!.elected === null ? t("gm.v.nobody") : t("gm.v.isElected", { name: nameOf(out!.elected) })) : election && passed ? (accepts ? t("gm.v.nameAccepts", { name: nameOf(who[0]!) }) : t("gm.v.isElected", { name: nameOf(who[0]!) })) : t(passed ? "gm.v.isPassed" : "gm.v.isNot")}>{t("gm.v.write")}</Next>
  );
  const needWho = election && who.length === 0;
  return (
    <MeetingPage title={t("gm.itemNo", { n: String(item["position"]) })} onBack={onBack} top={top} side={side} next={needWho ? undefined : act} more={more}>
      {extra}
      {settledNot ? <Say tone="danger" icon="wifi-off" title={t("gm.v.noLine")}>{t("gm.v.noLineSay")}</Say> : saving.error instanceof TooMany ? <Say tone="danger" icon="circle-x">{t("gm.v.over", { all, n: saving.error.here })}</Say>
        : saving.error instanceof Already ? <Say tone="warn" icon="users-round" act={<Btn onClick={onDone}>{t("gm.changedShow")}</Btn>}>{t("gm.v.already", { count: lineOf(t, countIn(saving.error.row)) })}</Say> : <Trouble saving={saving} />}
      <div className="gm-ballot" ref={form}>
        {head}
        {needWho ? <h2 className="gm-q">{t("gm.v.whoStands")}</h2> : wording !== null && !election ? <TextField label={t("gm.i.question")} value={wording} maxLength={1000} onChange={(e) => setWording(e.target.value)} /> : <h2 className="gm-q"><bdi>{question}</bdi></h2>}
        {needWho || several ? null : (
          <>
            <div className="gm-digits">{(["yes", "no", "abstained"] as const).map((k) => <DigitField key={k} label={t(`gm.v.${k}`)} value={v[k]} onChange={(x) => setV((old) => ({ ...old, [k]: x }))} />)}</div>
            <Made count={count} fault={fault} here={here} all={all} cast={cast} needed={neededOf(needs, cast)} abstentions={abstentions} />
          </>
        )}
        {several ? (
          <>
            <ul className="gm-cands">
              {per.map((p) => <li key={p.id}><b className="grow"><bdi>{nameOf(p.id)}</bdi></b><DigitField label={<span className="gm-vh">{t("gm.v.votesFor", { name: nameOf(p.id) })}</span>} value={votes[p.id] ?? ""} onChange={(x) => setVotes((old) => ({ ...old, [p.id]: x }))} /><IconBtn quiet icon="x" label={t("gm.v.standsNot", { name: nameOf(p.id) })} onClick={() => set(who.filter((x) => x !== p.id))} /></li>)}
              {(["no", "abstained"] as const).map((k) => <li key={k}><span className="grow">{t(k === "no" ? "gm.v.forNobody" : "gm.v.abstained")}</span><DigitField label={<span className="gm-vh">{t(k === "no" ? "gm.v.forNobody" : "gm.v.abstained")}</span>} value={v[k]} onChange={(x) => setV((old) => ({ ...old, [k]: x }))} /><span style={{ width: 44 }} /></li>)}
            </ul>
            {fault === "over" ? <p className="bad gm-line" role="status">{t("gm.v.over", { all, n: here })}</p> : out === null ? null : <p className="gm-line" role="status">{out.elected === null ? rich("gm.v.needRunoff", { n: out.needed, cast: out.cast, names: out.again.map(nameOf).join(comma) }) : rich("gm.v.hasMore", { name: nameOf(out.elected), n: out.needed, cast: out.cast })}{all < here && fault === null ? <>{gap}{t("gm.v.less", { n: here - all })}</> : null}</p>}
          </>
        ) : null}
        {election && who.length === 1 && passed && fault === null ? <Tick on={accepts} onChange={setAccepts} label={t("gm.v.nameAccepts", { name: nameOf(who[0]!) })} /> : null}
        {election ? (
          <div className="gm-who">
            <FindSomebody people={people} not={who} label={t(who.length === 0 ? "gm.v.find" : "gm.v.oneMore")} onPick={(p) => { set([...who, String(p["id"])]); setV(EMPTY); setAccepts(false); }} />
            {who.length === 1 ? <p><Btn kind="quiet" onClick={() => set([])}>{t("gm.v.standsNot", { name: nameOf(who[0]!) })}</Btn></p> : null}
          </div>
        ) : null}
      </div>
      {need !== null && here < need ? <Say tone="danger" icon="circle-alert" title={t("gm.d.tooFew", { n: need })}>{t("gm.v.tooFewSay")}</Say> : null}
      {needWho ? null : <div className="col" style={{ gap: 8 }}><Tick on={secret} onChange={setSecret} label={t("gm.v.secret")} />{secret ? <p className="gm-secret">{t("gm.v.secretSay")}</p> : null}</div>}
      {item["kind"] === "decision" ? <Rule>{t("gm.v.concerned")}</Rule> : election ? <Rule>{t("gm.v.half")}</Rule> : null}
      {str(item["text"]) === null ? null : <TextOf item={item} />}
      {!election && wording === null ? <p><Btn kind="quiet" icon="pencil" onClick={() => setWording(asked)}>{t("gm.v.reword")}</Btn></p> : null}
      <p className="mut">{t("gm.v.now", { n: here, time: f.time(new Date(port.now()).toISOString()) })}</p>
    </MeetingPage>
  );
}
function Made({ count, fault, here, all, cast, needed, abstentions }: { count: Count | null; fault: ReturnType<typeof faultOf>; here: number; all: number; cast: number; needed: number; abstentions: boolean }) {
  const { t, rich, gap } = useI18n();
  if (fault === "over") return <p className="bad gm-line" role="status">{t("gm.v.over", { all, n: here })}</p>;
  if (count === null) return null;
  return (
    <p className="gm-line" role="status">
      {rich("gm.v.makes", { yes: count.yes, cast, needed })}{gap}{count.abstained > 0 ? t(abstentions ? "gm.v.absIn" : "gm.v.absOut", { cast, all }) : null}{all < here ? <>{gap}{t("gm.v.less", { n: here - all })}</> : null}
    </p>
  );
}
