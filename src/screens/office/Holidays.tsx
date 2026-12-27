/** The coming public holidays, to tick those without training. A training that stays planned on one is named. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, SelectField, Tick } from "../../components/ui.tsx";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { dayIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { closedOn, closeOn, holidaysAhead, WHOLE } from "../../staff/ports/holidays.ts";
import { trainingsFrom } from "../../staff/ports/sport.ts";
import { changed } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Ask, saved } from "./parts.tsx";

const AREAS = { "alsace-moselle": "office.set.hol.alsace", "england-and-wales": "office.set.hol.england" } as const;
/** Held, made by hand, or somebody answered already: a closed day leaves it alone. Adminium takes the others of the week's plan away again. */
const stays = (x: Row): boolean => x["state"] === "held" || (x["state"] === "planned" && (idOf(x["slot_id"]) === null || (num(x["marks"]) ?? 0) > 0));
async function readAhead(port: StaffPort, country: string | null) {
  const areas = country === null ? new Map<string, never>() : await holidaysAhead(port, country, today(port));
  const trainings = areas.size === 0 || !port.has("sport") || !port.me().can("trainings", "read") ? [] : (await trainingsFrom(port, port.now())).filter(stays);
  return { areas, trainings };
}
export function Holidays({ port, country, closures, onClose }: { port: StaffPort; country: string | null; closures: readonly Row[]; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const read = useAsync(() => readAhead(port, country), [port, country]);
  const [picked, setPicked] = useState<string | null>(null);
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const { areas, trainings } = read.status === "ready" ? read.value : { areas: new Map<string, never>(), trainings: [] };
  const area = picked ?? [...areas.keys()][0] ?? WHOLE;
  const days = areas.get(area) ?? [];
  const free = days.filter((d) => !closedOn(closures, d.day));
  const chosen = free.filter((d) => on.has(d.day));
  const land = country === null ? "" : (new Intl.DisplayNames([locale], { type: "region" }).of(country.toUpperCase()) ?? country);
  const areaName = (a: string) => (a === WHOLE ? land : a in AREAS ? t(AREAS[a as keyof typeof AREAS]) : a);
  const planned = (day: string) => {
    const n = trainings.filter((x) => dayIn(str(x["starts_at"])!, port.zone()) === day).length;
    return n === 0 ? undefined : t("office.set.hol.stay", { n });
  };
  const save = () =>
    void saving.run(async () => {
      try {
        saved(t("office.set.hol.added", { n: await closeOn(port, chosen) }));
        onClose();
      } catch (error) {
        // What was closed before the error stays closed, and the list then says so.
        changed();
        throw error;
      }
    });
  return (
    <Ask title={t("office.set.hol.title")} go={t("office.set.hol.go", { n: chosen.length })} saving={saving} off={chosen.length === 0} onClose={onClose} onGo={save}>
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : country === null ? <p>{t("office.set.hol.nowhere")}</p> : areas.size === 0 ? <p>{t("office.set.hol.none", { where: land })}</p> : (
        <>
          <p className="mut">{t("office.set.hol.from", { where: areaName(area) })}</p>
          {areas.size < 2 ? null : <SelectField label={t("office.set.hol.area")} value={area} options={[...areas.keys()].map((a) => ({ value: a, label: areaName(a) }))} onChange={(e) => setPicked(e.target.value)} />}
          {free.length < 2 ? null : <div><Btn onClick={() => setOn(new Set(chosen.length === free.length ? [] : free.map((d) => d.day)))}>{t(chosen.length === free.length ? "office.set.hol.no" : "office.set.hol.all")}</Btn></div>}
          <ul className="rows">
            {days.map((d) => {
              const shut = !free.includes(d);
              return <li key={d.day}><Tick on={shut || on.has(d.day)} disabled={shut} onChange={(yes) => setOn((was) => new Set(yes ? [...was, d.day] : [...was].filter((x) => x !== d.day)))} label={<>{f.dayYear(d.day)}<br /><b><bdi>{d.name}</bdi></b></>} sub={shut ? t("office.set.hol.shut") : planned(d.day)} /></li>;
            })}
          </ul>
          {area === WHOLE ? <p className="mut">{t("office.set.hol.whole")}</p> : null}
        </>
      )}
    </Ask>
  );
}
