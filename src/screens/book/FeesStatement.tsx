/** Somebody asks for a gift receipt for their fees. They get none: they get a plain statement of who paid what, for whom, on which day. */
import { useState } from "react";

import { Day, Facts, Next } from "../../components/club.tsx";
import { Btn, Empty, Say, SelectField } from "../../components/ui.tsx";
import { str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { paidIn, type Gifts } from "../../staff/ports/book.ts";
import type { StaffPort } from "../../staff/port.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { LetterPage } from "../money/Letters.tsx";
import { MoneyPage, NotYet, Sect, useRows } from "../money/parts.tsx";
import { FindGiver, toGifts } from "./GiftNew.tsx";
import { Amt, useSums } from "./parts.tsx";

/** `<year>-<person>`, or nothing yet. */
export function FeesStatement({ port, rest, all }: { port: StaffPort; rest: string; all: Gifts }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const club = useStaff((s) => s.club);
  const [, year = all.today.slice(0, 4), person = null] = /^(\d{4})-(.+)$/.exec(rest) ?? [];
  const read = useRows(async () => (person === null ? null : { who: await port.row("people", person), paid: await paidIn(port, person, year) }), [port, person, year]);
  const [paper, setPaper] = useState(false);
  if (read.status !== "ready") return <NotYet title={t("gf.fees.title")} read={read} />;
  const go = (y: string, p: string) => goStaff("gifts", `fees-${y}-${p}`);
  if (person === null || read.value === null || read.value.who === null)
    return <MoneyPage title={t("gf.fees.open")} shown onBack={toGifts}><div className="col bk-form"><p>{t("gf.fees.sub")}</p><FindGiver port={port} label={t("gf.fees.who")} onPick={(p) => go(year, String(p["id"]))} /></div></MoneyPage>;
  const { who, paid } = read.value;
  const name = str(who["name"]) ?? "";
  const sum = paid.reduce((n, p) => n + p.cents, 0);
  const now = Number(all.today.slice(0, 4));
  const deductible = yes(all.settings["fees_deductible"]);
  const table = (
    <table className="tbl bk-tight"><thead><tr><th scope="col">{t("bk.h.day")}</th><th scope="col">{t("gf.fees.for")}</th><th scope="col">{t("gf.fees.by")}</th><th scope="col" className="end">{t("bk.h.sum")}</th></tr></thead>
      <tbody>{paid.map((p, i) => <tr key={i}><td><Day>{f.date(p.day)}</Day></td><td>{t("gf.fees.bill", { n: p.bill })}{p.lines.map((l, k) => <span key={k}><br /><span className="mut"><bdi>{[l.text, l.who].filter((x) => x !== null && x !== "").join(comma)}</bdi></span></span>)}</td><td>{t(`gf.fees.way.${p.way}`)}</td><td className="end"><Amt of={p.cents} /></td></tr>)}</tbody>
      <tfoot><tr><td colSpan={3}><b>{t("yr.together")}</b></td><td className="end"><b><Amt of={sum} /></b></td></tr></tfoot>
    </table>
  );
  return (
    <MoneyPage title={t("gf.fees.asks", { who: name })} shown onBack={toGifts}
      side={<><SelectField label={t("gf.fees.year")} value={year} onChange={(e) => go(e.target.value, person)} options={[0, 1, 2, 3].map((n) => ({ value: String(now - n), label: String(now - n) }))} /><Facts rows={[[t("gf.fees.paid", { year }), <b key="s"><Amt of={sum} /></b>]]} /></>}
      {...(paid.length === 0 ? {} : { act: <Next icon="printer" onPress={() => { setPaper(true); setTimeout(() => window.print(), 60); }}>{t("gf.fees.print")}</Next> })}>
      <Say tone="info" icon="circle-help" title={t("gf.fees.no")}>{t(deductible ? "gf.fees.deductible" : "gf.fees.noSub", { who: name, m: m(sum), year })}</Say>
      <Sect title={t("gf.fees.can")}><div className="rule col" style={{ paddingTop: 14 }}><p style={{ fontSize: 19 }}>{t("gf.fees.what")}</p></div></Sect>
      {paid.length === 0 ? <Empty>{t("gf.fees.none", { year })}</Empty> : <><div><Btn kind="quiet" icon="eye" onClick={() => setPaper(!paper)}>{t(paper ? "gf.fees.hide" : "gf.fees.show")}</Btn></div>
        <div className={paper ? "bk-print" : "bk-print bk-hidden"}><LetterPage to={who} on={all.today} label={t("gf.fees.title")} title={t("gf.fees.head", { year })}><p>{t("gf.fees.text", { who: name, m: m(sum), year, club: str(club["club_name"]) ?? "" })}</p>{table}<p>{t("gf.fees.foot")}</p></LetterPage></div></>}
    </MoneyPage>
  );
}
