/** A department: its groups, who trains them and until when, who joined and who leaves; and one group with its list. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, Patch } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Icon, Say, SelectField, TextField } from "../../components/ui.tsx";
import { byId, groupBy, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addMonths } from "../../sepa/index.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { intoGroup, plainOf } from "../../staff/ports/office.ts";
import { departmentOf, fits, goesOn, keepsNotes, knowsGuest, newTrainer, nobodySince, outOf, standing, trainersOf, type Department as Read } from "../../staff/ports/sport.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { ListPaper, Printing } from "../meetings/parts.tsx";
import { Ask, Line, mailto, Office, Part, saved, To, ToBtn, Trouble } from "../office/parts.tsx";
import { Band, KnowBtn, KnowSheet, PhotoMark, PhotoSheet } from "./parts.tsx";

const day = (v: unknown) => str(v)?.slice(0, 10) ?? null;
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** How long somebody counts as new. */
const NEW_DAYS = 31;
/** From so many days before their last one on, a trainer's place is said to end. */
const ENDS_DAYS = 14;

export default function Department({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => departmentOf(port, rest), [port, rest, version]));
  if (read.status === "loading") return <Office title={t("nav.department")}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.department")}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const all = read.value;
  if (all.department === null) return <Office title={t("nav.department")} say={t("sp.dep.none")}><p>{t("sp.dep.noneSay")}</p></Office>;
  const group = all.groups.find((g) => String(g["id"]) === rest);
  return group === undefined ? <Whole port={port} all={all} department={all.department} /> : <OneGroup port={port} all={all} group={group} />;
}
/** "born 2019 to 2021", in the words a parent would use. */
function useBorn() {
  const { t } = useI18n();
  return (g: Row): string => {
    const [from, to] = [num(g["born_from"]), num(g["born_to"])];
    return from !== null && to !== null ? t("sp.dep.born", { from: String(from), to: String(to) }) : to !== null ? t("sp.dep.bornTo", { to: String(to) }) : from !== null ? t("sp.dep.bornFrom", { from: String(from) }) : t("sp.dep.allAges");
  };
}
function useWhen() {
  const { locale } = useI18n();
  // Any week does: only the name of the day is wanted.
  return (slots: readonly Row[], g: Row): string[] => slots.filter((s) => s["group_id"] === g["id"]).sort((a, b) => DAYS.indexOf(String(a["weekday"])) - DAYS.indexOf(String(b["weekday"]))).map((s) => `${weekdayText(locale, addDays("2027-01-04", DAYS.indexOf(String(s["weekday"]))), "long")} ${String(s["starts"])}`);
}

