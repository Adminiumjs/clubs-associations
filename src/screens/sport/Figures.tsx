/** The members of one day, as an association or the town wants to know them: a table to read off, to copy, to print. */
import { useMemo, useState } from "react";

import "./sport.css";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next } from "../../components/club.tsx";
import { useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, Go, SelectField, TextField } from "../../components/ui.tsx";
import { str } from "../../data/rows.ts";
import { ANSWERS, bandsOf, figuresOn, honoursIn, membersOn, tableFile, tableText, underAge, type Counts, type Figures as Count } from "../../figures/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today } from "../../staff/port.ts";
import { figureInput } from "../../staff/ports/sport.ts";
import { goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Line, Office, Part } from "../office/parts.tsx";

const SPLIT = [...ANSWERS, "all"] as const;
const WHOLE = "";
export default function Figures({ port }: ScreenProps) {
  const { t, locale, colon, comma } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => figureInput(port), [port, version]));
  const [department, setDepartment] = useState(WHOLE);
  const [day, setDay] = useState(`${today(port).slice(0, 4)}-01-01`);
  const [text, setText] = useState<string | null>(null);
  const value = read.status === "ready" ? read.value : null;
  const worked = useMemo(() => {
    if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const of = department === WHOLE ? null : department;
    return { all: figuresOn(value.input, day, of), under: underAge(membersOn(value.input, day, of).people, day), each: value.departments.map((d) => ({ row: d, figures: figuresOn(value.input, day, String(d["id"])) })), honours: honoursIn(value.input, Number(day.slice(0, 4)), day > today(port) ? day : today(port)) };
  }, [value, day, department, port]);
  if (read.status === "loading") return <Office title={t("nav.figures")}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.figures")}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const { departments, split } = read.value;
  const COLUMNS = split ? SPLIT : (["all"] as const);
  const number = (n: number) => new Intl.NumberFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale).format(n);
  const cell = (n: number) => (n === 0 ? "–" : number(n));
  const choose = <TextField label={t("sp.fig.day")} type="date" value={day} onChange={(e) => setDay(e.target.value)} />;
  if (worked === null) return <Office title={t("nav.figures")}>{choose}</Office>;

  const { all, honours, each, under } = worked;
  const chosen = departments.find((d) => String(d["id"]) === department);
  const heads = [t("sp.fig.born"), ...COLUMNS.map((k) => t(`sp.fig.${k}`))];
  const line = (c: Counts) => COLUMNS.map((k) => c[k]);
  const table = (x: Count) => [...x.years.map((y) => [y.born ?? t("sp.fig.noYear"), ...line(y.counts)]), [t("sp.fig.together"), ...line(x.total)]];
  const copy = () => {
    const rows = tableText([heads, ...table(all)]);
    const done = navigator.clipboard?.writeText(rows);
    if (done === undefined) return setText(rows);
    void done.then(() => { setText(null); tell(t("sp.fig.copied")); }, () => setText(rows));
  };
  const file = () => {
    const parts: [string, Count][] = [[t("sp.fig.whole"), figuresOn(read.value.input, day)], ...each.map((e): [string, Count] => [str(e.row["name"]) ?? "", e.figures])];
    const url = URL.createObjectURL(new Blob([tableFile([[t("sp.fig.department"), ...heads], ...parts.flatMap(([name, x]) => table(x).map((r) => [name, ...r]))])], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${t("sp.fig.file")}-${day}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const third = Math.max(1, Math.ceil(all.years.length / 3));
  const columns = [0, 1, 2].map((i) => all.years.slice(i * third, (i + 1) * third)).filter((c) => c.length > 0);
  const list = [{ value: WHOLE, label: t("sp.fig.whole") }, ...departments.map((d) => ({ value: String(d["id"]), label: str(d["name"]) ?? "" }))];
  const bands = bandsOf(all).filter((b) => b.counts.all > 0);
  return (
    <Office
      className="sp-fig"
      title={chosen === undefined ? t("sp.fig.members") : <bdi>{str(chosen["name"])}</bdi>}
      no={number(all.total.all)}
      say={t("sp.fig.on", { day: f.date(day) })}
      act={
        <>
          <Next icon="copy" line={t("sp.fig.for")} onPress={copy}>{t("sp.fig.copy")}</Next>
          <Btn wide icon="printer" onClick={() => window.print()}>{t("sp.fig.print")}</Btn>
          <Btn wide icon="download" onClick={file}>{t("sp.fig.save")}</Btn>
        </>
      }
    >
      <p className="sp-paper-head"><b>{str(read.value.club?.["club_name"])}</b><br />{chosen === undefined ? t("sp.fig.members") : str(chosen["name"])}{colon}{number(all.total.all)}{comma}{f.date(day)}</p>
      {text === null ? null : <label className="col"><span className="lbl">{t("sp.fig.byHand")}</span><textarea readOnly rows={6} value={text} onFocus={(e) => e.currentTarget.select()} /></label>}
      <div className="sp-choose">
        {list.length > 6 ? <SelectField label={t("sp.fig.which")} value={department} onChange={(e) => setDepartment(e.target.value)} options={list} /> : list.length > 1 ? <Choose label={t("sp.fig.which")} list={list} value={department} onPick={setDepartment} /> : null}
        {choose}
      </div>
      <dl className="rule sp-facts">{COLUMNS.map((k) => <div key={k}><dt>{t(k === "all" ? "sp.fig.together" : k === "no_answer" ? "sp.fig.noAnswer" : k === "diverse" ? "sp.fig.diverseLong" : `sp.fig.${k}`)}</dt><dd>{number(all.total[k])}</dd></div>)}</dl>
      {split ? null : <Line icon="info">{t("sp.fig.noSplit")}</Line>}
      {!split || all.total.no_answer === 0 ? null : <Line icon="info">{t("sp.fig.noAnswers", { n: all.total.no_answer })}</Line>}
      {all.notReported === 0 ? null : <Line icon="info">{t("sp.fig.notReported", { n: all.notReported })}</Line>}
      {all.noLastDay.length === 0 ? null : <Line icon="circle-alert">{t("sp.fig.noLastDay", { n: all.noLastDay.length, names: all.noLastDay.slice(0, 8).join(comma) })}</Line>}
      <section>
        <h2 style={{ marginBottom: 12 }}>{t("sp.fig.byYear")}</h2>
        {all.years.length === 0 ? <p>{t("sp.fig.nobody")}</p> : (
          <div className="sp-years">
            {columns.map((c, i) => (
              <table key={i} className="tbl rule">
                <thead><tr>{heads.map((h, k) => <th key={h} scope="col" className={k === 0 ? undefined : "end"}>{h}</th>)}</tr></thead>
                <tbody>{c.map((y) => <tr key={String(y.born)}><td>{y.born ?? t("sp.fig.noYear")}</td>{COLUMNS.map((k) => <td key={k} className="end">{k === "all" ? <b>{number(y.counts[k])}</b> : cell(y.counts[k])}</td>)}</tr>)}</tbody>
              </table>
            ))}
          </div>
        )}
      </section>
      <div className="sp-two">
        <Part title={t("sp.fig.byAge", { year: day.slice(0, 4) })}>
          <table className="tbl">
            <thead><tr>{[t("sp.fig.age"), ...heads.slice(1)].map((h, k) => <th key={h} scope="col" className={k === 0 ? undefined : "end"}>{h}</th>)}</tr></thead>
            <tbody>{bands.map((b) => <tr key={b.from}><td>{b.to === null ? t("sp.fig.from", { from: b.from }) : t("sp.fig.fromTo", { from: b.from, to: b.to })}</td>{COLUMNS.map((k) => <td key={k} className="end">{k === "all" ? <b>{number(b.counts[k])}</b> : cell(b.counts[k])}</td>)}</tr>)}</tbody>
          </table>
          <p style={{ paddingTop: 12 }}>{t("sp.fig.under", { n: under, day: f.date(day) })}</p>
        </Part>
        {chosen !== undefined || departments.length === 0 ? null : (
          <Part title={t("sp.fig.byDepartment")}>
            <table className="tbl">
              <thead><tr>{[t("sp.fig.department"), ...heads.slice(1)].map((h, k) => <th key={h} scope="col" className={k === 0 ? undefined : "end"}>{h}</th>)}</tr></thead>
              <tbody>{each.map((e) => <tr key={String(e.row["id"])}><td><bdi>{str(e.row["name"])}</bdi></td>{COLUMNS.map((k) => <td key={k} className="end">{k === "all" ? <b>{number(e.figures.total[k])}</b> : cell(e.figures.total[k])}</td>)}</tr>)}</tbody>
            </table>
            <p style={{ paddingTop: 12 }} className="mut">{t("sp.fig.twice")}</p>
          </Part>
        )}
      </div>
      <Part title={t("sp.fig.long", { year: day.slice(0, 4) })}>
        {honours.length === 0 ? <p style={{ paddingTop: 14 }}>{t("sp.fig.longNone")}</p> : (
          <div className="sp-honours">
            {honours.map((h) => (
              <div key={h.years}>
                <h3 className="big">{t("sp.fig.years", { n: h.years })}</h3>
                <p>{t("sp.fig.since", { year: String(h.since) })}</p>
                <ul>{h.people.map((p) => <li key={p.memberId}><Go href={hrefOf("member", p.memberId)} onGo={() => goStaff("member", p.memberId)}><b><bdi>{p.name}</bdi></b></Go></li>)}</ul>
              </div>
            ))}
          </div>
        )}
      </Part>
    </Office>
  );
}
