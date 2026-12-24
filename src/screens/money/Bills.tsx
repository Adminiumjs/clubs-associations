/** The bills of a run, one row each: who pays, for whom, what for, how much; opened, every line says why it is what it is. */
import { Fragment, useState, type ReactNode } from "react";

import { BillLines, Dep, StateChip, Sum } from "../../components/club.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { byId, idOf, num, str, type Row } from "../../data/rows.ts";
import type { Bill, Why } from "../../fees/index.ts";
import { fold } from "./logic/find.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { cents, day } from "../../staff/ports/money.ts";
import type { StaffPort } from "../../staff/port.ts";
import { firstOf, joined, nameOf, Sect } from "./parts.tsx";

export interface Names {
  people: Map<string, Row>;
  members: Map<string, Row>;
  rules: Map<string, Row>;
  departments: Map<string, Row>;
}
export async function readNames(port: StaffPort): Promise<Names> {
  const [people, members, rules, departments] = await Promise.all([port.rows("people"), port.rows("members"), port.rows("fee_rules"), port.rows("departments")]);
  return { people: byId(people), members: byId(members), rules: byId(rules), departments: byId(departments) };
}
export interface ShownLine { key: string; person: string | null; rule: string | null; text: string | null; cents: number; why: readonly Why[] }
export interface Shown {
  /** The payer in a preview, the bill's row once it is saved. */
  key: string;
  payer: string;
  way: string;
  total: number;
  last?: number;
  /** Charges that came later, for a debit that came back or a reminder: no part of what the run asked for. */
  later?: number;
  lines: ShownLine[];
  row: Row | null;
}
export const shownOf = (bill: Bill): Shown => ({
  key: bill.payerId, payer: bill.payerId, way: bill.way, total: bill.total, row: null, ...(bill.last === undefined ? {} : { last: bill.last }),
  lines: bill.lines.map((l) => ({ key: l.key, person: l.personId, rule: l.ruleId, text: null, cents: l.amount, why: l.why })),
});
export function shownRows(bills: readonly Row[], dues: ReadonlyMap<string, readonly Row[]>, { members }: Names): Shown[] {
  return bills.map((b) => ({
    key: String(b["id"]), payer: String(b["payer_id"]), way: String(b["way"]), total: cents(b["total"]), row: b, later: (dues.get(String(b["id"])) ?? []).filter((d) => d["kind"] === "returned" || d["kind"] === "reminder").reduce((n, d) => n + cents(d["amount"]), 0),
    lines: (dues.get(String(b["id"])) ?? []).map((d) => ({ key: String(d["id"]), person: idOf(members.get(String(d["member_id"]))?.["person_id"]), rule: idOf(d["rule_id"]), text: str(d["text"]), cents: cents(d["amount"]), why: [] })),
  }));
}
export const isPost = (person: Row | undefined): boolean => str(person?.["email"]) === null || day(person?.["no_mail_since"]) !== null;

