/** Helping: how many hours are done, where people are wanted, and hours to put down that were not on a list. */
import { useState } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Next, Shirt, StateChip } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Btn, Choose, Icon, TextField } from "../../components/ui.tsx";
import { costOf, help, putDown, readHelping, workFaults, type Duty, type Helping, type HoursOf, type Work } from "../../data/public/hours.ts";
import { dayOf, keyOf, today, type Family, type Someone } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { lookAtFirstFault, Read, Sect, Signed, SubPage, takesFocus, useNames, useSigned, Why } from "./parts.tsx";

const inHours = (minutes: number): number => Math.round((minutes / 60) * 100) / 100;
/** "2", "1.5": minutes as people say them. */
const asHours = (minutes: number, locale: string): string => new Intl.NumberFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale, { maximumFractionDigits: 2 }).format(minutes / 60);

export default function Hours({ port }: MemberProps) {
  const { t } = useI18n();
  const back = () => goCustomer("home");
  return <Signed port={port} title={t("mb.home.helping")} back={back}>{(family) => <Mine port={port} family={family} back={back} />}</Signed>;
}
function Mine({ port, family, back }: { port: PublicPort; family: Family; back: () => void }) {
  const { t } = useI18n();
  const on = port.has("hours");
  const read = useAsync(() => (on ? readHelping(port, family.people) : Promise.resolve(null)), [port, family, on]);
  const [form, setForm] = useState(false);
  const [saved, setSaved] = useState(false);
  if (form) return <PutDown port={port} people={family.people} onBack={() => setForm(false)} onSaved={() => { setForm(false); setSaved(true); read.reload(); }} />;
  return (
    <MemberPage title={t("mb.home.helping")} onBack={back}>
      <Read of={read}>
        {(helping) =>
          helping === null || family.people.length === 0 ? <p>{t("mb.hours.off")}</p> : (
            <>
              {helping.hour === null ? <div className="rule" style={{ paddingTop: 16 }}><p className="mb-lead">{t("mb.hours.notCounted")}</p></div> : <Counted helping={helping} />}
              {saved ? <div role="status"><Why icon="check">{t("mb.hours.saved")}</Why></div> : null}
              <div style={{ maxWidth: 420 }}><Btn wide icon="plus" onClick={() => { setSaved(false); setForm(true); }}>{t("mb.hours.put")}</Btn></div>
              <div className="mb-two half">
                <div className="mb-col"><Wanted port={port} people={family.people} duties={helping.duties} onSaid={read.reload} /></div>
                <div className="mb-col">{helping.people.map((p) => <Done key={keyOf(p.who)} of={p} alone={helping.people.length === 1} />)}</div>
              </div>
            </>
          )
        }
      </Read>
    </MemberPage>
  );
}
function Counted({ helping }: { helping: Helping }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  // Only those who owe hours at all: a child or a trainer may owe none.
  const owing = helping.people.filter((p) => p.open !== null && (p.open > 0 || p.done > 0));
  if (owing.length === 0) return <p className="mb-lead">{t(helping.people.some((p) => p.open !== null) ? "mb.hours.noneOwed" : "mb.hours.unknown")}</p>;
  return (
    <>
      {owing.map((p) => {
        const owed = p.done + p.open!;
        return (
          <section key={keyOf(p.who)} className="col" style={{ gap: 14 }}>
            <div className="mb-day"><Shirt name={p.who.first} no={asHours(p.done, locale)} size={150} /><p className="mb-lead">{p.open === 0 ? t("mb.hours.allDone", { b: asHours(owed, locale) }) : t("mb.hours.of", { b: asHours(owed, locale) })}</p></div>
            {p.open === 0 ? null : <p className="mb-lead">{rich("mb.hours.missing", { h: asHours(p.open!, locale), m: <b>{f.money(costOf(p.open!, helping.hour!) / 100)}</b> })}</p>}
          </section>
        );
      })}
    </>
  );
}
function Wanted({ port, people, duties, onSaid }: { port: PublicPort; people: readonly Someone[]; duties: readonly Duty[]; onSaid: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  if (duties.length === 0) return <Sect title={t("mb.hours.wanted")}><p style={{ paddingTop: 12 }}>{t("mb.hours.noneWanted")}</p></Sect>;
  const days = [...new Set(duties.map((d) => dayOf(d.row["day"])!))];
  return (
    <>
      {days.map((day) => (
        <Sect key={day} title={t("mb.hours.wantedOn", { d: f.day(day) })}>
          <ul className="rows">{duties.filter((d) => dayOf(d.row["day"]) === day).map((d) => <li key={d.id}><DutyRow port={port} people={people} duty={d} onSaid={onSaid} /></li>)}</ul>
        </Sect>
      ))}
    </>
  );
}
function DutyRow({ port, people, duty, onSaid }: { port: PublicPort; people: readonly Someone[]; duty: Duty; onSaid: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const names = useNames();
  const saving = useSigned();
  const [asking, setAsking] = useState(false);
  const { row, left, coming, asked } = duty;
  const [starts, ends, place] = [str(row["starts_at"]), str(row["ends_at"]), str(row["place"])];
  const free = people.filter((p) => !coming.includes(keyOf(p)) && !asked.includes(keyOf(p)));
  const on = people.filter((p) => coming.includes(keyOf(p)));
  const go = (who: Someone) =>
    void saving.run(async () => {
      await help(port, who, duty.id);
      setAsking(false);
      onSaid();
    });
  return (
    <div className="col" style={{ gap: 8 }}>
      <div>
        <p style={{ fontSize: 18 }}><b><bdi>{str(row["title"]) ?? ""}</bdi></b></p>
        <p>{[starts === null ? null : ends === null ? f.time(starts) : f.span(starts, ends), place, left > 0 ? t("mb.hours.people", { n: left }) : t("mb.hours.full")].filter((x) => x !== null).map((x, i) => <span key={i}>{i > 0 ? " · " : null}<bdi>{x}</bdi></span>)}</p>
      </div>
      {on.length === 0 ? null : <p className="mb-why" role="status"><Icon name="check" size={22} /><b>{t("mb.hours.onList", { n: on.length, k: names(on.map((p) => p.first)) })}</b></p>}
      {asked.length === 0 ? null : <p className="mut">{t("mb.hours.asked")}</p>}
      <Failed saving={saving} />
      {left === 0 || free.length === 0 ? null : asking ? (
        <fieldset tabIndex={-1} ref={takesFocus}>
          <legend className="lbl">{t("mb.hours.who")}</legend>
          <div className="row wrap" style={{ gap: 8 }}>{free.map((p) => <Btn key={keyOf(p)} busy={saving.busy} onClick={() => go(p)}><bdi>{p.first}</bdi></Btn>)}<Btn kind="quiet" onClick={() => setAsking(false)}>{t("mb.notNow")}</Btn></div>
        </fieldset>
      ) : <div><Btn busy={saving.busy} aria-label={`${t("mb.hours.take")}: ${str(row["title"]) ?? ""}`} onClick={() => (free.length === 1 ? go(free[0]!) : setAsking(true))}>{t("mb.hours.take")}</Btn></div>}
    </div>
  );
}
function Done({ of, alone }: { of: HoursOf; alone: boolean }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  if (of.rows.length === 0 && !alone) return null;
  return (
    <Sect title={t("mb.hours.done", { name: of.who.first })}>
      {of.rows.length === 0 ? <p style={{ paddingTop: 12 }}>{t("mb.hours.noneDone")}</p> : (
        <ul className="rows">
          {of.rows.map((h) => (
            <li key={String(h["id"])} className="row" style={{ alignItems: "flex-start" }}>
              <span className="grow"><b><bdi>{str(h["what"]) ?? ""}</bdi></b><br /><span className="mut">{f.date(dayOf(h["day"])!)}{comma}{t("mb.hours.n", { n: inHours(num(h["minutes"]) ?? 0) })}</span>{h["state"] === "refused" && str(h["refused_why"]) !== null ? <><br /><bdi>{str(h["refused_why"])}</bdi></> : null}</span>
              <StateChip of="hours" state={h["state"]} />
            </li>
          ))}
        </ul>
      )}
    </Sect>
  );
}

function PutDown({ port, people, onBack, onSaved }: { port: PublicPort; people: readonly Someone[]; onBack: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const day = today(port);
  const saving = useSigned();
  const [who, setWho] = useState<string | null>(people.length === 1 ? keyOf(people[0]!) : null);
  const [what, setWhat] = useState("");
  const [when, setWhen] = useState<"today" | "yesterday" | "earlier" | null>(null);
  const [earlier, setEarlier] = useState("");
  const [long, setLong] = useState<"60" | "120" | "180" | "longer" | null>(null);
  const [longer, setLonger] = useState("");
  const [tried, setTried] = useState(false);
  const minutes = long === "longer" ? Math.round(Number(longer.replace(",", ".")) * 60) : Number(long ?? 0);
  const work: Work = { what, day: when === "today" ? day : when === "yesterday" ? addDays(day, -1) : when === "earlier" ? earlier : "", minutes: Number.isFinite(minutes) ? minutes : 0, department: null };
  const all = workFaults(work, day);
  const faults = tried ? all : [];
  const one = people.find((p) => keyOf(p) === who);
  const save = () => {
    setTried(true);
    if (all.length > 0 || one === undefined) return lookAtFirstFault();
    void saving.run(async () => {
      await putDown(port, one, work);
      onSaved();
    });
  };
  const bad = (on: boolean) => (on ? <p className="err" role="alert"><Icon name="circle-alert" /><span>{t("mb.fault.way")}</span></p> : null);
  return (
    <SubPage title={t("mb.hours.what")} onBack={onBack}>
      {people.length === 1 ? null : <div className={tried && one === undefined ? "mb-bad" : undefined}><Choose label={t("mb.hours.whoDid")} cols={2} value={who} onPick={setWho} list={people.map((p) => ({ value: keyOf(p), label: <bdi>{p.first}</bdi> }))} />{bad(tried && one === undefined)}</div>}
      <TextField label={t("mb.hours.words")} maxLength={160} value={what} onChange={(e) => setWhat(e.target.value)} error={faults.includes("what") ? t("mb.fault.missing") : undefined} />
      <div className={faults.includes("day") && when === null ? "mb-bad" : undefined}>
        <Choose label={t("mb.hours.day")} value={when} onPick={setWhen} list={[{ value: "today", label: t("mb.hours.today") }, { value: "yesterday", label: t("mb.hours.yesterday") }, { value: "earlier", label: t("mb.hours.earlier") }]} />
        {bad(faults.includes("day") && when === null)}
      </div>
      {when === "earlier" ? <TextField label={t("mb.hours.theDay")} type="date" max={day} value={earlier} onChange={(e) => setEarlier(e.target.value)} error={faults.includes("day") ? t("mb.hours.dayWrong") : undefined} hint={/^\d{4}/.test(earlier) ? f.date(earlier) : undefined} /> : null}
      <div className={faults.includes("minutes") && long === null ? "mb-bad" : undefined}>
        <Choose label={t("mb.hours.long")} cols={2} value={long} onPick={setLong} list={[...(["60", "120", "180"] as const).map((m) => ({ value: m, label: t("mb.hours.n", { n: inHours(Number(m)) }) })), { value: "longer" as const, label: t("mb.hours.longer") }]} />
        {bad(faults.includes("minutes") && long === null)}
      </div>
      {long === "longer" ? <TextField label={t("mb.hours.howMany")} inputMode="decimal" value={longer} onChange={(e) => setLonger(e.target.value)} error={faults.includes("minutes") ? t("mb.hours.howManyWrong") : undefined} /> : null}
      <Failed saving={saving} onRetry={save} />
      <Next slim busy={saving.busy} line={t("mb.hours.looks")} onPress={save}>{work.minutes > 0 ? t("mb.hours.putN", { n: inHours(work.minutes) }) : t("mb.hours.put")}</Next>
    </SubPage>
  );
}
