/**
 * A run before it exists: worked out on this page from what the club knows, with the few things only a person can say. Until it
 * is saved the answers are on this device; then they stand on the run. Saving mails nobody.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, Saving, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Go, Icon, Say, SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { toCents, workOut, type FeeInput, type FeeResult, type Finding, type Run } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { typed } from "../../i18n/format.ts";
import { bankDayFrom, dueAfterNotice, isBankDay } from "../../sepa/index.ts";
import { dropRun, feeInput, partSizes, saveRun, setPrice, startOf } from "../../staff/ports/money.ts";
import { refusalOf, today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { BillTable, readNames, shownOf, type Names, type Shown, type ShownLine } from "./Bills.tsx";
import { again, free, isAnswered, later, NOTHING_SAID, questionsOf, rest, sameBills, seen, standing, type Question, type Said } from "./logic/check.ts";
import { Ask, BigDay, firstOf, Head, keepHere, kept, MoneyPage, nameOf, namesOf, NotYet, Sect, useRows, useStay, useWide } from "./parts.tsx";
import { RunWay } from "./steps.tsx";

/** The usual day: weeks after the term begins, or as soon as everybody can be told in time. Always one the banks work. */
export const usualDue = (port: StaffPort, club: Row, term: string): string => {
  const soon = dueAfterNotice(today(port), Math.max(14, num(club["notice_days"]) ?? 21));
  const start = startOf(term, num(club["year_starts_month"]) ?? 1);
  const wish = bankDayFrom(new Date(Date.parse(`${start}T00:00:00Z`) + 45 * 86_400_000).toISOString().slice(0, 10));
  return wish > soon ? wish : soon;
};
interface Read { input: FeeInput; names: Names; others: { run: Row; by: string | null }[] }

export function CheckRun({ port, term, hours, asked }: { port: StaffPort; term: string; hours: boolean; asked: string }) {
  const { t } = useI18n();
  const club = useStaff((s) => s.club);
  const where = `run-${asked}`;
  const [said, setSaid] = useState<Said & { due?: string }>(() => kept(where, NOTHING_SAID));
  const say = (next: Said & { due?: string }) => { setSaid(next); keepHere(where, next); };
  const due = said.due ?? usualDue(port, club, term);
  const title = hours ? t("mo.run.hoursTitle", { term }) : t("mo.run.title", { term });
  const run: Run = { term, dueOn: due, ...(hours ? { fees: false, hours: term } : {}) };
  const read = useRows<Read>(async () => {
    const [input, names, runs, who] = await Promise.all([feeInput(port, run), readNames(port), port.rows("fee_runs", { where: [{ column: "term", op: "eq", value: term }] }), namesOf(port)]);
    return { input, names, others: runs.filter((r) => ["writing", "checked"].includes(String(r["state"])) && (num(r["payers"]) ?? 0) > 0).map((r) => ({ run: r, by: who.get(String(r["made_by"])) ?? null })) };
  }, [port, term, hours]);
  if (read.status !== "ready") return <NotYet title={title} read={read}><Reading /></NotYet>;
  return <Look key={term} port={port} title={title} run={run} read={read.value} said={said} say={say} reload={read.reload} where={where} />;
}
const Reading = () => {
  const { t } = useI18n();
  return (
    <div className="col" style={{ gap: 20 }}>
      <p style={{ fontSize: 25, lineHeight: 1.36 }} role="status">{t("mo.check.reading")}</p>
      <p>{t("mo.check.readingSub")}</p>
      {[100, 100, 70, 100, 70].map((w, i) => <span key={i} className="sk" style={{ height: 40, width: `${String(w)}%` }} aria-hidden="true" />)}
    </div>
  );
};

