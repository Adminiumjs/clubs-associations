/**
 * One meeting, from its first plan to the day: what is on the agenda, who has to be told and by when, and afterwards the proof
 * of who was invited, how and when. The page says what is still missing before it can go out; it never lets it go too late.
 */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Day, Facts, Next, NextTo, StateChip } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Chip, Empty, Go, Say, Table, TextField } from "../../components/ui.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { byId, num, str, yes, type Row } from "../../data/rows.ts";
import { instantIn, timeIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { finds } from "../../lib/names.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { agendaOf, dayOf, everybody, invite, isPosted, letterInstead, lettersOf, mailsGo, missingIn, motionsOf, move, NotYet as Refusal, planOf, posted, proofsOf, rulesOf, toldId, type Letter, type Plan, type Proof, type Rules } from "../../staff/ports/meetings.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { Going, Head, NotYet, Sect, useRows, useStay } from "../money/parts.tsx";
import { Agenda } from "./Agenda.tsx";
import { ItemSheet } from "./ItemSheet.tsx";
import { MeetingLetter } from "./Letters.tsx";
import { lastCall, lastForMotions, type CallRules } from "./logic/days.ts";
import { questionsOpen } from "./logic/rights.ts";
import { Motions } from "./Motions.tsx";
import { ListPaper, MeetingPage, Printing, Rule, Trouble } from "./parts.tsx";
import { MoveSheet } from "./PlanSheet.tsx";
import { Questions } from "./Questions.tsx";

interface Read { meeting: Row; rules: Rules; plan: Plan | null; items: Row[]; motions: Row[]; offices: Row[]; people: Map<string, Row>; list: Row[]; proofs: Map<string, Proof>; mails: boolean }
async function readMeeting(port: StaffPort, id: string): Promise<Read | null> {
  const meeting = await port.row("meetings", id);
  if (meeting === null) return null;
  const rules = await rulesOf(port);
  const planned = meeting["state"] === "planned";
  const on = today(port);
  const [club, items, motions, offices, people, list, proofs, mails] = await Promise.all([
    planned ? everybody(port, rules) : null, agendaOf(port, id), motionsOf(port, id), port.rows("offices"), port.rows("people"),
    port.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: id }] }), planned ? new Map<string, Proof>() : proofsOf(port, id), mailsGo(port, rules.club),
  ]);
  return { meeting, rules, plan: club === null ? null : planOf(club, rules, dayOf(port, meeting), on, port), items, motions, offices, people: byId(people), list, proofs, mails };
}
export default function Meeting({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const read = useRows(() => readMeeting(port, rest ?? ""), [port, rest]);
  const back = () => goStaff("meetings");
  if (read.status !== "ready") return <NotYet title={t("nav.meeting")} read={read} />;
  if (read.value === null) return <MeetingPage title={t("nav.meeting")} shown onBack={back}><Empty act={<Btn onClick={back}>{t("nav.meetings")}</Btn>}>{t("gm.gone")}</Empty></MeetingPage>;
  return read.value.plan === null ? <Called port={port} read={read.value} /> : <Planned port={port} read={read.value} plan={read.value.plan} />;
}
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

function MeetingFacts({ port, meeting }: { port: StaffPort; meeting: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Facts rows={[
      [t("gm.f.day"), <b key="d"><Day>{dayOf(port, meeting).slice(0, 4) === today(port).slice(0, 4) ? f.day(String(meeting["starts_at"])) : f.dayYear(String(meeting["starts_at"]))}</Day></b>],
      [t("gm.f.time"), <b key="t"><Day>{f.time(String(meeting["starts_at"]))}</Day></b>],
      ...(meeting["way"] === "online" ? [] : [[t("gm.f.place"), <b key="p"><bdi>{str(meeting["place"]) ?? t("common.notSaid")}</bdi></b>] as const]),
      [t("gm.f.online"), <b key="o">{t(`gm.online.${String(meeting["way"]) as "hall" | "both" | "online"}`)}</b>],
    ]} />
  );
}
/** How the last day was worked out, in one sentence. */
export function HowCounted({ rules, letters }: { rules: CallRules; letters: boolean }) {
  const { t, gap } = useI18n();
  return <Rule>{t(rules.clear ? "gm.how.whole" : "gm.how.plain", { n: rules.days })}{letters ? `${gap}${t(rules.arrives ? "gm.how.arrives" : "gm.how.sent", { n: rules.postDays })}` : ""}{gap}{t("gm.how.statutes")}</Rule>;
}

// ── before anybody was told ──
function Planned({ port, read, plan }: { port: StaffPort; read: Read; plan: Plan }) {
  const { t, rich, list, gap } = useI18n();
  const f = useFormat();
  const { meeting, rules, items, people } = read;
  const id = String(meeting["id"]);
  const saving = useSaving();
  const [done, setDone] = useState<{ done: number; of: number } | null>(null);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [moving, setMoving] = useState(false);
  useStay(saving.busy);
  const open = questionsOpen(rules.vote);
  const missing = missingIn(items);
  const all = plan.list.length;
  const may = port.me().can("meetings", "update");
  const settings = port.me().can("settings", "update");
  const left = Math.round((Date.parse(plan.day) - Date.parse(plan.today)) / 86_400_000);
  const day = <Day>{f.day(plan.last.last)}</Day>;
  const go = () => void saving.run(async () => {
    try {
      await invite(port, id, setDone);
      tell(t("gm.invited", { n: all }));
    } finally {
      setDone(null);
      changed();
    }
  });
  const shift = () => void saving.run(async () => {
    await move(port, rules, meeting, { starts_at: instantIn(plan.move!, timeIn(String(meeting["starts_at"]), port.zone()), port.zone()) });
    tell(t("gm.movedTo", { day: f.day(plan.move!) }));
    changed();
  });
  const act: ReactNode = !may ? undefined
    : saving.busy && done !== null ? <Going done={done.done} of={done.of} />
    : open > 0 ? <Next icon="arrow-down" line={t("gm.act.questions")} onPress={() => scrollTo("gm-questions")}>{t("gm.act.left", { n: open })}</Next>
    : items.length === 0 ? <Next icon="plus" line={t("gm.act.noItems")} onPress={() => setEdit("new")}>{t("gm.addItem")}</Next>
    : missing.length > 0 ? <Next icon="arrow-down" line={t("gm.act.wording")} onPress={() => scrollTo("gm-items")}>{t("gm.act.texts", { n: missing.length })}</Next>
    : plan.move !== null ? <Next busy={saving.busy} line={t("gm.act.newDay", { n: rules.call.days })} onPress={shift}>{t("gm.act.moveTo", { day: f.dayMonth(plan.move) })}</Next>
    : !read.mails && plan.mails > 0 ? (settings ? <NextTo href={hrefOf("settings", "mails")} onGo={() => goStaff("settings", "mails")} line={t("gm.act.noMail")}>{t("gm.act.toMails")}</NextTo> : undefined)
    : <Next busy={saving.busy} line={rich("gm.act.by", { day, n: rules.call.days })} onPress={go}>{t("gm.act.invite", { n: all })}</Next>;
  const under = open > 0 || (!read.mails && plan.mails > 0) || items.length === 0 || missing.length > 0 || plan.move !== null || !may ? null : (
    <>
      {plan.last.mail !== null && plan.last.post !== null && plan.last.mail !== plan.last.post ? <p>{rich("gm.act.twoDays", { post: <b><Day>{f.day(plan.last.post)}</Day></b>, mail: <b><Day>{f.day(plan.last.mail)}</Day></b> })}</p> : null}
      <p>{t(plan.mails > 0 ? "gm.act.locked" : "gm.act.lockedPost")}</p>
      {plan.minutes.list > 1 ? <p>{t("gm.act.takes", { n: plan.minutes.list })}</p> : null}
      {plan.minutes.mails > 5 ? <p>{t("gm.act.mailsTake", { n: plan.minutes.mails })}</p> : null}
    </>
  );
  return (
    <MeetingPage title={t("nav.meeting")} onBack={() => goStaff("meetings")} side={<><MeetingFacts port={port} meeting={meeting} />{may ? <Btn wide icon="pencil" disabled={saving.busy} onClick={() => setMoving(true)}>{t("gm.change")}</Btn> : null}</>} next={act} more={under}>
      <Head name={str(meeting["title"])} no={all} hollow note={t("gm.nobodyYet")}>
        {open > 0 ? t("gm.head.open", { n: all }) : rich("gm.head.plan", { n: all, ways: list([...(plan.mails > 0 ? [t("gm.head.mails", { n: plan.mails })] : []), ...(plan.letters > 0 ? [t(plan.mails > 0 ? "gm.head.letters" : "gm.head.getLetters", { n: plan.letters })] : [])]), votes: t("gm.head.votes", { n: plan.votes }) })}
      </Head>
      <Trouble saving={saving}>{saving.error instanceof Refusal ? t(`gm.refused.${saving.error.why}`) : undefined}</Trouble>
      {read.list.length > 0 && !saving.busy ? <Say tone="warn" icon="hourglass">{t("gm.half", { done: read.list.length, of: all })}</Say> : null}
      {open > 0 ? <Questions port={port} rules={rules} may={settings} /> : plan.move !== null ? (
        <Say tone="danger" icon="circle-x" title={t("gm.tooLate", { day: f.day(plan.day) })}>{left < 0 ? t("gm.inThePast") : plan.midnight ? rich("gm.tooLateTonight", { last: day }) : left === 0 ? rich("gm.tooLateNow", { days: rules.call.days, last: day }) : rich("gm.tooLateToday", { today: <Day>{f.day(plan.today)}</Day>, n: left, days: rules.call.days, last: day })}</Say>
      ) : !read.mails && plan.mails > 0 ? <Say tone="warn" icon="mail-x" title={t("gm.mailsOff")}>{t(settings ? "gm.mailsOffSay" : "gm.mailsOffBoard")}</Say> : null}
      {open === 0 && plan.unknown.length > 0 ? <Say tone="info" icon="circle-help" title={t("gm.unknown", { n: plan.unknown.length })}>{t("gm.unknownSay", { names: list(plan.unknown.slice(0, 4).map((l) => str(people.get(String(l.member["person_id"]))?.["name"]) ?? "–")) })}{plan.unknown.length > 4 ? `${gap}${t("gm.andMore", { n: plan.unknown.length - 4 })}` : ""}</Say> : null}
      <Agenda port={port} items={items} edit={may && !saving.busy} onEdit={setEdit} />
      <Motions port={port} meeting={meeting} motions={read.motions} items={items} offices={read.offices} people={people} last={plan.motions} />
      <HowCounted rules={rules.call} letters={plan.letters > 0} />
      {edit === null ? null : <ItemSheet port={port} meeting={id} item={edit === "new" ? null : edit} offices={read.offices} onClose={() => setEdit(null)} />}
      {moving ? <MoveSheet port={port} meeting={meeting} onClose={() => setMoving(false)} /> : null}
    </MeetingPage>
  );
}

// ── everybody was told ──
type Paper = { letters: Letter[] } | "list";
function Called({ port, read }: { port: StaffPort; read: Read }) {
  const { t, rich, list: join, gap } = useI18n();
  const f = useFormat();
  const { meeting, rules, items, people, proofs } = read;
  const saving = useSaving();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [printed, setPrinted] = useState(false);
  const [moving, setMoving] = useState(false);
  const day = dayOf(port, meeting);
  const on = today(port);
  const state = String(meeting["state"]);
  const invited = state === "invited";
  const off = state === "called_off";
  const list = read.list.filter((r) => str(r["invited_how"]) !== null);
  const post = list.filter((r) => r["invited_how"] === "post");
  const mail = list.length - post.length;
  const letters = invited || off ? lettersOf(list, people) : [];
  // Letters keep their own last day: a mail that failed today may be too late by post.
  const lastPost = lastCall(day, rules.call, { mail: false, post: true }).last;
  const failed = invited ? list.filter((r) => r["invited_how"] === "mail" && proofs.get(toldId(r))?.state === "failed") : [];
  const nameOf = (id: unknown) => str(people.get(String(id))?.["name"]) ?? "–";
  const firsts = list.map((r) => str(r["invited_on"])?.slice(0, 10)).filter((d): d is string => d !== undefined).sort();
  const may = port.me().can("meetings", "update");
  const instead = () => void saving.run(async () => { await letterInstead(port, failed); changed(); });
  const sent = () => void saving.run(async () => { await posted(port, letters, on); setPrinted(false); tell(t("gm.lettersPosted")); changed(); });
  const print = () => setPaper({ letters });
  const open = letters.length > 0 && may;
  const act: ReactNode = open ? (
    printed ? <Next busy={saving.busy} icon="check" line={t("gm.act.printed")} onPress={sent}>{t("gm.act.posted")}</Next>
      : <Next icon="printer" line={t(off ? "gm.act.lettersOff" : "gm.act.noAddress", { n: letters.length })} onPress={print}>{t("gm.act.print", { n: letters.length })}</Next>
  ) : invited ? <NextTo href={hrefOf("meetingday", String(meeting["id"]))} onGo={() => goStaff("meetingday", String(meeting["id"]))} line={<Day>{f.day(String(meeting["starts_at"]))}</Day>}>{t(day <= on ? "gm.next.today" : "gm.act.door")}</NextTo>
    : off ? undefined : <NextTo href={hrefOf("minutes", String(meeting["id"]))} onGo={() => goStaff("minutes", String(meeting["id"]))}>{t("gm.act.minutes")}</NextTo>;
  const more: ReactNode = may && (open || invited) ? (
    <>
      {!open ? null : printed ? <Btn wide icon="printer" onClick={print}>{t("gm.act.printAgain")}</Btn> : <Btn wide icon="check" busy={saving.busy} onClick={sent}>{t("gm.act.posted")}</Btn>}
      {invited ? <Btn wide onClick={() => setMoving(true)}>{t("gm.offOrMove")}</Btn> : null}
    </>
  ) : undefined;
  const how = (r: Row): ReactNode => {
    const to = toldId(r);
    return <>{t(`gm.by.${String(r["invited_how"]) as "mail" | "post" | "both"}`)}{to === String(r["person_id"]) ? null : <span className="mut"> {rich("gm.by.to", { name: nameOf(to) })}</span>}</>;
  };
  const when = (r: Row): string => {
    const proof = proofs.get(toldId(r));
    if (r["invited_how"] === "post") return isPosted(r) ? f.day(String(r["posted_on"])) : t("gm.toPrint");
    return proof?.at != null ? f.when(proof.at) : str(r["invited_on"]) === null ? "–" : f.day(String(r["invited_on"]));
  };
  const chip = (r: Row): ReactNode => {
    if (r["invited_how"] === "post") return isPosted(r) ? <Chip tone="pos" icon="check">{t("gm.c.posted")}</Chip> : <Chip icon="mail">{t("gm.c.letter")}</Chip>;
    const s = proofs.get(toldId(r))?.state;
    return s === "sent" ? <Chip tone="pos" icon="check">{t("gm.c.sent")}</Chip> : s === "failed" ? <Chip tone="danger" icon="mail-x">{t("gm.c.failed")}</Chip> : <Chip tone="info" icon="hourglass">{t("gm.c.waiting")}</Chip>;
  };
  const rows = [...list].sort((a, b) => (num(a["member_no"]) ?? 1e9) - (num(b["member_no"]) ?? 1e9));
  return (
    <MeetingPage title={t("nav.meeting")} onBack={() => goStaff("meetings")} side={<><MeetingFacts port={port} meeting={meeting} />{invited ? null : <p><StateChip of="meetings" state={state} /></p>}</>}
      next={act} more={more}>
      <Head name={str(meeting["title"])} no={list.length} icon="mail-check" note={t("gm.kept")}>
        {rich("gm.head.called", { n: list.length, day: firsts[0] === undefined ? t("gm.toPrint") : <Day>{f.day(firsts[0])}</Day>, ways: join([...(mail > 0 ? [t("gm.head.gotMails", { n: mail })] : []), ...(post.length > 0 ? [t(letters.length > 0 && invited ? "gm.head.getLetters" : "gm.head.gotLetters", { n: post.length })] : [])]) })}
      </Head>
      <Trouble saving={saving} />
      {off ? <Say tone="danger" icon="ban" title={t("gm.offTitle")}>{str(meeting["why"])}</Say> : null}
      {failed.length === 0 ? null : <Say tone="danger" icon="mail-x" title={t("gm.failed", { n: failed.length })} act={may ? <Btn busy={saving.busy} icon="mail" onClick={instead}>{t("gm.letterInstead")}</Btn> : undefined}>{join([...new Set(failed.map((r) => nameOf(r["person_id"])))].slice(0, 6))}{failed.length > 6 ? `${gap}${t("gm.andMore", { n: failed.length - 6 })}` : ""}</Say>}
      {invited && letters.length > 0 && on > lastPost && day > on && letters.some((l) => l.rows.some((r) => str(r["invited_on"]) === null)) ? <Say tone="danger" icon="clock-alert" title={t("gm.postLate", { day: f.day(lastPost) })}>{t("gm.postLateSay")}</Say> : null}
      <Agenda port={port} items={items} edit={false} locked={!off} />
      <Motions port={port} meeting={meeting} motions={read.motions} items={items} offices={read.offices} people={people} last={lastForMotions(day, rules.call)} />
      <Invited rows={rows} name={(r) => nameOf(r["person_id"])} how={how} when={when} chip={chip} onPrint={() => setPaper("list")} />
      {moving ? <MoveSheet port={port} meeting={meeting} onClose={() => setMoving(false)} /> : null}
      {paper === null ? null : (
        <Printing onDone={() => { if (paper !== "list") setPrinted(true); setPaper(null); }}>
          {paper === "list" ? <ListPaper size={25} label={t("gm.who")} club={str(rules.club["club_name"]) ?? ""} title={t("gm.whoPaper", { title: str(meeting["title"]) ?? "" })} say={t("gm.whoPaperSay", { day: f.when(String(meeting["starts_at"])), n: list.length, on: f.dayYear(on) })} heads={[t("gm.h.no"), t("gm.h.name"), t("gm.h.how"), t("gm.h.when"), ""]} rows={rows.map((r) => ({ key: String(r["id"]), cells: [str(r["member_no"]), <b key="n">{nameOf(r["person_id"])}</b>, how(r), when(r), chip(r)] }))} />
            : paper.letters.map((l) => <MeetingLetter key={String(l.rows[0]!["id"])} club={rules.club} meeting={meeting} items={items} letter={l} people={people} on={on} by={port.me().name} again={l.rows.every((r) => str(r["invited_on"]) !== null)} votes={(r) => (!yes(r["has_vote"]) ? "none" : toldId(r) !== String(r["person_id"]) && rules.vote.parents === true ? "parent" : "own")} />)}
        </Printing>
      )}
    </MeetingPage>
  );
}
const FEW = 5;
/** Who was told, how and when; all of them on a press, and then found by a name. */
function Invited({ rows, name, how, when, chip, onPrint }: { rows: readonly Row[]; name: (r: Row) => string; how: (r: Row) => ReactNode; when: (r: Row) => string; chip: (r: Row) => ReactNode; onPrint: () => void }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const [typed, setTyped] = useState("");
  const found = typed.trim() === "" ? rows : rows.filter((r) => finds(typed, name(r), r["member_no"]));
  return (
    <Sect title={t("gm.who")} right={<Btn icon="printer" onClick={onPrint}>{t("gm.printList")}</Btn>}>
      {all ? <div style={{ paddingBottom: 14, maxWidth: 420 }}><TextField label={t("gm.d.find")} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} /></div> : null}
      <div className="gm-proof"><Table label={t("gm.who")} heads={[{ label: t("gm.h.name") }, { label: t("gm.h.how") }, { label: t("gm.h.when") }, { label: <span className="gm-vh">{t("gm.h.state")}</span>, end: true }]} rows={(all ? found : found.slice(0, FEW)).map((r) => ({ key: String(r["id"]), cells: [<b key="n"><bdi>{name(r)}</bdi></b>, how(r), <Day key="w">{when(r)}</Day>, chip(r)] }))} /></div>
      {all || rows.length <= FEW ? null : <Btn style={{ marginTop: 14 }} onClick={() => setAll(true)}>{t("gm.showAll", { n: rows.length })}</Btn>}
    </Sect>
  );
}
export const ToMeeting = ({ id, children }: { id: string; children: ReactNode }) => <Go href={hrefOf("meeting", id)} onGo={() => goStaff("meeting", id)}>{children}</Go>;
