/** A club's whole list of members, in on one page: the file, its columns, the check, and then all of it at once. */
import { useMemo, useState, type ReactNode } from "react";

import "./import.css";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Facts, Next, NextTo, Shirt, Sum, Way } from "../../components/club.tsx";
import { useEvery, useKept } from "../../components/saving.tsx";
import { Loading, NotRead, Refused } from "../../components/States.tsx";
import { Btn, Go, Icon, Say } from "../../components/ui.tsx";
import { fromCents } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { dayIn } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { imports, otherwise, readClub, StillUsed, UnderWay, type BringIn, type Club, type Import as OneImport, type Step } from "../../staff/ports/import.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Line, Office, Part, To, ToBtn } from "../office/parts.tsx";
import { BackSheet, Before, Late } from "./Before.tsx";
import { Ask, Faults, linesText, SumsOut } from "./Check.tsx";
import { Columns } from "./Columns.tsx";
import { clear, desk, find, put, start, stop, undo, useDesk, type After, type List, type Work } from "./desk.ts";
import { check, type Checked } from "./logic/check.ts";
import { guess, leftOut, ownHeadings } from "./logic/fields.ts";
import { forecast, type Forecast } from "./logic/forecast.ts";
import { planPrint } from "./logic/plan.ts";
import { EmptyOne, Take } from "./Take.tsx";

interface Read { all: OneImport[]; club: Club; /** One that stopped halfway, on its way in or out. */ half: OneImport | null }
async function read(port: StaffPort): Promise<Read> {
  const all = await imports(port);
  const half = all.find((i) => i.state === "writing" || i.state === "undoing") ?? null;
  return { all, half, club: await readClub(port, half?.id ?? null) };
}

export default function Import({ port }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  useState(() => find(port.me().id));
  const work = useDesk((d) => d.work);
  const busy = work.is === "in" || work.is === "out";
  const now = useKept(useAsync(() => read(port), [port, version]));
  // Somebody else's list: looked at again until it is in.
  useEvery(15_000, () => { if (!busy && now.status === "ready" && now.value.half?.busy === true) changed(); });
  if (work.is === "in" || work.is === "out") return <Working work={work} />;
  if (work.is === "cut") return <Cut work={work} port={port} />;
  if (now.status === "loading") return <Office title={t("import.title")}><Loading /></Office>;
  if (now.status === "error") return <Office title={t("import.title")}><NotRead error={now.error} onRetry={now.reload} /></Office>;
  if (work.is === "done") return <Done work={work} port={port} />;
  return <Desk port={port} read={now.value} gone={work.is === "gone" ? work.people : null} />;
}

