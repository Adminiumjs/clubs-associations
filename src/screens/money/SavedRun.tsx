/**
 * A run that is saved: gone on with after a stop, looked at by a second person, told to everybody, and then on its way to the
 * bank. One page for all who have a part in it; each finds the one thing that is theirs to do.
 */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, Past, Sum, type Happened } from "../../components/club.tsx";
import { Failed, useEvery, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Empty, Say, SelectField, TextArea } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { Run } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { byName } from "../../lib/names.ts";
import { fileMoment } from "../../sepa/index.ts";
import { announce, answersOf, askAgain, cents, day, dropRun, finishRun, preview, readyForLook, takeBack } from "../../staff/ports/money.ts";
import { refusalOf, today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { BillActs } from "./BillActs.tsx";
import { BillTable, highest, isPost, readNames, shownRows, type Names, type Shown } from "./Bills.tsx";
import { Totals } from "./CheckRun.tsx";
import { BillLetters } from "./Letters.tsx";
import { NOTHING_SAID, questionsOf, type Said } from "./logic/check.ts";
import { BigDay, CopyLink, Head, MoneyPage, nameOf, namesOf, Note, NotYet, Sect, useRows, useStay } from "./parts.tsx";
import { RunWay } from "./steps.tsx";

interface Read {
  run: Row;
  bills: Shown[];
  names: Names;
  who: Map<string, string>;
  /** Who was asked to look: the sign-in of the person. */
  asked: string | null;
  exceptions: Row[];
  files: Row[];
  last4: Map<string, string>;
  /** What the term was billed a year before; null when nothing compares. */
  before: number | null;
  /** Payers the run leaves out, and how many things stood out that were left as they are. */
  out: string[];
  left: { who: string | null; kind: string; n: number }[];
}
/** The run as it would be worked out today, with what was answered before it was saved: that stands on the run. */
async function planOf(port: StaffPort, run: Row, bills: readonly Shown[]): Promise<{ plan: Run; said: Said }> {
  const id = String(run["id"]);
  const said: Said = { ...NOTHING_SAID, ...(answersOf(run) as Partial<Said>) };
  const hours = bills.length > 0 && bills.every((b) => b.row !== null) && (await port.rows("dues", { where: [{ column: "run_id", op: "eq", value: id }] })).every((d) => d["kind"] === "hours");
  const plan: Run = { id, term: String(run["term"]), dueOn: day(run["due_on"])!, ...(hours ? { fees: false, hours: String(run["term"]) } : {}) };
  return { plan, said };
}
async function readRun(port: StaffPort, id: string): Promise<Read | null> {
  const run = await port.row("fee_runs", id);
  if (run === null) return null;
  const mine = [{ column: "run_id", op: "eq" as const, value: id }];
  const early = ["writing", "checked"].includes(String(run["state"]));
  const [rows, dues, names, who, exceptions, files, mandates, lookers] = await Promise.all([
    port.rows("bills", { where: mine }), port.rows("dues", { where: mine }), readNames(port), namesOf(port), port.rows("fee_exceptions", { where: [{ column: "term", op: "eq", value: run["term"] }] }),
    // Of a bank file the board reads its day and its sum, not the run behind it: a file of that day is this run's.
    port.me().can("debit_files", "update") ? port.rows("debit_files", { where: mine }) : port.me().can("debit_files", "read") ? port.rows("debit_files", { where: [{ column: "due_on", op: "eq", value: day(run["due_on"]) }] }) : [], port.rows("mandates"),
    idOf(run["asked_id"]) === null ? [] : port.rows("lookers", { where: [{ column: "id", op: "eq", value: run["asked_id"] }] }),
  ]);
  const bills = shownRows(rows, groupBy(dues, "bill_id"), names);
  let before: number | null = null;
  const out: string[] = [];
  let left: Read["left"] = [];
  if (run["state"] === "checked") {
    // What stood out is not stored: it is worked out again from the club as it is now, and shown as it is.
    const now = await preview(port, { id, term: String(run["term"]), dueOn: day(run["due_on"])! }).catch(() => null);
    if (now !== null) {
      const there = new Set(bills.map((b) => b.payer));
      out.push(...(answersOf(run).later ?? []).filter((p) => !there.has(p)));
      const last = now.bills.filter((b) => there.has(b.payerId) && b.last !== undefined);
      if (last.length * 2 > bills.length) before = last.reduce((all, b) => all + (b.last ?? 0), 0);
      left = questionsOf(now).filter((q) => q.one.payerId === undefined || there.has(q.one.payerId)).map((q) => ({ kind: q.kind, n: q.all.length, who: q.all.length > 1 ? null : nameOf(names.people, names.members.get(q.one.memberId ?? "")?.["person_id"] ?? q.one.payerId) }));
    }
  }
  return { run, bills, names, who, asked: str(lookers[0]?.["user_id"]), exceptions: early ? exceptions : [], files, before, out, left, last4: new Map(mandates.map((m) => [String(m["id"]), str(m["last4"]) ?? "–"])) };
}

export function SavedRun({ port, id }: { port: StaffPort; id: string }) {
  const { t } = useI18n();
  const read = useRows(() => readRun(port, id), [port, id]);
  // The other person may be looking at the same run on their phone.
  useEvery(60_000, read.reload);
  if (read.status !== "ready") return <NotYet title={t("nav.run")} read={read} />;
  if (read.value === null) return <MoneyPage title={t("nav.run")} onBack={() => goStaff("runs")}><Empty act={<Btn onClick={() => goStaff("runs")}>{t("mo.check.toRuns")}</Btn>}>{t("mo.run.gone")}</Empty></MoneyPage>;
  return <Stage port={port} read={read.value} />;
}
type Doing = "going" | "asking" | "telling" | "taking" | "dropping";
function Stage({ port, read }: { port: StaffPort; read: Read }) {
  const { t, rich, gap, comma } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const { run, bills, names, who } = read;
  const id = String(run["id"]);
  const title = String(run["title"]);
  const state = String(run["state"]);
  const due = day(run["due_on"])!;
  const saving = useSaving();
  const [doing, setDoing] = useState<Doing | null>(null);
  const [part, setPart] = useState<{ done: number; of: number } | null>(null);
  const [unfit, setUnfit] = useState(false);
  const [ask, setAsk] = useState<"announce" | "wrong" | "drop" | null>(null);
  const [letters, setLetters] = useState(false);
  const [whom, setWhom] = useState("");
  useStay(saving.busy);
  const me = port.me();
  const mine = run["made_by"] === me.id;
  const maker = mine ? me.name : (who.get(String(run["made_by"])) ?? t("mo.run.somebody"));
  const treasurer = me.can("fee_runs", "create");
  const alone = (num(run["second_look"]) ?? 1) <= 0;
  const [payers, wanted, unsent] = [num(run["payers"]) ?? 0, num(run["payers_wanted"]) ?? 0, num(run["unsent"]) ?? 0];
  const whole = num(run["complete"]) === 1;
  const total = cents(run["total"]);
  const live = bills.filter((b) => b.row?.["state"] !== "cancelled");
  const post = live.filter((b) => isPost(names.people.get(b.payer)));
  const mails = payers - post.length;
  /** "142 mails at once, 8 letters to print". */
  const leaves = [...(mails === 0 ? [] : [t("mo.n.mails", { n: mails })]), ...(post.length === 0 ? [] : [t("mo.n.letters", { n: post.length })])].join(comma);
  const way = (w: string) => { const some = live.filter((b) => b.way === w); return { payers: some.length, total: some.reduce((n, b) => n + b.total - (b.later ?? 0), 0) }; };
  const totals = { payers: live.length, total: live.reduce((n, b) => n + b.total - (b.later ?? 0), 0), lines: 0, debit: way("debit"), transfer: way("transfer") };
  const go = (what: Doing, work: () => Promise<void>) => {
    setDoing(what);
    void saving.run(work).then(() => { setPart(null); changed(); });
  };
  const goOn = () => go("going", async () => {
    const { plan, said } = await planOf(port, run, bills);
    if (!(await finishRun(port, run, await preview(port, plan, said), (done, of) => setPart({ done, of })))) setUnfit(true);
  });
  const drop = (after: () => void) => go("dropping", async () => {
    if (state === "checked") await takeBack(port, id);
    await dropRun(port, id);
    after();
  });
  const tellAll = () => { setAsk(null); go("telling", async () => {
    if (state === "writing") await readyForLook(port, id);
    await announce(port, id, (done, of) => setPart({ done: payers - of + done, of: payers }));
  }); };
  const back = () => go("taking", async () => { await takeBack(port, id); });

  const now = state === "writing" ? (whole ? 1 : 0) : state === "checked" ? 1 : read.files.some((x) => x["state"] === "booked") ? 5 : fileMoment(due, today(port)) === "too-early" && read.files.length === 0 ? 2 : read.files.some((x) => x["state"] === "sent") ? 4 : 3;
  const link = hrefOf("run", id);
  const failed = <Failed saving={saving} onRetry={() => (doing === "going" ? goOn() : doing === "telling" ? tellAll() : changed())} />;
  const page = (one: { head: ReactNode; act?: ReactNode; side?: ReactNode; children?: ReactNode }) => (
    <MoneyPage title={title} onBack={() => goStaff("runs")} top={<RunWay now={now} due={due} run={run} />} side={one.side} act={one.act}>
      {one.head}
      {failed}
      {one.children}
      {ask === "drop" ? <Sheet title={t("mo.run.dropTitle")} onClose={() => setAsk(null)} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={() => { setAsk(null); drop(() => goStaff("runs")); }}>{t("mo.run.dropYes")}</Btn><Btn kind="quiet" onClick={() => setAsk(null)}>{t("common.cancel")}</Btn></div>}><p>{t("mo.run.dropSub", { n: payers })}</p></Sheet> : null}
      {ask === "announce" ? <Sheet title={t("mo.tell.title")} onClose={() => setAsk(null)} foot={<div className="row wrap"><Btn kind="main" size="big" icon="send" onClick={tellAll}>{t("mo.tell.yes")}</Btn><Btn kind="quiet" onClick={() => setAsk(null)}>{t("mo.tell.no")}</Btn></div>}>{mails > 0 ? <p>{t("mo.tell.mails", { n: mails })}</p> : null}{post.length > 0 ? <p>{t("mo.tell.letters", { n: post.length })}</p> : null}<p>{t("mo.tell.debits", { d: f.day(due) })}</p></Sheet> : null}
      {ask === "wrong" ? <WrongSheet port={port} run={run} maker={maker} onClose={() => setAsk(null)} /> : null}
    </MoneyPage>
  );
  const dropBtn = <Btn kind="quiet" onClick={() => setAsk("drop")}>{t("mo.run.drop")}</Btn>;
  const note = str(run["sent_back_note"]);
  const wrong = note === null ? null : <Say tone="warn" icon="undo-2" title={t("mo.run.cameBack", { who: who.get(String(run["sent_back_by"])) ?? t("mo.run.somebody") })}>{note}</Say>;
  // A mail goes only where the club sends any, and this one among them.
  const mailed = yes(club["mails_on"] ?? true) && yes(club["run_look_on"] ?? true);
  const others = [...who].filter(([user]) => user !== me.id).sort((a, b) => byName(a[1], b[1]));
  const side = <><BigDay label={t("mo.check.paidOn")} at={due}>{t("mo.check.bankWorks")}</BigDay><Totals result={{ totals }} /></>;

  // ── saving, or stopped half way ──
  if (saving.busy && (doing === "going" || doing === "telling") && part !== null) {
    const telling = doing === "telling";
    return page({
      head: <Head name={title} no={telling ? payers : wanted} {...(telling ? { fill: part.of === 0 ? 0 : part.done / part.of } : { hollow: true })} note={t(telling ? "mo.tell.wait" : "mo.run.goingSub")} icon="hourglass"><span role="status">{rich(telling ? "mo.tell.of" : "mo.run.savedOf", { a: part.done, b: telling ? payers : part.of })}</span></Head>,
    });
  }
  if (state === "writing" && (!whole || unfit)) {
    if (unfit) return page({ head: <Head name={title} no={wanted} hollow note={t("mo.run.nothingMailed")}>{t("mo.run.unfit")}</Head>, act: treasurer ? <Next icon="refresh-cw" line={t("mo.run.unfitLine")} busy={saving.busy} onPress={() => drop(() => goStaff("run", `new-${String(run["term"])}`))}>{t("mo.run.unfitDo")}</Next> : undefined, children: <p>{t("mo.run.unfitSub")}</p> });
    return page({
      head: <Head name={title} no={wanted} fill={0} hollow note={t("mo.run.nothingMailed")}>{rich("mo.run.savedOf", { a: payers, b: wanted })}{gap}{t("mo.run.stopped")}</Head>,
      act: treasurer ? <><Next line={t("mo.run.missing", { n: Math.max(0, wanted - payers) })} busy={saving.busy} onPress={goOn}>{t("mo.run.goOn")}</Next>{dropBtn}</> : undefined,
      children: <Say tone="info" icon="info">{t("mo.run.stoppedSub")}</Say>,
    });
  }
  const all = <BillTable title={t("mo.bills.all", { n: live.length })} bills={bills} names={names} beside={(b) => (state === "writing" || state === "checked" || b.row === null ? null : <BillActs port={port} bill={b.row} who={nameOf(names.people, b.payer)} />)} />;
  const decided = <Decided read={read} maker={maker} />;
  const ten = <BillTable tools={false} title={t("mo.look.highest", { n: Math.min(10, live.length) })} bills={highest(live)} names={names} />;

  // ── all bills are there: the second look ──
  if (state === "writing")
    return page({
      head: <Head name={title} no={payers} hollow note={t("mo.run.nothingMailed")}>{rich("mo.run.saved", { n: payers, m: f.money(total / 100) })}{gap}{t(alone ? "mo.run.alone" : "mo.run.askSecond")}</Head>,
      side,
      act: !treasurer ? undefined : alone ? <><Next line={leaves} busy={saving.busy} onPress={() => setAsk("announce")}>{t("mo.tell.do", { n: payers })}</Next>{dropBtn}</> : <><Next line={t("mo.run.askLine")} busy={saving.busy} onPress={() => go("asking", async () => { await readyForLook(port, id, whom === "" ? null : whom); })}>{whom === "" ? t("mo.run.ask") : t("mo.run.askWho", { who: who.get(whom) ?? "" })}</Next>{dropBtn}</>,
      children: <>{wrong}{alone ? <p>{t("mo.run.aloneSub")}</p> : <p>{t("mo.run.askSub")}</p>}{alone || !treasurer || others.length === 0 ? null : <SelectField label={t("mo.run.who")} hint={t(mailed ? "mo.run.whoHint" : "mo.run.whoHintNoMail")} value={whom} options={[{ value: "", label: t("mo.run.whoAny") }, ...others.map(([value, label]) => ({ value, label }))]} onChange={(e) => setWhom(e.target.value)} />}{decided}{alone ? ten : null}{all}</>,
    });
  if (state === "checked" && (mine || !me.can("fee_runs", "update")))
    return page({
      head: <Head name={title} no={payers} hollow icon="eye" note={t("mo.look.still")}>{rich("mo.look.waits", { n: payers, m: f.money(total / 100) })}</Head>,
      side,
      act: !mine ? undefined : read.asked === null ? <CopyNext href={link} /> : <div className="rule col" style={{ paddingTop: 14 }}><p>{t(mailed ? "mo.look.askedMail" : "mo.look.askedNoMail", { who: who.get(read.asked) ?? t("mo.run.somebody"), d: f.day(String(run["asked_at"])) })}</p><div className="row wrap">{mailed ? <Btn icon="mail" busy={saving.busy && doing === "asking"} onClick={() => go("asking", async () => { await askAgain(port, id, read.asked!); })}>{t("mo.look.remind", { who: who.get(read.asked) ?? t("mo.run.somebody") })}</Btn> : null}<CopyLink href={link}>{t("mo.look.copy")}</CopyLink></div></div>,
      children: (
        <>
          <Note icon="info">{t("mo.look.whoCan")}</Note>
          {mine ? <Sect small title={t("mo.look.changeTitle")}><p>{t("mo.look.changeSub")}</p><div className="row wrap" style={{ paddingTop: 12 }}><Btn icon="undo-2" busy={saving.busy && doing === "taking"} onClick={back}>{t("mo.look.takeBack")}</Btn>{dropBtn}</div></Sect> : null}
          {decided}
          <Sect small title={t("mo.past")}><Past events={happened(read, t, f)} /></Sect>
          {all}
        </>
      ),
    });
  if (state === "checked")
    return page({
      head: <Head name={title} no={payers} hollow icon="eye" note={t("mo.look.madeBy", { who: maker, d: f.day(String(run["created_at"])) })}>{rich("mo.look.asked", { n: payers, m: f.money(total / 100) })}{read.before === null ? null : <> {t(total >= read.before ? "mo.look.more" : "mo.look.less", { m: f.money(read.before / 100), p: Math.round(Math.abs(total / read.before - 1) * 1000) / 10 })}</>}</Head>,
      side,
      act: <><Next line={leaves} busy={saving.busy} onPress={() => setAsk("announce")}>{t("mo.tell.do", { n: payers })}</Next><Btn wide onClick={() => setAsk("wrong")}>{t("mo.look.wrong")}</Btn></>,
      children: <>{decided}{ten}{all}</>,
    });

  // ── told ──
  if (unsent > 0)
    return page({
      head: <Head name={title} no={payers} fill={payers === 0 ? 0 : (payers - unsent) / payers} note={t("mo.tell.stopSub")} icon="info">{rich("mo.tell.of", { a: payers - unsent, b: payers })}{gap}{t("mo.tell.stopped")}</Head>,
      side, act: <Next line={t("mo.tell.missing", { n: unsent })} busy={saving.busy} onPress={tellAll}>{t("mo.run.goOn")}</Next>, children: all,
    });
  const unposted = post.filter((b) => (day(b.row?.["posted_on"]) ?? "") < (day(b.row?.["noticed_on"]) ?? "9999"));
  if (letters) return <MoneyPage title={title} onBack={() => setLetters(false)}><BillLetters port={port} bills={post} names={names} last4={read.last4} on={today(port)} onClose={() => setLetters(false)} /></MoneyPage>;
  const announcer = who.get(String(run["announced_by"]));
  const file = read.files.find((x) => x["state"] !== "withdrawn");
  const moment = fileMoment(due, today(port));
  const fileReady = treasurer && totals.debit.payers > 0 && (file === undefined ? moment !== "too-early" && live.some((b) => b.way === "debit" && num(b.row?.["can_pay"]) === 1) : file["state"] === "made" || (file["state"] === "sent" && due <= today(port)));
  const toFile = file === undefined ? `run-${id}` : String(file["id"]);
  const open = live.filter((b) => (num(b.row?.["balance"]) ?? 0) > 0);
  const told = str(run["announced_at"]);
  const act = fileReady ? <NextTo href={hrefOf("bankfile", toFile)} onGo={() => goStaff("bankfile", toFile)} line={file === undefined ? t("mo.after.fileUntil", { d: f.day(day(run["file_until"])!) }) : t("mo.after.fileThere")}>{t(file === undefined ? "mo.after.makeFile" : "mo.after.openFile")}</NextTo>
    : unposted.length > 0 && treasurer && due >= today(port) ? <><Next icon="printer" line={t("mo.after.inTime")} onPress={() => setLetters(true)}>{t("mo.after.print", { n: unposted.length })}</Next><p className="sm">{t("mo.after.for", { who: unposted.slice(0, 6).map((b) => nameOf(names.people, b.payer)).join(comma) + (unposted.length > 6 ? " …" : "") })}</p></>
      : treasurer && open.length > 0 && due < today(port) ? <NextTo href={hrefOf("behind")} onGo={() => goStaff("behind")} line={t("mo.after.openLine", { n: open.length })}>{t("mo.after.behind")}</NextTo> : undefined;
  return page({
    head: <Head name={title} no={payers} icon="mail-check" note={t("mo.after.how", { a: mails, b: post.length })}>{told === null ? t("mo.after.told", { n: payers }) : t(announcer === undefined ? "mo.after.toldOn" : "mo.after.toldBy", { n: payers, who: announcer ?? "", d: f.day(told) })}</Head>,
    side: <>{side}{treasurer && post.length > 0 && (fileReady || unposted.length === 0 || due < today(port)) ? <Btn icon="printer" onClick={() => setLetters(true)}>{t("mo.after.print", { n: post.length })}</Btn> : null}</>,
    act,
    children: (
      <>
        <WhatNext read={read} due={due} debit={totals.debit} club={club} />
        <Sect small title={t("mo.past")}><Past events={happened(read, t, f)} /></Sect>
        {all}
      </>
    ),
  });
}
/** Nobody was named, so nobody gets a mail: whoever made the run tells somebody. */
function CopyNext({ href }: { href: string }) {
  const { t } = useI18n();
  return <div className="rule col" style={{ paddingTop: 14 }}><p>{t("mo.look.tellThem")}</p><div><CopyLink href={href}>{t("mo.look.copy")}</CopyLink></div></div>;
}
function WhatNext({ read: { run, files }, due, debit, club }: { read: Read; due: string; debit: { payers: number; total: number }; club: Row }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const sent = files.find((x) => ["sent", "booked"].includes(String(x["state"])));
  const booked = files.some((x) => x["state"] === "booked");
  const remind = new Date(Date.parse(`${due}T00:00:00Z`) + (num(club["first_after_days"]) ?? 14) * 86_400_000).toISOString().slice(0, 10);
  const row = (key: string, when: ReactNode, what: ReactNode, sub?: ReactNode) => <li key={key}><div><p className="mo-when">{when}</p><p style={{ marginTop: 4 }}><b>{what}</b>{sub === undefined ? null : <> {sub}</>}</p></div></li>;
  return (
    <Sect title={t("mo.after.next")}>
      <ol className="mo-lines">
        {debit.payers === 0 || sent !== undefined ? null : row("file", t("mo.after.window", { a: f.day(day(run["file_from"])!), b: f.day(day(run["file_until"])!) }), t("mo.after.fileDo"), rich("mo.after.fileSub", { n: debit.payers, m: f.money(debit.total / 100), d: f.day(day(run["file_last_call"]) ?? day(run["file_until"])!) }))}
        {debit.payers === 0 || booked ? null : row("due", f.day(due), t("mo.after.bank"), t("mo.after.bankSub"))}
        {row("remind", t("mo.after.from", { d: f.day(remind) }), t("mo.after.remind"), t("mo.after.remindSub"))}
      </ol>
    </Sect>
  );
}
/** Prices by hand with their reasons, whose bill waits, and what stands out and was left as it is. */
function Decided({ read, maker }: { read: Read; maker: string }) {
  const { t, rich, colon } = useI18n();
  const f = useFormat();
  const { exceptions, names, out, left } = read;
  if (exceptions.length + out.length + left.length === 0) return null;
  const person = (member: unknown) => nameOf(names.people, names.members.get(String(member))?.["person_id"]);
  return (
    <Sect small title={t("mo.look.decided", { who: maker })}>
      <ul className="mo-rows">
        {exceptions.map((e) => <li key={String(e["id"])}><span className="grow">{rich("mo.look.price", { who: <b><bdi>{person(e["member_id"])}</bdi></b>, fee: str(names.rules.get(String(idOf(e["rule_id"])))?.["name"]) ?? t("mo.look.anyFee"), why: str(e["reason"]) ?? "" })}</span>{e["amount"] === null ? <span>{f.money(0)}</span> : <Sum of={e["amount"]} />}</li>)}
        {out.map((p) => <li key={p}><span className="grow">{rich("mo.look.out", { who: <b><bdi>{nameOf(names.people, p)}</bdi></b> })}</span></li>)}
        {left.slice(0, 12).map((q, i) => <li key={`${q.kind}-${String(i)}`}><span className="grow">{q.n > 1 ? t(`mo.many.${q.kind}` as "mo.many.far_off_last", { n: q.n }) : <>{q.who === null ? null : <><b><bdi>{q.who}</bdi></b>{colon}</>}{t(`mo.stands.${q.kind}` as "mo.stands.far_off_last")}</>}</span></li>)}
      </ul>
    </Sect>
  );
}
function happened({ run, who, files }: Read, t: ReturnType<typeof useI18n>["t"], f: ReturnType<typeof useFormat>): Happened[] {
  const name = (id: unknown) => who.get(String(id)) ?? null;
  const events: Happened[] = [{ key: "saved", at: String(run["created_at"]), what: t("mo.past.saved", { n: num(run["payers"]) ?? 0 }), who: name(run["made_by"]) }];
  if (str(run["announced_at"]) !== null) events.push({ key: "told", at: String(run["announced_at"]), what: t("mo.past.told", { n: num(run["payers"]) ?? 0 }), who: name(run["announced_by"]) });
  for (const x of files) if (str(x["created_at"]) !== null) events.push({ key: `file-${String(x["id"])}`, at: String(x["created_at"]), what: t("mo.past.file", { n: num(x["count"]) ?? 0, m: f.money(num(x["total"]) ?? 0) }) });
  return events.reverse();
}
/** The run goes back with a word about what is wrong: it stands on the run until it is given on again. */
function WrongSheet({ port, run, maker, onClose }: { port: StaffPort; run: Row; maker: string; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (text.trim() === "") return;
    void saving.run(async () => {
      try {
        await takeBack(port, String(run["id"]), text.trim());
      } catch (error) {
        // The answer got lost, but the run is back: that is what was asked for.
        if (refusalOf(error) !== null || (await port.row("fee_runs", String(run["id"])))?.["state"] !== "writing") throw error;
      }
      tell(t("mo.wrong.done", { who: maker }));
      onClose();
      changed();
    });
  };
  return (
    <Sheet title={t("mo.wrong.title")} onClose={onClose} foot={<div className="col"><Next line={t("mo.wrong.line")} busy={saving.busy} onPress={save}>{t("mo.wrong.send")}</Next><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.wrong.sub", { who: maker })}</p>
      <TextArea label={t("mo.wrong.what")} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} error={tried && text.trim() === "" ? t("mo.wrong.none") : null} />
      <Failed saving={saving} onRetry={save} />
      <span />
    </Sheet>
  );
}
