/** Every run there was, and the one that comes next: for the board this page is "Money". */
import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, NextTo, StateChip, Sum } from "../../components/club.tsx";
import { Btn, Go, SelectField } from "../../components/ui.tsx";
import { num, type Row } from "../../data/rows.ts";
import { spanOf, termAt, type Every, type FeeRule } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { day, preview, sheetOf } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useState } from "react";
import { readNames, type Names } from "./Bills.tsx";
import { ChangedBills } from "./Changed.tsx";
import { changedSince, type Changed } from "./logic/changed.ts";
import { usualDue } from "./CheckRun.tsx";
import { Head, MoneyPage, Note, NotYet, Sect, useRows } from "./parts.tsx";

const PIECES: readonly Every[] = ["year", "half", "quarter", "month"];
const next = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** The time a run is for: as long as the longest fee of the sheet lasts, this one and the next. */
export function termsNow(sheet: readonly FeeRule[], now: string, startMonth: number): string[] {
  const every = PIECES.find((p) => sheet.some((r) => r.every === p && r.for !== "hours")) ?? "year";
  const term = termAt(every, now, startMonth);
  return [term, termAt(every, next(spanOf(term, startMonth)!.to), startMonth)];
}
interface Read { runs: Row[]; terms: string[]; hours: boolean; missing: number; changed: Changed[]; names: Names | null }
async function readRuns(port: StaffPort, club: Row): Promise<Read> {
  const [runs, sheet] = await Promise.all([port.rows("fee_runs", { order: "id.desc" }), sheetOf(port)]);
  const terms = termsNow(sheet, today(port), num(club["year_starts_month"]) ?? 1);
  const billed = runs.some((r) => r["term"] === terms[0] && ["announced", "closed"].includes(String(r["state"])));
  // Whoever joined since the run has no bill yet: counted here, so that nobody is forgotten until next year.
  const missing = billed && port.me().can("fee_runs", "create") ? await preview(port, { term: terms[0]!, dueOn: usualDue(port, club, terms[0]!) }).then((r) => r.bills.length, () => 0) : 0;
  // And whose bill would be another one by now.
  const told = runs.some((r) => ["announced", "closed"].includes(String(r["state"])));
  const changed = told && port.me().can("dues", "create") ? await changedSince(port, num(club["year_starts_month"]) ?? 1).catch(() => []) : [];
  return { runs, terms, missing, changed, names: changed.length === 0 ? null : await readNames(port), hours: sheet.some((r) => r.for === "hours") };
}
export default function Runs({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const read = useRows(() => readRuns(port, club), [port, club]);
  const [term, setTerm] = useState<string | null>(null);
  const title = t(port.me().can("fee_runs", "create") ? "nav.runs" : "nav.money");
  if (read.status !== "ready") return <NotYet title={title} read={read} />;
  const { runs, terms, missing, hours, changed, names } = read.value;
  const me = port.me();
  const treasurer = me.can("fee_runs", "create");
  const open = runs.find((r) => ["writing", "checked"].includes(String(r["state"])));
  const told = runs.find((r) => ["announced", "closed"].includes(String(r["state"])));
  const done = (x: string) => runs.some((r) => r["term"] === x && r["state"] !== "writing");
  const wanted = term ?? (done(terms[0]!) ? terms[1]! : terms[0]!);
  const run = (id: string) => ({ href: hrefOf("run", id), onGo: () => goStaff("run", id) });
  const shown = open ?? told;
  const act = open !== undefined ? (
    <NextTo {...run(String(open["id"]))} line={t(open["state"] === "writing" ? (treasurer ? "mo.runs.notMailed" : "mo.runs.notYet") : open["made_by"] === me.id ? "mo.runs.waits" : "mo.runs.yours")}>{t(open["state"] === "checked" && open["made_by"] !== me.id ? "mo.runs.look" : treasurer ? "mo.runs.goOn" : "mo.runs.see", { title: String(open["title"]) })}</NextTo>
  ) : treasurer && missing > 0 ? (
    <NextTo {...run(`new-${terms[0]!}`)} line={t("mo.runs.joined", { n: missing })}>{t("mo.runs.billThem", { term: terms[0]! })}</NextTo>
  ) : treasurer ? <Next line={t("mo.runs.line")} onPress={() => goStaff("run", `new-${wanted}`)}>{t("mo.runs.prepare", { term: wanted })}</Next> : undefined;
  return (
    <MoneyPage title={title} act={act} side={treasurer ? (
      <div className="rule col" style={{ paddingTop: 14 }}>
        <SelectField label={t("mo.runs.which")} value={wanted} options={terms.map((x) => ({ value: x, label: x }))} onChange={(e) => setTerm(e.target.value)} />
        {open !== undefined || missing > 0 ? <Btn onClick={() => goStaff("run", `new-${wanted}`)}>{t("mo.runs.prepare", { term: wanted })}</Btn> : null}
        {hours ? <Btn onClick={() => goStaff("run", `new-${wanted}-hours`)}>{t("mo.runs.hours", { term: wanted })}</Btn> : null}
      </div>
    ) : undefined}>
      {shown === undefined ? <Head name={t("nav.runs")} no="0" hollow note={t("mo.runs.noneSub")} icon="info">{t("mo.runs.none")}</Head> : (
        <Head name={String(shown["title"])} no={num(shown["payers"]) ?? 0} {...(open === undefined ? {} : { hollow: true })} icon={open === undefined ? "mail-check" : "eye"} note={open === undefined ? t("mo.runs.toldOn", { d: f.day(String(shown["announced_at"] ?? shown["created_at"])) }) : t(open["state"] === "checked" ? "runs.checked" : "mo.run.nothingMailed")}>{t("mo.runs.sum", { n: num(shown["payers"]) ?? 0, m: f.money(num(shown["wanted"]) ?? 0), d: f.day(day(shown["due_on"])!) })}</Head>
      )}
      {!treasurer && open === undefined ? <Note icon="info">{t("mo.runs.board")}</Note> : null}
      {names === null ? null : <ChangedBills port={port} list={changed} names={names} />}
      {runs.length === 0 ? null : (
        <Sect title={t("mo.runs.all")}>
          <ul className="mo-rows far">
            {runs.map((r) => <li key={String(r["id"])}><span className="grow"><Go {...run(String(r["id"]))}><b><bdi>{String(r["title"])}</bdi></b></Go><br /><span className="mut">{t("mo.runs.due", { n: num(r["payers"]) ?? 0, d: f.dayYear(day(r["due_on"])!) })}</span></span><StateChip of="runs" state={r["state"]} /><Sum of={r["wanted"]} /></li>)}
          </ul>
        </Sect>
      )}
      <p className="row wrap"><Go href={hrefOf("fees")} onGo={() => goStaff("fees")} hidden={!treasurer}>{t("mo.runs.toSheet")}</Go><Go href={hrefOf("behind")} onGo={() => goStaff("behind")}>{t("mo.runs.toBehind")}</Go></p>
    </MoneyPage>
  );
}