function useWords(): BringIn["words"] {
  const { t } = useI18n();
  return { run: t("import.word.run"), open: t("import.word.open"), free: t("import.word.free") };
}
function Desk({ port, read, gone }: { port: StaffPort; read: Read; gone: number | null }) {
  const { t, gap, comma } = useI18n();
  const f = useFormat();
  const list = useDesk((d) => d.list);
  const loose = useDesk((d) => d.loose);
  const words = useWords();
  const { club, all, half } = read;
  const [back, setBack] = useState<OneImport | null>(null);
  const [differs, setDiffers] = useState(false);
  const sheet = list?.sheet;
  // One that stopped is worked out as on the day it began: ages and reminders move on, and it would no longer be the same list.
  const asOf = half?.state === "writing" ? dayIn(half.at, port.zone()) : today(port);
  const checked = useMemo(() => (list === null ? null : check(list.sheet, list, club.there, { today: asOf, yearStart: club.yearStart, currency: port.currency(), words: { comma, credit: (cents) => t("import.word.credit", { m: f.money(cents / 100) }), member: t("import.word.member") } })), [list, club, asOf, port, t, comma, f]);
  const ahead = useMemo(() => (checked === null ? null : forecast(club.fees, checked, club.next, club.kinds, club.departments)), [checked, club]);
  const same = useMemo(() => half?.state === "writing" && checked !== null && planPrint(checked.plan) === half.plan, [half, checked]);
  const take = (name: string, sheet: List["sheet"], print: string) => {
    const { map, asks } = guess(sheet.heads, sheet.rows, club.there.departments, ownHeadings((x) => t(`import.field.${x}`)));
    put({ of: port.me().id, name, sheet, print, map, asks, edits: {}, ways: {}, answers: {} });
    desk.set({ work: { is: "none" } });
    setDiffers(false);
  };
  const sheets = back === null ? null : <BackSheet port={port} one={back} onClose={() => setBack(null)} />;
  const told = gone === null ? null : <Say tone="pos" icon="check" title={t("import.gone", { n: gone })}>{t("import.goneSub")}</Say>;
  const before = <Before list={all} onBack={setBack} />;

  // Somebody is at it, or somebody's list stopped halfway: that comes first, for whoever looks.
  if (half !== null && half.busy && !half.mine)
    return <Office title={t("import.title")}><Say tone="info" icon="hourglass" title={t("import.other.title", { who: half.by, n: half.people })} act={<Btn icon="refresh-cw" onClick={changed}>{t("import.other.look")}</Btn>}>{t("import.other.say")}</Say></Office>;
  const halfway = half === null ? null : (
    <Say tone="warn" icon="hourglass" title={t(half.state === "undoing" ? "import.half.out" : "import.half.in", { n: half.people, d: f.when(half.at) })} act={<span className="row wrap"><Btn icon="undo-2" onClick={() => void undo(port, half.id, half.people)}>{t(half.state === "undoing" ? "import.half.finish" : "import.half.back")}</Btn></span>}>
      {half.state === "undoing" ? null : t(same ? "import.half.same" : list === null ? "import.half.file" : "import.half.differs")}
    </Say>
  );

  if (list === null || sheet === undefined || checked === null)
    return (
      <Office title={t("import.title")} say={t("import.lead")}>
        {told}
        {halfway}
        {half?.state === "undoing" ? null : <Take onTake={take} />}
        {before}
        {sheets}
      </Office>
    );

  const { count, questions } = checked;
  const another = <Btn onClick={clear}>{t("import.file.another")}</Btn>;
  const earlier = all.find((i) => i.state === "done" && i.sheet === list.print);
  if (count.members === 0 && count.here > 0)
    return (
      <Office title={t("import.title")}>
        {told}
        <Say tone="pos" icon="check" title={earlier === undefined ? t("import.twice.all") : t("import.twice.title", { d: f.dayYear(earlier.doneAt ?? earlier.at) })} act={<span className="row wrap">{differs ? null : <Btn onClick={() => setDiffers(true)}>{t("import.twice.show")}</Btn>}<Btn onClick={clear}>{t("import.twice.other")}</Btn></span>}>
          {earlier === undefined ? t("import.twice.same") : t("import.twice.say", { n: new Set(checked.here.map((h) => h.id)).size })}{count.out > 0 ? `${gap}${t("import.twice.out", { n: count.out })}` : ""}
        </Say>
        {checked.sumsOut.length === 0 ? null : <Part title={t("import.sums.title")} small><SumsOut sums={checked.sumsOut} /><p className="mut" style={{ paddingTop: 12 }}>{t("import.sums.keep")}</p></Part>}
        {differs ? <Otherwise port={port} checked={checked} /> : null}
        {before}
        {sheets}
      </Office>
    );

  const named = list.map.includes("last") || list.map.includes("name");
  const waiting = questions.filter((q) => !q.answered);
  const asked = Object.keys(list.asks).length;
  const homes = questions.find((q) => q.kind === "homes");
  const others = questions.filter((q) => q.kind !== "homes");
  const known = list.map.filter((x) => x !== null).length;
  const left = leftOut(sheet.heads, sheet.rows, list.map).length;
  const alone = checked.faults.find((x) => x.kind === "child_alone")?.cases.length ?? 0;
  const after: After = {
    payers: count.payers, homes: checked.plan.homes.length, mandates: checked.plan.mandates.length, open: checked.plan.open.length, openSum: checked.plan.open.flatMap((o) => o.lines).reduce((n, l) => n + l.cents, 0),
    credits: checked.faults.find((x) => x.kind === "credit" && x.way === "note")?.cases.length ?? 0, alone, sumsOut: checked.sumsOut,
  };
  const go = !named || count.members === 0 || (half !== null && !same) ? null : waiting.length + asked > 0 ? (
    <Next icon="arrow-down" line={t("import.go.before")} onPress={() => { const at = document.getElementById(asked > 0 ? "im-cols" : waiting[0]!.kind === "homes" ? "im-homes" : "im-ask"); at?.scrollIntoView({ block: "center" }); at?.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true }); }}>{t("import.go.questions", { n: waiting.length + asked })}</Next>
  ) : (
    <Next line={t("import.go.noMail")} onPress={() => void start(port, list, checked.plan, after, words)}>{same ? t("import.go.on") : t("import.go.in", { n: count.members })}</Next>
  );
  const step = (no: number, title: string, right: ReactNode, body: ReactNode, id?: string) => <Part id={id} title={<><span className="im-no">{no}</span>{title}</>} right={right}>{body}</Part>;
  return (
    <Office
      className="shirted im"
      form
      title={<Shirt hollow name={t("import.name")} no={String(count.fine)} size={190} />}
      say={<>{t("import.say.fine", { n: count.fine })}{gap}{count.look > 0 ? t("import.say.look", { n: count.look }) : null}{gap}{count.out > 0 ? t("import.say.out", { n: count.out }) : null}</>}
      note={<><Icon name="pencil" size={20} /><span>{t("import.say.nothing")}</span></>}
      side={
        <Facts rows={[
          [t("import.count.fine"), <b key="f">{count.fine}</b>], [t("import.count.look"), <b key="l">{count.look}</b>], [t("import.count.out"), <b key="o">{count.out}</b>],
          ...(count.left > 0 ? [[t("import.count.left"), <b key="g">{count.left}</b>] as const] : []), ...(count.here > 0 ? [[t("import.count.here"), <b key="h">{count.here}</b>] as const] : []),
          ...(count.merged > 0 ? [[t("import.count.merged"), <b key="m">{count.merged}</b>] as const] : []), ...(count.payers > 0 ? [[t("import.count.payers"), <b key="p">{count.payers}</b>] as const] : []),
        ]} />
      }
      act={go === null ? undefined : <>{go}{minutesFor(count.members) > 1 ? <p className="sm">{t("import.in.long", { n: minutesFor(count.members) })}{gap}{t("import.go.long")}</p> : null}<p className="sm">{t("import.go.away")}</p></>}
    >
      {told}
      {halfway}
      {loose ? <Say tone="warn" icon="circle-alert" title={t("import.loose")} /> : null}
      {named ? null : <Say tone="danger" icon="circle-alert" title={t("import.noNames")}>{t("import.noNamesDo")}</Say>}
      {homes === undefined || !named ? null : <div id="im-homes"><Ask question={homes} list={list} /></div>}
      {step(1, t("import.file.title"), null, (
        <>
          <div className="row wrap im-file"><Icon name="file-text" size={24} /><b className="grow"><bdi>{list.name}</bdi></b><span>{t("import.file.rows", { n: count.rows })}</span>{another}</div>
          <EmptyOne />
        </>
      ))}
      {step(2, t("import.col.title"), <span>{left === 0 ? t("import.col.all", { n: known }) : t("import.col.some", { n: known, of: known + left })}</span>, <Columns list={list} />, "im-cols")}
      {!named ? null : step(3, t("import.check.title"), <span>{t("import.check.first")}</span>, (
        <>
          <Faults checked={checked} list={list} club={club} />
          {others.length === 0 ? null : <div id="im-ask">{others.map((q) => <Ask key={q.kind} question={q} list={list} sums={checked.sumsOut} />)}</div>}
        </>
      ))}
      {ahead === null || !named || count.members === 0 ? null : <Ahead ahead={ahead} port={port} />}
      {before}
      {sheets}
    </Office>
  );
}

