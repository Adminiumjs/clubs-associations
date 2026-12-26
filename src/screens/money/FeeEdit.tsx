/** One fee, new or changed: what it is called, what it costs and for whom, and what a year begun costs. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { useTyping } from "../../components/sums.ts";
import { Btn, Choose, Icon, IconBtn, Say, SelectField, TextField } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import type { FeeBand, FeeInput, FeeRule } from "../../fees/index.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { codeFor, fromApril, type Fee } from "./logic/sheet.ts";

interface Step { from: string; to: string; proof: string; name: string; adultsFrom: string; adultsTo: string; childrenFrom: string; childrenTo: string; amount: string; rest: FeeBand }
const PROOFS = ["", "student", "unemployed", "other"] as const;
const EVERY = ["year", "half", "quarter", "month", "once"] as const;
const PARTS = ["months", "quarters", "half_after_half", "none_after_half", "full"] as const;
const WHAT = ["club", "department", "household", "joining", "hours"] as const;
const whole = (text: string): number | null | undefined => (text.trim() === "" ? null : /^\d{1,3}$/.test(text.trim()) ? Number(text) : undefined);

export function FeeEdit({ fee, sheet, departments, kinds, startMonth, from, told, onSave, onClose }: {
  /** Null: a new one. */
  fee: Fee | null;
  sheet: readonly Fee[];
  departments: readonly Row[];
  kinds: readonly Row[];
  startMonth: number;
  /** The first day of the sheet this one stands in. */
  from: string;
  /** Bills of this sheet that have gone out. */
  told: number;
  onSave: (fee: Fee) => Promise<void>;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const stepOf = (b: FeeBand): Step => ({ from: text(b.ageFrom), to: text(b.ageTo), proof: b.withProof ?? "", name: b.name ?? "", adultsFrom: text(b.adultsFrom), adultsTo: text(b.adultsTo), childrenFrom: text(b.childrenFrom), childrenTo: text(b.childrenTo), amount: typed(b.amount / 100, locale), rest: b });
  const [what, setWhat] = useState<FeeRule["for"]>(fee?.for ?? "club");
  const [name, setName] = useState(fee?.name ?? "");
  const [amount, setAmount] = useState(fee === null ? "" : typed(fee.amount / 100, locale));
  const [every, setEvery] = useState<FeeRule["every"]>(fee?.every ?? "year");
  const [part, setPart] = useState<(typeof PARTS)[number]>(fee?.partYear ?? "months");
  const [department, setDepartment] = useState(fee?.departmentId ?? "");
  const [kind, setKind] = useState(fee?.kindId ?? "");
  const [stands, setStands] = useState(fee?.replaces ?? "");
  const [hours, setHours] = useState(fee?.minutesOwed == null ? "" : typed(fee.minutesOwed / 60, locale));
  const [steps, setSteps] = useState<Step[]>(() => (fee?.bands ?? []).map(stepOf));
  const [tried, setTried] = useState(false);
  const family = what === "household";
  const aged = what === "club" || what === "department";
  const typing = useTyping();
  const cents = typing.read(amount);
  const hour = typing.read(hours);
  const rhythm: FeeRule["every"] = what === "joining" ? "once" : what === "hours" && every === "once" ? "year" : every;
  const set = (i: number, more: Partial<Step>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...more } : s)));
  const bands = steps.map((s): FeeBand | null => {
    const numbers = [s.from, s.to, s.adultsFrom, s.adultsTo, s.childrenFrom, s.childrenTo].map(whole);
    const sum = typing.read(s.amount);
    if (sum === null || numbers.some((n) => n === undefined)) return null;
    const [ageFrom, ageTo, adultsFrom, adultsTo, childrenFrom, childrenTo] = numbers as (number | null)[];
    if ((ageFrom ?? 0) > (ageTo ?? 999)) return null;
    return { ...s.rest, ageFrom: ageFrom!, ageTo: ageTo!, withProof: s.proof === "" ? null : (s.proof as "student"), name: s.proof === "" || s.name.trim() === "" ? null : s.name.trim(), adultsFrom: adultsFrom!, adultsTo: adultsTo!, childrenFrom: childrenFrom!, childrenTo: childrenTo!, amount: sum };
  });
  const base = sheet.filter((r) => (r.for === "club" || r.for === "department") && !r.replaces && r.every !== "once");
  const good = name.trim() !== "" && (family || cents !== null) && (!family || steps.length > 0 || cents !== null) && bands.every((b) => b !== null) && (what !== "department" || department !== "") && (what !== "hours" || (hour !== null && hour > 0)) && (!family || stands !== "");
  const next: Fee = {
    ...(fee ?? {}), code: fee?.code ?? codeFor(name, sheet.map((r) => r.code)), name: name.trim(), for: what, every: rhythm, amount: family && bands[0] != null ? bands[0].amount : (cents ?? 0), partYear: what === "joining" || what === "hours" || rhythm === "once" ? "full" : part,
    departmentId: what === "department" || (what === "hours" && department !== "") ? department : null, kindId: what === "club" && kind !== "" ? kind : null, replaces: family || (what === "club" && stands !== "") ? stands : null,
    minutesOwed: what === "hours" ? Math.round(((hour ?? 0) / 100) * 60) : null, ageOn: fee?.ageOn ?? "start", from: fee?.from ?? from, to: fee?.to ?? null, position: fee?.position ?? sheet.length + 1, bands: aged || family ? bands.flatMap((b) => b ?? []) : (fee?.bands ?? []),
  };
  const save = () => {
    setTried(true);
    if (good) void saving.run(async () => { await onSave(next); onClose(); });
  };
  const pays: FeeInput["kinds"] = kinds.map((k) => ({ id: String(k["id"]), pays: yes(k["pays"]) }));
  const sum = (v: string, label: string, on: (v: string) => void) => <TextField label={label} mono inputMode="decimal" value={v} onChange={(e) => on(e.target.value)} error={tried ? typing.wrong(v) : null} />;
  const small = (label: string, v: string, on: (v: string) => void) => <TextField label={label} mono inputMode="numeric" value={v} onChange={(e) => on(e.target.value)} error={tried && whole(v) === undefined ? t("mo.fee.wholeNumber") : null} />;
  return (
    <Sheet title={fee === null ? t("mo.fee.new") : t("mo.fee.change", { name: fee.name })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.fee.save")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      {told > 0 ? <Say tone="info" icon="calendar-clock" title={t("mo.sheet.later")}>{t("mo.sheet.laterSub", { n: told })}</Say> : null}
      {fee === null ? <SelectField label={t("mo.fee.for")} value={what} options={WHAT.map((w) => ({ value: w, label: t(`mo.for.${w}`) }))} onChange={(e) => setWhat(e.target.value as FeeRule["for"])} /> : null}
      <TextField label={t("mo.fee.name")} hint={t("mo.fee.nameHint")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={tried && name.trim() === "" ? t("mo.fee.noName") : null} />
      {what === "department" || what === "hours" ? <SelectField label={t(what === "hours" ? "mo.fee.hoursFor" : "nav.department")} value={department} options={[{ value: "", label: what === "hours" ? t("mo.fee.wholeClub") : "–" }, ...departments.map((d) => ({ value: String(d["id"]), label: str(d["name"]) ?? "" }))]} onChange={(e) => setDepartment(e.target.value)} error={tried && what === "department" && department === "" ? t("mo.cols.choose") : null} /> : null}
      {what === "club" ? <SelectField label={t("mo.fee.kind")} value={kind} options={[{ value: "", label: t("mo.fee.everybody") }, ...kinds.map((k) => ({ value: String(k["id"]), label: str(k["name"]) ?? "" }))]} onChange={(e) => setKind(e.target.value)} /> : null}
      {family || (what === "club" && kind !== "") ? <SelectField label={t("mo.fee.instead")} hint={t("mo.fee.insteadHint")} value={stands} options={[{ value: "", label: "–" }, ...base.filter((r) => r.code !== fee?.code).map((r) => ({ value: r.code, label: r.name }))]} onChange={(e) => setStands(e.target.value)} error={tried && family && stands === "" ? t("mo.fee.noInstead") : null} /> : null}
      {what === "hours" ? <TextField label={t("mo.fee.hours")} mono inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} error={tried && (hour === null || hour === 0) ? t("mo.fee.noHours") : null} /> : null}
      {family && steps.length > 0 ? null : sum(amount, t(what === "hours" ? "mo.fee.anHour" : aged && steps.length > 0 ? "mo.fee.usual" : "mo.fee.price"), setAmount)}
      {(aged || family) && steps.length > 0 ? (
        <ul className="mo-lines">
          {steps.map((s, i) => (
            <li key={i} style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
              <div className="row"><b className="grow">{t("mo.fee.step", { n: i + 1 })}</b><IconBtn quiet icon="trash-2" label={t("mo.fee.dropStep", { n: i + 1 })} onClick={() => setSteps(steps.filter((_, j) => j !== i))} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
                {family ? <>{small(t("mo.fee.adultsFrom"), s.adultsFrom, (v) => set(i, { adultsFrom: v }))}{small(t("mo.fee.childrenFrom"), s.childrenFrom, (v) => set(i, { childrenFrom: v }))}{small(t("mo.fee.adultsTo"), s.adultsTo, (v) => set(i, { adultsTo: v }))}{small(t("mo.fee.childrenTo"), s.childrenTo, (v) => set(i, { childrenTo: v }))}</>
                  : <>{small(t("mo.fee.ageFrom"), s.from, (v) => set(i, { from: v }))}{small(t("mo.fee.ageTo"), s.to, (v) => set(i, { to: v }))}<SelectField label={t("mo.fee.proof")} value={s.proof} options={PROOFS.map((p) => ({ value: p, label: t(p === "" ? "mo.proof.none" : `mo.proof.${p}`) }))} onChange={(e) => set(i, { proof: e.target.value })} />{s.proof === "" ? null : <TextField label={t("mo.fee.ownName")} hint={t("mo.fee.ownNameHint")} maxLength={60} value={s.name} onChange={(e) => set(i, { name: e.target.value })} />}</>}
                {sum(s.amount, t("mo.fee.price"), (v) => set(i, { amount: v }))}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {aged || family ? <div><Btn icon="plus" onClick={() => setSteps([...steps, stepOf({ amount: cents ?? 0, ...(family ? { adultsFrom: 1, childrenFrom: 1 } : {}) })])}>{t(family ? "mo.fee.addFamily" : "mo.fee.addStep")}</Btn></div> : null}
      {what === "joining" ? null : <SelectField label={t("mo.fee.every")} value={rhythm} options={EVERY.filter((e) => what !== "hours" || e !== "once").map((e) => ({ value: e, label: t(`mo.every.${e}`) }))} onChange={(e) => setEvery(e.target.value as FeeRule["every"])} />}
      {(aged || family) && rhythm !== "once" ? (
        <Choose stack label={t("mo.fee.midYear")} value={part} onPick={setPart} list={PARTS.map((p) => { const like = rhythm === "year" && (cents !== null || family) ? fromApril({ ...next, for: family ? "club" : what, partYear: p }, startMonth, pays) : null; return { value: p, label: t(`mo.part.${p}`), ...(like === null ? {} : { sub: t("mo.part.like", { d: f.month(like.day), m: f.money(like.cents / 100) }) }) }; })} />
      ) : null}
      {tried && !good ? <p className="err"><Icon name="circle-alert" size={18} /> {t("mo.fee.look")}</p> : null}
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
