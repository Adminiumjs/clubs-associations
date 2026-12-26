/** A file that was made: taken to the bank, and booked when the bank shows the money. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, StateChip, Sum } from "../../components/club.tsx";
import { Failed, useEvery, useSaving } from "../../components/saving.tsx";
import { useTyping } from "../../components/sums.ts";
import { Btn, Empty, Go, Icon, Say, TextField, Tick } from "../../components/ui.tsx";
import { byId, idOf, num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { enough, finds } from "../../lib/names.ts";
import { canComeBackUntil, fileDays, fileMoment } from "../../sepa/index.ts";
import { booked, cents, day, moveDue, textOf, uploaded, withdrawFile } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { FileSteps, FileSums } from "./FileSteps.tsx";
import { nameOfFile, newDay } from "./logic/file.ts";
import { settleBy } from "./logic/settle.ts";
import { BigDay, Ends, Going, Head, keepHere, kept, MoneyPage, NotYet, Note, Sect, useRows, useStay, useWide } from "./parts.tsx";
import { RunWay } from "./steps.tsx";

interface Read { file: Row; run: Row | null; lines: Row[]; same: Row[]; people: Map<string, Row> }
async function readFile(port: StaffPort, id: string): Promise<Read | null> {
  const file = await port.row("debit_files", id);
  if (file === null) return null;
  const of = idOf(file["run_id"]);
  const [run, lines, near] = await Promise.all([of === null ? null : port.row("fee_runs", of), port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: id }] }), port.rows("debit_files", { where: [{ column: "due_on", op: "eq", value: day(file["due_on"]) }], order: "id.asc" })]);
  const payers = [...new Set(lines.map((l) => l["payer_id"]))];
  return { file, run, lines, same: near.filter((x) => x["state"] !== "withdrawn"), people: byId(payers.length === 0 ? [] : await port.rows("people", { where: [{ column: "id", op: "in", value: payers }] })) };
}
export function FilePage({ port, id }: { port: StaffPort; id: string }) {
  const { t } = useI18n();
  const read = useRows(() => readFile(port, id), [port, id]);
  useEvery(60_000, read.reload);
  if (read.status !== "ready") return <NotYet title={t("nav.bankfile")} read={read} />;
  if (read.value === null) return <MoneyPage title={t("nav.bankfile")} onBack={() => goStaff("bankfile", "all")}><Empty act={<Btn onClick={() => goStaff("bankfile", "all")}>{t("mo.files.all")}</Btn>}>{t("mo.file.gone")}</Empty></MoneyPage>;
  return <Stage key={String(read.value.file["state"])} port={port} read={read.value} />;
}
function Stage({ port, read: { file, run: ofRun, lines, same, people } }: { port: StaffPort; read: Read }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const id = String(file["id"]);
  const [down, setDown] = useState(() => kept(`file-${id}`, { down: false }).down);
  const [view, setView] = useState<"plain" | "short" | "back">("plain");
  const [part, setPart] = useState<{ done: number; of: number } | null>(null);
  const [fault, setFault] = useState<"other" | "unwritable" | null>(null);
  const saving = useSaving();
  useStay(saving.busy);
  const title = t("nav.bankfile");
  const state = String(file["state"]);
  const due = day(file["due_on"])!;
  const count = num(file["count"]) ?? 0;
  const total = cents(file["total"]);
  const m = f.money(total / 100);
  const { until } = fileDays(due);
  const name = nameOfFile(club, file, same);
  const at = same.findIndex((x) => String(x["id"]) === id);
  const other = same.find((x) => x["state"] === "made" && String(x["id"]) !== id);
  const run = idOf(file["run_id"]);
  const last4 = str(file["creditor_iban"])?.slice(-4) ?? "–";
  const download = () =>
    void saving.run(async () => {
      const text = await textOf(port, id);
      if (!text.ok) return setFault("unwritable");
      // The bytes are written anew from the rows: they must be the ones the bank has.
      if (str(file["fingerprint"]) !== null && file["fingerprint"] !== text.fingerprint) return setFault("other");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text.xml], { type: "application/xml" }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setDown(true);
      keepHere(`file-${id}`, { down: true });
    });
  const sent = () => void saving.run(async () => {
    const text = await textOf(port, id);
    if (!text.ok) return setFault("unwritable");
    await uploaded(port, id, text.fingerprint);
    changed();
  });
  const book = (missing: readonly string[]) => void saving.run(async () => {
    await booked(port, id, missing, undefined, (done, of) => setPart({ done, of }));
    setPart(null);
    changed();
  });
  const withdraw = () => void saving.run(async () => {
    await withdrawFile(port, id, (done, of) => setPart({ done, of }));
    setPart(null);
    changed();
    goStaff("bankfile", `due-${due}`);
  });
  // The day has gone by with the file still here: it is withdrawn, and everybody in it hears of a new day.
  const next = newDay(port);
  const moveOn = () => void saving.run(async () => {
    const bills = await port.rows("bills", { where: [{ column: "id", op: "in", value: lines.map((l) => l["bill_id"]) }] });
    if (file["state"] !== "withdrawn") await withdrawFile(port, id);
    await moveDue(port, bills, next, (done, of) => setPart({ done, of }));
    setPart(null);
    changed();
    goStaff("bankfile", `due-${next}`);
  });
  const wide = useWide();
  const at5 = state === "made" ? 3 : state === "sent" ? 4 : 5;
  const back = () => (run === null ? goStaff("bankfile", "all") : goStaff("run", run));
  const shell = (one: { head: ReactNode; act?: ReactNode; body?: ReactNode; day?: string; note?: string }) => (
    <MoneyPage title={title} onBack={view === "plain" ? back : () => setView("plain")} top={ofRun === null || state === "withdrawn" ? undefined : <RunWay now={at5} due={due} run={ofRun} />} act={one.act} side={<><BigDay label={one.day ?? t("mo.file.debitedOn")} at={due}>{one.note}</BigDay><FileSums lines={[{ key: "in", text: rich("mo.file.inThis", { n: <b>{count}</b> }), cents: total }]} />{same.length > 1 ? <div className="col"><p>{t("mo.file.ofFiles", { a: at + 1, b: same.length })}</p>{same.filter((x) => String(x["id"]) !== id).map((x) => <p key={String(x["id"])} className="row wrap"><Go href={hrefOf("bankfile", String(x["id"]))} onGo={() => goStaff("bankfile", String(x["id"]))}>{t("mo.file.otherFile", { n: num(x["count"]) ?? 0 })}</Go><StateChip of="files" state={x["state"]} /></p>)}</div> : null}</>}>
      {one.head}
      <Failed saving={saving} onRetry={changed} />
      {fault === null ? null : <Say tone="danger" icon="circle-alert" title={t(fault === "other" ? "mo.file.otherText" : "mo.file.unwritable")}>{t(fault === "other" ? "mo.file.otherTextSub" : "mo.file.unwritableSub")}</Say>}
      {part === null ? null : <Going done={part.done} of={part.of} />}
      {one.body}
    </MoneyPage>
  );
  const row = <div className="row" style={{ gap: 14 }}><Icon name="file-text" size={26} /><span><span className="m">{name}</span><br /><span className="mut">{t("mo.file.has", { n: count, m })}</span></span></div>;

  if (state === "withdrawn")
    return shell({ head: <Head name={title} no={count} hollow icon="undo-2" note={t("mo.file.noMoney")}>{t("mo.file.withdrawn")}</Head>, day: t("mo.file.wasFor"), act: <NextTo href={hrefOf("bankfile", "all")} onGo={() => goStaff("bankfile", "all")}>{t("mo.files.toAll")}</NextTo> });
  if (view === "back")
    return shell({
      head: <Head name={title} no={count} hollow icon="undo-2" note={t("mo.file.backNote")}>{t("mo.file.back")}</Head>,
      body: <Sect title={t("mo.file.backTitle")}><p>{t("mo.file.backSub", { n: count })}</p></Sect>,
      act: <><Next line={t("mo.file.until", { d: f.day(until) })} busy={saving.busy} onPress={withdraw}>{t("mo.file.withdraw")}</Next><Btn kind="quiet" onClick={() => setView("plain")}>{t("common.back")}</Btn></>,
    });
  if (state === "made") {
    if (fileMoment(due, today(port)) === "too-late")
      return shell({
        head: <Head name={title} no={count} hollow>{t("mo.file.late", { d: f.day(until), e: f.day(due) })}</Head>, day: t("mo.file.wasFor"),
        body: <><Sect title={t("mo.file.lateTitle")}><p>{t("mo.file.lateSub")}</p><div style={{ paddingTop: 14 }}><BigDay label={t("mo.file.nextDay")} at={next} /></div></Sect><Note icon="info">{t("mo.file.lateButSent")}</Note><div><Btn busy={saving.busy} onClick={sent}>{t("mo.file.sent")}</Btn></div></>,
        act: <Next line={t("mo.file.newMails", { n: count })} busy={saving.busy} onPress={moveOn}>{t("mo.day.take", { d: f.day(next) })}</Next>,
      });
    const press = !down ? <Next icon="download" line={t("mo.file.by", { d: f.day(until) })} busy={saving.busy} onPress={download}>{t("mo.file.download")}</Next>
      : <Next line={t("mo.file.showed", { m })} busy={saving.busy} onPress={sent}>{t("mo.file.sent")}</Next>;
    const open = !down ? (
      <>{row}<p>{t("mo.file.how")}</p>{wide ? press : null}<p className="sm mut">{t("mo.file.twice")}</p><div><Btn kind="quiet" onClick={() => setDown(true)}>{t("mo.file.haveIt")}</Btn></div></>
    ) : (
      <><p>{t("mo.file.took", { n: count, m })}</p>{wide ? press : null}<div className="row wrap" style={{ gap: 24 }}><Btn icon="download" onClick={download}>{t("mo.file.downAgain")}</Btn><Btn kind="quiet" onClick={() => setView("back")}>{t("mo.file.saidNo")}</Btn></div></>
    );
    return shell({ head: <Head name={title} no={count} hollow icon="landmark" note={t("mo.file.nothingMoves")}>{rich("mo.file.sum", { n: count, m: <b>{m}</b>, d: f.day(due), u: <b>{f.day(until)}</b> })}</Head>, note: t("mo.file.untilThen"), act: wide ? undefined : press, body: <FileSteps now={down ? 3 : 2} open={open} done={{ 1: t("mo.file.checked"), 2: rich("mo.file.downAs", { f: name }) }} /> });
  }
  if (state === "sent") {
    if (view === "short") return shell({ head: <Head name={title} no={count}>{t("mo.file.short", { n: count, m })}</Head>, body: <Missing lines={lines} total={total} people={people} busy={saving.busy} onDone={book} onBack={() => setView("plain")} /> });
    if (due > today(port))
      return shell({
        head: <Head name={title} no={count} icon="upload" note={t("mo.file.withBank")}>{rich("mo.file.wasSent", { n: count, m: <b>{m}</b>, d: <b>{f.day(due)}</b> })}</Head>, note: t("mo.file.untilThen"),
        body: <Sect title={t("mo.file.comeBack", { d: f.day(due) })}><p>{t("mo.file.comeBackSub")}</p><div className="row wrap" style={{ paddingTop: 14 }}><Btn onClick={() => setView("back")}>{t("mo.file.cameBack")}</Btn><Btn kind="quiet" icon="download" onClick={download}>{t("mo.file.downAgain")}</Btn></div></Sect>,
        act: other === undefined ? undefined : <NextTo href={hrefOf("bankfile", String(other["id"]))} onGo={() => goStaff("bankfile", String(other["id"]))} line={t("mo.file.by", { d: f.day(until) })}>{t("mo.file.toOther")}</NextTo>,
      });
    return shell({
      head: <Head name={title} no={count} icon="landmark" note={rich("mo.file.intoShort", { a: <Ends last={last4} /> })}>{rich(due === today(port) ? "mo.file.bookToday" : "mo.file.bookSince", { n: count, m: <b>{m}</b>, d: f.day(due) })}</Head>,
      body: <><p>{t("mo.file.onlyNow", { n: count })}</p><Note icon="info">{t("mo.file.orList")}</Note><div className="row wrap"><Go className="btn" href={hrefOf("bank")} onGo={() => goStaff("bank")}>{t("mo.file.toList")}</Go><Btn kind="quiet" onClick={() => setView("back")}>{t("mo.file.cameBack")}</Btn></div></>,
      act: <><Next line={t("mo.file.bookedLine", { m })} busy={saving.busy} onPress={() => book([])}>{t("mo.file.yes")}</Next><Btn wide size="big" onClick={() => setView("short")}>{t("mo.file.less")}</Btn></>,
    });
  }
  const came = lines.filter((l) => l["state"] === "returned");
  const refused = lines.filter((l) => l["state"] === "refused");
  return shell({
    head: <Head name={title} no={lines.filter((l) => l["state"] === "booked" || l["state"] === "returned").length} icon="check" note={t("mo.file.canComeBack", { d: f.dayYear(canComeBackUntil(due).withoutReason) })}>{t("mo.file.booked", { n: count - refused.length, m: f.money(num(file["booked_total"]) ?? 0) })}</Head>,
    body: (
      <>
        {refused.length === 0 ? null : <Sect small title={t("mo.file.refused", { n: refused.length })}><Lines lines={refused} people={people} /></Sect>}
        {came.length === 0 ? null : <Sect small title={t("mo.file.came", { n: came.length })}><Lines lines={came} people={people} /></Sect>}
        <p><Go href={hrefOf("bank")} onGo={() => goStaff("bank")}>{t("mo.file.toList")}</Go></p>
        <div><Btn icon="download" onClick={download}>{t("mo.file.downAgain")}</Btn></div>
      </>
    ),
    act: other === undefined ? undefined : <NextTo href={hrefOf("bankfile", String(other["id"]))} onGo={() => goStaff("bankfile", String(other["id"]))}>{t("mo.file.toOther")}</NextTo>,
  });
}
const Lines = ({ lines, people }: { lines: readonly Row[]; people: ReadonlyMap<string, Row> }) => (
  <ul className="mo-rows">{lines.map((l) => <li key={String(l["id"])}><Go className="grow" href={hrefOf("returned", String(l["id"]))} onGo={() => goStaff("returned", String(l["id"]))}><bdi>{str(people.get(String(l["payer_id"]))?.["name"]) ?? str(l["holder"])}</bdi></Go><Sum of={l["amount"]} /></li>)}</ul>
);
/** The bank credited less: the sum it shows is typed in, and whoever is missing is found by it, or ticked. */
function Missing({ lines, total, people, busy, onDone, onBack }: { lines: readonly Row[]; total: number; people: ReadonlyMap<string, Row>; busy: boolean; onDone: (missing: string[]) => void; onBack: () => void }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const [sum, setSum] = useState("");
  const [find, setFind] = useState("");
  const [out, setOut] = useState<string[]>([]);
  const [asked, setAsked] = useState(false);
  const wait = lines.filter((l) => l["state"] === "sent");
  const typing = useTyping();
  const shows = typing.read(sum);
  const says = shows === null ? null : settleBy(wait, shows);
  const gone = wait.filter((l) => out.includes(String(l["id"]))).reduce((n, l) => n + cents(l["amount"]), 0);
  const name = (l: Row) => str(people.get(String(l["payer_id"]))?.["name"]) ?? str(l["holder"]) ?? "";
  const likely = says?.state === "short" ? (says.refused === null ? says.maybe : [says.refused]) : [];
  const list = wait.filter((l) => out.includes(String(l["id"])) || likely.includes(String(l["id"])) || (enough(find) && finds(find, name(l)))).slice(0, 30);
  const fits = shows !== null && out.length > 0 && total - gone === shows;
  return (
    <Sect title={t("mo.short.title")}>
      <div className="col" style={{ gap: 16, maxWidth: 640 }}>
        <TextField label={t("mo.short.shows")} inputMode="decimal" mono value={sum} onChange={(e) => { setSum(e.target.value); setOut([]); }} error={says?.state === "over" ? t("mo.short.over", { m: f.money(total / 100) }) : asked ? typing.wrong(sum) : typing.asks(sum)} />
        {says?.state === "short" ? <p role="status">{t("mo.short.gap", { m: f.money(says.missingCents / 100) })}{gap}{likely.length > 0 ? t("mo.short.likely", { n: likely.length }) : t("mo.short.search")}</p> : says?.state === "whole" ? <p role="status">{t("mo.short.whole")}</p> : null}
        <TextField label={t("mo.bills.find")} type="search" value={find} onChange={(e) => setFind(e.target.value)} />
        {list.length === 0 ? null : <ul className="mo-rows">{list.map((l) => { const id = String(l["id"]); return <li key={id}><span className="grow"><Tick label={<bdi>{name(l)}</bdi>} on={out.includes(id)} onChange={(on) => setOut(on ? [...out, id] : out.filter((x) => x !== id))} /></span><Sum of={l["amount"]} /></li>; })}</ul>}
        <p>{t("mo.short.noReason")}</p>
        {asked && !fits && says?.state !== "whole" ? <p className="err">{t("mo.short.notYet", { a: f.money((total - gone) / 100), b: shows === null ? "–" : f.money(shows / 100) })}</p> : null}
        <Next line={t("mo.short.line", { a: wait.length - out.length, n: out.length })} busy={busy} onPress={() => (fits ? onDone(out) : says?.state === "whole" ? onDone([]) : setAsked(true))}>{t("mo.odd.right")}</Next>
        <div><Btn kind="quiet" onClick={onBack}>{t("common.back")}</Btn></div>
      </div>
    </Sect>
  );
}