function Look({ port, title, run, read, said, say, reload, where }: { port: StaffPort; title: string; run: Run; read: Read; said: Said & { due?: string }; say: (s: Said & { due?: string }) => void; reload: () => void; where: string }) {
  const { t, rich, gap } = useI18n();
  const f = useFormat();
  const { input, names, others } = read;
  const result = useMemo(() => workOut({ ...input, run, answers: said }), [input, run.dueOn, said]);
  // What was asked before any answer stays on the page, answered; an answer that raises something new adds it.
  const plain = useMemo(() => questionsOf(workOut({ ...input, run })), [input, run.dueOn]);
  const questions = standing(plain, questionsOf(result));
  const open = questions.filter((q) => !isAnswered(q, said));
  const saving = useSaving();
  const [stage, setStage] = useState<{ saved: number; of: number } | null>(null);
  const [moved, setMoved] = useState(false);
  const [price, setPriceFor] = useState<{ payer: string; member?: string } | null>(null);
  const [day, setDay] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  const wide = useWide();
  const sizes = useMemo(() => partSizes(result), [result]);
  useStay(saving.busy);

  const save = () =>
    void saving.run(async () => {
      // Worked out once more from what the club knows this minute: a price or a member may have changed while somebody read.
      const now = workOut({ ...(await feeInput(port, run)), answers: said });
      if (!sameBills(now, result)) {
        setMoved(true);
        return;
      }
      const before = new Set((await port.rows("fee_runs")).map((r) => String(r["id"])));
      setStage({ saved: 0, of: result.bills.length });
      try {
        const row = await saveRun(port, { title, term: run.term, dueOn: run.dueOn, answers: { later: said.later, billRest: said.billRest, seen: said.seen } as Said }, result, (saved, of) => setStage({ saved, of }));
        keepHere(where, null);
        changed();
        goStaff("run", String(row["id"]));
      } catch (error) {
        const mine = (await port.rows("fee_runs", { order: "id.desc" }).catch(() => [])).find((r) => !before.has(String(r["id"])) && r["made_by"] === port.me().id && r["term"] === run.term);
        setStage(null);
        if (mine === undefined) throw error;
        // Another treasurer was quicker by a moment: nobody is billed twice, and this empty run goes away again.
        if (refusalOf(error) !== null && (num(mine["payers"]) ?? 0) === 0) {
          await dropRun(port, String(mine["id"]));
          const quicker = (await port.rows("fee_runs", { where: [{ column: "term", op: "eq", value: run.term }] })).some((r) => !before.has(String(r["id"])) && (num(r["payers"]) ?? 0) > 0);
          if (!quicker) throw error;
          reload();
          return;
        }
        keepHere(where, null);
        changed();
        goStaff("run", String(mine["id"]));
      }
    });

  const { totals } = result;
  const lastYear = input.last === undefined ? null : [...input.last.values()].reduce((a, b) => a + b, 0);
  const compared = lastYear !== null && input.last!.size * 2 > totals.payers && lastYear > 0 ? lastYear : null;
  const said2: ReactNode = result.problems.some((p) => p.level === "error") ? t("mo.check.sheetWrong") : totals.payers === 0 ? t("mo.check.nobody", { term: run.term }) : rich(compared === null ? "mo.check.first" : totals.total >= compared ? "mo.check.more" : "mo.check.less", {
    n: totals.payers, m: f.money(totals.total / 100), term: run.term, ...(compared === null ? {} : { p: Math.round(Math.abs(totals.total / compared - 1) * 1000) / 10 }),
  });
  const waiting = said.later.length;

  const known = result.findings.filter((x) => x.level === "note" || free(result, x));
  const notes = known.length === 0 || others.length > 0 ? null : <Known notes={known} names={names} />;
  const other = others[0];
  const errors = result.problems.filter((p) => p.level === "error");
  const missing = missingFees(input, names, run.term);

  let act: ReactNode;
  if (stage !== null) act = null;
  else if (other !== undefined) act = <NextTo href={hrefOf("run", String(other.run["id"]))} onGo={() => goStaff("run", String(other.run["id"]))} line={t("mo.check.nothingMailed")}>{t("mo.check.openRun")}</NextTo>;
  else if (errors.length > 0) act = <NextTo href={hrefOf("fees")} onGo={() => goStaff("fees")} line={t("mo.check.beforeSave")}>{t("mo.check.writeFee")}</NextTo>;
  else if (moved) act = <Next line={t("mo.check.nothingSaved")} icon="refresh-cw" onPress={() => { setMoved(false); reload(); }}>{t("mo.check.workAgain")}</Next>;
  else if (totals.payers === 0) act = <NextTo href={hrefOf("runs")} onGo={() => goStaff("runs")}>{t("mo.check.toRuns")}</NextTo>;
  else if (open.length > 0) act = <Next line={t("mo.check.beforeSave")} icon="arrow-down" onPress={() => { first.current?.scrollIntoView({ block: "start", behavior: "smooth" }); first.current?.querySelector<HTMLElement>("li:not(.done) button")?.focus({ preventScroll: true }); }}>{t("mo.check.left", { n: open.length })}</Next>;
  else act = <Next line={t("mo.check.nothingMailed")} busy={saving.busy} onPress={save}>{t("mo.check.save", { n: totals.payers })}</Next>;

  const side = (
    <>
      <BigDay label={t("mo.check.paidOn")} at={run.dueOn}>{isBankDay(run.dueOn) ? t("mo.check.bankWorks") : t("mo.check.bankRests")}{gap}<Btn kind="quiet" onClick={() => setDay(true)}>{t("mo.check.otherDay")}</Btn></BigDay>
      <Totals result={result} />
    </>
  );
  return (
    <MoneyPage title={title} onBack={() => goStaff("runs")} top={<RunWay now={0} due={run.dueOn} />} side={side}
      act={act === null ? undefined : <>{act}{(wide || open.length === 0) && totals.payers > 0 && other === undefined && errors.length === 0 ? <p className="sm">{t("mo.check.savingMails")}</p> : null}{wide ? notes : null}</>}
      brief={<span>{t("mo.check.paidOn")}<br /><b className="hd" style={{ fontSize: 19 }}>{f.day(run.dueOn)}</b></span>}>
      <Head name={title} no={totals.payers} hollow note={t(other === undefined ? "mo.check.draft" : "mo.check.draftSaved")}>{said2}{waiting > 0 ? <> {t("mo.check.waiting", { n: waiting })}</> : null}</Head>
      {stage === null ? null : <Sect><Saving parts={sizes.length} size={(i) => sizes[i] ?? 0} done={doneParts(sizes, stage.saved)} saved={stage.saved} of={stage.of} /></Sect>}
      <Failed saving={saving} onRetry={save} />
      {other === undefined ? null : <Say tone="danger" icon="circle-alert" title={t(other.by === null ? "mo.check.alreadyBy" : "mo.check.already", { n: num(other.run["payers"]) ?? 0, term: run.term, who: other.by ?? "", d: f.when(String(other.run["created_at"])) })}>{t("mo.check.alreadySub")}</Say>}
      {moved ? <Say tone="warn" icon="refresh-cw" title={t("mo.check.moved")}>{t("mo.check.movedSub")}</Say> : null}
      {errors.map((p, i) => <Say key={i} tone="danger" icon="circle-alert" title={t("mo.sheet.wrong", { name: feeName(names, p.ruleId) })}>{t(`mo.problem.${p.kind}`, { other: p.other ?? "", n: p.age ?? 0 })}</Say>)}
      {missing.map((d) => <Say key={d.id} tone="warn" icon="circle-alert" title={t("mo.check.noFee", { name: d.name, term: run.term })} act={<Go className="btn" href={hrefOf("fees")} onGo={() => goStaff("fees")}>{t("mo.check.writeFee")}</Go>}>{t("mo.check.noFeeSub", { n: d.people })}</Say>)}
      {other !== undefined || errors.length > 0 || stage !== null ? null : questions.length === 0 ? (
        totals.payers === 0 ? null : <Say tone="pos" icon="check" title={t("mo.check.none")}>{t("mo.check.noneSub")}</Say>
      ) : (
        <div ref={first}>
          <Sect title={open.length === 0 ? t("mo.check.answered", { n: questions.length }) : open.length === questions.length ? t("mo.check.questions", { n: open.length }) : t("mo.check.questionsLeft", { n: open.length, of: questions.length })}>
            <ol className="mo-asks">{questions.map((q) => <OneQuestion key={q.id} q={q} due={run.dueOn} names={names} result={result} said={said} say={(next) => say({ ...said, ...next })} onPrice={(payer, member) => setPriceFor({ payer, ...(member === undefined ? {} : { member }) })} />)}</ol>
          </Sect>
        </div>
      )}
      {wide ? null : notes}
      {other !== undefined || totals.payers === 0 ? null : <BillTable title={t("mo.bills.all", { n: totals.payers })} bills={result.bills.map(shownOf)} names={names} open={[...result.bills].sort((a, b) => b.total - a.total)[0]?.payerId ?? ""} beside={(b) => <><div><Btn onClick={() => setPriceFor({ payer: b.payer })}>{t("mo.price.other")}</Btn></div><p className="sm mut">{t("mo.price.asked")}</p></>} />}
      {price === null ? null : <PriceSheet port={port} bill={[...result.bills.map(shownOf), ...result.nothing.map((n) => shownOf({ ...n, way: "transfer", total: 0 }))].find((b) => b.payer === price.payer)} member={price.member} names={names} term={run.term} onClose={() => setPriceFor(null)} />}
      {day ? <DaySheet port={port} due={run.dueOn} onClose={() => setDay(false)} onDay={(d) => { say({ ...said, due: d }); setDay(false); }} /> : null}
    </MoneyPage>
  );
}
export const doneParts = (sizes: readonly number[], saved: number): number => { let all = 0; let n = 0; for (const s of sizes) { all += s; if (all > saved) break; n += 1; } return n; };
const feeName = (names: Names, rule: string): string => str(names.rules.get(rule)?.["name"]) ?? "";
/** A department with members and no price at all: nobody would pay for it, and nobody would notice. */
function missingFees(input: FeeInput, names: Names, term: string): { id: string; name: string; people: number }[] {
  if (input.run.fees === false) return [];
  const priced = new Set(input.sheet.filter((r) => r.for === "department").map((r) => r.departmentId));
  if (priced.size === 0) return [];
  const count = new Map<string, number>();
  for (const d of input.departments ?? []) if ((d.to ?? "9999") >= `${term.slice(0, 4)}-01-01` && !priced.has(d.departmentId)) count.set(d.departmentId, (count.get(d.departmentId) ?? 0) + 1);
  return [...count].map(([id, people]) => ({ id, people, name: str(names.departments.get(id)?.["name"]) ?? "" }));
}
export function Totals({ result: { totals } }: { result: Pick<FeeResult, "totals"> }) {
  const { rich } = useI18n();
  const line = (key: "mo.total.debit" | "mo.total.transfer", one: { payers: number; total: number }) => <div key={key}><dt>{rich(key, { n: <b>{one.payers}</b> })}</dt><dd><Sum of={one.total / 100} /></dd></div>;
  return (
    <dl className="facts">
      {line("mo.total.debit", totals.debit)}
      {line("mo.total.transfer", totals.transfer)}
      <div style={{ borderTop: "3px solid var(--fg)" }}><dt><b>{rich("mo.total.bills", { n: totals.payers })}</b></dt><dd><Sum of={totals.total / 100} /></dd></div>
    </dl>
  );
}
function Known({ notes, names }: { notes: readonly Finding[]; names: Names }) {
  const { t, comma } = useI18n();
  const count = new Map<string, Finding[]>();
  for (const x of notes) count.set(x.kind, [...(count.get(x.kind) ?? []), x]);
  const lines = [...count].flatMap(([kind, all]) => {
    const who = all.slice(0, 3).map((x) => nameOf(names.people, x.payerId ?? names.members.get(x.memberId ?? "")?.["person_id"])).join(comma);
    const key = ({ nothing_to_pay: "mo.know.free", payer_no_mail: "mo.know.post", joined: "mo.know.joined", left: "mo.know.left", turns_18: "mo.know.turns18", nothing_to_compare: "mo.know.new" } as const)[kind as "joined"];
    return key === undefined ? [] : [t(key, { n: all.length, who: all.length > 3 ? t("mo.know.more", { who, n: all.length - 3 }) : who })];
  });
  if (lines.length === 0) return null;
  return <Sect small title={t("mo.know.title", { n: lines.length })}><ul className="li">{lines.map((x) => <li key={x} className="row" style={{ paddingTop: 10, gap: 10, alignItems: "flex-start" }}><Icon name="info" size={21} style={{ marginTop: 1 }} /><span>{x}</span></li>)}</ul></Sect>;
}

