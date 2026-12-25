/** What was given to the club, by whom, and which of it has a receipt. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { hrefOf } from "../../app/address.ts";
import { Day, Facts, NextTo, StateChip } from "../../components/club.tsx";
import { useEvery } from "../../components/saving.tsx";
import { Btn, Chip, Empty, Go, Say } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { cents, day as dayOf } from "../../staff/ports/money.ts";
import { readGifts, unnamedGifts, type Gifts as Read } from "../../staff/ports/book.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { Head, MoneyPage, NotYet, Sect, useRows } from "../money/parts.tsx";
import { FeesStatement } from "./FeesStatement.tsx";
import { GiftNew, GiverNew } from "./GiftNew.tsx";
import { MOVED } from "./logic/missing.ts";
import { certifiable, isThing, nextNumber, numberOf, thingOf, waitsForReceipt, yearOf } from "./logic/receipts.ts";
import { csv, inCell } from "./logic/csv.ts";
import { Amt, fileName, handOver, sized, To, useSums } from "./parts.tsx";
import { ReceiptPage } from "./ReceiptPage.tsx";
import { ReturnGift } from "./ReturnGift.tsx";

export default function GiftsPage({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const read = useRows(() => readGifts(port), [port]);
  useEvery(60_000, read.reload);
  if (read.status !== "ready") return <NotYet title={t("nav.gifts")} read={read} />;
  const all = read.value;
  const [, kind = "", id = ""] = /^(new|giver|bank|r|l|p|back|fees|y)(?:-(.+))?$/.exec(rest ?? "") ?? [];
  if (kind === "new" || kind === "bank") return <GiftNew key={rest} port={port} all={all} person={kind === "new" && id !== "" ? id : null} entry={kind === "bank" ? id : null} />;
  if (kind === "giver") return <GiverNew port={port} entry={id === "" ? null : id} />;
  if (kind === "back") return <ReturnGift key={rest} port={port} all={all} id={id} />;
  if (kind === "fees") return <FeesStatement key={rest} port={port} rest={id} all={all} />;
  if (kind !== "" && id !== "") return <ReceiptPage key={rest} port={port} all={all} what={kind as "r" | "l" | "p" | "y"} id={id} />;
  return <List port={port} all={all} year={/^\d{4}$/.test(rest ?? "") ? rest! : all.today.slice(0, 4)} />;
}
/** Where a gift stands: its receipt, or why it has none. */
export const receiptsOf = (all: Read, gift: string): Row[] => {
  const mine = new Set(all.lines.filter((l) => idOf(l["donation_id"]) === gift).map((l) => idOf(l["receipt_id"])));
  return all.receipts.filter((r) => mine.has(String(r["id"])));
};
export const nameOfGiver = (all: Read, id: unknown): string => str(all.people.get(String(id))?.["name"]) ?? "–";

