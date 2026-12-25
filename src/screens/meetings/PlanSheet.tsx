/** The day, the time and the place: for a new meeting, and for one that moves. The last day for calling it is said while they are chosen. */
import { useState } from "react";

import { Day } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Choose, Say, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { instantIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { agendaOf, call, callOff, dayOf, everybody, move, planOf, rulesOf } from "../../staff/ports/meetings.ts";
import { changed, tell } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Ask, Rule } from "./parts.tsx";
import { nextYears } from "./logic/sheet.ts";

type Way = "hall" | "both" | "online";
interface When { title: string; day: string; time: string; place: string; way: Way; join: string; decided: string }
const isDay = (d: string): boolean => /^20\d\d-\d\d-\d\d$/.test(d);

/** What the settings make of a day: by when everybody has to be told, and by when motions come in. */
export function useDeadlines(port: StaffPort) {
  return useAsync(async () => {
    const rules = await rulesOf(port);
    return { rules, club: await everybody(port, rules) };
  }, [port]);
}
export function Deadlines({ port, of, day, on, again = false }: { port: StaffPort; of: ReturnType<typeof useDeadlines>; day: string; on: string; again?: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  if (of.status !== "ready" || !isDay(day)) return null;
  if (day < on) return <Say tone="danger" icon="circle-x" title={t("gm.inThePast")} />;
  const plan = planOf(of.value.club, of.value.rules, day, on, port);
  if (plan.move !== null) return <Say tone="danger" icon="circle-x" title={t("gm.tooLate", { day: f.day(day) })}>{plan.midnight ? rich("gm.tooLateTonight", { last: <Day>{f.day(plan.last.last)}</Day> }) : rich("gm.tooLateSay", { days: of.value.rules.call.days, last: <Day>{f.day(plan.last.last)}</Day>, next: <Day>{f.day(plan.move)}</Day> })}</Say>;
  return (
    <div className="col" style={{ gap: 6 }}>
      <p>{rich(again ? "gm.againBy" : "gm.inviteBy", { day: <b><Day>{f.day(plan.last.last)}</Day></b> })}{plan.motions === null ? null : <> {rich("gm.motionsBy", { day: <b><Day>{f.day(plan.motions)}</Day></b> })}</>}</p>
      <Rule />
    </div>
  );
}
function Fields({ v, set, again = false }: { v: When; set: (patch: Partial<When>) => void; again?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      {again ? null : <TextField label={t("gm.f.title")} value={v.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />}
      <div className="gm-cols">
        <TextField label={t("gm.f.day")} type="date" value={v.day} onChange={(e) => set({ day: e.target.value })} />
        <TextField label={t("gm.f.time")} type="time" value={v.time} onChange={(e) => set({ time: e.target.value })} />
      </div>
      {v.way === "online" ? null : <TextField label={t("gm.f.place")} value={v.place} maxLength={160} onChange={(e) => set({ place: e.target.value })} />}
      <Choose label={t("gm.f.way")} value={v.way} onPick={(way) => set({ way })} list={(["hall", "both", "online"] as const).map((value) => ({ value, label: t(`gm.way.${value}`) }))} />
      {v.way === "hall" ? null : <TextArea label={t("gm.f.join")} hint={t("gm.f.joinHint")} maxLength={400} value={v.join} onChange={(e) => set({ join: e.target.value })} />}
      {v.way === "online" ? <TextField label={t("gm.f.decided")} hint={t("gm.f.decidedHint")} type="date" value={v.decided} onChange={(e) => set({ decided: e.target.value })} /> : null}
    </>
  );
}
const ready = (v: When, on: string): boolean => v.title.trim() !== "" && isDay(v.day) && v.day >= on && /^\d\d:\d\d$/.test(v.time) && (v.way === "online" ? v.decided !== "" : v.place.trim() !== "") && (v.way === "hall" || v.join.trim() !== "");
const valuesOf = (v: When, zone: string): Row => ({ starts_at: instantIn(v.day, v.time, zone), place: v.way === "online" ? null : v.place.trim(), way: v.way, how_to_join: v.way === "hall" ? null : v.join.trim(), online_decided_on: v.way === "online" ? v.decided : null });

export function PlanSheet({ port, before, onClose, onDone }: { port: StaffPort; /** The last one: its items are a good start for this one's. */ before: Row | null; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const f = useFormat();
  const on = today(port);
  const of = useDeadlines(port);
  const [copy, setCopy] = useState(true);
  const [v, setV] = useState<When>({ title: t("gm.titleOf", { year: String(Math.max(Number(on.slice(0, 4)) + (on.slice(5) > "09-30" ? 1 : 0), before === null ? 0 : Number(dayOf(port, before).slice(0, 4)) + 1)) }), day: "", time: before === null ? "19:00" : f.time(String(before["starts_at"])), place: str(before?.["place"]) ?? "", way: before?.["way"] === "both" ? "both" : "hall", join: str(before?.["how_to_join"]) ?? "", decided: "" });
  const go = () => void saving.run(async () => {
    const by = Number(v.day.slice(0, 4)) - Number(before === null ? 0 : dayOf(port, before).slice(0, 4));
    const start = before !== null && copy
      ? (await agendaOf(port, String(before["id"]))).filter((i) => i["late"] !== true && i["late"] !== 1).map((i): Row => ({ title: nextYears(String(i["title"]), by), kind: i["kind"], ...(i["needs"] === undefined ? {} : { needs: i["needs"], office_id: i["office_id"] }), ...(str(i["question"]) === null || i["kind"] === "statutes" || i["kind"] === "election" ? {} : { question: nextYears(String(i["question"]), by) }) }))
      : (["reports", "auditors", "discharge", "other"] as const).map((k): Row => ({ title: t(`gm.start.${k}`, { year: String(Number(v.day.slice(0, 4)) - 1) }), kind: k === "discharge" ? "decision" : "report", ...(k === "discharge" ? { question: t("gm.start.dischargeAsk", { year: String(Number(v.day.slice(0, 4)) - 1) }) } : {}) }));
    const made = await call(port, { title: v.title.trim(), ...valuesOf(v, port.zone()) }, start);
    changed();
    onDone(String(made["id"]));
  });
  return (
    <Ask title={t("gm.plan")} go={t("gm.planGo")} saving={saving} off={!ready(v, on)} onGo={go} onClose={onClose}>
      <Fields v={v} set={(patch) => setV((x) => ({ ...x, ...patch }))} />
      <Deadlines port={port} of={of} day={v.day} on={on} />
      {before === null ? null : <Tick on={copy} onChange={setCopy} label={t("gm.copyItems", { title: str(before["title"]) ?? "" })} sub={t("gm.copyItemsSub")} />}
    </Ask>
  );
}

/** Another day, time or place for a meeting that stands, or calling it off. Once everybody was invited, everybody is told again. */
export function MoveSheet({ port, meeting, onClose }: { port: StaffPort; meeting: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const on = today(port);
  const of = useDeadlines(port);
  const invited = meeting["state"] === "invited";
  const [what, setWhat] = useState<"move" | "off">("move");
  const [why, setWhy] = useState("");
  const was: When = { title: str(meeting["title"]) ?? "", day: dayOf(port, meeting), time: f.time(String(meeting["starts_at"])), place: str(meeting["place"]) ?? "", way: (meeting["way"] as Way | null) ?? "hall", join: str(meeting["how_to_join"]) ?? "", decided: str(meeting["online_decided_on"])?.slice(0, 10) ?? "" };
  const [v, setV] = useState(was);
  const same = JSON.stringify(v) === JSON.stringify(was);
  const late = invited && v.day !== was.day && of.status === "ready" && isDay(v.day) && planOf(of.value.club, of.value.rules, v.day, on, port).move !== null;
  const go = () => void saving.run(async () => {
    if (what === "off") {
      await callOff(port, meeting, why.trim());
      tell(t(invited ? "gm.offTold" : "gm.offDone"));
    } else {
      await move(port, await rulesOf(port), meeting, { ...(invited ? {} : { title: v.title.trim() }), ...valuesOf(v, port.zone()) });
      tell(t(invited ? "gm.movedTold" : "gm.saved"));
    }
    changed();
    onClose();
  });
  return (
    <Ask title={t(invited ? "gm.offOrMove" : "gm.change")} go={t(what === "off" ? "gm.offGo" : invited ? "gm.moveGo" : "common.save")} saving={saving} off={what === "off" ? why.trim() === "" : !ready(v, on) || same || late || (invited && of.status !== "ready")} onGo={go} onClose={onClose}>
      <Choose value={what} onPick={setWhat} list={[{ value: "move", label: t(invited ? "gm.move" : "gm.change") }, { value: "off", label: t("gm.off") }]} />
      {what === "off" ? (
        <>
          <TextArea label={t("gm.offWhy")} hint={invited ? t("gm.offWhyHint") : undefined} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} />
          <p>{t(invited ? "gm.offSay" : "gm.offSayPlanned")}</p>
        </>
      ) : (
        <>
          <Fields v={v} set={(patch) => setV((x) => ({ ...x, ...patch }))} again={invited} />
          {v.day === was.day && invited ? null : <Deadlines port={port} of={of} day={v.day} on={on} again={invited} />}
          {invited ? <p>{t(v.day === was.day ? "gm.placeSay" : "gm.moveSay")}</p> : null}
        </>
      )}
    </Ask>
  );
}