function OneQuestion({ q, due, names, result, said, say, onPrice }: { q: Question; due: string; names: Names; result: FeeResult; said: Said; say: (s: Said) => void; onPrice: (payer: string, member?: string) => void }) {
  const { t, aside, colon } = useI18n();
  const f = useFormat();
  const [shown, setShown] = useState(false);
  const x = q.one;
  const m = (c: number | undefined) => f.money((c ?? 0) / 100);
  const person = names.members.get(x.memberId ?? "")?.["person_id"] ?? x.payerId;
  const who = nameOf(names.people, person);
  const payer = x.payerId === undefined || x.payerId === String(person) ? null : nameOf(names.people, x.payerId);
  const many = q.all.length > 1;
  const values = { who, first: firstOf(names.people, person), payer: payer ?? who, a: m(x.amount), b: m(x.other), d: x.day === undefined ? "" : f.date(x.day), due: f.day(due), fee: feeOfCode(names, x.code), n: q.all.length, p: x.other !== undefined && x.other > 0 ? Math.round(Math.abs((x.amount ?? 0) / x.other - 1) * 100) : 0 };
  const stays = x.kind === "mandate_ends" && (x.day ?? "") >= due ? "_soon" : x.kind === "turned_18" && payer === null ? "_self" : x.kind === "far_off_last" && (x.amount ?? 0) < (x.other ?? 0) ? "_less" : "";
  const why = many ? t(`mo.many.${q.kind}` as "mo.many.far_off_last", values) : t(`mo.odd.${q.kind}${stays}` as "mo.odd.far_off_last", values);
  const set = (next: Said) => say(next);
  if (isAnswered(q, said)) {
    const isLater = x.payerId !== undefined && said.later.includes(x.payerId);
    const isRest = x.key !== undefined && said.billRest.includes(x.key);
    const bill = result.bills.find((b) => b.payerId === x.payerId);
    return <Ask who={many ? t("mo.odd.several", { n: q.all.length }) : who} why={why} icon={isLater ? "clock" : "check"} answered={isLater ? t("mo.odd.laterSaid", { n: q.all.length }) : isRest ? t("mo.odd.restSaid") : bill === undefined || many ? t("mo.odd.fine") : t("mo.odd.fineSum", { m: m(bill.total) })} onChange={() => set(again(q, said))} />;
  }
  return (
    <Ask who={many ? t("mo.odd.several", { n: q.all.length }) : who} why={<>{why}{shown ? <span style={{ display: "block", paddingTop: 8 }}>{q.all.map((one) => { const id = names.members.get(one.memberId ?? "")?.["person_id"] ?? one.payerId; return <span key={one.id} style={{ display: "block" }}><b><bdi>{nameOf(names.people, id)}</bdi></b>{one.amount === undefined || one.other === undefined ? null : `${colon}${m(one.amount)}${aside(m(one.other))}`}</span>; })}</span> : null}</>}>
      {x.key !== undefined && x.level === "held" && (x.other ?? 0) > 0 ? <Btn onClick={() => set(rest(q, said))}>{many ? t("mo.odd.restAll") : t("mo.odd.rest", { m: m(x.other) })}</Btn> : null}
      <Btn onClick={() => set(seen(q, said))}>{t(x.kind === "no_payer" ? "mo.odd.without" : x.level === "held" ? "mo.odd.nothingMore" : many ? "mo.odd.allFine" : x.kind === "payer_unreachable" ? "mo.odd.letter" : "mo.odd.right")}</Btn>
      {many ? <Btn onClick={() => setShown(!shown)} aria-expanded={shown}>{t(shown ? "mo.odd.hide" : "mo.odd.show")}</Btn> : null}
      {!many && x.level === "look" && x.payerId !== undefined && !["payer_unreachable", "mandate_ends"].includes(x.kind) ? <Btn onClick={() => onPrice(x.payerId!, x.memberId)}>{t("mo.price.other")}</Btn> : null}
      {!many && x.kind === "mandate_ends" && x.payerId !== undefined ? <Go className="btn" href={hrefOf("returned", `payer-${x.payerId}`)} onGo={() => goStaff("returned", `payer-${x.payerId!}`)}>{t("mo.odd.account")}</Go> : null}
      {!many && x.memberId !== undefined && ["no_payer", "no_birth_date", "proof_ended", "turned_18"].includes(x.kind) ? <Go className="btn" href={hrefOf("member", x.memberId)} onGo={() => goStaff("member", x.memberId)}>{t("mo.odd.member")}</Go> : null}
      {x.kind === "no_payer" ? null : <Btn onClick={() => set(later(q, said))}>{t("mo.odd.later")}</Btn>}
    </Ask>
  );
}
const feeOfCode = (names: Names, code: string | undefined): string => str([...names.rules.values()].find((r) => r["code"] === code)?.["name"]) ?? "";