const STEP = 25;
export function BillTable({ bills, names, title, beside, tools = true, start = STEP, open: opened }: { bills: readonly Shown[]; names: Names; title: ReactNode; beside?: (bill: Shown) => ReactNode; tools?: boolean; start?: number; open?: string }) {
  const { t, comma } = useI18n();
  const [find, setFind] = useState("");
  const [only, setOnly] = useState<"family" | "post" | null>(null);
  const [most, setMost] = useState(start);
  const [open, setOpen] = useState<string | null>(opened ?? null);
  const family = (b: Shown) => new Set(b.lines.map((l) => l.person)).size > 1;
  const wanted = fold(find);
  const list = [...bills].sort((a, b) => b.total - a.total || nameOf(names.people, a.payer).localeCompare(nameOf(names.people, b.payer))).filter((b) => (wanted === "" || [b.payer, ...b.lines.map((l) => l.person ?? "")].some((p) => fold(nameOf(names.people, p)).includes(wanted))) && (only === null || (only === "family" ? family(b) : isPost(names.people.get(b.payer)))));
  return (
    <Sect title={title} {...(tools ? {
      right: (
        <>
          <label className="mo-find"><Icon name="search" size={20} /><input type="search" placeholder={t("mo.bills.find")} aria-label={t("mo.bills.find")} value={find} onChange={(e) => setFind(e.target.value)} /></label>
          <Btn aria-pressed={only === "family"} onClick={() => setOnly(only === "family" ? null : "family")}>{t("mo.bills.families")}</Btn>
          <Btn aria-pressed={only === "post"} onClick={() => setOnly(only === "post" ? null : "post")}>{t("mo.bills.post")}</Btn>
        </>
      ),
    } : {})}>
      <table className="tbl rule mo-tbl">
        <thead><tr><th scope="col">{t("mo.payer")}</th><th scope="col">{t("mo.forWhom")}</th><th scope="col">{t("mo.whatFor")}</th><th scope="col">{t("mo.way")}</th><th scope="col" className="end">{t("mo.sum")}</th></tr></thead>
        <tbody>
          {list.slice(0, most).map((b) => {
            const off = b.row?.["state"] === "cancelled";
            return (
              <Fragment key={b.key}>
                <tr>
                  <td><button type="button" className="bare row" aria-expanded={open === b.key} style={{ gap: 8, minHeight: 44 }} onClick={() => setOpen(open === b.key ? null : b.key)}><Icon name={open === b.key ? "chevron-down" : "chevron-right"} size={19} /><b><bdi>{nameOf(names.people, b.payer)}</bdi></b></button></td>
                  <td className="wide">{joined([...new Set(b.lines.flatMap((l) => l.person ?? []))].map((p) => <bdi key={p}>{firstOf(names.people, p)}</bdi>), comma)}</td>
                  <td className="wide"><WhatFor bill={b} names={names} /></td>
                  <td style={{ whiteSpace: "nowrap" }}>{off ? <StateChip of="bills" state="cancelled" /> : <>{t(b.way === "debit" ? "mo.debit" : "mo.transfer")}{isPost(names.people.get(b.payer)) ? <span className="row" style={{ display: "inline-flex", gap: 5, marginInlineStart: 8, verticalAlign: -4 }}><Icon name="mail-x" size={18} />{t("mo.byPost")}</span> : null}</>}</td>
                  <td className="end">{off ? <s><Sum of={b.total / 100} /></s> : <Sum of={b.total / 100} />}</td>
                </tr>
                {open === b.key ? <tr><td colSpan={5} className="wide" style={{ border: 0, padding: "0 0 22px" }}><OpenBill bill={b} names={names}>{beside?.(b)}</OpenBill></td></tr> : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {list.length === 0 ? <p className="mut">{t("mo.bills.nobody")}</p> : null}
      {list.length > most ? <p style={{ paddingTop: 14 }}><Btn onClick={() => setMost(most + STEP)}>{t("mo.bills.more", { n: Math.min(STEP, list.length - most), of: list.length })}</Btn></p> : null}
    </Sect>
  );
}
/** The household's price by its own name, and the departments with their stripes. */
function WhatFor({ bill, names }: { bill: Shown; names: Names }) {
  const counts = new Map<string, number>();
  const others: string[] = [];
  for (const l of bill.lines) {
    const rule = names.rules.get(l.rule ?? "");
    const family = l.why.find((w) => w.step === "household");
    const department = idOf(rule?.["department_id"]);
    if (family !== undefined) others.push(str(names.rules.get(family.ruleId)?.["name"]) ?? "");
    else if (department !== null) counts.set(department, (counts.get(department) ?? 0) + 1);
    else if (rule !== undefined && l.cents !== 0 && rule["for_what"] !== "club") others.push(str(rule["name"]) ?? "");
    else if (l.cents !== 0 && l.text !== null && l.text.includes(":") && !l.text.startsWith(`${String(rule?.["name"])}:`)) others.push(l.text.split(":")[0]!);
  }
  if (others.length + counts.size === 0) others.push(...bill.lines.filter((l) => l.cents !== 0).slice(0, 1).map((l) => str(names.rules.get(l.rule ?? "")?.["name"]) ?? ""));
  return (
    <span className="row wrap" style={{ gap: "6px 18px" }}>
      {[...new Set(others)].map((x) => <span key={x}><bdi>{x}</bdi></span>)}
      {[...counts].map(([d, n]) => { const row = names.departments.get(d); return row === undefined ? null : <Dep key={d} department={row}>{n > 1 ? ` ${String(n)}` : null}</Dep>; })}
    </span>
  );
}
export function OpenBill({ bill, names, children }: { bill: Shown; names: Names; children?: ReactNode }) {
  const { t, colon } = useI18n();
  const f = useFormat();
  const words = useWhy();
  const row = bill.row;
  const reasons = bill.lines.flatMap((l) => l.why.filter((w) => w.step !== "rule" && w.step !== "with").map((w) => ({ line: l, w })));
  const family = reasons.flatMap(({ w }) => (w.step === "household" ? [w.ruleId] : []))[0];
  const balance = row === null ? null : num(row["balance"]);
  return (
    <div className="mo-open">
      <BillLines total={bill.total / 100} {...(balance !== null && row?.["state"] === "announced" && cents(balance) !== bill.total ? { open: balance } : {})} lines={bill.lines.map((l, i) => ({ key: l.key, who: l.person === null || l.person === bill.lines[i - 1]?.person ? "" : firstOf(names.people, l.person), text: l.text ?? (l.cents === 0 && family !== undefined && l.why.some((w) => w.step === "with") ? t("mo.why.inside", { fee: str(names.rules.get(family)?.["name"]) ?? "" }) : <bdi>{ruleName(names, l)}</bdi>), amount: l.cents / 100 }))} />
      <div className="col">
        {reasons.map(({ line, w }, i) => { const said = words(w); return said === null ? null : <p key={i}>{line.person === null || w.step === "household" ? null : <><b><bdi>{firstOf(names.people, line.person)}</bdi></b>{colon}</>}{said}</p>; })}
        {bill.last === undefined ? null : <p>{t("mo.bills.last", { m: f.money(bill.last / 100) })}</p>}
        {row !== null && row["state"] === "cancelled" ? <p className="mut">{t("mo.bills.cancelled", { why: str(row["cancel_reason"]) ?? "–" })}</p> : null}
        {children}
      </div>
    </div>
  );
}
const ruleName = (names: Names, l: ShownLine): string => {
  const family = l.why.find((w) => w.step === "household");
  return str(names.rules.get(family?.ruleId ?? l.rule ?? "")?.["name"]) ?? "";
};
/** One step of a price, as a sentence. */
export function useWhy(): (w: Why) => ReactNode {
  const { t, rich } = useI18n();
  const f = useFormat();
  const m = (c: number) => f.money(c / 100);
  const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
  return (w) => {
    switch (w.step) {
      case "band": return w.proof !== undefined && w.validUntil !== undefined ? t("mo.why.proof", { m: m(w.amount), d: f.date(w.validUntil) }) : w.age === undefined ? null : t("mo.why.age", { m: m(w.amount), age: w.age });
      case "part": return w.parts === w.of ? null : t("mo.why.part", { m: m(w.amount), a: w.parts, b: w.of });
      case "hours": return t("mo.why.hours", { owed: hours(w.owed), done: hours(w.done), missing: hours(w.missing), m: m(w.perHour) });
      case "by_hand": return t("mo.why.hand", { m: m(w.amount), was: m(w.instead), why: w.reason });
      case "rest": return t("mo.why.rest", { m: m(w.amount), full: m(w.full), billed: m(w.billed) });
      case "household": return w.byHand === undefined ? rich("mo.why.family", { a: <b>{m(w.price)}</b>, b: m(w.singles) }) : t("mo.why.familyHand", { a: m(w.price), why: w.byHand });
      case "share": return t("mo.why.share", { m: m(w.amount), of: m(w.of) });
      default: return null;
    }
  };
}
/** What the ten highest are, for whoever looks a second time. */
export const highest = (bills: readonly Shown[], n = 10): Shown[] => [...bills].sort((a, b) => b.total - a.total).slice(0, n);
