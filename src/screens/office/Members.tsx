/** The members' list: found by a name, a number or a street, narrowed by a few questions, and written to in one go. */
import { useMemo, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { hrefOf } from "../../app/address.ts";
import { Next, NextTo, Patch, StateChip } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, classes, Icon, SelectField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { lastFirst } from "../../lib/names.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { ageOf, birthdayAt, finds, holds, intoGroup, isHere, join, mailOf, nameOf, type Register } from "../../staff/ports/office.ts";
import { goStaff } from "../../staff/state.ts";
import AddMember from "./AddMember.tsx";
import Nobody from "./Nobody.tsx";
import { activeOf, Deps, Labels, Office, saved, To, ToBtn, Trouble, useRegister, WriteSheet } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
type Narrow = "leaves" | "eighteen" | "letters" | `in:${string}`;
/** What was looked for stays while somebody opens one of the names and comes back. */
const FRESH = { typed: "", narrow: null as Narrow | null, shown: 25 };
let kept = FRESH;
/** Rows a page begins with: as the design has them, and the rest in steps. */
const FIRST = 25;
const STEP = 100;

const departmentsOf = (all: Register, member: Row, on: string): Row[] =>
  (all.inDepartments.get(String(member["id"])) ?? []).filter((d) => holds(d, on)).flatMap((d) => { const found = all.departments.get(String(d["department_id"])); return found === undefined ? [] : [found]; });

export default function Members(props: ScreenProps) {
  return props.rest === "new" ? <AddMember {...props} /> : props.rest === "nobody" ? <Nobody {...props} /> : <List {...props} gone={props.rest === "left"} />;
}

function List({ port, gone }: ScreenProps & { gone: boolean }) {
  const { t, locale, gap, comma } = useI18n();
  const f = useFormat();
  const read = useKept(useRegister(port));
  const [look, setLook] = useState(kept);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [sheet, setSheet] = useState<"group" | "write" | "labels" | null>(null);
  const on = today(port);
  const all = read.status === "ready" ? read.value : null;
  const order = useMemo(() => {
    if (all === null) return [];
    const by = new Intl.Collator(locale);
    const key = (m: Row) => { const p = all.people.get(String(m["person_id"])); return [str(p?.["last_name"]) ?? str(m["person_name"]) ?? "", str(p?.["first_name"]) ?? ""] as const; };
    return all.members.filter((m) => isHere(m) !== gone).map((m) => [key(m), m] as const).sort(([a, x], [b, y]) => by.compare(a[0], b[0]) || by.compare(a[1], b[1]) || Number(y["id"]) - Number(x["id"])).map(([, m]) => m);
  }, [all, gone, locale]);
  const title = t("nav.members");
  if (read.status === "loading") return <Office title={title}><Loading /></Office>;
  if (read.status === "error" || all === null) return <Office title={title}><NotRead error={read.status === "error" ? read.error : null} onRetry={read.reload} /></Office>;

  const set = (patch: Partial<typeof kept>) => setLook((kept = { ...look, shown: FIRST, ...patch }));
  const person = (m: Row) => all.people.get(String(m["person_id"]));
  const year = on.slice(0, 4);
  const is = (m: Row, narrow: Narrow): boolean => {
    if (narrow === "leaves") return m["state"] === "leaving" && day(m["leaves_on"])?.slice(0, 4) === year;
    if (narrow === "letters") return mailOf(all, m, on) === null;
    if (narrow === "eighteen") { const born = day(person(m)?.["born_on"]); return born !== null && birthdayAt(born, 18).slice(0, 4) === year; }
    return departmentsOf(all, m, on).some((d) => `in:${String(d["id"])}` === narrow);
  };
  const narrow = look.narrow?.startsWith("in:") === true && !all.departments.has(look.narrow.slice(3)) ? null : look.narrow;
  const typed = look.typed.trim();
  const found = order.filter((m) => (narrow === null || is(m, narrow)) && (typed === "" || finds(typed, m, person(m))));
  const chosen = order.filter((m) => picked.has(String(m["id"])));
  const departments = activeOf(all.departments.values());
  const inDepartment = narrow?.startsWith("in:") === true ? all.departments.get(narrow.slice(3)) : undefined;

  const homes = new Set(order.map((m) => { const home = all.householdOf.get(String(m["person_id"])); return home === undefined ? `p${String(m["person_id"])}` : String(home["id"]); }));
  const from = num(all.club["vote_from_age"]);
  const votes = from === null ? null : order.filter((m) => yes(all.kinds.get(String(m["kind_id"]))?.["votes"]) && (ageOf(person(m), on) ?? 99) >= from).length;
  const say = gone ? t("office.list.gone") : inDepartment !== undefined ? t("office.list.in", { name: str(inDepartment["name"]) ?? "" }) : votes === null ? t("office.list.homes", { n: homes.size }) : `${t("office.list.homes", { n: homes.size })}${gap}${t("office.list.votes", { n: votes })}`;

  if (sheet === "labels") return <Office title={t("office.labels.title")} onBack={() => setSheet(null)}><Labels people={chosen.map(person).filter((p) => p !== undefined)} onClose={() => setSheet(null)} /></Office>;
  if (order.length === 0 && !gone)
    return (
      <Office title={title} no="0" say={t("office.list.none")} act={<><NextTo icon="plus" line={t("office.today.emptyLine")} href={hrefOf("members", "new")} onGo={() => goStaff("members", "new")}>{t("office.today.emptyGo")}</NextTo>{port.me().roles.includes("set-up") ? <ToBtn wide view="import" icon="file-up">{t("nav.import")}</ToBtn> : null}</>}>
        <div className="rule col" style={{ paddingTop: 18 }}>
          <p>{t("office.list.firstSay")}</p>
          <p className="mut">{t("office.list.firstList")}</p>
        </div>
      </Office>
    );
  const number = (n: number) => new Intl.NumberFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale).format(n);
  const heading = typed !== "" ? t("office.list.called", { n: found.length, typed }) : inDepartment !== undefined ? t("office.list.inHead", { name: str(inDepartment["name"]) ?? "" }) : narrow === "leaves" ? t("office.list.leaves") : narrow === "eighteen" ? t("office.list.eighteen") : narrow === "letters" ? t("office.list.letters") : gone ? t("office.list.goneAll") : t("office.list.all");
  const narrows: { value: Narrow; label: string }[] = [...(departments.length <= 5 ? departments.map((d) => ({ value: `in:${String(d["id"])}` as Narrow, label: t("office.list.inHead", { name: str(d["name"]) ?? "" }) })) : []), ...(gone ? [] : [{ value: "leaves" as const, label: t("office.list.leaves") }, { value: "eighteen" as const, label: t("office.list.eighteen") }, { value: "letters" as const, label: t("office.list.letters") }])];
  const visible = found.slice(0, look.shown);
  const every = visible.length > 0 && found.every((m) => picked.has(String(m["id"])));
  const pick = (ids: readonly string[], to: boolean) => setPicked((was) => { const next = new Set(was); for (const id of ids) if (to) next.add(id); else next.delete(id); return next; });
  return (
    <Office title={gone ? t("office.list.goneTitle") : title} no={number(inDepartment !== undefined && typed === "" ? found.length : order.length)} say={say} onBack={gone ? () => goStaff("members") : undefined}>
      <div className="col" style={{ gap: 14 }}>
        <label className="o-find">
          <Icon name="search" size={24} />
          <input type="search" value={look.typed} placeholder={t("office.list.find")} aria-label={t("office.list.find")} onChange={(e) => set({ typed: e.target.value })} />
        </label>
        <div className="row wrap" style={{ gap: 10 }}>
          {narrows.map((n) => <Btn key={n.value} aria-pressed={narrow === n.value} onClick={() => set({ narrow: narrow === n.value ? null : n.value })}>{n.label}</Btn>)}
          {departments.length > 5 ? <span style={{ minWidth: 220 }}><SelectField label={<span className="vh">{t("office.list.department")}</span>} value={narrow?.startsWith("in:") === true ? narrow : ""} onChange={(e) => set({ narrow: e.target.value === "" ? null : (e.target.value as Narrow) })} options={[{ value: "", label: t("office.list.anyDepartment") }, ...departments.map((d) => ({ value: `in:${String(d["id"])}`, label: str(d["name"]) ?? "" }))]} /></span> : null}
        </div>
      </div>
      {found.length === 0 ? (
        <section className="rule col" style={{ paddingTop: 18 }}>
          <h2>{typed === "" ? t("office.list.nobodyHere") : t("office.list.nobody", { typed })}</h2>
          {typed === "" ? null : <p>{gone ? t("office.list.tryGone") : t("office.list.try")}</p>}
          <div className="row wrap">
            {typed !== "" && narrow !== null ? <Btn onClick={() => set({ narrow: null })}>{t("office.list.everywhere")}</Btn> : null}
            {gone ? <ToBtn view="members">{t("office.list.back")}</ToBtn> : <ToBtn view="members" rest="left">{t("office.list.lookGone")}</ToBtn>}
            {gone ? null : <ToBtn view="members" rest="new" icon="plus">{t("office.list.add")}</ToBtn>}
          </div>
        </section>
      ) : (
        <section>
          <div className="row wrap o-head">
            <h2 className="grow">{heading}</h2>
            {gone ? null : <ToBtn view="members" rest="new" icon="plus">{t("office.list.add")}</ToBtn>}
          </div>
          <table className="tbl rule o-list" aria-label={heading}>
            <thead>
              <tr>
                <th scope="col" style={{ width: 52 }}><Tick on={every} onChange={(to) => pick(found.map((m) => String(m["id"])), to)} label={<span className="vh">{t("office.list.pickAll", { n: found.length })}</span>} /></th>
                <th scope="col" style={{ width: 88 }}>{t("office.col.number")}</th>
                <th scope="col">{t("office.col.name")}</th>
                <th scope="col" style={{ width: 100 }}>{t("office.col.born")}</th>
                <th scope="col">{t("office.col.department")}</th>
                <th scope="col">{t("office.col.state")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((m) => {
                const [id, p] = [String(m["id"]), person(m)];
                const name = str(p?.["first_name"]) === null ? (str(p?.["last_name"]) ?? str(m["person_name"]) ?? "") : lastFirst(str(p?.["last_name"]), str(p?.["first_name"]), comma);
                return (
                  <tr key={id}>
                    <td><Tick on={picked.has(id)} onChange={(to) => pick([id], to)} label={<span className="vh">{t("office.list.pick", { name: nameOf(p) })}</span>} /></td>
                    <td><Patch no={m["number_seq"]} small /></td>
                    <td><To view="member" rest={id}><bdi>{name}</bdi></To></td>
                    <td>{str(m["birth_year"]) ?? "–"}</td>
                    <td className={classes(departmentsOf(all, m, on).length === 0 && "off")}><Deps list={departmentsOf(all, m, on)} /></td>
                    <td><span className="row wrap" style={{ gap: "0 10px" }}><StateChip of="members" state={m["state"]} />{day(m["leaves_on"]) === null ? null : <span className="mut">{f.date(day(m["leaves_on"])!)}</span>}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {found.length > visible.length ? <div className="li" style={{ paddingTop: 14 }}><Btn onClick={() => setLook((kept = { ...look, shown: look.shown + STEP }))}>{t("office.list.more", { n: Math.min(STEP, found.length - visible.length), of: number(found.length - visible.length) })}</Btn></div> : null}
        </section>
      )}
      {gone || found.length === 0 ? null : <p className="row wrap" style={{ gap: "0 24px" }}><To view="members" rest="left" className="o-link">{t("office.list.lookGone")}</To><To view="members" rest="nobody" className="o-link">{t("office.nobody.title")}</To></p>}
      {chosen.length === 0 ? null : (
        <div className="o-bar" role="region" aria-label={t("office.list.chosen", { n: chosen.length })}>
          <b style={{ fontSize: 19 }}>{t("office.list.chosen", { n: chosen.length })}</b>
          {gone || !port.has("sport") || all.groups.size === 0 ? <span /> : <Btn onClick={() => setSheet("group")}>{t("office.list.group")}</Btn>}
          <Btn icon="printer" onClick={() => setSheet("labels")}>{t("office.labels.title")}</Btn>
          <Next slim icon="mail" onPress={() => setSheet("write")}>{t("office.list.write")}</Next>
        </div>
      )}
      {sheet === "write" ? <WriteSheet all={all} members={chosen} on={on} onClose={() => setSheet(null)} /> : null}
      {sheet === "group" ? <GroupSheet port={port} all={all} members={chosen} on={on} onClose={(done) => { setSheet(null); if (done) setPicked(new Set()); }} /> : null}
    </Office>
  );
}

/** Several at once into one group. Whoever is not in its department yet is said, and goes in with it only when somebody says so. */
function GroupSheet({ port, all, members, on, onClose }: { port: StaffPort; all: Register; members: readonly Row[]; on: string; onClose: (done: boolean) => void }) {
  const { t, list } = useI18n();
  const saving = useSaving();
  const groups = activeOf(all.groups.values());
  const [group, setGroup] = useState<string | null>(groups.length === 1 ? String(groups[0]!["id"]) : null);
  const [too, setToo] = useState(false);
  const to = group === null ? undefined : all.groups.get(group);
  const placeOf = (m: Row) => (all.inDepartments.get(String(m["id"])) ?? []).find((d) => d["department_id"] === to?.["department_id"] && holds(d, on));
  const without = to === undefined ? [] : members.filter((m) => placeOf(m) === undefined);
  const going = too ? members : members.filter((m) => !without.includes(m));
  const name = (m: Row) => nameOf(all.people.get(String(m["person_id"])));
  const save = () => saving.run(async () => {
    for (const m of going) await intoGroup(port, placeOf(m) ?? (await join(port, m, String(to!["department_id"]), on)), group!);
    saved(t("office.group.done", { n: going.length, group: str(to!["name"]) ?? "" }));
    onClose(true);
  });
  return (
    <Sheet title={t("office.group.title", { n: members.length })} onClose={() => onClose(false)} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={to === undefined || going.length === 0} onClick={() => void save()}>{t("office.group.go", { n: going.length })}</Btn><Btn onClick={() => onClose(false)}>{t("office.notNow")}</Btn></div>}>
      <Choose stack label={t("office.group.which")} value={group} onPick={setGroup} list={groups.map((g) => ({ value: String(g["id"]), label: str(g["name"]) ?? "", sub: str(all.departments.get(String(g["department_id"]))?.["name"]) ?? "" }))} />
      {without.length > 0 ? <Tick on={too} onChange={setToo} label={t("office.group.too", { n: without.length, department: str(all.departments.get(String(to!["department_id"]))?.["name"]) ?? "" })} sub={list(without.slice(0, 8).map(name)) + (without.length > 8 ? " …" : "")} /> : null}
      <Trouble saving={saving} />
    </Sheet>
  );
}
