/** The two tables of a year: what came in and went out by area, and what the accounts held on the last day. */
import { Icon } from "../../components/ui.tsx";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { accountsOf, type Book } from "../../staff/ports/book.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { day as dayOf } from "../../staff/ports/money.ts";
import { yearSheet, type Entry } from "./logic/entries.ts";
import { Amt, useSums } from "./parts.tsx";
import { areaName } from "./papers.tsx";

const Cell = ({ of, bold = false, old = false, label }: { of: number; bold?: boolean; old?: boolean; label: string }) => <td className={`end${old ? " mut" : ""}`} data-l={label}>{of === 0 && !bold ? null : bold ? <b><Amt of={of} /></b> : <Amt of={of} />}</td>;
export function AreaTable({ book, before, brief = false }: { book: Book; before: readonly Entry[]; brief?: boolean }) {
  const { t } = useI18n();
  const { m } = useSums();
  const sheet = yearSheet(book.entries, book.categories, before);
  const year = str(book.year["name"]) ?? "";
  const last = str(yearBefore(book)?.["name"]) ?? t("yr.before");
  // Whoever cannot read the year before, or has none, gets no columns of noughts that say it was empty.
  const two = before.length > 0;
  const heads = [t("yr.inOf", { year }), t("yr.outOf", { year }), t("yr.inOf", { year: last }), t("yr.outOf", { year: last })];
  return (
    <>
      <table className="tbl bk-year">
        <thead><tr><th scope="col">{t("bk.h.area")}</th>{(two ? heads : heads.slice(0, 2)).map((h) => <th key={h} scope="col" className="end">{h}</th>)}</tr></thead>
        <tbody>
          {sheet.areas.map((a) => [
            <tr key={a.area} className="area"><th scope="row">{areaName(t, a.area)}</th><Cell bold of={a.in} label={heads[0]!} /><Cell bold of={a.out} label={heads[1]!} />{two ? <><Cell bold old of={a.before.in} label={heads[2]!} /><Cell bold old of={a.before.out} label={heads[3]!} /></> : null}</tr>,
            ...(brief ? [] : a.categories.map((c) => <tr key={c.id} className="cat"><th scope="row"><bdi>{c.name}</bdi></th><Cell of={c.now.in} label={heads[0]!} /><Cell of={c.now.out} label={heads[1]!} />{two ? <><Cell old of={c.before.in} label={heads[2]!} /><Cell old of={c.before.out} label={heads[3]!} /></> : null}</tr>)),
          ])}
        </tbody>
        <tfoot><tr className="area"><th scope="row">{t("yr.together")}</th><Cell bold of={sheet.now.in} label={heads[0]!} /><Cell bold of={sheet.now.out} label={heads[1]!} />{two ? <><Cell bold old of={sheet.before.in} label={heads[2]!} /><Cell bold old of={sheet.before.out} label={heads[3]!} /></> : null}</tr></tfoot>
      </table>
      {sheet.nowhere.length === 0 ? null : <p className="bad" style={{ paddingTop: 10 }}>{t("yr.nowhere", { n: sheet.nowhere.length, m: m(sheet.nowhere.reduce((n, e) => n + e.cents, 0)) })}</p>}
      {sheet.underway === 0 ? null : <p className="bad" style={{ paddingTop: 10 }}>{t("yr.underway", { m: m(sheet.underway) })}</p>}
    </>
  );
}
export const yearBefore = (book: Pick<Book, "years" | "year">) => [...book.years].filter((y) => String(y["from_on"]) < String(book.year["from_on"])).sort((a, b) => String(b["from_on"]).localeCompare(String(a["from_on"])))[0] ?? null;
export function AccountTable({ book }: { book: Book }) {
  const { t } = useI18n();
  const f = useFormat();
  const heads = [t("yr.on", { d: f.day(dayOf(book.year["from_on"])!) }), t("yr.entries"), t("yr.should"), t("yr.is"), t("yr.difference")];
  return (
    <table className="tbl bk-year">
      <thead><tr><th scope="col">{t("bk.h.account")}</th>{heads.map((h) => <th key={h} scope="col" className="end">{h}</th>)}</tr></thead>
      <tbody>
        {accountsOf(book).map((a) => (
          <tr key={a.id} className="acc">
            <th scope="row"><b><bdi>{str(a.account["name"])}</bdi></b>{a.note === null ? null : <><br /><span className="mut" style={{ fontWeight: 400 }}><bdi>{a.note}</bdi></span></>}</th>
            <td className="end" data-l={heads[0]}><Amt of={a.opening} /></td><td className="end" data-l={heads[1]}><Amt of={a.entries} /></td><td className="end" data-l={heads[2]}><Amt of={a.should} /></td>
            <td className="end" data-l={heads[3]}>{a.is === null ? "–" : <Amt of={a.is} />}</td>
            <td className="end" data-l={heads[4]}>{a.difference === null ? "–" : a.difference === 0 ? <span className="row good" style={{ justifyContent: "flex-end", gap: 6 }}><Icon name="check" size={20} />{t("yr.none")}</span> : <b className="bad"><Amt of={a.difference} sign /></b>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
