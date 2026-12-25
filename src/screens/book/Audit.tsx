/** The book of a year for whoever audits it: every line with its balance and its slip, nobody's name, nothing to change. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Day, Facts } from "../../components/club.tsx";
import { useEvery } from "../../components/saving.tsx";
import { Btn, Empty, Icon, IconBtn, Say, Segments } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { day as dayOf } from "../../staff/ports/money.ts";
import { accountsOf, entriesOf, readBook, type Book, type Entry } from "../../staff/ports/book.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { Head, MoneyPage, NotYet, Sect, useRows } from "../money/parts.tsx";
import { csv } from "./logic/csv.ts";
import { afterEach, inOrder, monthOf, monthsOf, rootOf, takenBackBy, yearSheet } from "./logic/entries.ts";
import { needsSlip } from "./logic/slips.ts";
import { entriesRows, YearPaper } from "./papers.tsx";
import { Amt, fileName, handOver, nameOfRow, plainTitle, sized, useSums } from "./parts.tsx";
import { AccountTable, AreaTable, yearBefore } from "./YearTables.tsx";

interface Read { book: Book; before: Entry[]; years: Row[]; until: string | null; mail: string | null }
async function read(port: StaffPort, rest: string | null): Promise<Read | null> {
  const years = await port.rows("book_years", { order: "from_on.asc" });
  const [, on = null] = /^m-(\d{4}-\d{2})$/.exec(rest ?? "") ?? [];
  const [, entry = null] = /^e-(.+)$/.exec(rest ?? "") ?? [];
  const [, named = null] = /^(?:y|sheet)-(.+)$/.exec(rest ?? "") ?? [];
  const line = entry === null ? null : await port.row("entries", entry);
  const year = years.find((y) => String(y["id"]) === (named ?? String(line?.["year_id"]))) ?? years.find((y) => on !== null && String(y["from_on"]).slice(0, 7) <= on && on <= String(y["to_on"]).slice(0, 7)) ?? years[0];
  if (year === undefined) return null;
  const book = await readBook(port, String(year["id"]));
  if (book === null) return null;
  const last = yearBefore(book);
  const [mine, [club]] = await Promise.all([port.rows("auditors", { where: [{ column: "year_id", op: "eq", value: year["id"] }] }), port.rows("settings")]);
  return { book, before: last === null ? [] : await entriesOf(port, String(last["id"])), years, until: dayOf(mine.find((a) => String(a["user_id"]) === port.me().id)?.["to_on"]), mail: str(club?.["board_email"]) };
}
export default function Audit({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const rows = useRows(() => read(port, rest), [port, rest]);
  useEvery(60_000, rows.reload);
  if (rows.status !== "ready") return <NotYet title={t("nav.audit")} read={rows} />;
  if (rows.value === null)
    return <MoneyPage title={t("au.over")} shown><div className="col" style={{ maxWidth: 640 }}><p style={{ fontSize: 20 }}>{t("au.overSub")}</p><p>{t("au.overAsk")}</p></div></MoneyPage>;
  return <Reading port={port} rest={rest} {...rows.value} />;
}
function Reading({ port, rest, book, before, years, until, mail }: { port: StaffPort; rest: string | null } & Read) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { m, currency } = useSums();
  const club = str(useStaff((s) => s.club)["club_name"]) ?? "";
  const name = str(book.year["name"]) ?? "";
  const id = String(book.year["id"]);
  const [from, to] = [dayOf(book.year["from_on"])!, dayOf(book.year["to_on"])!];
  const lines = accountsOf(book);
  const sheet = yearSheet(book.entries, book.categories, before);
  const at = lines.reduce((n, l) => n + l.should, 0);
  const isSheet = rest?.startsWith("sheet") === true;
  const [, photo = null] = /^e-(.+)$/.exec(rest ?? "") ?? [];
  const shown = photo === null ? undefined : book.entries.find((e) => e.id === photo);
  const months = monthsOf(from, to);
  const lastMonth = [...new Set(book.entries.map((e) => monthOf(e.day)))].sort().at(-1) ?? months[0]!;
  const month = /^m-(\d{4}-\d{2})$/.exec(rest ?? "")?.[1] ?? (shown === undefined ? lastMonth : monthOf(shown.day));
  const tabs = <Segments label={t("au.what")} value={isSheet ? "sheet" : "lines"} onPick={(v) => goStaff("audit", v === "sheet" ? `sheet-${id}` : `y-${id}`)} list={[{ value: "lines", label: t("au.lines") }, { value: "sheet", label: t("au.sheet") }]} />;
  const over = book.today > to;
  const underway = sheet.underway;
  return (
    <MoneyPage title={t("bk.closed.title", { year: name })} top={<div className="row wrap no-print" style={{ marginBottom: 26 }}>{tabs}{years.length < 2 ? null : <Segments label={t("yr.years")} value={id} onPick={(v) => goStaff("audit", `y-${v}`)} list={years.map((y) => ({ value: String(y["id"]), label: str(y["name"]) ?? "" }))} />}</div>}>
      <Head name={t("bk.closed.title", { year: name })} no={m(at)} size={sized(m(at), 104)}>{t(over ? "au.lastDay" : "au.soFar")}</Head>
      <Say tone="info" icon="eye" title={until === null ? t("au.may") : t("au.mayUntil", { d: f.date(until) })} {...(mail === null ? {} : { act: <a className="btn" href={`mailto:${mail}?subject=${encodeURIComponent(t("bk.closed.title", { year: name }))}`}><Icon name="mail" /><span>{t("au.write")}</span></a> })}>{t("au.mayNot")}</Say>
      {isSheet ? (
        <>
          <Sect title={t("yr.inOut")}><AreaTable book={book} before={before} /></Sect>
          <Sect title={t("yr.accounts", { d: f.date(to) })}><AccountTable book={book} /></Sect>
          <div className="row wrap no-print"><Btn icon="printer" onClick={() => window.print()}>{t("yr.print")}</Btn><Btn icon="download" onClick={() => handOver(fileName(club, "book", name), csv(entriesRows(t, book, locale, currency, false), locale))}>{t("yr.file")}</Btn></div>
          <div className="bk-print bk-hidden"><YearPaper book={book} before={before} signers={[{ name: port.me().name, role: t("au.auditor") }, { name: "", role: t("au.auditor2") }]} /></div>
        </>
      ) : (
        <>
          <dl className="bk-four rule">
            {([["yr.on", f.day(from), lines.reduce((n, l) => n + l.opening, 0)], ["au.in", "", sheet.now.in], ["au.out", "", -sheet.now.out], [over ? "yr.on" : "au.now", over ? f.day(to) : "", at]] as const).map(([k, d, c], i) => <div key={i}><dt>{t(k, { d })}</dt><dd><Amt of={c} /></dd></div>)}
          </dl>
          {underway === 0 ? null : <p className="bad">{t("yr.underway", { m: m(underway) })}</p>}
          {sheet.nowhere.length === 0 ? null : <p className="bad">{t("yr.nowhere", { n: sheet.nowhere.length, m: m(sheet.nowhere.reduce((n, e) => n + e.cents, 0)) })}</p>}
          {shown === undefined ? <MonthLines key={month} book={book} month={month} months={months} /> : <Photo port={port} book={book} entry={shown} />}
        </>
      )}
    </MoneyPage>
  );
}
function MonthLines({ book, month, months }: { book: Book; month: string; months: readonly string[] }) {
  const { t, comma, locale } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const after = afterEach(book.entries, book.openings);
  const byId = new Map(book.entries.map((e) => [e.id, e]));
  const list = inOrder(book.entries.filter((e) => monthOf(e.day) === month)).reverse();
  const needed = list.filter((e) => needsSlip(e, book.categories, book.between));
  const without = needed.filter((e) => e.photo === null);
  const at = months.indexOf(month);
  const go = (to: string | undefined) => (to === undefined ? undefined : goStaff("audit", `m-${to}`));
  return (
    <>
      {without.length === 0 ? null : <Say tone="danger" icon="circle-alert" title={t("au.missing", { n: without.length, of: needed.length })}>{t("au.missingSub", { list: without.slice(0, 4).map((e) => [plainTitle(t, e), f.day(e.day), m(Math.abs(e.cents))].join(comma)).join(locale.startsWith("zh") ? "；" : locale.startsWith("ar") ? "؛ " : "; ") })}</Say>}
      <section>
        <div className="row bk-pager"><IconBtn icon="arrow-left" label={t("bk.month.prev")} disabled={at <= 0} onClick={() => go(months[at - 1])} /><h2 className="grow" style={{ textAlign: "center" }}>{f.month(`${month}-01`)}</h2><IconBtn icon="arrow-right" label={t("bk.month.next")} disabled={at >= months.length - 1} onClick={() => go(months[at + 1])} /></div>
        {list.length === 0 ? <Empty>{t("au.noLines")}</Empty> : (
          <table className="tbl mo-tbl bk-list">
            <thead><tr><th scope="col">{t("bk.h.day")}</th><th scope="col">{t("bk.h.what")}</th><th scope="col">{t("bk.h.account")}</th><th scope="col" className="end">{t("bk.h.sum")}</th><th scope="col" className="end">{t("bk.h.after")}</th><th scope="col"><span className="vh">{t("bk.photo")}</span></th></tr></thead>
            <tbody>
              {list.map((e) => {
                const root = rootOf(byId, e);
                const back = takenBackBy(book.entries, e.id);
                return (
                  <tr key={e.id}>
                    <td><Day>{f.day(e.day)}</Day></td>
                    <td className="wide up2"><b><bdi>{plainTitle(t, e)}</bdi></b>{without.includes(e) ? <><br /><span className="bad">{t("au.noPhoto")}</span></> : null}{root === e ? null : <><br /><span className="mut">{t("bk.list.belongs", { d: f.day(root.day), no: root.no })}</span></>}{back === null ? null : <><br /><span className="mut">{t("bk.list.back", { d: f.day(back.day), why: back.text ?? "" })}</span></>}</td>
                    <td><bdi>{nameOfRow(book.accounts, e.accountId)}</bdi></td>
                    <td className="end up"><Amt of={e.cents} /></td>
                    <td className="end mut"><span className="mo-l">{t("bk.h.after")} </span><Amt of={after.get(e.id) ?? 0} /></td>
                    <td className="end">{e.photo === null ? null : <Btn icon="image" onClick={() => goStaff("audit", `e-${e.id}`)}>{t("bk.photo")}</Btn>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
function Photo({ port, book, entry }: { port: StaffPort; book: Book; entry: Entry }) {
  const { t } = useI18n();
  const f = useFormat();
  const url = port.fileUrl(entry.photo);
  const [plain, setPlain] = useState(false);
  const list = inOrder(book.entries.filter((e) => e.photo !== null)).reverse();
  const next = list[list.findIndex((e) => e.id === entry.id) + 1];
  const month = monthOf(entry.day);
  return (
    <div className="bk-photo">
      <div>
        <Facts rows={[[t("bk.h.day"), f.day(entry.day)], [t("bk.h.what"), <bdi key="w">{plainTitle(t, entry)}</bdi>], [t("bk.h.account"), <bdi key="a">{nameOfRow(book.accounts, entry.accountId)}</bdi>], [t("bk.h.sum"), <Amt key="s" of={entry.cents} />], [t("bk.h.category"), <bdi key="c">{nameOfRow(book.categories, entry.categoryId)}</bdi>], [t("bk.h.no"), String(entry.no)]]} />
        <div className="row wrap" style={{ paddingTop: 16 }}><Btn icon="arrow-left" onClick={() => goStaff("audit", `m-${month}`)}>{t("au.backTo", { m: f.month(`${month}-01`) })}</Btn>{next === undefined ? null : <Btn icon="arrow-right" onClick={() => goStaff("audit", `e-${next.id}`)}>{t("au.next")}</Btn>}</div>
      </div>
      {url === null ? <Empty>{t("au.noPhoto")}</Empty> : plain ? <a className="btn" href={url} target="_blank" rel="noreferrer"><Icon name="file-text" size={20} />{t("bk.photo.show")}</a> : <a href={url} target="_blank" rel="noreferrer"><img className="bk-slip" src={url} alt={t("bk.photo.of", { what: plainTitle(t, entry) })} onError={() => setPlain(true)} /></a>}
    </div>
  );
}