// ── the whole department ──
type Open = { what: "trainer"; group: Row } | { what: "write" };
function Whole({ port, all, department }: { port: StaffPort; all: Read; department: Row }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const on = today(port);
  const [born, when] = [useBorn(), useWhen()];
  const [putting, setPutting] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [left, setLeft] = useState<readonly string[]>([]);
  const saving = useSaving();
  const { groups, staff, slots, places, names } = all;
  const may = { place: port.me().can("group_members", "create"), staff: port.me().can("group_staff", "create") };
  const sizes = groupBy(all.list, "group_id");
  const size = (g: Row) => sizes.get(String(g["id"]))?.length ?? 0;
  const name = (user: unknown) => names.get(String(user)) ?? t("sp.dep.somebody");
  const nobody = groups.filter((g) => trainersOf(staff, g, on).length === 0);
  const without = nobody.reduce((n, g) => n + size(g), 0);
  // Whoever ends soon, the first of them first; "let it end" is an answer for this visit, the day itself stays in the table.
  const ends = groups.flatMap((g) => trainersOf(staff, g, on)).filter((s) => day(s["to_on"]) !== null && day(s["to_on"])! <= addDays(on, ENDS_DAYS)).sort((a, b) => day(a["to_on"])!.localeCompare(day(b["to_on"])!));
  const leaver = ends.find((s) => !left.includes(String(s["user_id"])));
  const theirs = leaver === undefined ? [] : ends.filter((s) => s["user_id"] === leaver["user_id"] && day(s["to_on"]) === day(leaver["to_on"]));
  const last = leaver === undefined ? null : day(leaver["to_on"])!;
  const trained = theirs.reduce((n, s) => n + size(byId(groups).get(String(s["group_id"]))!), 0);
  const here = places.filter((p) => (day(p["from_on"]) ?? "0") <= on);
  const joined = places.filter((p) => day(p["from_on"]) !== null && day(p["from_on"])! >= addDays(on, -NEW_DAYS)).sort((a, b) => day(b["from_on"])!.localeCompare(day(a["from_on"])!));
  const leaving = places.filter((p) => day(p["to_on"]) !== null).sort((a, b) => day(a["to_on"])!.localeCompare(day(b["to_on"])!));
  const inGroups = (p: Row) => all.list.filter((m) => m["department_member_id"] === p["id"]).flatMap((m) => str(byId(groups).get(String(m["group_id"]))?.["name"]) ?? []);
  const oneMore = () => void saving.run(async () => {
    await goesOn(port, theirs, addMonths(last!, 12));
    saved(t("sp.dep.goesOn", { name: name(leaver!["user_id"]), day: f.date(addMonths(last!, 12)) }));
  });
  const addresses = [...new Set(groups.flatMap((g) => trainersOf(staff, g, on)).flatMap((s) => all.addresses.get(String(s["user_id"])) ?? []))];
  const person = (p: Row, line: string) => (
    <li key={String(p["id"])} className="sp-who">
      {str(p["member_no"]) === null ? null : <Patch no={p["member_no"]} />}
      <span><b><bdi>{str(p["name"])}</bdi></b> <span className="mut">{str(p["birth_year"]) === null ? null : t("sp.dep.bornIn", { year: String(p["birth_year"]) })}</span><br />{line}</span>
    </li>
  );
  const number = String(here.length);
  return (
    <Office
      className={str(department["strip"]) === null ? undefined : "sp-striped"}
      title={<bdi>{str(department["name"])}</bdi>}
      no={number}
      say={
        without > 0 ? t("sp.dep.people.without", { n: without }) : leaver !== undefined && may.staff ? t(last === on ? "sp.dep.people.lastToday" : "sp.dep.people.last", { name: name(leaver["user_id"]), n: trained, day: f.day(last!) })
          : groups.length === 0 ? t("sp.dep.people.none") : t("sp.dep.people.groups", { n: groups.length })
      }
      act={putting ? undefined : (
        <>
          {!may.staff ? null : nobody.length > 0 ? <Next line={t("sp.dep.noTrainer", { group: str(nobody[0]!["name"]) ?? "" })} onPress={() => setOpen({ what: "trainer", group: nobody[0]! })}>{t("sp.dep.choose")}</Next>
            : leaver !== undefined ? <><Next busy={saving.busy} line={t(last === on ? "sp.dep.closesTonight" : "sp.dep.closes", { n: theirs.length, name: name(leaver["user_id"]), day: f.day(last!) })} onPress={oneMore}>{t("sp.dep.oneMore")}</Next><Btn wide onClick={() => setLeft([...left, String(leaver["user_id"])])}>{t("sp.dep.letEnd")}</Btn></> : null}
          <Trouble saving={saving} />
          {may.place && groups.length > 0 ? <Btn wide icon="plus" onClick={() => setPutting(true)}>{t("sp.dep.put")}</Btn> : null}
          {addresses.length > 0 ? <a className="btn w" href={mailto(addresses)}><Icon name="mail" /><span>{t("sp.dep.write")}</span></a> : null}
        </>
      )}
      side={<Line icon="lock">{t(port.me().can("people", "read") ? "sp.dep.seesOffice" : "sp.dep.sees")}</Line>}
    >
      <Band kind={department["strip"]} />
      {all.departments.length > 1 ? <div className="row wrap" style={{ gap: 8 }} role="group" aria-label={t("sp.dep.which")}>{all.departments.map((d) => <To key={String(d["id"])} view="department" rest={String(d["id"])} className={d === department ? "btn on" : "btn"}>{d === department ? <Icon name="check" /> : null}<span><bdi>{str(d["name"])}</bdi></span></To>)}</div> : null}
      <Certificates all={all} may={may.staff} onChoose={(group) => setOpen({ what: "trainer", group })} />
      {putting ? <PutIn port={port} all={all} onDone={() => setPutting(false)} /> : null}
      <Guests port={port} all={all} />
      <Part title={t("sp.dep.groups")}>
        {groups.length === 0 ? <p style={{ paddingTop: 14 }}>{t("sp.dep.noGroups")}</p> : (
          <table className="tbl sp-groups">
            <thead><tr>{["sp.dep.size", "sp.dep.group", "sp.dep.when", "sp.dep.trainer"].map((k) => <th key={k} scope="col">{t(k as "sp.dep.size")}</th>)}<th><span className="vh">{t("sp.dep.list")}</span></th></tr></thead>
            <tbody>
              {groups.map((g) => {
                const trains = trainersOf(staff, g, on);
                const since = nobodySince(staff, g, on);
                return (
                  <tr key={String(g["id"])}>
                    <td className="sp-size">{size(g)}</td>
                    <td><b><bdi>{str(g["name"])}</bdi></b><br /><span className="mut">{born(g)}</span></td>
                    <td>{when(slots, g).map((x) => <span key={x} style={{ display: "block" }}>{x}</span>)}{when(slots, g).length === 0 ? <span className="mut">{t("sp.dep.noTime")}</span> : null}</td>
                    <td>
                      {trains.length === 0 ? <><b className="bad">{t("sp.dep.nobody")}</b>{since === null ? null : <><br /><span className="mut">{t("sp.dep.since", { day: f.date(since) })}</span></>}</> : trains.map((s) => {
                        const to = day(s["to_on"]);
                        const missing = all.uncertain.find((u) => u.user === String(s["user_id"]) && u.groups.includes(g));
                        return (
                          <span key={String(s["id"])} style={{ display: "block" }}>
                            <b><bdi>{name(s["user_id"])}</bdi></b><br />
                            {to === on ? <b className="bad">{t("sp.dep.endsTonight")}</b> : <span className="mut">{to !== null ? t("sp.dep.until", { day: f.dayYear(to) }) : t(s["task"] === "head" ? "sp.dep.leads" : "sp.dep.helps")}</span>}
                            {missing === undefined ? null : <b className="bad sp-cert"><Icon name="shield-alert" size={19} />{t("sp.cert.short")}</b>}
                          </span>
                        );
                      })}
                    </td>
                    <td><ToBtn view="department" rest={String(g["id"])}>{t("sp.dep.list")}<span className="vh"> {str(g["name"])}</span></ToBtn></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Part>
      <Part title={t("sp.dep.moves")}>
        <ul className="rows">
          {joined.map((p) => person(p, [t(day(p["from_on"])! > on ? "sp.dep.joins" : "sp.dep.joined", { day: f.date(day(p["from_on"])!) }), list(inGroups(p)) || t("sp.dep.inNoGroup")].join(", ")))}
          {joined.length === 0 ? <li>{t("sp.dep.nobodyNew")}</li> : null}
          {leaving.map((p) => person({ ...p, id: `l${String(p["id"])}` }, t("sp.dep.leaves", { day: f.dayYear(day(p["to_on"])!) })))}
          {leaving.length === 0 ? <li>{t("sp.dep.nobodyLeaves")}</li> : null}
        </ul>
      </Part>
      {open?.what === "trainer" ? <TrainerSheet port={port} all={all} group={open.group} onClose={() => setOpen(null)} /> : null}
    </Office>
  );
}

/** Whoever trains children and has shown no certificate that still counts: said before the training, with its day. */
function Certificates({ all, may, onChoose }: { all: Read; may: boolean; onChoose: (group: Row) => void }) {
  const { t, list } = useI18n();
  const f = useFormat();
  return all.uncertain.map((u) => {
    const name = all.names.get(u.user) ?? t("sp.dep.somebody");
    return (
      <Say key={u.user} tone="danger" icon="shield-alert" title={t(u.until === null ? "sp.cert.none" : "sp.cert.over", { name, day: u.until === null ? "" : f.dayYear(u.until) })} act={may ? <Btn onClick={() => onChoose(u.groups[0]!)}>{t("sp.cert.other")}</Btn> : undefined}>
        {u.next === null ? t("sp.cert.trains", { groups: list(u.groups.map((g) => str(g["name"]) ?? "")) }) : t("sp.cert.next", { group: str(u.groups.find((g) => g["id"] === u.next!["group_id"])?.["name"]) ?? "", when: f.when(String(u.next["starts_at"])) })} {t("sp.cert.say")}
      </Say>
    );
  });
}
/** First names a trainer wrote down in the hall: somebody finds out who that was. */
function Guests({ port, all }: { port: StaffPort; all: Read }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  if (all.guests.length === 0) return null;
  const groups = byId(all.groups);
  return (
    <Part title={t("sp.guest.whoWas")}>
      <ul className="rows">
        {all.guests.map((g) => {
          const training = all.trainings.get(String(g["training_id"]))!;
          return (
            <li key={String(g["id"])} className="sp-day">
              <span><b><bdi>{str(g["name"])}</bdi></b><br /><span className="mut">{t("sp.guest.was", { group: str(groups.get(String(training["group_id"]))?.["name"]) ?? "", day: f.day(String(training["starts_at"])) })}</span></span>
              <Btn icon="check" busy={saving.busy} aria-label={t("sp.guest.foundWho", { name: str(g["name"]) ?? "" })} onClick={() => void saving.run(async () => { await knowsGuest(port, g); saved(); })}>{t("sp.guest.found")}</Btn>
            </li>
          );
        })}
      </ul>
      <Trouble saving={saving} />
    </Part>
  );
}
/** Four presses from the menu: the child, then the group. Which one fits says the year of birth. */
function PutIn({ port, all, onDone }: { port: StaffPort; all: Read; onDone: () => void }) {
  const { t, list } = useI18n();
  const born = useBorn();
  const saving = useSaving();
  const [typed, setTyped] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const place = all.places.find((p) => String(p["id"]) === who);
  const places = (p: Row) => all.list.filter((m) => m["department_member_id"] === p["id"]);
  if (place === undefined) {
    const words = plainOf(typed).split(/\s+/).filter((w) => w !== "");
    const found = words.length === 0 ? all.places.filter((p) => places(p).length === 0) : all.places.filter((p) => words.every((w) => plainOf(p["name"]).includes(w)));
    return (
      <Part title={t("sp.dep.put")} right={<Btn kind="quiet" onClick={onDone}>{t("common.back")}</Btn>}>
        <div className="col" style={{ paddingTop: 14, gap: 12 }}>
          <TextField label={t("sp.put.who")} type="search" autoComplete="off" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
          <h3>{words.length === 0 ? t(found.length === 0 ? "sp.put.allIn" : "sp.put.without") : found.length === 0 ? t("sp.put.nobody") : null}</h3>
          <ul className="rows">
            {found.slice(0, 12).map((p) => (
              <li key={String(p["id"])} className="sp-who"><button type="button" className="sp-pick" onClick={() => setWho(String(p["id"]))}>{str(p["member_no"]) === null ? null : <Patch no={p["member_no"]} />}<span className="grow"><b><bdi>{str(p["name"])}</bdi></b> <span className="mut">{str(p["birth_year"]) === null ? null : t("sp.dep.bornIn", { year: String(p["birth_year"]) })}</span></span><Icon name="arrow-right" size={22} /></button></li>
            ))}
          </ul>
          {found.length > 12 ? <p className="mut">{t("sp.put.more", { n: found.length - 12 })}</p> : null}
          <p className="mut">{t("sp.put.only")}</p>
        </div>
      </Part>
    );
  }
  const year = num(place["birth_year"]);
  const name = str(place["name"]) ?? "";
  const put = (g: Row) => void saving.run(async () => {
    await intoGroup(port, place, String(g["id"]));
    saved(t("sp.put.done", { name, group: str(g["name"]) ?? "" }));
  });
  return (
    <Part title={t("sp.dep.put")} right={<Btn kind="quiet" onClick={onDone}>{t("sp.put.ready")}</Btn>}>
      <div className="sp-who" style={{ paddingBlock: 12 }}>{str(place["member_no"]) === null ? null : <Patch no={place["member_no"]} />}<span className="grow"><b style={{ fontSize: 19 }}><bdi>{name}</bdi></b> <span className="mut">{year === null ? null : t("sp.dep.bornIn", { year: String(year) })}</span></span><Btn kind="quiet" onClick={() => setWho(null)}>{t("sp.put.other")}</Btn></div>
      <ul className="rows">
        {[...all.groups].sort((a, b) => Number(fits(b, year) === "yes") - Number(fits(a, year) === "yes")).map((g) => {
          const [fit, there] = [fits(g, year), places(place).find((m) => m["group_id"] === g["id"])];
          return (
            <li key={String(g["id"])} className="sp-day">
              <span><b><bdi>{str(g["name"])}</bdi></b><br /><span className={fit === "yes" ? undefined : "mut"}>{t(fit === "yes" ? "sp.put.fits" : fit === "early" ? "sp.put.early" : "sp.put.late", { born: born(g) })}</span></span>
              {there !== undefined ? <><Btn kind="quiet" busy={saving.busy} aria-label={t("sp.group.outWho", { name, group: str(g["name"]) ?? "" })} onClick={() => void saving.run(async () => { await outOf(port, there); saved(); })}>{t("sp.group.out")}</Btn><Chip tone="pos" icon="check">{t("sp.put.here")}</Chip></> : <Btn busy={saving.busy} aria-label={t("sp.put.inWho", { name, group: str(g["name"]) ?? "" })} onClick={() => put(g)}>{t(fit === "yes" ? "sp.put.in" : "sp.put.allTheSame")}</Btn>}
            </li>
          );
        })}
      </ul>
      {places(place).length > 1 ? <p className="mut">{t("sp.put.several", { groups: list(places(place).flatMap((m) => str(byId(all.groups).get(String(m["group_id"]))?.["name"]) ?? [])) })}</p> : null}
      <Trouble saving={saving} />
    </Part>
  );
}
function TrainerSheet({ port, all, group, onClose }: { port: StaffPort; all: Read; group: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const on = today(port);
  const [who, setWho] = useState("");
  const [until, setUntil] = useState(`${on.slice(0, 4)}-12-31`);
  const there = new Set(trainersOf(all.staff, group, on).map((s) => String(s["user_id"])));
  const people = [...all.names].filter(([id]) => !there.has(id)).sort(([, a], [, b]) => a.localeCompare(b));
  const looks = useAsync(() => standing(port), [port]);
  const until_ = looks.status === "ready" && looks.value !== null && who !== "" ? (looks.value.get(who) ?? "") : null;
  const go = () => void saving.run(async () => {
    await newTrainer(port, String(group["id"]), who, until === "" ? null : until);
    saved(t("sp.trainer.done", { name: all.names.get(who) ?? "", group: str(group["name"]) ?? "" }));
    onClose();
  });
  return (
    <Ask title={t("sp.trainer.title", { group: str(group["name"]) ?? "" })} go={t("sp.trainer.go")} off={who === "" || (until !== "" && until < on)} saving={saving} onGo={go} onClose={onClose}>
      {people.length === 0 ? <p>{t("sp.trainer.nobody")}</p> : <SelectField label={t("sp.trainer.who")} hint={t("sp.trainer.whoHint")} value={who} onChange={(e) => setWho(e.target.value)} options={[{ value: "", label: t("sp.trainer.pick") }, ...people.map(([value, label]) => ({ value, label }))]} />}
      {until_ !== null && until_ < on ? <Say tone="danger" icon="shield-alert" title={until_ === "" ? t("sp.cert.none", { name: all.names.get(who) ?? "" }) : t("sp.cert.over", { name: all.names.get(who) ?? "", day: f.dayYear(until_) })}>{t("sp.cert.say")}</Say> : null}
      <TextField label={t("sp.trainer.until")} hint={t("sp.trainer.untilHint")} type="date" min={on} value={until} onChange={(e) => setUntil(e.target.value)} />
    </Ask>
  );
}

// ── one group ──
function OneGroup({ port, all, group }: { port: StaffPort; all: Read; group: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  const on = today(port);
  const [born, when] = [useBorn(), useWhen()];
  const saving = useSaving();
  const [open, setOpen] = useState<{ what: "photos" | "know" | "write" | "out"; of: Row } | { what: "trainer" } | { what: "print" } | null>(null);
  const may = { place: port.me().can("group_members", "create"), staff: port.me().can("group_staff", "create") };
  const rows = all.list.filter((m) => m["group_id"] === group["id"]).sort((a, b) => (str(a["name"]) ?? "").localeCompare(str(b["name"]) ?? ""));
  const trains = trainersOf(all.staff, group, on);
  const name = str(group["name"]) ?? "";
  const nexts = [...all.trainings.values()].filter((x) => x["group_id"] === group["id"] && x["state"] === "planned" && Date.parse(String(x["starts_at"])) >= port.now()).slice(0, 3);
  return (
    <Office
      className={str(all.department?.["strip"]) === null ? undefined : "sp-striped"}
      title={<bdi>{name}</bdi>}
      no={String(rows.length)}
      say={<>{born(group)}. {when(all.slots, group).join(", ")}</>}
      onBack={() => goStaff("department", String(group["department_id"]))}
      act={
        <>
          {rows.length === 0 ? null : <Btn wide icon="printer" onClick={() => setOpen({ what: "print" })}>{t("sp.group.print")}</Btn>}
          {may.staff ? <Btn wide icon="plus" onClick={() => setOpen({ what: "trainer" })}>{t("sp.group.trainer")}</Btn> : null}
        </>
      }
      side={
        <>
          <Part small title={t("sp.dep.trainer")}>
            <ul className="rows">
              {trains.length === 0 ? <li className="bad"><b>{t("sp.dep.nobody")}</b></li> : trains.map((s) => {
                const to = day(s["to_on"]);
                const later = to === null ? null : addMonths(to, 12);
                return (
                  <li key={String(s["id"])} className="col" style={{ gap: 6, paddingBlock: 10 }}>
                    <span><b><bdi>{all.names.get(String(s["user_id"])) ?? t("sp.dep.somebody")}</bdi></b><br /><span className="mut">{to === null ? t(s["task"] === "head" ? "sp.dep.leads" : "sp.dep.helps") : t("sp.dep.until", { day: f.dayYear(to) })}</span></span>
                    {later === null || !may.staff ? null : <Btn busy={saving.busy} onClick={() => void saving.run(async () => { await goesOn(port, [s], later); saved(); })}>{t("sp.dep.oneMore")}</Btn>}
                  </li>
                );
              })}
            </ul>
          </Part>
          {nexts.length === 0 ? null : <Part small title={t("sp.day.coming")}><ul className="rows">{nexts.map((x) => <li key={String(x["id"])} style={{ paddingBlock: 6 }}>{port.me().roles.includes("head") || port.me().roles.includes("trainer") ? <To view="training" rest={String(x["id"])}>{f.when(String(x["starts_at"]))}</To> : f.when(String(x["starts_at"]))}</li>)}</ul></Part>}
          <Trouble saving={saving} />
        </>
      }
    >
      <Band kind={all.department?.["strip"]} />
      <Part title={t("sp.group.list")}>
        {rows.length === 0 ? <p style={{ paddingTop: 14 }}>{t("sp.hall.nobody")}</p> : (
          <ul className="rows">
            {rows.map((m) => (
              <li key={String(m["id"])} className="sp-member">
                <span className="sp-who">{str(m["member_no"]) === null ? null : <Patch no={m["member_no"]} />}<span><b><bdi>{str(m["name"])}</bdi></b><br /><span className="mut">{str(m["birth_year"]) === null ? null : t("sp.dep.bornIn", { year: String(m["birth_year"]) })}{day(m["ends_on"]) === null ? null : <>, {t("sp.dep.leaves", { day: f.dayYear(day(m["ends_on"])!) })}</>}</span></span></span>
                <span className="row wrap" style={{ gap: "4px 10px", justifyContent: "flex-end" }}>
                  <PhotoMark of={m} onOpen={() => setOpen({ what: "photos", of: m })} />
                  {!keepsNotes(port) ? null : yes(m["has_note"]) ? <KnowBtn of={m} onOpen={() => setOpen({ what: "know", of: m })} /> : port.me().can("child_notes", "create") ? <Btn kind="quiet" aria-label={t("sp.know.writeWho", { name: str(m["name"]) ?? "" })} onClick={() => setOpen({ what: "write", of: m })}>{t("sp.know.add")}</Btn> : null}
                  {may.place ? <Btn kind="quiet" aria-label={t("sp.group.outWho", { name: str(m["name"]) ?? "", group: name })} onClick={() => setOpen({ what: "out", of: m })}>{t("sp.group.out")}</Btn> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Part>
      {open === null ? null : open.what === "trainer" ? <TrainerSheet port={port} all={all} group={group} onClose={() => setOpen(null)} />
        : open.what === "print" ? <Printing onDone={() => setOpen(null)}><ListPaper label={t("sp.group.print")} club={str(all.department?.["name"]) ?? ""} title={name} say={when(all.slots, group).join(", ")} heads={[t("sp.group.name"), t("sp.hall.born"), "", "", "", "", "", ""]} rows={rows.map((m) => ({ key: String(m["id"]), cells: [<b key="n">{str(m["name"])}</b>, str(m["birth_year"]) ?? "", "", "", "", "", "", ""] }))} /></Printing>
        : open.what === "photos" ? <PhotoSheet of={open.of} onClose={() => setOpen(null)} />
        : open.what === "out" ? <Ask title={t("sp.group.outAsk", { name: str(open.of["name"]) ?? "", group: name })} go={t("sp.group.out")} saving={saving} onClose={() => setOpen(null)} onGo={() => void saving.run(async () => { await outOf(port, open.of); saved(t("sp.group.outDone", { name: str(open.of["name"]) ?? "", group: name })); setOpen(null); })}><p>{t("sp.group.outSay")}</p></Ask>
        : <KnowSheet port={port} place={open.of} write={open.what === "write"} onClose={() => setOpen(null)} />}
    </Office>
  );
}
