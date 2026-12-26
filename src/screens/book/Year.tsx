/** A year of the book: what came in and went out, what the accounts held on the last day, who reads it, and its closing. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, StateChip } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Go, Icon, Say, SelectField, TextField } from "../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { dayAt, type SignIn, type StaffPort } from "../../staff/port.ts";
import { day as dayOf } from "../../staff/ports/money.ts";
import { accountsOf, closeYear, entriesOf, fromAuditors, letRead, openNext, readBook, setCounted, setOpening, toAuditors, writeMissing, yearAtWork, type AccountLine, type Book, type Entry } from "../../staff/ports/book.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { Head, MoneyPage, Note, NotYet, Sect, useRows } from "../money/parts.tsx";
import { yearAfter, yearChecks } from "./logic/closing.ts";
import { yearSheet } from "./logic/entries.ts";
import { csv } from "./logic/csv.ts";
import { numberOf } from "./logic/receipts.ts";
import { EntriesPaper, entriesRows, ReceiptsPaper, YearPaper, yearRows } from "./papers.tsx";
import { Check, fileName, handOver, missingTitle, NoBook, sized, SumField, sumOr0, useSums } from "./parts.tsx";
import { AccountTable, AreaTable, yearBefore } from "./YearTables.tsx";

interface Read { book: Book; before: Entry[]; auditors: Row[]; people: readonly SignIn[]; receipts: Row[]; signers: { name: string; role: "chair" | "treasurer" }[] }
async function read(port: StaffPort, which: string | null): Promise<Read | null> {
  const id = which ?? idOf(yearAtWork(await port.rows("book_years"))?.["id"]);
  const book = id === null ? null : await readBook(port, id);
  if (book === null) return null;
  const last = yearBefore(book);
  const me = port.me();
  const [before, auditors, people, receipts] = await Promise.all([
    last === null ? [] : entriesOf(port, String(last["id"])), me.can("auditors", "read") ? port.rows("auditors", { where: [{ column: "year_id", op: "eq", value: id }] }) : [], port.signIns().catch(() => null),
    port.has("gifts") && me.can("receipts", "read") ? port.rows("receipts", { where: [{ column: "issued_on", op: "gte", value: dayOf(book.year["from_on"]) }], order: "number_seq.asc" }) : [],
  ]);
  const named = (role: "board" | "treasurer") => (me.roles.includes(role) ? me.name : "");
  return { book, before, auditors, people: people ?? [], receipts: receipts.filter((r) => r["state"] !== "making" && dayOf(r["issued_on"])! <= dayOf(book.year["to_on"])!), signers: [{ name: named("board"), role: "chair" }, { name: named("treasurer"), role: "treasurer" }] };
}
export default function YearPage({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const rows = useRows(() => read(port, rest), [port, rest]);
  if (rows.status !== "ready") return <NotYet title={t("nav.year")} read={rows} />;
  return rows.value === null ? <NoBook title={t("nav.year")} /> : <OneYear key={String(rows.value.book.year["id"])} port={port} all={rows.value} />;
}

function OneYear({ port, all }: { port: StaffPort; all: Read }) {
  const { t, locale, comma } = useI18n();
  const f = useFormat();
  const { m, currency } = useSums();
  const { book, before } = all;
  const saving = useSaving();
  const club = str(useStaff((s) => s.club)["club_name"]) ?? "";
  const [open, setOpen] = useState<"close" | "auditor" | null>(null);
  const [counting, setCounting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [paper, setPaper] = useState<"year" | "entries" | "receipts">("year");
  const year = book.year;
  const id = String(year["id"]);
  const name = str(year["name"]) ?? "";
  const state = String(year["state"]);
  const lines = accountsOf(book);
  const sheet = yearSheet(book.entries, book.categories, before);
  const checks = yearChecks(year, book.years, book.entries, lines, { missing: book.missing, unseen: book.unseen, between: book.between, accounts: book.accounts, openings: book.openings, today: book.today });
  const me = port.me();
  const board = me.roles.includes("board");
  const books = me.can("entries", "create");
  const next = checks.next;
  const nextName = str(next?.["name"]) ?? yearAfter(year).name;
  const hasOpenings = book.balances.some((b) => idOf(b["year_id"]) === id && b["opening"] !== null);
  // The first year's own beginning can be put right; every later one comes from the year before it.
  const first = !book.years.some((y) => dayOf(y["to_on"])! < dayOf(year["from_on"])!);
  const mayStart = hasOpenings && first && state === "open" && books && me.can("year_balances", "create");
  const write = (work: () => Promise<unknown>, said?: string) => void saving.run(async () => {
    await work();
    setOpen(null);
    setCounting(false);
    setStarting(false);
    if (said !== undefined) tell(said);
    changed();
  });
  const print = (what: typeof paper) => {
    setPaper(what);
    // The paper is on the page before the browser is asked to print it.
    setTimeout(() => window.print(), 60);
  };
  const short = lines.find((l) => l.difference !== null && l.difference !== 0 && l.note === null);
  const prints = (
    <div className="col no-print" style={{ gap: 10 }}>
      <Btn icon="printer" wide onClick={() => print("year")}>{t("yr.print")}</Btn>
      <Btn icon="printer" wide onClick={() => print("entries")}>{t("yr.printEntries")}</Btn>
      {port.has("gifts") ? <Btn icon="printer" wide onClick={() => print("receipts")}>{t("yr.printReceipts")}</Btn> : null}
      <Btn icon="download" wide onClick={() => handOver(fileName(club, "book", name), csv(entriesRows(t, book, locale, currency, true), locale))}>{t("yr.file")}</Btn>
      <Btn icon="download" wide onClick={() => handOver(fileName(club, "year", name), csv(yearRows(t, book, before, locale, currency), locale))}>{t("yr.fileYear")}</Btn>
      <p className="hint">{t("yr.fileHint")}</p>
    </div>
  );
  const papers = <div className="bk-print bk-hidden">{paper === "year" ? <YearPaper book={book} before={before} signers={all.signers.map((s) => ({ name: s.name, role: t(s.role === "chair" ? "yr.chair" : "yr.treasurer") }))} /> : paper === "entries" ? <EntriesPaper book={book} /> : <ReceiptsPaper year={name} receipts={all.receipts} number={(r) => numberOf(r, book.today)} />}</div>;
  const others = [...book.years].sort((a, b) => String(b["from_on"]).localeCompare(String(a["from_on"])));
  const pager = others.length < 2 ? null : (
    <nav className="row wrap bk-years" aria-label={t("yr.years")}>{others.map((y) => String(y["id"]) === id ? <span key={String(y["id"])} aria-current="page" className="btn q on"><b>{str(y["name"])}</b></span> : <Go key={String(y["id"])} className="btn q" href={hrefOf("year", String(y["id"]))} onGo={() => goStaff("year", String(y["id"]))}>{str(y["name"])}</Go>)}</nav>
  );
  const readers = (
    <section>
      <h2 style={{ fontSize: 19, marginBottom: 10 }}>{t("yr.readers")}</h2>
      {all.auditors.length === 0 ? <p className="mut">{t("yr.noReaders")}</p> : <ul className="rule bk-plain">{all.auditors.map((a) => <li key={String(a["id"])}><b><bdi>{all.people.find((p) => p.id === a["user_id"])?.name ?? t("yr.somebody")}</bdi></b><br /><span className="mut">{dayOf(a["to_on"]) === null ? "" : dayOf(a["to_on"])! < book.today ? t("yr.until.over", { d: f.date(dayOf(a["to_on"])!) }) : t("yr.until", { d: f.date(dayOf(a["to_on"])!) })}</span></li>)}</ul>}
      {me.can("auditors", "create") && state !== "closed" ? <div style={{ paddingTop: 10 }}><Btn icon="user-plus" onClick={() => setOpen("auditor")}>{t(all.auditors.length === 0 ? "yr.addReader" : "yr.changeReader")}</Btn></div> : null}
    </section>
  );
  if (state === "closed")
    return (
      <MoneyPage title={t("yr.of", { year: name })} side={<>{prints}{readers}</>} {...(pager === null ? {} : { top: pager })}>
        <Head name={t("years.closed")} no={name} size={190} icon="lock" note={t("yr.closedNote")}>{closedLine(t, f.date, dayAt(port, year["closed_at"]), all.people.find((p) => p.id === year["closed_by"])?.name ?? null)}</Head>
        <Sect title={t("yr.inOut")}><AreaTable book={book} before={before} brief /></Sect>
        <Sect title={t("yr.accounts", { d: f.date(dayOf(year["to_on"])!) })}><AccountTable book={book} /></Sect>
        {papers}
      </MoneyPage>
    );

  const act = ((): ReactNode => {
    if (!hasOpenings && !counting) return undefined;
    if (counting || !checks.over) return undefined;
    if (next === null) return books || me.can("book_years", "create") ? <Next icon="book-open" busy={saving.busy} line={t("yr.nextLine", { year: name })} onPress={() => write(() => openNext(port, book), t("yr.nextDone", { year: nextName }))}>{t("yr.nextGo", { year: nextName })}</Next> : undefined;
    if (books && (checks.unsorted > 0 || checks.wrongYear.length > 0 || checks.halves.length > 0 || checks.missing.length > 0)) return <NextTo href={hrefOf("book", `y-${id}`)} onGo={() => goStaff("book", `y-${id}`)} line={t("yr.toBook")}>{t("yr.toBookGo", { year: name })}</NextTo>;
    if (checks.notCounted.length > 0) return <Next icon="scale" line={t("yr.countLine", { d: f.day(dayOf(year["to_on"])!) })} onPress={() => setCounting(true)}>{t("yr.countGo")}</Next>;
    if (short !== undefined) return undefined;
    // The one before it is closed first, whoever audits which.
    if (state !== "open" && checks.before !== null) return <NextTo href={hrefOf("year", String(checks.before["id"]))} onGo={() => goStaff("year", String(checks.before!["id"]))} line={t("yr.beforeOpen", { year: str(checks.before["name"]) ?? "" })}>{t("yr.of", { year: str(checks.before["name"]) ?? "" })}</NextTo>;
    if (state === "open") return <Next icon="eye" busy={saving.busy} line={t("yr.auditLine")} onPress={() => write(() => toAuditors(port, id), t("yr.auditDone"))}>{t("yr.auditGo")}</Next>;
    if (board && checks.ready) return <><Next icon="lock" busy={saving.busy} line={t("yr.closeLine")} onPress={() => setOpen("close")}>{t("yr.closeGo", { year: name })}</Next><p className="sm">{t("yr.closeSub", { year: nextName })}</p></>;
    return undefined;
  })();
  const ticks = (
    <section>
      <h2 style={{ fontSize: 19, marginBottom: 10 }}>{t("yr.toClose", { year: name })}</h2>
      <ul className="rule">
        <Check ok={checks.over} title={t("yr.over", { year: name })}>{checks.over ? null : t("yr.notOver", { d: f.date(dayOf(year["to_on"])!) })}</Check>
        {book.years.some((y) => dayOf(y["to_on"])! < dayOf(year["from_on"])!) ? <Check ok={checks.before === null} title={t("yr.beforeClosed")}>{checks.before === null ? null : t("bk.month.beforeSub", { m: str(checks.before["name"]) ?? "" })}</Check> : null}
        <Check ok={next !== null} title={t("yr.nextOpen", { year: nextName })}>{next === null || dayAt(port, next["created_at"]) === null ? null : t("yr.since", { d: f.date(dayAt(port, next["created_at"])!) })}</Check>
        <Check ok={checks.unsorted === 0} title={t("bk.month.sorted")}>{checks.unsorted === 0 ? null : t("bk.month.unsorted", { n: checks.unsorted })}</Check>
        <Check ok={checks.missing.length === 0} title={t("bk.month.nothingMissing")}>{checks.missing.length > 0 ? t("bk.month.missing", { n: checks.missing.length }) : checks.unseen ? t("yr.unseen") : null}</Check>
        <Check ok={checks.wrongYear.length === 0} title={t("yr.inYear")}>{checks.wrongYear.length === 0 ? null : t("bk.wrong.say", { n: checks.wrongYear.length })}</Check>
        {checks.halves.length === 0 ? null : <Check ok={false} title={t("bk.month.halves")}>{t("bk.month.halvesSub", { n: checks.halves.length })}</Check>}
        {checks.below.length === 0 ? null : <Check ok={false} title={t("bk.month.below")}>{t("bk.month.belowSub", { m: m(checks.below[0]!.cents), d: f.day(checks.below[0]!.day) })}</Check>}
        <Check ok={checks.notCounted.length === 0 && checks.unexplained.length === 0} title={t("yr.counted")}>{checks.notCounted.length > 0 ? t("yr.notCounted", { list: checks.notCounted.map((l) => str(l.account["name"]) ?? "").join(comma) }) : checks.unexplained.length > 0 ? t("yr.unexplained", { n: checks.unexplained.length }) : null}</Check>
      </ul>
    </section>
  );
  const than = sheet.resultBefore === 0 && before.length === 0 ? null : t(sheet.result > sheet.resultBefore ? "yr.more" : sheet.result < sheet.resultBefore ? "yr.less" : "yr.same");
  return (
    <MoneyPage title={t("yr.of", { year: name })} actions={<StateChip of="years" state={state} />} side={<>{ticks}{readers}</>} {...(act === undefined ? {} : { act })} {...(pager === null ? {} : { top: pager })}>
      <Head name={t("yr.of", { year: name })} no={m(sheet.result)} size={sized(m(sheet.result), 124)}>{t(sheet.result < 0 ? "yr.minus" : sheet.result === 0 ? "yr.even" : "yr.plus")}{than === null ? null : <>{comma}{than}</>}</Head>
      <Failed saving={saving} />
      {hasOpenings && !starting ? null : <Openings port={port} book={book} busy={saving.busy} write={write} {...(starting ? { onClose: () => setStarting(false) } : {})} />}
      <Sect title={t("yr.inOut")}><AreaTable book={book} before={before} /><p className="sm mut" style={{ paddingTop: 10 }}>{t("yr.noAdvice")}</p></Sect>
      <Sect title={t("yr.accounts", { d: f.date(dayOf(year["to_on"])!) })} {...(checks.over && !counting && me.can("year_balances", "create") ? { right: <Btn icon="pencil" onClick={() => setCounting(true)}>{t("yr.countGo")}</Btn> } : {})}>
        {counting ? <Counting lines={lines} busy={saving.busy} onClose={() => setCounting(false)} onSave={(list) => write(async () => { for (const x of list) await setCounted(port, id, x.id, x.cents, x.note); }, t("yr.countDone"))} /> : <AccountTable book={book} />}
        {mayStart && !starting && !counting ? <div style={{ paddingTop: 12 }}><Btn icon="pencil" onClick={() => setStarting(true)}>{t("bk.opening.change")}</Btn></div> : null}
      </Sect>
      {short === undefined || counting ? null : <Short line={short} busy={saving.busy} onKeep={(note) => write(() => setCounted(port, id, short.id, short.is!, note), t("yr.short.done"))} />}
      {checks.missing.length === 0 ? null : (
        <Sect title={t("bk.missing.title")}>
          <ul className="rule bk-plain">{checks.missing.map((x) => <li key={`${x.link}/${x.id}`} className="row"><span className="when">{f.day(x.day)}</span><b className="grow"><bdi>{missingTitle(t, book, x)}</bdi></b>{m(x.cents)}</li>)}</ul>
          {books ? <div style={{ paddingTop: 12 }}><Btn busy={saving.busy} onClick={() => write(async () => { for (const one of checks.missing) await writeMissing(port, book, one, (d) => t("bk.lateText", { d: f.day(d) })); })}>{t("bk.missing.go")}</Btn></div> : null}
        </Sect>
      )}
      {state === "checking" ? <Say tone="info" icon="eye" title={t("yr.withAuditors")} act={<Btn busy={saving.busy} onClick={() => write(() => fromAuditors(port, id))}>{t("yr.back")}</Btn>}>{board ? null : t("yr.boardCloses")}</Say> : null}
      <Sect title={t("yr.papers")}><div className="bk-papers">{prints}</div></Sect>
      {papers}
      {open === "auditor" ? <Reader port={port} book={book} people={all.people} auditors={all.auditors} busy={saving.busy} failed={<Failed saving={saving} />} onClose={() => setOpen(null)} onSave={(who, to) => write(() => letRead(port, id, who, book.today, to), t("yr.reader.done"))} /> : null}
      {open === "close" && next !== null ? (
        <Sheet title={t("yr.closeGo", { year: name })} onClose={() => setOpen(null)} foot={<div className="row wrap"><Btn kind="main" icon="lock" busy={saving.busy} onClick={() => write(() => closeYear(port, book), t("yr.closeDone", { year: name }))}>{t("yr.closeGo", { year: name })}</Btn><Btn onClick={() => setOpen(null)}>{t("common.cancel")}</Btn></div>}>
          <div className="col">
            <p>{t("yr.closeAsk", { year: name, m: m(sheet.result) })}</p>
            <dl className="facts rule">{lines.map((l) => <div key={l.id}><dt className="mut"><bdi>{str(l.account["name"])}</bdi></dt><dd><b>{m(l.is ?? l.should)}</b></dd></div>)}</dl>
            {next["state"] === "closed" ? null : <p>{t("yr.closeOpening", { year: nextName })}</p>}
            <Note icon="lock">{t("yr.closeSub", { year: nextName })}</Note>
            <Failed saving={saving} />
          </div>
        </Sheet>
      ) : null}
    </MoneyPage>
  );
}
type T = ReturnType<typeof useI18n>["t"];
const closedLine = (t: T, date: (d: string) => string, on: string | null, who: string | null): string => (on === null ? t("yr.closedPlain") : who === null ? t("yr.closedOn", { d: date(on) }) : t("yr.closedBy", { d: date(on), who }));
const inField = (c: number, typed: (c: number) => string): string => (c === 0 ? "0" : c < 0 ? `-${typed(-c)}` : typed(c));
/** What was in the accounts on the first day: without it no balance of the book can be right. */
function Openings({ port, book, busy, write, onClose }: { port: StaffPort; book: Book; busy: boolean; write: (work: () => Promise<unknown>, said?: string) => void; onClose?: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const { read, typed } = useSums();
  const lines = accountsOf(book);
  const [sums, setSums] = useState<Record<string, string>>(() => Object.fromEntries([...book.openings].map(([account, c]) => [account, inField(c, typed)])));
  const [tried, setTried] = useState(false);
  if (!port.me().can("year_balances", "create")) return <Say tone="warn" icon="triangle-alert" title={t("bk.opening.none")} />;
  const save = () => {
    setTried(true);
    if (lines.some((l) => sumOr0(sums[l.id] ?? "", read) === null)) return;
    write(async () => { for (const l of lines) await setOpening(port, String(book.year["id"]), l.id, sumOr0(sums[l.id]!, read)!); }, t("bk.opening.done"));
  };
  return (
    <Sect title={t("bk.opening.title", { d: f.date(dayOf(book.year["from_on"])!) })}>
      <div className="col bk-form rule" style={{ paddingTop: 14 }}>
        <p>{t("bk.opening.sub")}</p>
        {lines.map((l) => <SumField key={l.id} label={str(l.account["name"])} value={sums[l.id] ?? ""} onValue={(x) => setSums({ ...sums, [l.id]: x })} tried={tried} empty />)}
        <div className="row wrap"><Btn kind="main" busy={busy} onClick={save}>{t("common.save")}</Btn>{onClose === undefined ? null : <Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn>}</div>
      </div>
    </Sect>
  );
}
/** What each account really held, from the statement or the count. Nobody is shown the book's own figure as a proposal: it is compared afterwards. */
function Counting({ lines, busy, onSave, onClose }: { lines: readonly AccountLine[]; busy: boolean; onSave: (list: { id: string; cents: number; note: string | null }[]) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { read, typed } = useSums();
  const [sums, setSums] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.id, l.is === null ? "" : inField(l.is, typed)])));
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    const list = lines.map((l) => ({ l, cents: sumOr0(sums[l.id] ?? "", read) }));
    if (list.some((x) => x.cents === null)) return;
    // Another count is another question: what was said about the old difference no longer stands.
    onSave(list.map(({ l, cents }) => ({ id: l.id, cents: cents!, note: cents === l.is ? l.note : null })));
  };
  const hint = (l: AccountLine) => t(l.account["kind"] === "cash_box" ? "yr.count.box" : l.account["kind"] === "provider" ? "yr.count.provider" : "yr.count.bank");
  return (
    <div className="col bk-form rule" style={{ paddingTop: 14 }}>
      {lines.map((l) => <SumField key={l.id} label={str(l.account["name"])} hint={hint(l)} value={sums[l.id] ?? ""} onValue={(x) => setSums({ ...sums, [l.id]: x })} tried={tried} empty />)}
      <div className="row wrap"><Btn kind="main" busy={busy} onClick={save}>{t("common.save")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>
    </div>
  );
}
function Short({ line, busy, onKeep }: { line: AccountLine; busy: boolean; onKeep: (note: string) => void }) {
  const { t } = useI18n();
  const { m } = useSums();
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const name = str(line.account["name"]) ?? "";
  return (
    <section className="col" style={{ gap: 14 }}>
      <Say tone="warn" icon="triangle-alert" title={t(line.difference! < 0 ? "yr.short.less" : "yr.short.more", { name, m: m(Math.abs(line.difference!)) })}>{t("yr.short.sub")}</Say>
      <TextField label={t("yr.short.what")} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} error={tried && note.trim() === "" ? t("yr.short.none") : undefined} />
      <div style={{ maxWidth: 400 }}><Next icon="check" busy={busy} line={t("yr.short.line")} onPress={() => { setTried(true); if (note.trim() !== "") onKeep(note.trim()); }}>{t("yr.short.go")}</Next></div>
    </section>
  );
}
function Reader({ port, book, people, auditors, busy, failed, onSave, onClose }: { port: StaffPort; book: Book; people: readonly SignIn[]; auditors: readonly Row[]; busy: boolean; failed: ReactNode; onSave: (who: string, to: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  // Nobody audits their own book.
  const list = people.filter((p) => p.id !== port.me().id);
  const [who, setWho] = useState(idOf(auditors[0]?.["user_id"]) ?? list[0]?.id ?? "");
  const month = new Date(Date.parse(`${book.today}T12:00:00Z`) + 28 * 86_400_000).toISOString().slice(0, 10);
  const [to, setTo] = useState(month);
  const bad = !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < book.today;
  return (
    <Sheet title={t("yr.addReader")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={busy} onClick={() => { if (!bad && who !== "") onSave(who, to); }}>{t("yr.reader.go")}</Btn><Btn onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <div className="col">
        {yes(book.year["example"]) ? <Say tone="info" icon="info" title={t("office.example.title")}>{t("office.example.say")}</Say> : null}
        <p>{t("yr.reader.sub", { year: str(book.year["name"]) ?? "" })}</p>
        {list.length === 0 ? <Say tone="info" icon="circle-help" title={t("yr.reader.nobody")} /> : <SelectField label={t("yr.reader.who")} value={who} onChange={(e) => setWho(e.target.value)} options={list.map((p) => ({ value: p.id, label: p.name }))} />}
        <TextField label={t("yr.reader.until")} type="date" min={book.today} value={to} onChange={(e) => setTo(e.target.value)} hint={bad ? undefined : f.day(to)} error={bad ? t("yr.reader.bad") : undefined} />
        <p className="row" style={{ gap: 8, alignItems: "flex-start" }}><Icon name="circle-help" size={20} /><span>{t("yr.reader.role")}</span></p>
        {failed}
      </div>
    </Sheet>
  );
}
