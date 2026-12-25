/** Who helps when: the shifts of one party, who comes, and afterwards the hours, counted with one press. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Icon, Pick, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { inHours, minutesOf } from "../../figures/index.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { comes, countDay, dutyValues, helping, isThere, moveHelper, openFor, setHelper, shiftOf, type Helping, type NewDuty, type Occasion } from "../../staff/ports/sport.ts";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { ListPaper, Printing } from "../meetings/parts.tsx";
import { Ask, Line, Office, saved, To, ToBtn, Trouble } from "../office/parts.tsx";
import { FindHelper } from "./FindHelper.tsx";
import Hours from "./Hours.tsx";
import "./sport.css";

/** A party that is over stays here so long. */
const BACK = 60;
export default function Duties({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const since = addDays(today(port), -BACK);
  const read = useKept(useAsync(() => helping(port, since), [port, since, version]));
  if (rest === "hours") return <Hours port={port} />;
  if (read.status === "loading") return <Office title={t("nav.duties")}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.duties")}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  return <All port={port} all={read.value} rest={rest} />;
}

const over = (port: StaffPort, o: Occasion): boolean => o.day < today(port) || (o.day === today(port) && o.duties.every((d) => str(d["ends_at"]) !== null && Date.parse(String(d["ends_at"])) <= port.now()));
const on = (all: Helping, d: Row): Row[] => all.helpers.get(String(d["id"])) ?? [];
const coming = (all: Helping, d: Row): Row[] => on(all, d).filter(isThere);
const wanted = (d: Row): number => num(d["people_wanted"]) ?? 1;
/** The party; one duty alone stands for itself, and several of a day without a party are helping. */
const titleOf = (o: Occasion, several: string): string => o.name || (o.duties.length === 1 ? (str(o.duties[0]!["title"]) ?? several) : several);
/** Somebody said they would come, and nobody has written down whether they did. */
const toCount = (all: Helping, o: Occasion): boolean => o.duties.some((d) => on(all, d).some((h) => h["state"] === "coming"));

function All({ port, all, rest }: { port: StaffPort; all: Helping; rest: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const [adding, setAdding] = useState(false);
  const noted = all.hours.filter((h) => h["state"] === "noted").length;
  const past = all.occasions.filter((o) => over(port, o));
  const next = all.occasions.filter((o) => !over(port, o));
  // What is over and not counted comes first: after two weeks nobody remembers who was there.
  const shown = all.occasions.find((o) => o.duties.some((d) => String(d["id"]) === rest)) ?? past.filter((o) => toCount(all, o)).at(-1) ?? next[0] ?? past.at(-1);
  const may = port.me().can("duties", "create");
  const links = (
    <>
      {may ? <Btn wide icon="plus" onClick={() => setAdding(true)}>{t("sp.duty.add")}</Btn> : null}
      <ToBtn view="duties" rest="hours" wide icon="hourglass">{noted === 0 ? t("sp.hours.open") : t("sp.hours.wait", { n: noted })}</ToBtn>
    </>
  );
  const sheet = adding ? <DutySheet port={port} all={all} like={shown} onClose={() => setAdding(false)} /> : null;
  if (shown === undefined)
    return (
      <Office title={t("nav.duties")} say={t("sp.duty.none")} act={links}>
        <div className="rule" style={{ paddingTop: 16 }}><p>{t("sp.duty.noneSay")}</p></div>
        {sheet}
      </Office>
    );
  const others = all.occasions.length < 2 ? null : (
    <div className="row wrap" style={{ gap: 8 }} role="group" aria-label={t("sp.duty.which")}>
      {[...next, ...past.reverse()].slice(0, 8).map((o) => <To key={o.key} view="duties" rest={o.key} className={o === shown ? "btn on" : "btn"}>{o === shown ? <Icon name="check" /> : null}<span><bdi>{titleOf(o, t("nav.duties"))}</bdi>, {f.day(o.day)}</span></To>)}
    </div>
  );
  return <Shown key={shown.key} port={port} all={all} occasion={shown} links={links} others={others}>{sheet}</Shown>;
}

type Open = { what: "helper"; helper: Row; duty: Row } | { what: "duty"; duty: Row } | { what: "find" } | { what: "print" };
function Shown({ port, all, occasion, links, others, children }: { port: StaffPort; all: Helping; occasion: Occasion; links: React.ReactNode; others: React.ReactNode; children: React.ReactNode }) {
  const { t, rich, list } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [open, setOpen] = useState<Open | null>(null);
  const [away, setAway] = useState<Readonly<Record<string, boolean>>>({});
  const [long, setLong] = useState<Readonly<Record<string, string>>>({});
  const { duties } = occasion;
  const may = port.me().can("duties", "update");
  const after = over(port, occasion);
  const name = (h: Row) => all.names(h) ?? t("sp.duty.somebody");
  const title = titleOf(occasion, t("nav.duties"));
  const when = (d: Row) => (str(d["starts_at"]) === null ? <span className="mut">{t("sp.duty.anyTime")}</span> : str(d["ends_at"]) === null ? t("sp.duty.from", { from: f.time(String(d["starts_at"])) }) : t("sp.duty.fromTo", { from: f.time(String(d["starts_at"])), to: f.time(String(d["ends_at"])) }));
  const hours = (minutes: number) => t("sp.duty.hours", { n: inHours(minutes) });

  if (after) {
    const here = (h: Row) => !(away[String(h["id"])] ?? h["state"] === "not_come");
    const typed = (d: Row): number | null => { const n = Number((long[String(d["id"])] ?? "").replace(",", ".")); return n > 0 && n <= 24 ? Math.round(n * 60) : null; };
    const each = (d: Row): number | null => minutesOf(shiftOf(d)) ?? all.hours.filter((h) => h["duty_id"] === d["id"]).map((h) => num(h["minutes"])).find((n) => n !== null) ?? typed(d);
    const rows = duties.map((d) => ({ d, people: on(all, d).filter((h) => h["state"] !== "asked") }));
    const sum = rows.reduce((n, { d, people }) => n + (each(d) ?? 0) * people.filter(here).length, 0);
    const people = new Set(rows.flatMap(({ people: p }) => p.filter(here).map((h) => String(h["member_id"])))).size;
    const listed = rows.flatMap((r) => r.people);
    const has = (d: Row, h: Row) => all.hours.some((x) => x["duty_id"] === d["id"] && x["member_id"] === h["member_id"] && x["state"] !== "refused");
    const counted = listed.length > 0 && rows.every(({ d, people: p }) => p.every((h) => h["state"] !== "coming" && here(h) === (h["state"] === "done") && (!here(h) || has(d, h))));
    const unknown = rows.some(({ d, people: p }) => p.some(here) && each(d) === null);
    const count = () => void saving.run(async () => {
      const done = await countDay(port, duties, here, all.startsMonth, new Map(rows.flatMap(({ d }) => { const n = each(d); return n === null ? [] : [[String(d["id"]), n] as const]; })));
      saved(t("sp.duty.counted", { n: inHours(done.minutes) }));
    });
    return (
      <Office
        title={<bdi>{title}</bdi>}
        no={String(inHours(sum))}
        say={listed.length === 0 ? t("sp.duty.nobodyWas", { day: f.day(occasion.day) }) : t("sp.duty.wereHere", { n: people })}
        act={<>{!may || listed.length === 0 || counted ? null : <Next icon="check" busy={saving.busy} line={t("sp.duty.eachGets")} onPress={unknown ? () => undefined : count}>{unknown ? t("sp.duty.howLongFirst") : t("sp.duty.count", { n: inHours(sum) })}</Next>}<Trouble saving={saving} />{may && !counted ? <Btn wide icon="plus" onClick={() => setOpen({ what: "find" })}>{t("sp.duty.alsoHere")}</Btn> : null}{links}</>}
      >
        {others}
        {counted ? <div role="status"><Line icon="check"><b>{t("sp.duty.isCounted")}</b></Line></div> : null}
        <div className="rule">
          <table className="tbl sp-duties">
            <thead><tr>{(["what", "when", "wanted", "was"] as const).map((k) => <th key={k} scope="col">{t(`sp.duty.${k}`)}</th>)}<th><span className="vh">{t("sp.duty.sum")}</span></th></tr></thead>
            <tbody>
              {rows.map(({ d, people: p }) => (
                <tr key={String(d["id"])}>
                  <td><b><bdi>{str(d["title"])}</bdi></b></td>
                  <td>{when(d)}{minutesOf(shiftOf(d)) === null && p.length > 0 && !counted ? <TextField label={t("sp.duty.howLong")} inputMode="decimal" value={long[String(d["id"])] ?? ""} onChange={(e) => setLong({ ...long, [String(d["id"])]: e.target.value })} /> : null}</td>
                  <td className="n"><span className="sp-lab">{t("sp.duty.wanted")} </span>{wanted(d)}</td>
                  <td className="who">{p.length === 0 ? <span className="mut">{t("sp.duty.nobody")}</span> : p.map((h) => <Tick key={String(h["id"])} on={here(h)} disabled={!may || counted || saving.busy} onChange={(x) => setAway({ ...away, [String(h["id"])]: !x })} label={here(h) ? <bdi>{name(h)}</bdi> : <span>{rich("sp.duty.wasNot", { name: <bdi>{name(h)}</bdi> })}</span>} />)}</td>
                  <td className="end"><b>{hours((each(d) ?? 0) * p.filter(here).length)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {open?.what === "find" ? <FindHelper all={all} duties={duties} onClose={() => setOpen(null)} onPick={(duty, member) => comes(port, duty, member)} /> : null}
        {children}
      </Office>
    );
  }

  const free = (d: Row) => Math.max(0, wanted(d) - coming(all, d).length);
  const places = duties.reduce((n, d) => n + wanted(d), 0);
  const still = duties.reduce((n, d) => n + free(d), 0);
  const taken = duties.reduce((n, d) => n + coming(all, d).length, 0);
  const crowded = duties.find((d) => coming(all, d).length > wanted(d));
  const empty = duties.filter((d) => free(d) > 0).sort((a, b) => coming(all, a).length / wanted(a) - coming(all, b).length / wanted(b))[0];
  const latest = crowded === undefined ? [] : coming(all, crowded).slice(wanted(crowded));
  /** One place for all of it stands once, over the table. */
  const where = new Set(duties.map((d) => str(d["place"])));
  const shut = duties.filter((d) => !yes(d["open"]));
  return (
    <Office
      title={<bdi>{title}</bdi>}
      no={String(still)}
      say={still === 0 ? rich("sp.duty.enough", { day: <b>{f.day(occasion.day)}</b>, n: taken }) : taken === 0 ? rich("sp.duty.wantedOn", { day: <b>{f.day(occasion.day)}</b>, n: still }) : <>{rich("sp.duty.stillWanted", { day: <b>{f.day(occasion.day)}</b>, n: still })} {t("sp.duty.taken", { n: places - still, of: places })}</>}
      act={
        <>
          {may && shut.length > 0 && still > 0 ? <Next icon="hand-helping" busy={saving.busy} line={t("sp.duty.openLine")} onPress={() => void saving.run(async () => { await openFor(port, shut); saved(t("sp.duty.opened")); })}>{t("sp.duty.open")}</Next> : null}
          <Trouble saving={saving} />
          {still > 0 ? <Btn wide icon="printer" onClick={() => setOpen({ what: "print" })}>{t("sp.duty.print")}</Btn> : null}
          {may ? <Btn wide icon="users" onClick={() => setOpen({ what: "find" })}>{t("sp.duty.putDown")}</Btn> : null}
          {links}
        </>
      }
      note={where.size === 1 && str(duties[0]!["place"]) !== null ? <bdi>{str(duties[0]!["place"])}</bdi> : undefined}
      side={shut.length === 0 && still > 0 ? <Line icon="eye">{t("sp.duty.isOpen")}</Line> : undefined}
    >
      {others}
      {crowded === undefined || empty === undefined || !may ? null : (
        <Say tone="warn" icon="users" title={t("sp.duty.tooMany", { what: str(crowded["title"]) ?? "", n: coming(all, crowded).length, wanted: wanted(crowded) })} act={<span className="row wrap">{latest.map((h) => <Btn key={String(h["id"])} onClick={() => setOpen({ what: "helper", helper: h, duty: crowded })}>{t("sp.duty.moveWho", { name: name(h) })}</Btn>)}</span>}>
          {t("sp.duty.elsewhere", { what: str(empty["title"]) ?? "", n: free(empty), names: list(latest.map(name)) })}
        </Say>
      )}
      <div className="rule">
        <table className="tbl sp-duties">
          <thead><tr>{(["what", "when", "wanted", "who"] as const).map((k) => <th key={k} scope="col">{t(`sp.duty.${k}`)}</th>)}<th><span className="vh">{t("sp.duty.missing")}</span></th></tr></thead>
          <tbody>
            {duties.map((d) => {
              const [here, asked] = [coming(all, d), on(all, d).filter((h) => h["state"] === "asked")];
              const many = here.length - wanted(d);
              return (
                <tr key={String(d["id"])}>
                  <td>{may ? <button type="button" className="sp-name-btn" aria-label={t("sp.duty.changeWhat", { what: str(d["title"]) ?? "" })} onClick={() => setOpen({ what: "duty", duty: d })}><b><bdi>{str(d["title"])}</bdi></b></button> : <b><bdi>{str(d["title"])}</bdi></b>}{str(d["place"]) === null || where.size === 1 ? null : <span className="mut" style={{ display: "block" }}><bdi>{str(d["place"])}</bdi></span>}</td>
                  <td>{when(d)}</td>
                  <td className="n"><span className="sp-lab">{t("sp.duty.wanted")} </span>{wanted(d)}</td>
                  <td className="who">
                    {here.length + asked.length === 0 ? <span className="mut">{t("sp.duty.nobody")}</span> : [...here, ...asked].map((h, i, x) => (
                      <span key={String(h["id"])} className="sp-one">{may ? <button type="button" className="sp-name-btn" onClick={() => setOpen({ what: "helper", helper: h, duty: d })}><bdi>{name(h)}</bdi></button> : <bdi>{name(h)}</bdi>}{h["state"] === "asked" ? <span className="mut"> ({t("sp.duty.asked")})</span> : null}{i < x.length - 1 ? "," : null}</span>
                    ))}
                  </td>
                  <td className="end">{many > 0 ? <Chip tone="warn" icon="users">{t("sp.duty.over", { n: many })}</Chip> : many === 0 ? <Chip tone="pos" icon="check">{t("sp.duty.full")}</Chip> : <b>{t("sp.duty.more", { n: -many })}</b>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {children}
      {open === null ? null : open.what === "duty" ? <DutySheet port={port} all={all} row={open.duty} onClose={() => setOpen(null)} />
        : open.what === "find" ? <FindHelper all={all} duties={duties} onClose={() => setOpen(null)} onPick={(duty, member) => comes(port, duty, member)} />
        : open.what === "helper" ? <HelperSheet port={port} all={all} {...open} name={name(open.helper)} duties={duties} onClose={() => setOpen(null)} />
        : (
          <Printing onDone={() => setOpen(null)}>
            <ListPaper sign label={t("sp.duty.print")} club={str(all.club?.["club_name"]) ?? ""} title={title} say={t("sp.duty.paper", { day: f.day(occasion.day) })} heads={[t("sp.duty.what"), t("sp.duty.when"), t("sp.duty.name")]}
              rows={duties.flatMap((d) => Array.from({ length: free(d) }, (_, i) => ({ key: `${String(d["id"])}-${String(i)}`, cells: [str(d["title"]), when(d), ""] })))} />
          </Printing>
        )}
    </Office>
  );
}

function HelperSheet({ port, all, helper, duty, duties, name, onClose }: { port: StaffPort; all: Helping; helper: Row; duty: Row; duties: readonly Row[]; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const others = duties.filter((d) => d !== duty && !coming(all, d).some((h) => h["member_id"] === helper["member_id"]));
  const run = (work: () => Promise<unknown>) => void saving.run(async () => { await work(); saved(); onClose(); });
  const asked = helper["state"] === "asked";
  return (
    <Ask title={name} go={t(asked ? "sp.duty.saysYes" : "sp.duty.cantCome")} saving={saving} onClose={onClose} onGo={() => run(() => setHelper(port, helper, asked ? "coming" : "not_come"))}>
      <p>{t("sp.duty.isDown", { what: str(duty["title"]) ?? "" })}</p>
      {asked || others.length === 0 ? null : (
        <fieldset><legend className="lbl">{t("sp.duty.moveTo")}</legend><div className="col" style={{ gap: 8 }}>
          {others.map((d) => <Pick key={String(d["id"])} on={false} onPick={() => run(() => moveHelper(port, helper, String(d["id"]), on(all, d)))}><bdi>{str(d["title"])}</bdi>{wanted(d) > coming(all, d).length ? <span className="sm"> {t("sp.duty.more", { n: wanted(d) - coming(all, d).length })}</span> : null}</Pick>)}
        </div><p className="hint">{t("sp.duty.moveSay")}</p></fieldset>
      )}
    </Ask>
  );
}
function DutySheet({ port, all, row, like, onClose }: { port: StaffPort; all: Helping; row?: Row; like?: Occasion; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const now = today(port);
  const from = row ?? (like !== undefined && like.day >= now ? like.duties.at(-1) : undefined);
  const clock = (v: unknown) => (str(v) === null ? "" : new Intl.DateTimeFormat("en-GB", { timeZone: port.zone(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(String(v))));
  const whole = port.me().can("members", "create");
  const [d, setD] = useState<NewDuty>({
    title: row === undefined ? "" : (str(row["title"]) ?? ""), event: str(from?.["event"]) ?? "", day: str(from?.["day"])?.slice(0, 10) ?? "", from: row === undefined ? clock(from?.["ends_at"]) : clock(row["starts_at"]), to: clock(row?.["ends_at"]),
    place: str(from?.["place"]) ?? "", wanted: row === undefined ? 2 : wanted(row), department: str(from?.["department_id"]) ?? (whole ? null : (str(all.departments[0]?.["id"]) ?? null)),
  });
  const knows = [...all.occasions.flatMap((o) => o.duties)].some((x) => "event" in x) || all.occasions.length === 0;
  const past = d.day !== "" && d.day < now && row === undefined;
  const go = () => void saving.run(async () => {
    const values = dutyValues(port, d, knows);
    if (row === undefined) await port.save("duties", { ...values, open: like !== undefined && like.day === d.day && like.duties.every((x) => yes(x["open"])) });
    else await port.update("duties", String(row["id"]), values);
    saved(t("sp.duty.saved", { what: d.title.trim() }));
    onClose();
  });
  const set = (k: "title" | "event" | "day" | "from" | "to" | "place") => ({ value: d[k], onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }) });
  return (
    <Ask title={row === undefined ? t("sp.duty.add") : t("sp.duty.change")} go={t("common.save")} off={d.title.trim() === "" || d.day === "" || past || !(d.wanted >= 1 && d.wanted <= 500) || (d.to !== "" && d.from === "")} saving={saving} onGo={go} onClose={onClose}>
      <TextField label={t("sp.duty.what")} hint={t("sp.duty.whatHint")} maxLength={120} required {...set("title")} />
      {knows ? <TextField label={t("sp.duty.event")} hint={t("sp.duty.eventHint")} maxLength={80} {...set("event")} /> : null}
      <div className="o-cols">
        <TextField label={t("sp.move.day")} type="date" required error={past ? t("sp.move.past") : undefined} {...set("day")} />
        <TextField label={t("sp.move.from")} type="time" {...set("from")} />
        <TextField label={t("sp.move.to")} type="time" {...set("to")} />
        <TextField label={t("sp.duty.wantedN")} type="number" inputMode="numeric" min={1} max={500} value={String(d.wanted)} onChange={(e) => setD({ ...d, wanted: Math.round(Number(e.target.value)) })} />
        <TextField label={t("sp.move.place")} maxLength={120} {...set("place")} />
        {all.departments.length + Number(whole) > 1 ? <SelectField label={t("sp.duty.of")} value={d.department ?? ""} onChange={(e) => setD({ ...d, department: e.target.value === "" ? null : e.target.value })} options={[...(whole ? [{ value: "", label: t("sp.fig.whole") }] : []), ...all.departments.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} /> : null}
      </div>
    </Ask>
  );
}
