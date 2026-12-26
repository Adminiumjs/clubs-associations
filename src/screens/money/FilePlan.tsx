/** Before there is a file: everything the bank would look at is checked here, and one press freezes it. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Go, Say, TextField, Tick } from "../../components/ui.tsx";
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { fileDays, fileMoment, LINES_IN_A_FILE } from "../../sepa/index.ts";
import { cents, lettersPosted, makeFiles, moveDue, NoAnswer, openForFile, tellAnew } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff } from "../../staff/state.ts";
import { Checked, FileSteps, FileSums } from "./FileSteps.tsx";
import { clubAccount, installOf, newDay, readyFor, type Apart, type Raised } from "./logic/file.ts";
import { LettersOf } from "./Letters.tsx";
import { BigDay, Ends, Going, Head, MoneyPage, nameOf, namesOf, NotYet, Sect, useRows, useStay } from "./parts.tsx";
import { RunWay } from "./steps.tsx";

const WHY = { account: "mo.file.newAccount", notice: "mo.file.shortNotice", unsent: "mo.file.unsent", letter: "mo.file.letter" } as const satisfies Record<Apart["why"], string>;
export function FilePlan({ port, asked }: { port: StaffPort; asked: { run?: string; due?: string } }) {
  const { t, rich, list } = useI18n();
  const f = useFormat();
  const read = useRows(async () => {
    // The club as it stands now, not as it was when this page was opened: money goes into this account.
    const club = (await port.rows("settings"))[0] ?? {};
    const [ready, account, who] = await Promise.all([readyFor(port, asked), clubAccount(port, club), namesOf(port)]);
    return { club, ready, account, who };
  }, [port, asked.run, asked.due]);
  const saving = useSaving();
  const [sure, setSure] = useState(false);
  const [tried, setTried] = useState(false);
  const [quiet, setQuiet] = useState<"looking" | "unknown" | "changed" | null>(null);
  const [letters, setLetters] = useState(false);
  const [posting, setPosting] = useState<Apart | null>(null);
  const [moving, setMoving] = useState<{ done: number; of: number } | null>(null);
  useStay(saving.busy);
  if (read.status !== "ready") return <NotYet title={t("nav.bankfile")} read={read} />;
  const { club, ready, account, who } = read.value;
  const title = t("nav.bankfile");
  const back = () => (asked.run === undefined ? goStaff("bankfile", "all") : goStaff("run", asked.run));
  const to = (rest: string) => ({ href: hrefOf("bankfile", rest), onGo: () => goStaff("bankfile", rest) });
  const file = ready?.files[0];
  if (ready === null || ready.bills.length + ready.apart.length + ready.unfit.length === 0)
    return (
      <MoneyPage title={title} onBack={back} act={file === undefined ? undefined : <NextTo {...to(String(file["id"]))} line={t("mo.after.fileThere")}>{t("mo.after.openFile")}</NextTo>}>
        <Head name={title} no={num(file?.["count"]) ?? 0} hollow={file === undefined} icon="info" note={t("mo.file.nothingMoves")}>{t(file === undefined ? "mo.file.empty" : "mo.file.already")}</Head>
        {ready === null || ready.others.length === 0 ? null : <ul className="mo-rows">{ready.others.map((o) => <li key={o.due}><Go className="grow" {...to(`due-${o.due}`)}>{t("mo.files.for", { d: f.day(o.due) })}</Go><Sum of={o.total / 100} /></li>)}</ul>}
      </MoneyPage>
    );
  const { due, bills, total, apart, raised, unfit, people, written } = ready;
  const days = fileDays(due);
  const moment = fileMoment(due, today(port));
  // A letter that may still be in time today keeps its day.
  const toMove = (some: readonly Apart[]) => some.filter((a) => a.due !== due);
  const move = (list: readonly Apart[]) => async () => {
    const some = toMove(list);
    let done = 0;
    for (const day of new Set(some.map((a) => a.due))) {
      const mine = some.filter((a) => a.due === day).map((a) => a.bill);
      await moveDue(port, mine, day, (n) => setMoving({ done: done + n, of: some.length }));
      done += mine.length;
    }
    setMoving(null);
  };
  const make = () => {
    if (account.before !== null && !sure) return setTried(true);
    void saving.run(async () => {
      setQuiet(null);
      const newest = (await port.rows("settings"))[0] ?? {};
      if (["creditor_iban", "creditor_name", "creditor_id"].some((c) => String(newest[c] ?? "") !== String(club[c] ?? ""))) {
        setSure(false);
        setQuiet("changed");
        return changed();
      }
      // Asked once more: what was paid or changed since this page was read is not debited.
      const still = new Set((await openForFile(port, due)).map((b) => String(b["id"])));
      const now = bills.filter((b) => still.has(String(b["id"])));
      try {
        const files = await makeFiles(port, due, now, { lead: ready.run === null ? t("nav.fees") : String(ready.run["title"]), install: installOf(club), ...(ready.run === null ? {} : { run: String(ready.run["id"]) }), onSilence: () => setQuiet("looking") });
        // Only now, so that nobody hears of a second day for a file that was never made.
        if (toMove(apart).length > 0) await move(apart)();
        changed();
        if (files[0] !== undefined) goStaff("bankfile", String(files[0]["id"]));
      } catch (error) {
        if (!(error instanceof NoAnswer)) throw error;
        setQuiet("unknown");
      }
    });
  };
  const next = newDay(port);
  const allLate = bills.map((bill): Apart => ({ bill, why: "notice", since: due, due: next })).concat(apart.map((a) => ({ ...a, due: a.due > next ? a.due : next })));
  const late = () => void saving.run(async () => { await move(allLate)(); changed(); goStaff("bankfile", `due-${next}`); });
  const onlyMove = () => void saving.run(async () => { await move(apart)(); changed(); });
  const raise = (r: Raised) => void saving.run(async () => { await tellAnew(port, r.bill, r.due); changed(); });
  const byLetter = apart.filter((a) => a.why === "letter");
  if (letters && byLetter.length > 0) return <MoneyPage title={title} onBack={() => setLetters(false)}><LettersOf port={port} bills={byLetter.map((a) => a.bill)} onClose={() => setLetters(false)} /></MoneyPage>;
  const all = [...bills, ...apart.map((a) => a.bill), ...unfit.map((u) => u.bill)];
  const sums = <FileSums lines={[{ key: "in", text: rich("mo.file.inThis", { n: <b>{bills.length}</b> }), cents: total }, ...(apart.length === 0 ? [] : [{ key: "apart", text: rich("mo.file.inSecond", { n: <b>{apart.length}</b> }), cents: apart.reduce((n, a) => n + cents(a.bill["balance"]), 0) }]), ...ready.others.map((o) => ({ key: o.due, text: rich("mo.file.onOther", { n: <b>{o.count}</b>, d: f.day(o.due) }), cents: o.total }))]} total={{ text: t("mo.file.byDebit", { n: all.length + ready.others.reduce((n, o) => n + o.count, 0) }), cents: all.reduce((n, b) => n + cents(b["balance"]), 0) + ready.others.reduce((n, o) => n + o.total, 0) }} />;
  const shell = (one: { head: ReactNode; act?: ReactNode; body?: ReactNode; dayLabel?: string; dayNote?: string }) => (
    <MoneyPage title={title} onBack={back} top={ready.run === null ? undefined : <RunWay now={3} due={due} run={ready.run} />} act={one.act} side={<><BigDay label={one.dayLabel ?? t("mo.file.debitedOn")} at={due}>{one.dayNote}</BigDay>{sums}</>}>
      {one.head}
      <Failed saving={saving} onRetry={moment === "too-late" ? late : make} />
      {moving === null ? null : <Going done={moving.done} of={moving.of} />}
      {one.body}
      {posting === null ? null : <Posted port={port} one={posting} who={nameOf(people, posting.bill["payer_id"])} onClose={() => setPosting(null)} />}
    </MoneyPage>
  );
  const aparts = apart.length === 0 ? null : (
      <Sect small title={t("mo.file.apart", { n: apart.length })}>
        <ul className="mo-rows">{apart.map((a) => <li key={String(a.bill["id"])}><b className="when"><bdi>{nameOf(people, a.bill["payer_id"])}</bdi></b><span className="grow" style={{ flexBasis: 260 }}>{t(WHY[a.why], { a: f.day(a.since), d: f.day(a.due), b: f.day(fileDays(a.due).until) })}</span><Sum of={a.bill["balance"]} />{a.why === "unsent" || a.why === "letter" ? <Btn onClick={() => setPosting(a)}>{t("mo.file.posted")}</Btn> : null}</li>)}</ul>
        {byLetter.length === 0 ? null : <div style={{ paddingTop: 12 }}><Btn icon="printer" onClick={() => setLetters(true)}>{t("mo.after.print", { n: byLetter.length })}</Btn></div>}
      </Sect>
  );
  const unfits = unfit.length === 0 ? null : (
      <Sect small title={t("mo.file.unfit", { n: unfit.length })}>
        <ul className="mo-rows">{unfit.map((u) => <li key={String(u.bill["id"])}><b className="when"><bdi>{nameOf(people, u.bill["payer_id"])}</bdi></b><span className="grow" style={{ flexBasis: 260 }}>{t(`mo.file.${u.why}`)}</span><Go href={hrefOf("returned", `payer-${String(u.bill["payer_id"])}`)} onGo={() => goStaff("returned", `payer-${String(u.bill["payer_id"])}`)}>{t("mo.file.newMandate")}</Go></li>)}</ul>
      </Sect>
  );
  const raises = raised.length === 0 ? null : (
      <Sect small title={t("mo.file.raised", { n: raised.length })}>
        <ul className="mo-rows">{raised.map((r) => <li key={String(r.bill["id"])}><b className="when"><bdi>{nameOf(people, r.bill["payer_id"])}</bdi></b><span className="grow" style={{ flexBasis: 260 }}>{t("mo.file.raisedSub", { a: f.money(r.told / 100), b: f.money(r.now / 100) })}</span><Btn busy={saving.busy} onClick={() => raise(r)}>{t("mo.file.raisedTell", { b: f.money(r.now / 100), d: f.day(r.due) })}</Btn></li>)}</ul>
      </Sect>
  );
  if (moment === "too-early")
    return shell({ head: <Head name={title} no={all.length} hollow icon="info" note={t("mo.file.earlySub")}>{rich("mo.file.early", { a: f.day(days.from), b: f.day(days.until) })}</Head>, dayNote: t("mo.check.bankWorks"), body: unfits });
  if (moment === "too-late")
    return shell({
      head: <Head name={title} no={allLate.length} hollow>{t("mo.file.late", { d: f.day(days.until), e: f.day(due) })}</Head>, dayLabel: t("mo.file.wasFor"),
      body: <Sect title={t("mo.file.lateTitle")}><p>{t("mo.file.lateSub")}</p><div style={{ paddingTop: 14 }}><BigDay label={t("mo.file.nextDay")} at={next} /></div></Sect>,
      act: <Next line={t("mo.file.newMails", { n: allLate.length })} busy={saving.busy} onPress={late}>{t("mo.day.take", { d: f.day(next) })}</Next>,
    });
  if (bills.length === 0)
    return shell({
      head: <Head name={title} no={all.length} hollow icon="info" note={t("mo.file.nothingMoves")}>{t(apart.length > 0 ? "mo.file.onlyApart" : "mo.file.onlyUnfit")}</Head>, body: <>{aparts}{unfits}</>,
      act: toMove(apart).length > 0 ? <Next line={t("mo.file.newMails", { n: toMove(apart).length })} busy={saving.busy} onPress={onlyMove}>{t("mo.day.take", { d: f.day(toMove(apart)[0]!.due) })}</Next> : undefined,
    });

  const by = who.get(account.changedBy ?? "");
  const parts = Math.ceil(bills.length / LINES_IN_A_FILE);
  // Above the steps: on a phone the button covers what stands below them.
  const body = (
    <>
      {quiet === "changed" && !saving.busy ? <Say tone="warn" icon="shield-alert" title={t("mo.file.justChanged")}>{t("mo.file.justChangedSub")}</Say> : null}
      {quiet === "looking" && saving.busy ? <Say tone="n" icon="hourglass" title={t("mo.file.looking")}>{t("mo.file.lookingSub")}</Say> : null}
      {saving.busy && quiet === null && moving === null ? <p role="status">{t("mo.file.making")}</p> : null}
      {quiet === "unknown" && !saving.busy ? <Say tone="warn" icon="wifi-off" title={t("mo.file.unknown")} act={<Btn icon="refresh-cw" onClick={() => { setQuiet(null); changed(); }}>{t("mo.file.lookAgain")}</Btn>}>{t("mo.file.unknownSub")}</Say> : null}
    <FileSteps now={1} open={
      <>
        <p>{t(unfit.length + account.missing.length === 0 ? "mo.file.checked" : "mo.file.checkedBut")}</p>
        <ul>
          <Checked>{t("mo.file.sumFits", { n: bills.length, m: f.money(total / 100) })}</Checked>
          <Checked>{t("mo.file.ibans", { n: bills.length })}</Checked>
          {written.length === 0 ? <Checked>{t("mo.file.letters")}</Checked> : written.slice(0, 6).map((w) => <Checked key={w.to}>{rich("mo.file.written", { a: <b><bdi>{w.from}</bdi></b>, b: <b>{w.to}</b> })}</Checked>)}
          {account.missing.length > 0 ? <Checked bad>{t("mo.file.missing", { what: list(account.missing.map((m) => t(`mo.file.need.${m}`))) })}</Checked> : account.before !== null ? null : <Checked>{account.since === null ? rich("mo.file.firstInto", { a: <Ends last={account.last4} />, who: str(club["creditor_name"]) ?? "" }) : rich("mo.file.into", { a: <Ends last={account.last4} />, y: account.since.slice(0, 4) })}</Checked>}
          {parts > 1 ? <Checked>{t("mo.file.parts", { n: parts, most: LINES_IN_A_FILE })}</Checked> : null}
        </ul>
        {account.missing.length === 0 && account.before !== null ? (
          <Say tone="warn" icon="shield-alert" title={account.changedAt === null ? t("mo.file.changed") : t(by === undefined ? "mo.file.changedOn" : "mo.file.changedBy", { d: f.day(account.changedAt), who: by ?? "" })}>
            {rich("mo.file.changedSub", { a: <Ends last={account.before} />, b: <Ends last={account.last4} /> })}
            <Tick label={t("mo.file.changedSure")} on={sure} onChange={setSure} />
            {tried && !sure ? <p className="err">{t("mo.file.changedAsk")}</p> : null}
          </Say>
        ) : null}
        {raises}
        {aparts}
        {unfits}
      </>
    } />
    </>
  );
  const act = file !== undefined ? <><NextTo {...to(String(file["id"]))} line={t("mo.file.already")}>{t("mo.after.openFile")}</NextTo><Btn wide busy={saving.busy} onClick={make}>{t("mo.file.makeMore", { n: bills.length })}</Btn></>
    : account.missing.length > 0 ? <NextTo href={hrefOf("settings")} onGo={() => goStaff("settings")} line={t("mo.file.before")}>{t("mo.file.fill")}</NextTo>
      : <Next line={t(quiet === "looking" && saving.busy ? "mo.file.looking" : "mo.file.thenFixed")} busy={saving.busy} onPress={make}>{t(parts > 1 ? "mo.file.makeTwo" : "mo.file.make", { n: parts })}</Next>;
  return shell({ head: <Head name={title} no={bills.length} hollow icon="landmark" note={t("mo.file.nothingMoves")}>{rich("mo.file.sum", { n: bills.length, m: <b>{f.money(total / 100)}</b>, d: f.day(due), u: <b>{f.day(days.until)}</b> })}</Head>, act, body, dayNote: t("mo.file.untilThen") });
}
/** Told on paper: the day the letter went counts as the day of a mail. */
function Posted({ port, one, who, onClose }: { port: StaffPort; one: Apart; who: string; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [on, setOn] = useState(today(port));
  const wrong = !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today(port) || on < one.since;
  const save = () => {
    if (wrong) return;
    void saving.run(async () => { await lettersPosted(port, [one.bill], on); changed(); onClose(); });
  };
  return (
    <Sheet title={t("mo.file.postedTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.file.postedSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.file.postedSub")}</p>
      <TextField type="date" label={t("mo.file.postedOn")} min={one.since} max={today(port)} value={on} onChange={(e) => setOn(e.target.value)} error={wrong ? t("bk.day.ahead") : null} />
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