function List({ port, all, year }: { port: StaffPort; all: Read; year: string }) {
  const { t, locale, comma, colon } = useI18n();
  const f = useFormat();
  const { m, currency } = useSums();
  const club = str(useStaff((s) => s.club)["club_name"]) ?? "";
  const [most, setMost] = useState(100);
  const german = all.settings["country"] === "DE";
  const may = port.me().can("donations", "create");
  // A gift sent back in another year than it came stands in both: in one with plus, in the other with minus.
  const rows = [
    ...all.gifts.filter((g) => yearOf(g) === year).map((g) => ({ key: `g${String(g["id"])}`, day: dayOf(g["day"])!, gift: g, back: false })),
    ...all.gifts.filter((g) => g["state"] === "returned" && (dayOf(g["returned_on"]) ?? "").slice(0, 4) === year).map((g) => ({ key: `b${String(g["id"])}`, day: dayOf(g["returned_on"])!, gift: g, back: true })),
  ].sort((a, b) => a.day.localeCompare(b.day) || Number(a.back) - Number(b.back) || Number(a.gift["id"]) - Number(b.gift["id"]));
  const money = rows.filter((r) => MOVED.includes(String(r.gift["way"])));
  const sum = money.reduce((n, r) => n + (r.back ? -1 : 1) * cents(r.gift["amount"]), 0);
  const givers = new Set(money.filter((r) => !r.back && r.gift["state"] === "received").map((r) => idOf(r.gift["person_id"]))).size;
  const things = rows.filter((r) => !r.back && ["thing", "waived_expense"].includes(String(r.gift["way"]))).reduce((n, r) => n + cents(r.gift["amount"]), 0);
  const unnamed = unnamedGifts(all.entries, all.gifts);
  const waiting = rows.filter((r) => !r.back && waitsForReceipt(r.gift)).sort((a, b) => a.day.localeCompare(b.day));
  const making = all.receipts.filter((r) => r["state"] === "making");
  const issued = all.receipts.filter((r) => r["state"] !== "making" && (dayOf(r["issued_on"]) ?? "").startsWith(year));
  const count = (state: string) => issued.filter((r) => r["state"] === state).length;
  const years = [...new Set([all.today.slice(0, 4), ...all.gifts.map(yearOf)])].sort().reverse();
  const first = waiting[0]?.gift;
  // Nobody needs ten receipts for one year that is over: they get one.
  const together = first === undefined || !german || year >= all.today.slice(0, 4) ? [] : certifiable(all.gifts, String(first["person_id"]), year);
  const go = first === undefined ? null : !german ? `l-${String(first["id"])}` : together.length > 1 ? `y-${year}-${String(first["person_id"])}` : `r-${String(first["id"])}`;
  const act = ((): ReactNode => {
    if (!may) return undefined;
    if (making.length > 0) { const r = making[0]!; return <NextTo href={hrefOf("gifts", `p-${String(r["id"])}`)} onGo={() => goStaff("gifts", `p-${String(r["id"])}`)} icon="file-check" line={t("gf.making")}>{t("gf.making.go")}</NextTo>; }
    if (unnamed.length > 0) { const e = unnamed[0]!; return <NextTo href={hrefOf("gifts", `bank-${e.id}`)} onGo={() => goStaff("gifts", `bank-${e.id}`)} icon="user-plus" line={t("gf.unnamed.line", { n: unnamed.length })}>{t("gf.unnamed.go")}</NextTo>; }
    return go === null || first === undefined ? undefined : <NextTo href={hrefOf("gifts", go)} onGo={() => goStaff("gifts", go)} line={t(german ? "gf.next.none" : "gf.next.letter", { who: nameOfGiver(all, first["person_id"]) })}>{t(german ? "gf.write" : "gf.write.letter")}</NextTo>;
  })();
  const download = () => handOver(fileName(club, "gifts", year), csv([[t("bk.h.day"), t("bk.h.from"), t("gf.h.way"), t("gf.h.purpose"), t("bk.h.sum"), t("bk.h.state"), t("gf.h.number")], ...rows.map((r) => [r.day, nameOfGiver(all, r.gift["person_id"]), t(`gf.way.${String(r.gift["way"]) as "bank"}`), isThing(r.gift) ? `${thingOf(r.gift).what} (${thingOf(r.gift).source})` : str(r.gift["purpose"]), inCell(locale, currency, cents(r.gift["amount"])), t(r.back ? "gifts.returned" : "gifts.received"), receiptsOf(all, String(r.gift["id"])).map((x) => numberOf(x, all.today)).join(", ")])], locale));
  return (
    <MoneyPage title={t("nav.gifts")}
      side={<>
        {!german ? null : <Facts rows={[[t("gf.issued"), String(count("issued"))], [t("gf.withdrawnKept"), String(count("withdrawn"))], [t("gf.nextNumber"), <bdi key="n" className="m">{nextNumber(all.receipts, all.today)}</bdi>]]} />}
        <div className="col" style={{ gap: 10 }}><To view="gifts" rest="fees" icon="file-text" wide>{t("gf.fees.open")}</To><Btn icon="download" wide onClick={download}>{t("gf.file")}</Btn></div>
      </>}
      {...(act === undefined ? {} : { act })}
      {...(years.length < 2 ? {} : { top: <nav className="row wrap bk-years" aria-label={t("yr.years")}>{years.map((y) => (y === year ? <span key={y} aria-current="page" className="btn q on"><b>{y}</b></span> : <Go key={y} className="btn q" href={hrefOf("gifts", y)} onGo={() => goStaff("gifts", y)}>{y}</Go>))}</nav> })}>
      <Head name={t("gf.of", { year })} no={m(sum)} size={sized(m(sum), 150)}>{t(givers === 0 ? "gf.fromNobody" : "gf.from", { n: givers })}{things === 0 ? null : <>. {t("gf.things", { m: m(things) })}</>}</Head>
      {unnamed.length === 0 ? null : (
        <Sect title={t("gf.unnamed")}>
          <p style={{ marginBottom: 12 }}>{t("gf.unnamed.sub")}</p>
          <ul className="rule bk-plain">{unnamed.map((e) => { const line = all.bank.get(e.bankLineId!); return <li key={e.id} className="row wrap bk-line"><span className="when"><Day>{f.day(e.day)}</Day></span><b className="grow"><bdi>{[line?.name, line?.text].filter((x) => x != null).join(comma) || t("bk.is.in")}</bdi></b><Amt of={e.cents} />{may ? <To view="gifts" rest={`bank-${e.id}`} icon="user-plus">{t("gf.unnamed.go")}</To> : null}</li>; })}</ul>
        </Sect>
      )}
      <Sect title={t("gf.entries", { n: rows.length })}>
        {rows.length === 0 ? <Empty>{t("gf.none")}</Empty> : (
          <table className="tbl mo-tbl bk-list">
            <thead><tr><th scope="col">{t("bk.h.day")}</th><th scope="col">{t("bk.h.from")}</th><th scope="col"><span className="vh">{t("gf.h.receipt")}</span></th><th scope="col" className="end">{t("bk.h.sum")}</th><th scope="col"><span className="vh">{t("bk.h.do")}</span></th></tr></thead>
            <tbody>
              {rows.slice(0, most).map(({ key, day, gift, back }) => {
                const id = String(gift["id"]);
                const papers = receiptsOf(all, id);
                const live = papers.find((r) => r["state"] !== "withdrawn");
                const thing = isThing(gift);
                const gone = withdrawnFor(all, gift, papers);
                return (
                  <tr key={key}>
                    <td><Day>{f.day(day)}</Day></td>
                    <td className="wide up2"><b><bdi>{nameOfGiver(all, gift["person_id"])}</bdi></b>
                      {back ? <><br /><span className="mut">{t("gf.row.back", { d: f.date(dayOf(gift["day"])!) })}</span></> : null}
                      {!back && thing ? <><br /><span className="mut">{t("gf.row.thing", { ...thingOf(gift) })}</span></> : !back && gift["way"] === "waived_expense" ? <><br /><span className="mut">{t("gf.way.waived_expense")}{str(gift["purpose"]) === null ? null : `${colon}${str(gift["purpose"])!}`}</span></> : !back && str(gift["purpose"]) !== null ? <><br /><span className="mut"><bdi>{str(gift["purpose"])}</bdi></span></> : null}
                      {back ? null : [...gone, ...papers.filter((r) => r["state"] !== "withdrawn")].map((r) => <span key={String(r["id"])}><br /><Go href={hrefOf("gifts", `p-${String(r["id"])}`)} onGo={() => goStaff("gifts", `p-${String(r["id"])}`)}><span className="mut"><bdi className="m">{numberOf(r, all.today)}</bdi>{r["state"] === "withdrawn" ? `${comma}${t("gf.row.withdrawn", { why: str(r["reason"]) ?? "" })}` : r["state"] === "making" ? `, ${t("receipts.making")}` : gone.length > 0 ? `, ${t("gf.row.instead")}` : ""}</span></Go></span>)}
                      {back || live !== undefined || gift["state"] === "returned" || !german || !waitsForReceipt(gift) ? null : <><br /><span className="mut">{t("gf.row.none")}</span></>}
                      {!back && gift["state"] === "returned" ? <><br /><span className="mut">{t("gf.row.sentBack", { d: f.date(dayOf(gift["returned_on"])!) })}</span></> : null}
                    </td>
                    <td>{back ? <StateChip of="gifts" state="returned" /> : live !== undefined ? <StateChip of="receipts" state={live["state"]} /> : !may || gift["state"] === "returned" || idOf(gift["person_id"]) === null ? null : german && waitsForReceipt(gift) ? <To view="gifts" rest={`r-${id}`}>{t("gf.write")}</To> : <To view="gifts" rest={`l-${id}`} icon="printer">{t("gf.write.letter")}</To>}</td>
                    <td className="end up"><Amt of={back ? -cents(gift["amount"]) : cents(gift["amount"])} /></td>
                    <td className="end">{back || !may || gift["state"] === "returned" ? null : <To view="gifts" rest={`back-${id}`} quiet>{t("gf.back")}</To>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {rows.length > most ? <div style={{ paddingTop: 12 }}><Btn onClick={() => setMost(most + 200)}>{t("bk.list.more", { n: rows.length - most })}</Btn></div> : null}
      </Sect>
      {may ? <div className="row wrap" style={{ gap: 12 }}><To view="gifts" rest="new" icon="plus">{t("gf.new")}</To><To view="gifts" rest="giver" icon="user-plus">{t("gf.giver")}</To></div> : null}
      {german ? null : <Say tone="info" icon="circle-help" title={t("gf.abroad")}>{t("gf.abroadSub")}</Say>}
      {issued.filter((r) => r["state"] === "withdrawn").length === 0 ? null : <p><Chip icon="x">{t("gf.keptNote")}</Chip></p>}
    </MoneyPage>
  );
}
/**
 * Receipts that were withdrawn let go of their gifts, so that a new one can hold them: which gift one was for is told by its giver
 * and by the sum it kept in its lines.
 */
export function withdrawnFor(all: Read, gift: Row, live: readonly Row[]): Row[] {
  const seen = new Set(live.map((r) => String(r["id"])));
  return all.receipts.filter((r) => r["state"] === "withdrawn" && !seen.has(String(r["id"])) && idOf(r["person_id"]) === idOf(gift["person_id"]) && all.lines.some((l) => idOf(l["receipt_id"]) === String(r["id"]) && idOf(l["donation_id"]) === null && dayOf(l["day"]) === dayOf(gift["day"]) && cents(l["amount"]) === cents(gift["amount"])));
}
