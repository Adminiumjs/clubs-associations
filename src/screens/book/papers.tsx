/** The book on paper and as a file: every line of a year, its accounts, its areas, the receipts it knows. */
import type { ReactNode } from "react";

import { Day, Paper } from "../../components/club.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { accountsOf, type Book } from "../../staff/ports/book.ts";
import { cents, day as dayOf } from "../../staff/ports/money.ts";
import { useStaff } from "../../staff/state.ts";
import { afterEach, AREAS, BETWEEN, inOrder, rootOf, takenBackBy, yearSheet, type Area, type Entry } from "./logic/entries.ts";
import { balanceCell, inCell, outCell } from "./logic/csv.ts";
import { plainTitle, titleOf, useSums } from "./parts.tsx";
import { AccountTable, AreaTable } from "./YearTables.tsx";

export const areaName = (t: T, area: unknown): string => (AREAS.includes(area as Area) ? t(`area.${area as Area}`) : area === BETWEEN ? t("bk.cat.between") : "–");
/** Every line, for a spreadsheet: numbered, with its account, category and area, what came in and out apart, and what the account held after it. */
export function entriesRows(t: T, book: Book, locale: string, currency: string, names: boolean): (string | null)[][] {
  const after = afterEach(book.entries, book.openings);
  const byId = new Map(book.entries.map((e) => [e.id, e]));
  const cat = new Map(book.categories.map((c) => [String(c["id"]), c]));
  const acc = new Map(book.accounts.map((a) => [String(a["id"]), a]));
  const head = ["bk.h.no", "bk.h.day", "bk.h.what", "bk.h.account", "bk.h.category", "bk.h.area", "bk.h.code", "bk.h.in", "bk.h.out", "bk.h.after", "bk.h.remark"] as const;
  return [
    head.map((k) => t(k)),
    ...inOrder(book.entries).map((e) => {
      const c = e.categoryId === null ? undefined : cat.get(e.categoryId);
      const root = rootOf(byId, e);
      const gone = takenBackBy(book.entries, e.id);
      const remark = [e.correctsId === null ? null : t("bk.list.belongs", { d: root.day, no: root.no }), gone === null ? null : t("bk.file.back", { no: gone.no })].filter((x) => x !== null).join("; ");
      return [String(e.no || ""), e.day, names ? titleOf(t, book, e) : plainTitle(t, e), str(acc.get(e.accountId ?? "")?.["name"]), str(c?.["name"]), c === undefined ? null : areaName(t, c["area"]), str(c?.["code"]), inCell(locale, currency, e.cents), outCell(locale, currency, e.cents), balanceCell(locale, currency, after.get(e.id) ?? 0), remark];
    }),
  ];
}
/** The year's accounts, each a row; and the areas, each category a row. */
export function yearRows(t: T, book: Book, before: readonly Entry[], locale: string, currency: string): (string | null)[][] {
  const sheet = yearSheet(book.entries, book.categories, before);
  const c = (n: number) => balanceCell(locale, currency, n);
  return [
    [t("bk.h.area"), t("bk.h.category"), t("bk.h.in"), t("bk.h.out"), t("yr.inLast"), t("yr.outLast")],
    ...sheet.areas.flatMap((a) => [...a.categories.map((x) => [areaName(t, a.area), x.name, c(x.now.in), c(x.now.out), c(x.before.in), c(x.before.out)]), [areaName(t, a.area), t("yr.together"), c(a.in), c(a.out), c(a.before.in), c(a.before.out)]]),
    [t("yr.together"), null, c(sheet.now.in), c(sheet.now.out), c(sheet.before.in), c(sheet.before.out)],
    [t("yr.result"), null, c(sheet.result), null, c(sheet.resultBefore), null],
    [],
    [t("bk.h.account"), t("yr.firstDay"), t("yr.entries"), t("yr.should"), t("yr.is"), t("yr.difference"), t("yr.note")],
    ...accountsOf(book).map((a) => [str(a.account["name"]), c(a.opening), c(a.entries), c(a.should), a.is === null ? null : c(a.is), a.difference === null ? null : c(a.difference), a.note]),
  ];
}
function Letterhead({ title, children }: { title: string; children?: ReactNode }) {
  const club = str(useStaff((s) => s.club)["club_name"]);
  return <header className="bk-paper-head"><p><b><bdi>{club}</bdi></b></p><h2>{title}</h2>{children}</header>;
}
export function EntriesPaper({ book, names = true }: { book: Book; names?: boolean }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const acc = new Map(book.accounts.map((a) => [String(a["id"]), a]));
  const cat = new Map(book.categories.map((c) => [String(c["id"]), c]));
  const { m } = useSums();
  const title = t("bk.closed.title", { year: str(book.year["name"]) ?? "" });
  return (
    <Paper label={title} lang={locale}>
      <Letterhead title={title}><p>{f.date(dayOf(book.year["from_on"])!)} – {f.date(dayOf(book.year["to_on"])!)}</p></Letterhead>
      <div className="bk-wide"><table className="tbl bk-tight"><thead><tr><th scope="col">{t("bk.h.no")}</th><th scope="col">{t("bk.h.day")}</th><th scope="col" style={{ width: "28%" }}>{t("bk.h.what")}</th><th scope="col">{t("bk.h.account")}</th><th scope="col" style={{ width: "18%" }}>{t("bk.h.category")}</th><th scope="col" className="end">{t("bk.h.in")}</th><th scope="col" className="end">{t("bk.h.out")}</th></tr></thead>
        <tbody>{inOrder(book.entries).map((e) => <tr key={e.id}><td>{e.no || "–"}</td><td><Day>{f.date(e.day)}</Day></td><td><bdi>{names ? titleOf(t, book, e) : plainTitle(t, e)}</bdi></td><td><bdi>{str(acc.get(e.accountId ?? "")?.["name"])}</bdi></td><td><bdi>{str(cat.get(e.categoryId ?? "")?.["name"])}</bdi></td><td className="end">{e.cents > 0 ? m(e.cents) : ""}</td><td className="end">{e.cents < 0 ? m(-e.cents) : ""}</td></tr>)}</tbody>
      </table></div>
    </Paper>
  );
}
export function YearPaper({ book, before, signers }: { book: Book; before: readonly Entry[]; signers: readonly { name: string; role: string }[] }) {
  const { t, locale } = useI18n();
  const title = t("yr.paper", { year: str(book.year["name"]) ?? "" });
  return (
    <Paper label={title} lang={locale}>
      <Letterhead title={title} />
      <AreaTable book={book} before={before} />
      <div style={{ paddingTop: 14 }}><AccountTable book={book} /></div>
      <p className="sm mut" style={{ paddingTop: 10 }}>{t("yr.noAdvice")}</p>
      <div className="bk-signs">{signers.map((x) => <div key={x.role} className="bk-sign"><b><bdi>{x.name}</bdi></b><br />{x.role}</div>)}</div>
    </Paper>
  );
}
export function ReceiptsPaper({ year, receipts, number }: { year: string; receipts: readonly Row[]; number: (r: Row) => string }) {
  const { t, locale, colon } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const title = t("gf.listOf", { year });
  return (
    <Paper label={title} lang={locale}>
      <Letterhead title={title} />
      <div className="bk-wide"><table className="tbl bk-tight"><thead><tr><th scope="col">{t("gf.h.number")}</th><th scope="col">{t("gf.h.issued")}</th><th scope="col">{t("bk.h.from")}</th><th scope="col">{t("bk.h.state")}</th><th scope="col" className="end">{t("bk.h.sum")}</th></tr></thead>
        <tbody>{receipts.map((r) => <tr key={String(r["id"])}><td>{number(r)}</td><td><Day>{dayOf(r["issued_on"]) === null ? "–" : f.date(dayOf(r["issued_on"])!)}</Day></td><td><bdi>{str(r["name"])}</bdi></td><td>{t(r["state"] === "withdrawn" ? "receipts.withdrawn" : "receipts.issued")}{str(r["reason"]) === null ? null : `${colon}${str(r["reason"])!}`}</td><td className="end">{m(cents(r["total"]))}</td></tr>)}</tbody>
      </table></div>
      {receipts.length === 0 ? <p className="mut" style={{ paddingTop: 10 }}>{t("gf.listNone", { year })}</p> : null}
    </Paper>
  );
}
