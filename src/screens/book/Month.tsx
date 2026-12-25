/** The months of a year: what stands in each, what is still missing before it is closed, and the closing. */
import { useMemo } from "react";

import { hrefOf } from "../../app/address.ts";
import { Day, Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, Chip, Go, IconBtn, Say } from "../../components/ui.tsx";
import { str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { day as dayOf } from "../../staff/ports/money.ts";
import type { StaffPort } from "../../staff/port.ts";
import { bankShows, checksOf, closeMonth, heldOn, type Book } from "../../staff/ports/book.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { MoneyPage, Sect } from "../money/parts.tsx";
import { cameLater, evenOut, isShut } from "./logic/closing.ts";
import { lastOf, monthOf, monthsOf, total } from "./logic/entries.ts";
import { Amt, MonthTicks, titleOf, useSums } from "./parts.tsx";
import { BankBeside, InTheBook } from "./ToSort.tsx";
import { back } from "./WriteDown.tsx";

export function Month({ port, book, month }: { port: StaffPort; book: Book; month: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const months = useMemo(() => monthsOf(dayOf(book.year["from_on"])!, dayOf(book.year["to_on"])!).filter((m) => m <= monthOf(book.today) || book.entries.some((e) => monthOf(e.day) === m)), [book]);
  const year = str(book.year["name"]) ?? "";
  if (month === null)
    return (
      <MoneyPage title={t("bk.months.of", { year })} shown onBack={back}>
        <p>{t("bk.months.sub")}</p>
        <table className="tbl mo-tbl bk-list">
          <thead><tr><th scope="col">{t("bk.h.month")}</th><th scope="col" className="end">{t("bk.h.in")}</th><th scope="col" className="end">{t("bk.h.out")}</th><th scope="col">{t("bk.h.state")}</th></tr></thead>
          <tbody>
            {months.map((m) => {
              const mine = book.entries.filter((e) => monthOf(e.day) === m && !book.between.has(e.categoryId ?? ""));
              const closing = book.closed.get(m);
              const after = cameLater(book.entries, m, closing);
              const late = evenOut(after) ? 0 : after.length;
              return (
                <tr key={m}>
                  <td><Go href={hrefOf("book", `month-${m}`)} onGo={() => goStaff("book", `month-${m}`)}><b>{f.month(`${m}-01`)}</b></Go></td>
                  <td className="end"><Amt of={total(mine.filter((e) => e.cents > 0))} /></td>
                  <td className="end"><Amt of={total(mine.filter((e) => e.cents < 0))} /></td>
                  <td className="up">{closing === undefined ? <Chip tone="info" icon="book-open">{t("bk.month.isOpen")}</Chip> : late > 0 ? <Chip tone="warn" icon="triangle-alert">{t("bk.month.late", { n: late })}</Chip> : <Chip icon="lock">{t("bk.month.isShut")}</Chip>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </MoneyPage>
    );
  return <OneMonth key={month} port={port} book={book} month={month} months={months} />;
}
function OneMonth({ port, book, month, months }: { port: StaffPort; book: Book; month: string; months: readonly string[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m: money } = useSums();
  const saving = useSaving();
  const name = f.month(`${month}-01`);
  const checks = checksOf(book, month);
  const closing = book.closed.get(month);
  const shut = closing !== undefined || isShut(lastOf(month), book.shut);
  const held = heldOn(book, lastOf(month));
  const late = cameLater(book.entries, month, closing);
  const may = port.me().can("entries", "create") && book.year["state"] !== "closed";
  const inUse = book.accounts.filter((a) => yes(a["active"] ?? true));
  const close = () => void saving.run(async () => {
    const text = t("bk.month.line", { m: name, list: inUse.map((a) => `${str(a["name"]) ?? ""} ${money(held.get(String(a["id"])) ?? 0)}`).join(" · ") });
    await closeMonth(port, book, month, text);
    tell(t("bk.month.done", { m: name }));
    changed();
    back();
  });
  const seen = () => void saving.run(async () => { await bankShows(port, book, lastOf(month)); changed(); });
  const at = months.indexOf(month);
  const go = (to: string | undefined) => to === undefined ? undefined : goStaff("book", `month-${to}`);
  return (
    <MoneyPage title={name} shown onBack={() => goStaff("book", "months")}
      side={<><section><h2 style={{ fontSize: 19, marginBottom: 10 }}>{t("bk.month.held", { d: f.date(lastOf(month)) })}</h2><dl className="facts rule">{inUse.map((a) => <div key={String(a["id"])}><dt className="mut"><bdi>{str(a["name"])}</bdi></dt><dd><b><Amt of={held.get(String(a["id"])) ?? 0} /></b></dd></div>)}</dl></section>{shut ? null : <section><h2 style={{ fontSize: 19, marginBottom: 10 }}>{t("bk.month.first", { m: name })}</h2><MonthTicks checks={checks} book={book} /></section>}</>}
      {...(shut || !may || !(checks.ok || checks.quiet) ? {} : checks.quiet ? { act: <><Next icon="landmark" busy={saving.busy} line={t("bk.month.showsLine", { d: f.day(dayOf(book.main?.["list_until"])!) })} onPress={seen}>{t("bk.month.shows", { m: money(held.get(String(book.main?.["id"])) ?? 0) })}</Next><p className="sm">{t("bk.month.showsSub", { d: f.date(lastOf(month)) })}</p></> } : { act: <><Next icon="lock" busy={saving.busy} line={t("bk.month.after")} onPress={close}>{t("bk.month.close", { m: name })}</Next><p className="sm">{t("bk.month.closeSub")}</p></> })}>
      <Failed saving={saving} />
      <div className="row bk-pager"><IconBtn icon="arrow-left" label={t("bk.month.prev")} disabled={at <= 0} onClick={() => go(months[at - 1])} /><span className="grow" /><IconBtn icon="arrow-right" label={t("bk.month.next")} disabled={at < 0 || at >= months.length - 1} onClick={() => go(months[at + 1])} /></div>
      {closing === undefined ? null : <Say tone="info" icon="lock" title={t("bk.month.shutOn", { d: f.date(closing.createdAt.slice(0, 10)), no: closing.no })}>{t("bk.month.shutSub")}</Say>}
      {late.length === 0 ? null : evenOut(late) ? <p className="sm mut">{t("bk.month.lateEven", { n: late.length })}</p> : <Say tone="warn" icon="triangle-alert" title={t("bk.month.lateTitle", { n: late.length })}>{t("bk.month.lateSub", { list: late.slice(0, 5).map((e) => `${f.date(e.day)} ${titleOf(t, book, e)} ${money(e.cents)}`).join("; ") })}</Say>}
      {!shut && checks.bank !== null && !checks.bank.agrees ? <BankBeside port={port} book={book} busy={saving.busy} write={(work) => void saving.run(async () => { await work(); changed(); })} until={lastOf(month)} /> : null}
      <InTheBook port={port} book={book} month={month} />
      {checks.unsorted.length === 0 || shut ? null : <Sect title={t("bk.month.unsorted", { n: checks.unsorted.length })}><ul className="rule bk-plain">{checks.unsorted.filter((e) => monthOf(e.day) === month).map((e) => <li key={e.id} className="row"><span className="when"><Day>{f.day(e.day)}</Day></span><b className="grow"><bdi>{titleOf(t, book, e)}</bdi></b><Amt of={e.cents} /></li>)}</ul><div style={{ paddingTop: 12 }}><Btn icon="arrow-right" onClick={back}>{t("bk.month.toSort")}</Btn></div></Sect>}
    </MoneyPage>
  );
}