/** What the fee sheet will make of the list, beside what the list says: seen now, not when the bills are out. */
function Ahead({ ahead, port }: { ahead: Forecast; port: StaffPort }) {
  const words = useI18n();
  const { t } = words;
  const f = useFormat();
  const [all, setAll] = useState(false);
  const money = (cents: number) => f.money(cents / 100);
  const fees = mayOpen(port.me(), port, "fees") ? <ToBtn view="fees">{t("import.ahead.toFees")}</ToBtn> : null;
  return (
    <Part title={t("import.ahead.title")} small>
      <div className="col" style={{ gap: 12, paddingTop: 14 }}>
        {!ahead.ready ? <><Line icon="info">{t("import.ahead.none")}</Line>{fees}</> : (
          <>
            <p>{t("import.ahead.say", { n: ahead.bills, m: money(ahead.total) })}</p>
            {ahead.list === null ? null : ahead.differs.length === 0 ? <Line icon="check">{t("import.ahead.same", { m: money(ahead.list) })}</Line> : (
              <>
                <Line icon="circle-alert">{t("import.ahead.differs", { n: ahead.differs.length, a: money(ahead.list), b: money(ahead.same) })}</Line>
                <ul className="im-differs">
                  {(all ? ahead.differs : ahead.differs.slice(0, 5)).map((d) => <li key={d.lines.join()}><span className="ln">{t("import.ahead.line", { l: linesText(d.lines, words) })}</span><span>{t("import.ahead.list")} <Sum of={fromCents(d.list)} /></span><span>{t("import.ahead.sheet")} <Sum of={fromCents(d.sheet)} /></span></li>)}
                </ul>
                {ahead.differs.length > 5 ? <p><Btn kind="quiet" onClick={() => setAll(!all)}>{all ? t("import.check.fewer") : t("import.check.more", { n: ahead.differs.length - 5 })}</Btn></p> : null}
                <p className="mut">{t("import.ahead.which")}</p>
              </>
            )}
          </>
        )}
      </div>
    </Part>
  );
}
/** Whoever is here already, and what the list says otherwise of them: to be changed one by one, by somebody who knows. */
function Otherwise({ port, checked }: { port: StaffPort; checked: Checked }) {
  const { t } = useI18n();
  const found = useAsync(() => otherwise(port, checked.here), [port, checked]);
  if (found.status === "loading") return <Loading />;
  if (found.status === "error") return <NotRead error={found.error} onRetry={found.reload} />;
  if (found.value.length === 0) return <Line icon="check">{t("import.twice.none")}</Line>;
  const open = mayOpen(port.me(), port, "member");
  return (
    <Part title={t("import.twice.differs", { n: found.value.length })} small>
      <ul className="im-other">
        {found.value.slice(0, 200).map((o) => (
          <li key={o.id}>
            <span className="ln">{o.line}</span>
            <b>{open && o.member !== null ? <To view="member" rest={o.member}><bdi>{o.name}</bdi></To> : <bdi>{o.name}</bdi>}</b>
            <span className="grow">{o.what.map((w) => <span key={w.said} style={{ display: "block" }}>{t("import.twice.one", { f: t(`import.field.${w.said}`), a: w.here ?? "–", b: w.list })}</span>)}</span>
          </li>
        ))}
      </ul>
      <p className="mut" style={{ paddingTop: 12 }}>{t("import.twice.kept")}</p>
    </Part>
  );
}