/** The fee a line is the price of: a household price stands on the line of its first member. */
const priceOf = (l: ShownLine): string | null => l.why.flatMap((w) => (w.step === "household" ? [w.ruleId] : []))[0] ?? l.rule;
/** A price by hand: for one member and one fee of this term, with its reason, which the board and the auditor read. */
export function PriceSheet({ port, bill, member, names, term, onClose }: { port: StaffPort; bill: Shown | undefined; member?: string | undefined; names: Names; term: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const saving = useSaving();
  // "In the price of the family" is no price of its own.
  const lines = (bill?.lines ?? []).filter((l) => l.rule !== null && !l.why.some((w) => w.step === "with"));
  const personOf = member === undefined ? null : String(names.members.get(member)?.["person_id"]);
  const [line, setLine] = useState(() => (lines.find((l) => l.person === personOf) ?? lines[0])?.key ?? "");
  const one = lines.find((l) => l.key === line);
  const [sum, setSum] = useState(() => (one === undefined ? "" : typed(one.cents / 100, locale)));
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const cents = centsIn(sum);
  const save = () => {
    setTried(true);
    if (one === undefined || cents === null || reason.trim() === "") return;
    const [, id] = /^m([^/]+)\//.exec(one.key) ?? [];
    void saving.run(async () => {
      // The price of a household stands on the line of its first member, and is changed as that price.
      await setPrice(port, { member: id!, rule: priceOf(one)!, term, amount: cents, reason: reason.trim() });
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.price.title", { who: nameOf(names.people, bill?.payer) })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.price.save")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <SelectField label={t("mo.price.which")} value={line} options={lines.map((l) => ({ value: l.key, label: `${firstOf(names.people, l.person)}: ${feeName(names, priceOf(l)!)}` }))} onChange={(e) => { setLine(e.target.value); const l = lines.find((x) => x.key === e.target.value); if (l !== undefined) setSum(typed(l.cents / 100, locale)); }} />
      <TextField label={t("mo.price.sum")} inputMode="decimal" mono value={sum} onChange={(e) => setSum(e.target.value)} error={tried && cents === null ? t("mo.price.noSum") : null} />
      <TextArea label={t("mo.price.why")} hint={t("mo.price.whyHint")} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={tried && reason.trim() === "" ? t("mo.price.noWhy") : null} />
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
/** "64", "64.00" or "64,00", as somebody here types it; null when it is no sum. */
export function centsIn(text: string): number | null {
  try {
    const cents = toCents(text.trim().replace(/[\s\u00a0€]/g, "").replace(",", "."));
    return cents >= 0 ? cents : null;
  } catch {
    return null;
  }
}
function DaySheet({ port, due, onDay, onClose }: { port: StaffPort; due: string; onDay: (day: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [day, setDay] = useState(due);
  const soonest = dueAfterNotice(today(port), 14);
  const wrong = !/^\d{4}-\d{2}-\d{2}$/.test(day) ? t("mo.day.none") : day < soonest ? t("mo.day.soon", { d: f.dayYear(soonest) }) : !isBankDay(day) ? t("mo.day.rests", { d: f.dayYear(bankDayFrom(day)) }) : null;
  return (
    <Sheet title={t("mo.check.paidOn")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" onClick={() => (wrong === null ? onDay(day) : /^\d{4}/.test(day) ? setDay(day < soonest ? soonest : bankDayFrom(day)) : undefined)}>{wrong === null ? t("mo.day.take", { d: f.day(day) }) : t("mo.day.next")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <TextField type="date" label={t("mo.day.day")} value={day} onChange={(e) => setDay(e.target.value)} hint={t("mo.day.hint")} error={wrong} />
    </Sheet>
  );
}
