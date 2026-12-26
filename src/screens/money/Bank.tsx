/**
 * The bank's list: read on this page, put beside the bills, and kept line by line. Reading moves no money and saves nothing;
 * one press saves all of it, and each transfer can be taken back later.
 */
import { useRef, useState, type DragEvent, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import type { CsvWish } from "../../bank-list/index.ts";
import { Facts, Next, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, classes, Go, Say } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addDays } from "../../sepa/index.ts";
import { day } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { Columns } from "./Columns.tsx";
import { fileNow } from "./FileList.tsx";
import { LineAsk } from "./LineAsk.tsx";
import { answerOf, likely, placeOf, type Place } from "./logic/answers.ts";
import { addAccount, againOn, bankAccounts, keep, known, readFor, readUntil, takeBackLine, waiting, type Answer, type Found, type Read } from "./logic/bank.ts";
import { waitsFor } from "./logic/file.ts";
import { Going, Head, joined, MoneyPage, Note, NotYet, Sect, useRows, useStay } from "./parts.tsx";

interface List { account: Row; read: Extract<Read, { ok: true }> }
type Trouble = { kind: "fault"; fault: string } | { kind: "columns"; bytes: Uint8Array; rows: string[][] } | { kind: "stranger"; last4: string } | { kind: "known"; n: number };