/** Adminium takes three hundred requests a minute from one person: that, not the server, sets the pace. Two thousand took 11 to 13 minutes. */
const minutesFor = (people: number): number => Math.round((people * 0.36) / 60);
const STEPS: readonly Step[] = ["people", "households", "members", "mandates", "accounts", "open"];
function Working({ work }: { work: Extract<Work, { is: "in" | "out" }> }) {
  const { t, gap } = useI18n();
  const out = work.is === "out";
  const [done, of] = out ? [work.done, work.of] : [work.at?.done ?? 0, work.at?.of ?? 0];
  const no = out ? 0 : Math.max(0, STEPS.indexOf(work.at?.step ?? "people"));
  const title = out ? t("import.out.title") : t("import.in.title", { n: work.people });
  const minutes = out ? 0 : minutesFor(work.people);
  return (
    <Office title={title} say={t(out ? "import.out.say" : "import.in.say")}>
      <div className="col" style={{ gap: 28, maxWidth: 900 }}>
        {out ? null : <div className="im-way"><Way label={t("import.in.steps")} now={no} steps={STEPS.map((s) => ({ name: t(`import.step.${s}`) }))} /></div>}
        <div className="im-bar" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={Math.max(1, of)} aria-valuenow={done}><span style={{ inlineSize: `${String(of === 0 ? 2 : Math.max(2, Math.round((done / of) * 100)))}%` }} /></div>
        <p role="status"><b>{of === 0 ? t("import.in.begins") : out ? t("import.out.of", { n: done, of }) : t("import.in.of", { what: t(`import.step.${STEPS[no]!}`), n: done, of })}</b></p>
        <p>{minutes > 1 ? `${t("import.in.long", { n: minutes })}${gap}` : ""}{t("import.in.leave")}</p>
        {out ? null : work.stopping ? <p className="row"><Icon name="hourglass" /><span>{t("import.in.stopping")}</span></p> : <p><Btn icon="x" onClick={stop}>{t("import.in.stop")}</Btn></p>}
      </div>
    </Office>
  );
}
/** The line broke, or Adminium said no. What is in stays in, under its own number: going on makes nothing twice. */
function Cut({ work, port }: { work: Extract<Work, { is: "cut" }>; port: StaffPort }) {
  const { t } = useI18n();
  const words = useWords();
  const leave = () => { desk.set({ work: { is: "none" } }); changed(); };
  const { error } = work;
  if (error instanceof UnderWay) return <Office title={t("import.title")}><Say tone="info" icon="hourglass" title={t("import.other.title", { who: error.other.by, n: error.other.people })} act={<Btn onClick={leave}>{t("import.other.look")}</Btn>}>{t("import.other.say")}</Say></Office>;
  if (error instanceof StillUsed) return <Office title={t("import.title")}><Late why={error.why} port={port} /><p><Btn icon="arrow-left" onClick={leave}>{t("common.back")}</Btn></p></Office>;
  const on = () => void (work.way === "in" ? start(port, work.again.list, work.again.plan, work.again.after, words) : undo(port, work.import_, work.people));
  const id = work.import_;
  return (
    <Office title={t(work.way === "in" ? "import.cut.in" : "import.cut.out")} say={t(work.way === "in" ? (id === null ? "import.cut.none" : "import.cut.say") : "import.cut.sayOut")} act={<Next icon="refresh-cw" onPress={on}>{t("import.go.on")}</Next>}>
      <Refused error={error} />
      {work.way === "in" && work.at !== null ? <Line icon="hourglass">{t("import.in.of", { what: t(`import.step.${work.at.step}`), n: work.at.done, of: work.at.of })}</Line> : null}
      {work.way === "out" ? null : id === null ? <p><Btn icon="arrow-left" onClick={leave}>{t("common.back")}</Btn></p> : <p><Btn icon="undo-2" onClick={() => void undo(port, id, work.again.plan.members.length)}>{t("import.half.back")}</Btn></p>}
    </Office>
  );
}
function Done({ work, port }: { work: Extract<Work, { is: "done" }>; port: StaffPort }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const [back, setBack] = useState(false);
  const { import_: one, after } = work;
  const may = (view: "setup" | "runs" | "members") => mayOpen(port.me(), port, view);
  return (
    <Office
      className="shirted im"
      title={<Shirt name={t("import.name")} no={String(one.people)} size={190} />}
      say={t("import.done.say", { n: one.people })}
      note={<><Icon name="mail-x" size={20} /><span>{t("import.done.noMail")}</span></>}
      side={<Facts rows={[...(after.payers > 0 ? [[t("import.count.payers"), <b key="p">{after.payers}</b>] as const] : []), [t("import.done.homes"), <b key="h">{after.homes}</b>], [t("import.done.mandates"), <b key="m">{after.mandates}</b>]]} />}
      act={may("setup") ? <NextTo line={t("import.done.line")} href={hrefOf("setup", null)} onGo={() => goStaff("setup")}>{t("import.done.setup")}</NextTo> : undefined}
    >
      <Part title={t("import.done.next")} small>
        <div className="col" style={{ gap: 14, paddingTop: 14 }}>
          {after.open === 0 ? null : <Line icon="wallet">{t("import.done.open", { n: after.open, m: f.money(after.openSum / 100), run: t("import.word.run") })}{gap}{may("runs") ? <Go href={hrefOf("runs", null)} onGo={() => goStaff("runs")}>{t("nav.runs")}</Go> : null}</Line>}
          {after.credits === 0 ? null : <Line icon="sticky-note">{t("import.done.credits", { n: after.credits })}</Line>}
          {after.alone === 0 ? null : <Line icon="circle-alert">{t("import.done.alone", { n: after.alone })}</Line>}
          <Line icon="repeat">{t("import.done.fees")}</Line>
          <Line icon="undo-2">{t("import.go.away")}</Line>
        </div>
        <p className="row wrap" style={{ paddingTop: 20 }}>{may("members") ? <ToBtn view="members">{t("import.late.go")}</ToBtn> : null}<Btn icon="undo-2" onClick={() => setBack(true)}>{t("import.back.do")}</Btn><Btn icon="file-up" onClick={clear}>{t("import.twice.other")}</Btn></p>
      </Part>
      {after.sumsOut.length === 0 ? null : <Part title={t("import.sums.title")} small><SumsOut sums={after.sumsOut} /><p style={{ paddingTop: 12 }}>{t("import.sums.keep")}</p></Part>}
      {back ? <BackSheet port={port} one={one} onClose={() => setBack(false)} /> : null}
    </Office>
  );
}
