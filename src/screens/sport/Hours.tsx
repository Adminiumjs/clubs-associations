/** Helping hours: what members put down themselves, hours by hand, and for the office who still owes how many this season. */
import { useRef, useState } from "react";

import { Next } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, SelectField, TextField } from "../../components/ui.tsx";
import { byId, num, str, type Row } from "../../data/rows.ts";
import { daysOf, inHours, seasonOf, twice } from "../../figures/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { byName } from "../../lib/names.ts";
import { newKey, today, type StaffPort } from "../../staff/port.ts";
import { keyOf } from "../../staff/ports/money.ts";
import { bringUpToDate, confirmHours, giveHours, helping, hoursRow, refuseHours, season, seesSeason, type Helping, type Season } from "../../staff/ports/sport.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Ask, Line, Office, Part, saved, To, Trouble } from "../office/parts.tsx";
import { FindMember } from "./FindHelper.tsx";

const dayOf = (v: unknown) => str(v)?.slice(0, 10) ?? null;
export default function Hours({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    // Two seasons back at most: what was put down in December is looked at in January.
    const since = `${String(Number(today(port).slice(0, 4)) - 1)}-01-01`;
    const [all, now] = await Promise.all([helping(port, since), seesSeason(port) ? season(port) : null]);
    return { all, now };
  }, [port, version]));
  const back = () => goStaff("duties");
  if (read.status === "loading") return <Office title={t("sp.hours.title")} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("sp.hours.title")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  return <Shown port={port} {...read.value} onBack={back} />;
}
function Shown({ port, all, now, onBack }: { port: StaffPort; all: Helping; now: Season | null; onBack: () => void }) {
  const { t, gap, comma } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [open, setOpen] = useState<{ what: "no"; note: Row } | { what: "give" } | null>(null);
  const [done, setDone] = useState<{ n: number; of: number } | null>(null);
  const [every, setEvery] = useState(false);
  const noted = all.hours.filter((h) => h["state"] === "noted").sort((a, b) => String(a["day"]).localeCompare(String(b["day"])));
  const rows = all.hours.map(hoursRow);
  const hours = (minutes: number) => t("sp.duty.hours", { n: inHours(minutes) });
  const name = now?.name ?? seasonOf(today(port), all.startsMonth);
  const span = daysOf(name, all.startsMonth);
  const sum = all.hours.filter((h) => h["state"] === "confirmed" && dayOf(h["day"])! >= span.from && dayOf(h["day"])! <= span.to).reduce((n, h) => n + (num(h["minutes"]) ?? 0), 0);
  const members = byId(now?.members ?? []);
  const owes = [...(now?.owes.values() ?? [])].filter((o) => o.open > 0).map((o) => ({ ...o, name: str(now!.people.get(String(members.get(o.memberId)?.["person_id"]))?.["name"]) ?? "–" })).sort((a, b) => b.open - a.open || byName(a.name, b.name));
  const stale = [...(now?.stale.values() ?? [])].reduce((n, x) => n + x.length, 0);
  return (
    <Office
      title={t("sp.hours.season", { season: name })}
      no={String(inHours(sum))}
      say={<>{t("sp.hours.done", { n: inHours(sum) })}{gap}{now === null ? null : now.owes.size === 0 ? t("sp.hours.asksNone") : t("sp.hours.owe", { n: owes.length })}</>}
      onBack={onBack}
      act={
        <>
          {stale > 0 && port.me().can("members", "update") ? <Next busy={saving.busy} icon="check" line={done !== null && saving.busy ? t("saving.of", { n: done.n, of: done.of }) : t("sp.hours.staleLine", { n: stale })} onPress={() => void saving.run(async () => { await bringUpToDate(port, now!.stale, (n, of) => setDone({ n, of })); setDone(null); saved(t("sp.hours.updated")); })}>{t("sp.hours.update")}</Next> : null}
          <Trouble saving={saving} />
          {port.me().can("hours", "create") ? <Btn wide icon="plus" onClick={() => setOpen({ what: "give" })}>{t("sp.hours.give")}</Btn> : null}
        </>
      }
      side={now === null ? <Line icon="info">{t("sp.hours.officeSays")}</Line> : undefined}
    >
      <Part title={t("sp.hours.noted")}>
        {noted.length === 0 ? <p style={{ paddingTop: 14 }}>{t("sp.hours.noneNoted")}</p> : (
          <ul className="rows">
            {noted.map((h) => {
              const same = twice(hoursRow(h), rows);
              const who = all.names(h) ?? t("sp.duty.somebody");
              return (
                <li key={String(h["id"])} className="sp-day">
                  <span><b><bdi>{who}</bdi></b>{comma}{hours(num(h["minutes"]) ?? 0)}<br /><span className="mut">{f.day(dayOf(h["day"])!)}{comma}<bdi>{str(h["what"])}</bdi></span>{same.length === 0 ? null : <><br /><b className="bad">{t("sp.hours.twice", { hours: hours(same.reduce((n, x) => n + x.minutes, 0)) })}</b></>}</span>
                  <span className="row"><Btn busy={saving.busy} aria-label={t("sp.hours.noWho", { name: who })} onClick={() => setOpen({ what: "no", note: h })}>{t("sp.hours.no")}</Btn>
                  <Btn icon="check" busy={saving.busy} aria-label={t("sp.hours.yesWho", { name: who })} onClick={() => void saving.run(async () => { await confirmHours(port, h); saved(); })}>{t("sp.hours.yes")}</Btn></span>
                </li>
              );
            })}
          </ul>
        )}
      </Part>
      {now === null || now.owes.size === 0 ? null : (
        <Part title={t("sp.hours.still")}>
          {owes.length === 0 ? <p style={{ paddingTop: 14 }}>{t("sp.hours.allDone")}</p> : (
            <table className="tbl sp-links">
              <thead><tr><th scope="col">{t("sp.group.name")}</th><th scope="col" className="end">{t("sp.hours.owed")}</th><th scope="col" className="end">{t("sp.hours.did")}</th><th scope="col" className="end">{t("sp.hours.open_")}</th></tr></thead>
              <tbody>{owes.slice(0, every ? undefined : 30).map((o) => <tr key={o.memberId}><td><To view="member" rest={o.memberId}><b><bdi>{o.name}</bdi></b></To></td><td className="end">{inHours(o.owed)}</td><td className="end">{inHours(o.done)}</td><td className="end"><b>{inHours(o.open)}</b></td></tr>)}</tbody>
            </table>
          )}
          {!every && owes.length > 30 ? <Btn onClick={() => setEvery(true)}>{t("sp.hours.all", { n: owes.length })}</Btn> : null}
        </Part>
      )}
      {open?.what === "no" ? <Refuse port={port} note={open.note} onClose={() => setOpen(null)} /> : open?.what === "give" ? <Give port={port} all={all} onClose={() => setOpen(null)} /> : null}
    </Office>
  );
}
function Refuse({ port, note, onClose }: { port: StaffPort; note: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [why, setWhy] = useState("");
  return (
    <Ask title={t("sp.hours.noAsk")} go={t("sp.hours.no")} off={why.trim() === ""} saving={saving} onClose={onClose} onGo={() => void saving.run(async () => { await refuseHours(port, note, why); saved(); onClose(); })}>
      <TextField label={t("sp.hours.why")} hint={t("sp.hours.whyHint")} maxLength={200} required value={why} onChange={(e) => setWhy(e.target.value)} />
    </Ask>
  );
}
function Give({ port, all, onClose }: { port: StaffPort; all: Helping; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const office = port.me().can("members", "create");
  const [who, setWho] = useState<Row | null>(null);
  // Pressed again after a lost answer it is the same press; with another day or length it is another one.
  const press = useRef(newKey());
  const [work, setWork] = useState({ what: "", day: today(port), hours: "", department: office ? "" : (str(all.departments[0]?.["id"]) ?? "") });
  const minutes = Math.round(Number(work.hours.replace(",", ".")) * 60);
  const good = minutes >= 1 && minutes <= 1_440;
  const go = () => void saving.run(async () => {
    await giveHours(port, who!, { what: work.what, day: work.day, minutes, department: work.department === "" ? null : work.department }, all.startsMonth, keyOf(press.current, who!["id"], work));
    saved(t("sp.hours.given", { name: str(who!["name"]) ?? "" }));
    onClose();
  });
  return (
    <Ask title={t("sp.hours.give")} go={t("common.save")} off={who === null || !good || work.what.trim() === "" || work.day === "" || work.day > today(port)} saving={saving} onGo={go} onClose={onClose}>
      {who === null ? <FindMember all={all} onPick={setWho} /> : (
        <>
          <div className="row"><b className="grow"><bdi>{str(who["name"])}</bdi></b><Btn kind="quiet" onClick={() => setWho(null)}>{t("sp.put.other")}</Btn></div>
          <TextField label={t("sp.hours.what")} maxLength={160} required value={work.what} onChange={(e) => setWork({ ...work, what: e.target.value })} />
          <div className="o-cols">
            <TextField label={t("sp.move.day")} type="date" max={today(port)} value={work.day} onChange={(e) => setWork({ ...work, day: e.target.value })} />
            <TextField label={t("sp.duty.howLong")} inputMode="decimal" value={work.hours} error={work.hours !== "" && !good ? t("sp.hours.wrong") : undefined} onChange={(e) => setWork({ ...work, hours: e.target.value })} />
            {all.departments.length + Number(office) > 1 ? <SelectField label={t("sp.duty.of")} value={work.department} onChange={(e) => setWork({ ...work, department: e.target.value })} options={[...(office ? [{ value: "", label: t("sp.fig.whole") }] : []), ...all.departments.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} /> : null}
          </div>
        </>
      )}
    </Ask>
  );
}
