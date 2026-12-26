/** The fee sheet: what everybody pays, on one page. Next year's is a copy with new prices; nobody is billed by either. */
import { useMemo, useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Dep, Next, Paper, PrintBtn, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { useTyping } from "../../components/sums.ts";
import { Btn, IconBtn, Say, Segments, TextField } from "../../components/ui.tsx";
import { byId, num, str, type Row } from "../../data/rows.ts";
import { addDays, workOut, type FeeInput } from "../../fees/index.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { enough, finds } from "../../lib/names.ts";
import { draftSheet, feeInput, saveSheet, sheetProblems } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { FeeEdit } from "./FeeEdit.tsx";
import { closeGap, groupOf, nextYear, pricesOf, setPriceOf, sheetOn, withId, yearsOf, type Fee, type Group, type Price } from "./logic/sheet.ts";
import { firstOf, Head, keepHere, kept, MoneyPage, nameOf, NotYet, Sect, useRows } from "./parts.tsx";

interface Read { input: FeeInput; departments: Row[]; kinds: Row[]; people: Map<string, Row>; told: Map<string, number> }
async function readSheet(port: StaffPort, term: string): Promise<Read> {
  const [input, departments, kinds, people, runs] = await Promise.all([
    feeInput(port, { term, dueOn: today(port) }), port.rows("departments", { order: "position.asc" }), port.rows("member_kinds"), port.rows("people"), port.rows("fee_runs", { where: [{ column: "state", op: "in", value: ["announced", "closed"] }] }),
  ]);
  const told = new Map<string, number>();
  for (const r of runs) { const year = String(r["term"]).slice(0, 4); told.set(year, (told.get(year) ?? 0) + (num(r["payers"]) ?? 0)); }
  return { input, departments, kinds, people: byId(people), told };
}
export default function Fees({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const start = num(club["year_starts_month"]) ?? 1;
  const now = today(port);
  const read = useRows(() => readSheet(port, now.slice(0, 4)), [port, now]);
  const [term, setTerm] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ from: string; raise: string; rows: Fee[] | null } | null>(() => { const was = kept<{ from: string; raise: string; rows: Fee[] | null }>("sheet", { from: "", raise: "0", rows: null }); return was.rows === null ? null : was; });
  const [edit, setEdit] = useState<Fee | "new" | null>(null);
  const [wall, setWall] = useState(false);
  const [tried, setTried] = useState(false);
  /** Prices that are no sum yet, by fee and step. */
  const [unread, setUnread] = useState<ReadonlySet<string>>(new Set());
  const saving = useSaving();
  const title = t("nav.fees");
  if (read.status !== "ready") return <NotYet title={title} read={read} />;
  const { input, departments, kinds, told } = read.value;
  const sheet = input.sheet;
  const years = yearsOf(sheet, now, start);
  const year = years.find((y) => y.term === term) ?? years[0]!;
  const after = nextYear(years.at(-1)!.term, start);
  // In the first year a sheet may begin in the middle of it: then its first day is the one to look at.
  const first = [...sheet].map((r) => r.from).filter((d) => d > year.from && d.slice(0, 4) === year.from.slice(0, 4)).sort()[0];
  const on = year.term === years[0]!.term ? (sheetOn(sheet, now).length > 0 ? now : (first ?? now)) : year.from;
  const rows: Fee[] = draft?.rows ?? sheetOn(sheet, on);
  const before = draft === null ? [] : sheetOn(sheet, addDays(draft.from, -1));
  const problems = sheetProblems(withId(rows));
  const count = told.get(year.term.slice(0, 4)) ?? 0;

  const put = (next: { from: string; raise: string; rows: Fee[] | null } | null) => { setDraft(next); keepHere("sheet", next); };
  // The fields begin anew with the rows below them.
  const copy = () => { setTried(false); setUnread(new Set()); put({ from: after.from, raise: "0", rows: draftSheet(sheet, after.from) }); };
  const raise = (text: string) => {
    if (draft === null) return;
    setUnread(new Set());
    const percent = Number(text.replace(",", ".").trim() || "0");
    put({ ...draft, raise: text, ...(Number.isFinite(percent) && percent >= 0 && percent <= 100 ? { rows: draftSheet(sheet, draft.from, percent === 0 ? undefined : { percent, roundTo: 100 }) } : {}) });
  };
  const from = (day: string) => { setUnread(new Set()); if (draft !== null) put({ ...draft, from: day, rows: (draft.rows ?? []).map((r) => ({ ...r, from: day })) }); };
  const dayWrong = draft === null ? null : !/^\d{4}-\d{2}-\d{2}$/.test(draft.from) ? t("mo.day.none") : draft.from <= now ? t("mo.sheet.soon") : null;
  const keep = () => {
    setTried(true);
    if (draft?.rows == null || dayWrong !== null || unread.size > 0 || problems.some((p) => p.level === "error")) return;
    void saving.run(async () => {
      await saveSheet(port, draft.rows!);
      put(null);
      setTerm(nextYear(years.at(-1)!.term, start).term);
      changed();
      tell(t("mo.sheet.saved", { d: f.dayYear(draft.from) }));
    });
  };
  const change = async (one: Fee) => {
    if (draft !== null) { const list = draft.rows ?? []; put({ ...draft, rows: list.some((r) => r.code === one.code) ? list.map((r) => (r.code === one.code ? one : r)) : [...list, one] }); return; }
    await saveSheet(port, [one]);
    changed();
  };
  const dep = byId(departments);
  const fix = (rule: string, age: number) => { const one = rows.find((r) => (r.id ?? r.code) === rule); if (one !== undefined) void saving.run(() => change(closeGap(one, age))); };

  const group = (g: Group, name: string) => {
    const mine = rows.filter((r) => groupOf(r) === g);
    if (mine.length === 0) return null;
    return (
      <Sect title={name}>
        {mine.map((r) => {
          const old = before.find((b) => b.code === r.code);
          const bad = problems.find((p) => p.ruleId === (r.id ?? r.code));
          const d = dep.get(String(r.departmentId));
          return pricesOf(r).map((p, i) => (
            <div key={`${r.code}-${String(i)}`} className="mo-price" style={i > 0 ? { paddingInlineStart: 18 } : undefined}>
              <div>
                {i > 0 ? <StepName price={p} /> : <span className="row" style={{ gap: 6 }}><b style={{ fontSize: 19 }}>{r.for === "department" && d !== undefined && str(d["name"]) === r.name ? <Dep department={d} /> : <bdi>{r.name}</bdi>}</b><IconBtn quiet icon="pencil" size={17} label={t("mo.fee.change", { name: r.name })} onClick={() => setEdit(r)} /></span>}
                {i > 0 ? null : <Under fee={r} price={p} />}
                {i === 0 && bad !== undefined ? <span className="bad" style={{ display: "block" }}>{t(`mo.problem.${bad.kind}`, { other: bad.other ?? "", n: bad.age ?? 0 })}</span> : null}
              </div>
              {draft === null ? <b style={{ fontSize: 20 }}><Sum of={p.amount / 100} /></b> : <span className="row" style={{ gap: 14 }}>{old === undefined || pricesOf(old)[i] === undefined ? null : <span className="mut">{f.money(pricesOf(old)[i]!.amount / 100)}</span>}<PriceInput key={`${draft.raise}-${draft.from}`} label={t("mo.sheet.newPrice", { name: r.name })} cents={p.amount} onCents={(c) => { const at = `${r.code}-${String(i)}`; setUnread((all) => new Set([...all].filter((x) => x !== at).concat(c === null ? [at] : []))); if (c !== null) put({ ...draft, rows: rows.map((x) => (x.code === r.code ? setPriceOf(x, p.band, c) : x)) }); }} /></span>}
            </div>
          ));
        })}
      </Sect>
    );
  };
  if (wall) return <MoneyPage title={title} onBack={() => setWall(false)}><Wall rows={rows} departments={dep} from={rows[0]?.from ?? year.from} onClose={() => setWall(false)} /></MoneyPage>;
  const parts = [...new Set(rows.filter((r) => r.for !== "joining" && r.for !== "hours" && r.every === "year").map((r) => r.partYear))];
  return (
    <MoneyPage title={title} actions={years.length > 1 && draft === null ? <Segments label={t("mo.runs.which")} value={year.term} onPick={setTerm} list={years.map((y) => ({ value: y.term, label: y.term }))} /> : undefined}
      side={draft === null ? <TryIt read={read.value} rows={withId(rows)} term={year.term} /> : <><TextField type="date" label={t("mo.sheet.validFrom")} value={draft.from} onChange={(e) => from(e.target.value)} error={tried ? dayWrong : null} /><TextField label={t("mo.sheet.raise")} hint={t("mo.sheet.raiseHint")} mono inputMode="decimal" value={draft.raise} onChange={(e) => raise(e.target.value)} /></>}
      act={draft === null ? (rows.length === 0 ? <Next line={t("mo.sheet.billed")} icon="plus" onPress={() => setEdit("new")}>{t("mo.sheet.first")}</Next> : undefined) : <><Next line={t("mo.sheet.billed")} busy={saving.busy} onPress={keep}>{t("mo.sheet.save", { term: draft.from.slice(0, 4) })}</Next><Btn kind="quiet" onClick={() => put(null)}>{t("mo.sheet.notNow")}</Btn></>}>
      <Head name={t("mo.sheet.name")} no={draft === null ? year.term : draft.from.slice(0, 4)} size={168} hollow={draft !== null || rows.length === 0} {...(draft === null ? {} : { note: t("mo.sheet.draft") })}>
        {draft !== null ? t("mo.sheet.copy", { d: f.dayYear(draft.from) }) : rows.length === 0 ? t("mo.sheet.none") : t(year === years[0] ? "mo.sheet.valid" : "mo.sheet.validLater", { d: f.dayYear(rows.map((r) => r.from).sort().at(year === years[0] ? 0 : -1)!) })}
      </Head>
      <Failed saving={saving} onRetry={draft === null ? changed : keep} />
      {problems.map((p, i) => <Say key={i} tone={p.level === "error" ? "danger" : "warn"} icon="circle-alert" title={p.kind === "ages_missing" ? t("mo.problem.ages_missing", { n: p.age ?? 0 }) : t("mo.sheet.wrong", { name: rows.find((r) => (r.id ?? r.code) === p.ruleId)?.name ?? p.code })} {...(p.kind === "ages_missing" ? { act: <Btn busy={saving.busy} onClick={() => fix(p.ruleId, p.age ?? 0)}>{t("mo.sheet.closeGap", { n: p.age ?? 0 })}</Btn> } : {})}>{p.kind === "ages_missing" ? t("mo.sheet.gapSub", { name: rows.find((r) => (r.id ?? r.code) === p.ruleId)?.name ?? "" }) : t(`mo.problem.${p.kind}`, { other: p.other ?? "", n: p.age ?? 0 })}</Say>)}
      <div className="mo-sheet">
        {group("club", t("mo.sheet.club"))}
        {group("departments", t("mo.sheet.departments"))}
        {group("once", t("mo.sheet.once"))}
        {rows.length === 0 ? null : <Sect small title={t("mo.sheet.how")}><ul className="mo-rows">{parts.map((p) => <li key={p}><span>{t(`mo.how.${p}`)}</span></li>)}{rows.some((r) => r.for === "household") ? <li><span>{t("mo.how.cheapest")}</span></li> : null}<li><span>{t("mo.how.tax")}</span></li></ul></Sect>}
      </div>
      <div className="row wrap">
        {rows.length === 0 ? null : <Btn icon="plus" onClick={() => setEdit("new")}>{t("mo.fee.new")}</Btn>}
        {draft !== null || rows.length === 0 ? null : <><Btn icon="copy" onClick={copy}>{t("mo.sheet.copyFor", { term: after.term })}</Btn><Btn icon="printer" onClick={() => setWall(true)}>{t("mo.sheet.wall")}</Btn></>}
      </div>
      {edit === null ? null : <FeeEdit fee={edit === "new" ? null : edit} sheet={rows} departments={departments} kinds={kinds} startMonth={start} from={draft?.from ?? (rows.length === 0 ? year.from : rows[0]!.from)} told={draft === null ? count : 0} onSave={change} onClose={() => setEdit(null)} />}
    </MoneyPage>
  );
}
/** Null while what stands there is no sum, or could be two: then the sheet is not saved with the figure from before. */
function PriceInput({ label, cents, onCents }: { label: string; cents: number; onCents: (cents: number | null) => void }) {
  const { locale } = useI18n();
  const typing = useTyping();
  const [text, setText] = useState(() => typed(cents / 100, locale));
  const wrong = typing.wrong(text);
  return <input className="m" inputMode="decimal" aria-label={label} aria-invalid={wrong !== null} title={wrong ?? undefined} value={text} onChange={(e) => { setText(e.target.value); onCents(typing.read(e.target.value)); }} />;
}
/** Whom a step of a fee is for: "Under 18", "From 18, in training or studies". */
function useStep(): (p: Price) => string {
  const { t, comma } = useI18n();
  return ({ of }) => {
    if (of === null) return "";
    const { ageFrom, ageTo, adultsFrom, adultsTo, childrenFrom, childrenTo, peopleFrom, peopleTo, withProof, name } = of;
    const age = ageFrom != null && ageTo != null ? t("mo.step.between", { a: ageFrom, b: ageTo }) : ageTo != null ? t("mo.step.under", { n: ageTo + 1 }) : ageFrom != null ? t("mo.step.from", { n: ageFrom }) : "";
    const some = (from: number | null | undefined, to: number | null | undefined, key: "adults" | "children" | "people") => (from == null && to == null ? "" : to === 0 ? t(`mo.step.no.${key}`) : from != null && from === to ? t(`mo.step.${key}`, { n: from }) : from != null ? t(`mo.step.${key}Least`, { n: from }) : t(`mo.step.${key}Most`, { n: to! }));
    return [some(peopleFrom, peopleTo, "people"), some(adultsFrom, adultsTo, "adults"), some(childrenFrom, childrenTo, "children"), age, withProof == null ? "" : name != null ? t("mo.proof.named", { name }) : t(`mo.proof.${withProof}`)].filter((x) => x !== "").join(comma);
  };
}
const StepName = ({ price }: { price: Price }) => { const step = useStep(); return <span style={{ fontSize: 18 }}>{step(price)}</span>; };
function Under({ fee, price }: { fee: Fee; price: Price }) {
  const { t, comma } = useI18n();
  const step = useStep();
  const said = [
    fee.for === "household" ? step(price) : "", fee.for === "hours" && fee.minutesOwed != null ? t("mo.sheet.hoursOwed", { n: Math.round(fee.minutesOwed / 6) / 10 }) : "", fee.for === "joining" || fee.every === "once" ? t("mo.every.once") : fee.every === "year" ? "" : t(`mo.every.${fee.every}`),
  ].filter((x) => x !== "");
  return said.length === 0 ? null : <span className="mut" style={{ display: "block" }}>{said.join(comma)}</span>;
}
/** What a household pays by this sheet, worked out as a run would, whether it was billed before or not. */
function TryIt({ read: { input, people }, rows, term }: { read: Read; rows: ReturnType<typeof withId>; term: string }) {
  const { t } = useI18n();
  const [find, setFind] = useState("");
  const [payer, setPayer] = useState<string | null>(null);
  const result = useMemo(() => workOut({ ...input, sheet: rows, charges: [], run: { term, dueOn: `${term.slice(0, 4)}-12-31` } }), [input, rows, term]);
  const all = [...result.bills, ...result.nothing];
  const hits = !enough(find) || payer !== null ? [] : all.filter((b) => [b.payerId, ...b.lines.map((l) => l.personId)].some((p) => finds(find, nameOf(people, p)))).map((b) => b.payerId).slice(0, 6);
  const bill = all.find((b) => b.payerId === payer);
  const rule = byId(rows as unknown as Row[]);
  const lines = (bill?.lines ?? []).filter((l) => l.amount !== 0);
  const total = lines.reduce((n, l) => n + l.amount, 0);
  return (
    <section className="col" style={{ gap: 10 }}>
      <h2>{t("mo.try.title")}</h2>
      <TextField type="search" label={t("mo.try.who")} value={find} onChange={(e) => { setFind(e.target.value); setPayer(null); }} />
      {hits.length === 0 ? null : <ul className="li">{hits.map((id) => <li key={id}><button type="button" className="bare" style={{ minHeight: 44 }} onClick={() => { setPayer(id); setFind(nameOf(people, id)); }}><b><bdi>{nameOf(people, id)}</bdi></b></button></li>)}</ul>}
      {enough(find) && payer === null && hits.length === 0 ? <p className="mut">{t("mo.bills.nobody")}</p> : null}
      {payer === null ? null : lines.length === 0 ? <p>{t("mo.try.nothing")}</p> : (
        <dl className="facts">{lines.map((l): ReactNode => { const family = l.why.find((w) => w.step === "household"); return <div key={l.key}><dt>{family === undefined ? <><bdi>{firstOf(people, l.personId)}</bdi>{", "}</> : null}<bdi>{str(rule.get(family?.ruleId ?? l.ruleId)?.["name"])}</bdi></dt><dd><Sum of={l.amount / 100} /></dd></div>; })}<div style={{ borderTop: "3px solid var(--fg)" }}><dt><b>{t("bill.total")}</b></dt><dd><Sum of={total / 100} /></dd></div></dl>
      )}
    </section>
  );
}
/** The sheet on one page of paper, for the wall of the clubhouse. */
function Wall({ rows, departments, from, onClose }: { rows: readonly Fee[]; departments: ReadonlyMap<string, Row>; from: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const step = useStep();
  return (
    <div className="mo-print col" style={{ gap: 24 }}>
      <div className="row wrap no-print"><PrintBtn kind="main">{t("mo.sheet.print")}</PrintBtn><Btn onClick={onClose}>{t("common.back")}</Btn></div>
      <Paper label={t("mo.sheet.name")} lang={locale}>
        <p><b><bdi>{str(club["club_name"])}</bdi></b></p>
        <h2 style={{ fontSize: 34 }}>{t("mo.sheet.name")}</h2>
        <p>{t("mo.sheet.valid", { d: f.dayYear(from) })}</p>
        <table className="tbl" style={{ marginTop: 24 }}><tbody>{rows.flatMap((r) => pricesOf(r).map((p, i) => <tr key={`${r.code}-${String(i)}`}><td style={i === 0 ? undefined : { paddingInlineStart: 18 }}>{i === 0 ? <b><bdi>{r.name}</bdi></b> : step(p)}{i === 0 && r.for === "department" && str(departments.get(String(r.departmentId))?.["name"]) !== r.name ? <span className="mut"> {str(departments.get(String(r.departmentId))?.["name"])}</span> : null}{i === 0 ? <Under fee={r} price={p} /> : null}</td><td className="end"><Sum of={p.amount / 100} /></td></tr>))}</tbody></table>
      </Paper>
    </div>
  );
}