async function readPage(port: StaffPort, club: Row) {
  const [know, banks, recent, files, waits] = await Promise.all([
    known(port), bankAccounts(port, club), port.rows("bank_lines", { where: [{ column: "state", op: "in", value: ["matched", "ignored"] }], order: "day.desc", limit: 60 }), port.rows("debit_files", { order: "id.desc" }), waitsFor(port),
  ]);
  const payments = recent.length === 0 ? [] : await port.rows("payments", { where: [{ column: "bank_line_id", op: "in", value: recent.map((r) => r["id"]) }] });
  return { know, banks, recent, files, waits: waits.days, unanswered: waits.back, waiting: await waiting(port, know), payments: groupBy(payments.filter((p) => !yes(p["voided"])), "bank_line_id") };
}
export default function Bank({ port }: ScreenProps) {
  const { t, rich, list: listed, comma, gap } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const read = useRows(() => readPage(port, club), [port, club]);
  const [list, setList] = useState<List | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [said, setSaid] = useState<ReadonlyMap<string, Answer>>(new Map());
  const [news, setNews] = useState<ReadonlySet<string>>(new Set());
  const [part, setPart] = useState<{ done: number; of: number } | null>(null);
  const [told, setTold] = useState<{ lines: number; mails: number } | null>(null);
  const [undone, setUndone] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [all, setAll] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const asks = useRef<HTMLDivElement>(null);
  const saving = useSaving();
  useStay(saving.busy || (list !== null && list.read.found.length > 0));
  const title = t("mo.bank.title");
  if (read.status !== "ready") return <NotYet title={title} read={read} />;
  const { know, banks, recent, files, waits, unanswered, payments } = read.value;
  const account = list?.account ?? banks[0];
  const until = day(account?.["list_until"]);

  const open = (bytes: Uint8Array, wish?: CsvWish) =>
    void saving.run(async () => {
      setTold(null); setUndone(null); setTrouble(null);
      const got = await readFor(port, bytes, banks, wish);
      if ("stranger" in got) return setTrouble({ kind: "stranger", last4: got.stranger });
      if (!got.read.ok) return setTrouble(got.read.list.fault === "columns" ? { kind: "columns", bytes, rows: got.read.list.rows ?? [] } : { kind: "fault", fault: got.read.list.fault });
      if (got.read.found.length === 0) {
        // Nothing new is news too: up to that day everything the bank has done is known.
        await readUntil(port, got.account, upTo(got.read.account.to));
        changed();
        return setTrouble({ kind: "known", n: got.read.again });
      }
      setSaid(new Map()); setNews(new Set()); setAll(false);
      setList({ account: got.account, read: got.read });
    });
  const upTo = (to: string | null): string | null => (to === null || to > today(port) ? (to === null ? null : today(port)) : to);
  const choose = async (file: File | undefined) => { if (file !== undefined) open(new Uint8Array(await file.arrayBuffer())); };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void choose(e.dataTransfer.files[0]); };
  const answer = (mark: string, a: Answer | null) => setSaid((was) => { const next = new Map(was); if (a === null) next.delete(mark); else next.set(mark, a); return next; });

  const seen = (one: Found): Found => (news.has(one.booking.mark) ? { ...one, maybe: false } : one);
  const fresh = (list?.read.found ?? []).map(seen);
  const marks = new Set(fresh.map((x) => x.booking.mark));
  const old = read.value.waiting.map(seen).filter((x) => !marks.has(x.booking.mark));
  const at = (place: Place, of: readonly Found[]) => of.filter((x) => placeOf(x) === place);
  const [back, look, other, fits] = (["back", "look", "other", "fits"] as const).map((p) => at(p, fresh)) as [Found[], Found[], Found[], Found[]];
  const left = [...back, ...look].filter((x) => !said.has(x.booking.mark));
  const placed = old.filter((x) => said.has(x.booking.mark));
  const mails = new Set([...fresh, ...old].flatMap((x) => { const a = said.get(x.booking.mark); const line = a?.do === "returned" ? know.lines.find((l) => String(l["id"]) === a.lineId) : undefined; return line === undefined ? [] : [String(line["payer_id"])]; }));
  const save = () =>
    void saving.run(async () => {
      const lines = [...fresh.map((found) => ({ found, answer: answerOf(found, said) ?? ({ do: "later" } as const) })), ...placed.map((found) => ({ found, answer: said.get(found.booking.mark)! }))];
      const into = list?.account ?? account;
      if (into === undefined) return;
      await keep(port, lines, { club, account: into, words: { returned: (on) => t("mo.back.words", { d: f.dayYear(on) }), tooMuch: t("mo.back.tooMuch") }, onLine: (done, of) => setPart({ done, of }) });
      if (list !== null) await readUntil(port, list.account, upTo(list.read.account.to));
      setTold({ lines: lines.length, mails: mails.size });
      setPart(null); setList(null); setSaid(new Map());
      changed();
    });
  const undo = (line: Row) => void saving.run(async () => { setTold(null); setUndone(await takeBackLine(port, String(line["id"]))); changed(); });
  const bookOpen = idOf(club["open_year_id"]) !== null;
  const ask = (one: Found) => <LineAsk key={one.booking.mark} one={one} know={know} club={club} again={againOn(port, club)} said={said.get(one.booking.mark)} say={(a) => answer(one.booking.mark, a)} onNew={() => setNews(new Set([...news, one.booking.mark]))} bookOpen={bookOpen} />;
  /** Asked line by line, or taken in one press where name and sum fit: each stays on the page with its answer, to be changed. */
  const proposed = (lines: readonly Found[]): ReactNode => {
    const some = lines.flatMap((x) => { const a = said.has(x.booking.mark) ? null : likely(x); return a === null ? [] : [[x.booking.mark, a] as const]; });
    return some.length < 2 ? null : <Say tone="info" icon="circle-check" title={t("mo.bank.likely", { n: some.length })} act={<Btn onClick={() => setSaid(new Map([...said, ...some]))}>{t("mo.bank.takeLikely", { n: some.length })}</Btn>} />;
  };
  const progress = part === null ? null : <Going done={part.done} of={part.of} />;

  const names = joined([...mails].slice(0, 3).map((id) => <bdi key={id}>{str(know.people.get(id)?.["first_name"]) ?? str(know.people.get(id)?.["name"])}</bdi>), comma);
  const saveLine = mails.size === 0 ? t("mo.bank.noMail") : mails.size <= 3 ? <>{names}{gap}{t("mo.bank.getMail", { n: mails.size })}</> : t("mo.bank.mails", { n: mails.size });

  // ── a list was read ──
  if (list !== null) {
    const { read: got } = list;
    const total = back.reduce((n, x) => n + (x.proposal.kind === "returned" ? x.proposal.cents : -x.booking.cents), 0);
    return (
      <MoneyPage title={title} onBack={() => { setList(null); setSaid(new Map()); }}
        side={<Facts rows={[[t("mo.bank.new"), <b key="n">{fresh.length}</b>], [t("mo.bank.fits"), <b key="f">{fits.length}</b>], ...(back.length === 0 ? [] : [[t("nav.returned"), <b key="b">{back.length}</b>] as [string, ReactNode]]), [t("mo.bank.look"), <b key="l">{look.length}</b>], [t("mo.bank.other"), <b key="o">{other.length}</b>]]} />}
        act={left.length > 0 ? <Next icon="arrow-down" line={back.length > 0 ? t("mo.bank.backAndLook", { a: back.length, b: look.length }) : t("mo.bank.toLook")} onPress={() => { const li = asks.current?.querySelector<HTMLElement>("li:not(.done)"); li?.scrollIntoView({ block: "center", behavior: "smooth" }); li?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); }}>{t("mo.bank.left", { n: left.length })}</Next>
          : <><Next line={saveLine} busy={saving.busy} onPress={save}>{t("mo.bank.save", { n: fresh.length + placed.length })}</Next><p className="sm">{t("mo.bank.takeBackLater")}</p></>}>
        <Head name={t(back.length > 0 ? "nav.returned" : "mo.bank.new")} no={back.length > 0 ? back.length : fresh.length} icon="lock" note={t("mo.bank.nothingSaved")}>{back.length > 0 ? rich("mo.bank.back", { n: back.length, m: <b>{f.money(total / 100)}</b> }) : t("mo.bank.fresh", { n: fresh.length })}{gap}{back.length > 0 && fresh.length > back.length ? t("mo.bank.andOther", { n: fresh.length - back.length }) : null}</Head>
        {progress}
        <Failed saving={saving} onRetry={save} />
        {got.account.adds === false || got.account.unread.length > 0 ? <Say tone="warn" icon="circle-alert" title={t(got.account.unread.length > 0 ? "mo.bank.unread" : "mo.bank.addsNot", { n: got.account.unread.length })}>{t("mo.bank.unreadSub")}</Say> : null}
        {got.account.pending + got.account.foreign > 0 ? <Note icon="info">{[got.account.pending > 0 ? t("mo.bank.pending", { n: got.account.pending }) : "", got.account.foreign > 0 ? t("mo.bank.foreign", { n: got.account.foreign }) : ""].filter((x) => x !== "").join(gap)}</Note> : null}
        <div ref={asks} className="mo-main">
          {back.length === 0 ? null : <Sect title={t("mo.bank.backTitle", { n: back.length })}><ul className="mo-lines">{back.map(ask)}</ul></Sect>}
          {look.length === 0 ? null : <Sect title={t("mo.bank.lookTitle", { n: look.length })}>{proposed(look)}<ul className="mo-lines">{look.map(ask)}</ul></Sect>}
        </div>
        {other.length === 0 ? null : (
          <Sect title={t("mo.bank.otherTitle", { n: other.length })}>
            <ul className="mo-rows">{other.map((x) => { const on = answerOf(x, said)?.do === "entry"; return <li key={x.booking.mark}><span className="when">{f.day(x.booking.day)}</span><span className="grow"><b><bdi>{x.booking.name === "" ? t("mo.line.noName") : x.booking.name}</bdi></b>{x.booking.text === "" ? null : <><br /><span className="mut">{x.booking.text.slice(0, 90)}</span></>}</span><Sum of={x.booking.cents / 100} /><Btn aria-pressed={on} {...(on ? { icon: "check" as const } : {})} onClick={() => answer(x.booking.mark, on ? { do: "later" } : null)}>{t(on ? (bookOpen ? "mo.bank.entryMade" : "mo.line.noFee") : "mo.line.leave")}</Btn></li>; })}</ul>
          </Sect>
        )}
        {fits.length === 0 ? null : (
          <Sect title={t("mo.bank.fitsTitle", { n: fits.length })}>
            <Fits lines={fits} know={know} />
            <p style={{ paddingTop: 12 }}><Btn aria-expanded={all} onClick={() => setAll(!all)}>{t(all ? "mo.odd.hide" : "mo.bank.each")}</Btn></p>
            {all ? <ul className="mo-rows">{fits.map((x) => <li key={x.booking.mark}><span className="when">{f.day(x.booking.day)}</span><span className="grow"><b><bdi>{x.booking.name === "" ? t("mo.line.noName") : x.booking.name}</bdi></b><br /><span className="mut">{[...new Set((answerOf(x, said)?.do === "pay" ? (answerOf(x, said) as Extract<Answer, { do: "pay" }>).parts : []).map((p) => t("mo.line.isFor", { who: str(know.people.get(String(know.rows.get(p.billId)?.["payer_id"]))?.["name"]) ?? "" })))].join(comma)}</span></span><Sum of={x.booking.cents / 100} /></li>)}</ul> : null}
          </Sect>
        )}
      </MoneyPage>
    );
  }

  // ── nothing read ──
  const file = fileNow(files, waits, today(port));
  const from = until ?? addDays(today(port), -30);
  const taken = recent.filter((r) => payments.has(String(r["id"])));
  return (
    <MoneyPage shown title={title} act={placed.length > 0 ? <Next line={saveLine} busy={saving.busy} onPress={save}>{t("mo.bank.save", { n: placed.length })}</Next> : undefined}
      side={<Facts rows={[[t("mo.bank.readTo"), until === null ? t("mo.bank.never") : f.dayYear(until)], ...(old.length === 0 ? [] : [[t("mo.bank.waits"), <b key="w">{old.length}</b>] as [string, ReactNode]])]} />}>
      {progress}
      <Failed saving={saving} onRetry={() => (placed.length > 0 ? save() : changed())} />
      {told === null ? null : <Say tone="pos" icon="check" title={t("mo.bank.saved", { n: told.lines })}>{told.mails > 0 ? t("mo.bank.mailed", { n: told.mails }) : null}</Say>}
      {undone === null ? null : <Say tone="n" icon="undo-2" title={t("mo.bank.undone")}>{t("mo.bank.undoneSub", { m: f.money(undone / 100) })}</Say>}
      {trouble?.kind === "fault" ? <Say tone="danger" icon="circle-alert" title={t("mo.bank.cannot")}>{t(`mo.fault.${trouble.fault}` as "mo.fault.pdf")}</Say> : null}
      {trouble?.kind === "known" ? <Say tone="n" icon="check" title={t("mo.bank.twice")}>{t("mo.bank.twiceSub", { n: trouble.n })}</Say> : null}
      {trouble?.kind === "stranger" ? <Say tone="warn" icon="circle-alert" title={t("mo.bank.stranger", { a: trouble.last4 })} act={<Btn busy={saving.busy} onClick={() => void saving.run(async () => { await addAccount(port, `${str(club["bank_name"]) ?? t("nav.bank")} ${trouble.last4}`, trouble.last4); setTrouble(null); changed(); })}>{t("mo.bank.addThis")}</Btn>}>{t("mo.bank.strangerSub")}</Say> : null}
      {trouble?.kind === "columns" ? <Columns rows={trouble.rows} onWish={(wish) => open(trouble.bytes, wish)} onClose={() => setTrouble(null)} /> : banks.length === 0 ? (
        <Say tone="info" icon="landmark" title={t("mo.bank.noAccount")} act={<Btn kind="main" busy={saving.busy} onClick={() => void saving.run(async () => { await addAccount(port, str(club["bank_name"]) ?? t("nav.bank"), str(club["creditor_iban"])?.slice(-4) ?? null); changed(); })}>{t("mo.bank.addAccount")}</Btn>}>{t("mo.bank.noAccountSub")}</Say>
      ) : (
        <div className={classes("mo-drop", over && "over")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <h2 style={{ fontSize: 26 }}>{t("mo.bank.put")}</h2>
          <p style={{ maxWidth: 560 }}>{t("mo.bank.putSub", { d: f.day(from) })}</p>
          <input ref={input} type="file" accept=".xml,.csv,.txt,.camt" className="vh" tabIndex={-1} aria-label={t("mo.bank.choose")} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          <Next icon="file-up" busy={saving.busy} onPress={() => input.current?.click()}>{t("mo.bank.choose")}</Next>
        </div>
      )}
      <Note icon="lock">{t("mo.bank.moves")}</Note>
      {unanswered === 0 ? null : <Say tone="info" icon="undo-2" title={t("mo.bank.backOpen", { n: unanswered })} act={<Go className="btn" href={hrefOf("returned", "all")} onGo={() => goStaff("returned", "all")}>{t("mo.back.decide")}</Go>} />}
      {file === null ? null : <Say tone="info" icon="landmark" title={t(`mo.files.${file.what}Say`, { n: file.count, d: f.day(file.due) })} act={<Go className="btn" href={hrefOf("bankfile", file.rest)} onGo={() => goStaff("bankfile", file.rest)}>{t(`mo.files.${file.what}`)}</Go>} />}
      {old.length === 0 ? null : <Sect title={t("mo.bank.waitTitle", { n: old.length })}>{proposed(old)}<ul className="mo-lines">{old.map(ask)}</ul></Sect>}
      {taken.length === 0 ? null : (
        <Sect title={t("mo.bank.before")}>
          <ul className="mo-rows">{taken.slice(0, all ? 60 : 8).map((r) => <li key={String(r["id"])}><span className="when">{f.day(day(r["day"])!)}</span><span className="grow"><b><bdi>{str(r["name"])}</bdi></b><br /><span className="mut">{listed([...new Set((payments.get(String(r["id"])) ?? []).map((p) => str(know.people.get(String(know.rows.get(String(p["bill_id"]))?.["payer_id"]))?.["name"]) ?? t("mo.bank.oldBill")))])}</span></span><Sum of={num(r["amount"]) ?? 0} /><Btn kind="quiet" busy={saving.busy} onClick={() => undo(r)}>{t("mo.bank.takeBack")}</Btn></li>)}</ul>
          {taken.length > 8 && !all ? <p style={{ paddingTop: 12 }}><Btn onClick={() => setAll(true)}>{t("mo.bank.more")}</Btn></p> : null}
        </Sect>
      )}
      <p className="row wrap" style={{ gap: 24 }}><Go href={hrefOf("bankfile", "all")} onGo={() => goStaff("bankfile", "all")}>{t("mo.files.all")}</Go><Go href={hrefOf("returned", "all")} onGo={() => goStaff("returned", "all")}>{t("mo.bank.toReturned")}</Go></p>
    </MoneyPage>
  );
}
/** What fits by itself, in three lines: the files, the transfers, and the rest. */
function Fits({ lines, know }: { lines: readonly Found[]; know: { files: readonly { id: string; dueOn: string }[] } }) {
  const { t } = useI18n();
  const f = useFormat();
  const files = lines.filter((x) => x.proposal.kind === "file");
  const pays = lines.filter((x) => x.proposal.kind === "bills");
  const rest = lines.length - files.length - pays.length;
  const sum = (some: readonly Found[]) => some.reduce((n, x) => n + x.booking.cents, 0) / 100;
  return (
    <ul className="mo-rows">
      {files.map((x) => <li key={x.booking.mark}><span className="grow">{t("mo.fits.file", { d: f.day(know.files.find((k) => x.proposal.kind === "file" && k.id === x.proposal.fileId)?.dueOn ?? x.booking.day) })}</span><Sum of={x.booking.cents / 100} /></li>)}
      {pays.length === 0 ? null : <li><span className="grow">{t("mo.fits.transfers", { n: pays.length, k: t("mo.total.bills", { n: pays.reduce((n, x) => n + (x.proposal.kind === "bills" ? x.proposal.parts.length : 0), 0) }) })}</span><Sum of={sum(pays)} /></li>}
      {rest === 0 ? null : <li><span className="grow">{t("mo.fits.rest", { n: rest })}</span></li>}
    </ul>
  );
}
