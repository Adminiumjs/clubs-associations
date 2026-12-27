/** What a club is made of, each a short list with a way to make the first row: departments and groups, kinds of member, offices and who holds them, closed days. */
import { useState } from "react";

import { Dep, Strip } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Chip, Choose, Icon, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today } from "../../staff/port.ts";
import { hasCalendar } from "../../staff/ports/holidays.ts";
import { change, nameOf, needAgain } from "../../staff/ports/office.ts";
import { Holidays } from "./Holidays.tsx";
import { passing } from "./Handover.tsx";
import type { PaneProps } from "./panes.tsx";
import { Ask, FindPerson, saved, To, useRegister } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const byPlace = (rows: readonly Row[]) => [...rows].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"])) || (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || Number(a["id"]) - Number(b["id"]));
const next = (rows: readonly Row[]) => Math.max(0, ...rows.map((r) => num(r["position"]) ?? 0)) + 1;
/** The line under a list: go on, where the first steps lead through it. */
const On = ({ go, onSaved, off = false }: Pick<PaneProps, "go" | "onSaved"> & { off?: boolean }) => (go === undefined ? null : <div style={{ paddingTop: 22 }}><Btn kind="main" disabled={off} onClick={onSaved}>{go}</Btn></div>);
const NotInUse = () => { const { t } = useI18n(); return <Chip>{t("office.set.notInUse")}</Chip>; };

// ── departments and their groups ──
const STRIPS = ["bars", "diagonal", "steps", "hoops"] as const;
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type Open = { what: "department"; row: Row | null } | { what: "group"; row: Row | null; department: Row } | { what: "person"; table: "department_staff" | "group_staff"; of: Row } | { what: "slot"; group: Row } | { what: "end"; table: "department_staff" | "group_staff" | "training_slots"; row: Row; name: string } | null;
export function DepartmentsPane({ port, club, go, onSaved }: PaneProps) {
  const { t, list, locale } = useI18n();
  const [open, setOpen] = useState<Open>(null);
  const on = today(port);
  const { can } = port.me();
  const { departments, groups, department_staff: heads, group_staff: trainers, training_slots: slots } = club.tables;
  const sport = port.has("sport") && groups !== null;
  const now = (r: Row) => (day(r["to_on"]) ?? "9999-12-31") >= on;
  const who = (r: Row) => club.signIns.find((s) => s.id === r["user_id"])?.name ?? t("office.set.someone");
  const weekday = (w: unknown) => weekdayText(locale, addDays("2027-03-01", Math.max(0, WEEK.indexOf(String(w) as "mon"))), "long");
  const close = () => setOpen(null);
  // Among the first steps the pane stands under its step's own heading.
  const Title = go === undefined ? "h2" : "h3";
  const people = (table: "department_staff" | "group_staff", of: Row) => {
    const rows = ((table === "department_staff" ? heads : trainers) ?? []).filter((r) => r[table === "department_staff" ? "department_id" : "group_id"] === of["id"] && now(r));
    return (
      <span className="row wrap" style={{ gap: "0 16px" }}>
        {rows.map((r) => <span key={String(r["id"])} className="row" style={{ gap: 6 }}><Icon name="user-round" size={18} /><bdi>{who(r)}</bdi>{can(table, "update") ? <Btn kind="quiet" onClick={() => setOpen({ what: "end", table, row: r, name: who(r) })}>{t("office.set.ends")}</Btn> : null}</span>)}
        {can(table, "create") ? <Btn kind="quiet" icon="plus" onClick={() => setOpen({ what: "person", table, of })}>{t(table === "department_staff" ? "office.set.addHead" : "office.set.addTrainer")}</Btn> : null}
      </span>
    );
  };
  return (
    <div>
      {(departments ?? []).length === 0 ? <p>{t("office.set.noDepartments")}</p> : (
        <ul className="rows">
          {byPlace(departments!).map((d) => {
            const mine = byPlace((groups ?? []).filter((g) => g["department_id"] === d["id"]));
            return (
              <li key={String(d["id"])} className="col" style={{ paddingBlock: 14, gap: 6 }}>
                <div className="row wrap"><Title className="grow" style={{ fontSize: 21 }}><Dep department={d} /></Title>{yes(d["active"]) ? null : <NotInUse />}<Btn icon="pencil" aria-label={t("office.set.changeWho", { name: str(d["name"]) ?? "" })} onClick={() => setOpen({ what: "department", row: d })}>{t("office.change")}</Btn></div>
                {people("department_staff", d)}
                {!sport ? null : (
                  <ul className="o-groups">
                    {mine.map((g) => (
                      <li key={String(g["id"])}>
                        <div className="row wrap"><b className="grow"><bdi>{str(g["name"])}</bdi> <span className="mut" style={{ fontWeight: 400 }}>{list([years(t, g), str(g["place_text"]) ?? ""].filter((x) => x !== ""))}</span></b>{yes(g["active"]) ? null : <NotInUse />}<Btn kind="quiet" aria-label={t("office.set.changeWho", { name: str(g["name"]) ?? "" })} onClick={() => setOpen({ what: "group", row: g, department: d })}>{t("office.change")}</Btn></div>
                        {slots === null ? null : (
                          <span className="row wrap" style={{ gap: "0 16px" }}>
                            {slots.filter((s) => s["group_id"] === g["id"] && yes(s["active"]) && now(s)).map((s) => <span key={String(s["id"])} className="row" style={{ gap: 6 }}><Icon name="calendar-days" size={18} />{weekday(s["weekday"])} {str(s["starts"])}{can("training_slots", "update") ? <Btn kind="quiet" onClick={() => setOpen({ what: "end", table: "training_slots", row: s, name: `${weekday(s["weekday"])} ${str(s["starts"])}` })}>{t("office.set.ends")}</Btn> : null}</span>)}
                            {can("training_slots", "create") ? <Btn kind="quiet" icon="plus" onClick={() => setOpen({ what: "slot", group: g })}>{t("office.set.addSlot")}</Btn> : null}
                          </span>
                        )}
                        {people("group_staff", g)}
                      </li>
                    ))}
                    <li><Btn icon="plus" onClick={() => setOpen({ what: "group", row: null, department: d })}>{t(mine.length === 0 ? "office.set.firstGroup" : "office.set.addGroup")}</Btn></li>
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div style={{ paddingTop: 16 }}><Btn icon="plus" onClick={() => setOpen({ what: "department", row: null })}>{t((departments ?? []).length === 0 ? "office.set.firstDepartment" : "office.set.addDepartment")}</Btn></div>
      {club.signIns.length === 0 ? <p className="mut" style={{ paddingTop: 12 }}>{t("office.set.noSignIns")}</p> : null}
      <On go={go} onSaved={onSaved} />
      {open?.what === "department" ? <DepartmentSheet port={port} row={open.row} all={departments ?? []} onClose={close} /> : null}
      {open?.what === "group" ? <GroupSheet port={port} row={open.row} department={open.department} all={groups ?? []} onClose={close} /> : null}
      {open?.what === "person" ? <StaffSheet port={port} club={club} table={open.table} of={open.of} onClose={close} /> : null}
      {open?.what === "slot" ? <SlotSheet port={port} group={open.group} weekday={weekday} onClose={close} /> : null}
      {open?.what === "end" ? <EndSheet port={port} table={open.table} row={open.row} name={open.name} onClose={close} /> : null}
    </div>
  );
}
type T = ReturnType<typeof useI18n>["t"];
export const years = (t: T, g: Row): string => {
  const [a, b] = [num(g["born_from"]), num(g["born_to"])];
  return a !== null && b !== null ? t("office.set.years", { a: String(a), b: String(b) }) : a !== null ? t("office.set.yearsFrom", { a: String(a) }) : b !== null ? t("office.set.yearsTo", { b: String(b) }) : "";
};
interface SheetOf { port: PaneProps["port"]; row: Row | null; all: readonly Row[]; onClose: () => void }
/** Makes the row, or changes it as the other one last saw it. */
function useKeep({ port, row, onClose }: Pick<SheetOf, "port" | "row" | "onClose">, table: string) {
  const { t } = useI18n();
  const saving = useSaving();
  return { saving, keep: (values: Row) => void saving.run(async () => {
    if (row === null) await port.save(table, values);
    else await change(port, table, row, values);
    saved(t("office.set.saved"));
    onClose();
  }) };
}
function DepartmentSheet({ port, row, all, onClose }: SheetOf) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, "departments");
  const free = STRIPS.find((s) => !all.some((d) => d["strip"] === s)) ?? STRIPS[all.length % 4]!;
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [strip, setStrip] = useState<(typeof STRIPS)[number]>(STRIPS.find((s) => s === row?.["strip"]) ?? free);
  const [code, setCode] = useState(str(row?.["sport_code"]) ?? "");
  const [note, setNote] = useState(str(row?.["head_note"]) ?? "");
  const [active, setActive] = useState(row === null || yes(row["active"]));
  return (
    <Ask title={row === null ? t("office.set.newDepartment") : (str(row["name"]) ?? "")} go={t("common.save")} saving={saving} off={name.trim() === ""} onClose={onClose} onGo={() => keep({ name: name.trim(), strip, sport_code: code.trim() || null, head_note: note.trim() || null, active, ...(row === null ? { position: next(all) } : {}) })}>
      <TextField label={t("office.set.name")} {...(row === null ? { hint: t("office.set.nameHealth") } : {})} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <Choose label={t("office.set.strip")} cols={4} value={strip} onPick={setStrip} list={STRIPS.map((value) => ({ value, label: <span className="row" style={{ justifyContent: "center" }}><Strip kind={value} /><span className="vh">{t(`office.set.strip.${value}`)}</span></span> }))} />
      <TextField label={t("office.set.askWho")} hint={t("office.set.askWhoHint")} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <TextField label={t("office.set.code")} hint={t("office.set.codeHint")} maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
      {row === null ? null : <Tick on={active} onChange={setActive} label={t("office.set.inUse")} sub={t("office.set.inUseDepartment")} />}
    </Ask>
  );
}
const yearOf = (typed: string): number | null | undefined => { const v = typed.trim(); return v === "" ? null : /^(19|20)\d\d$/.test(v) ? Number(v) : undefined; };
function GroupSheet({ port, row, all, department, onClose }: SheetOf & { department: Row }) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, "groups");
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [from, setFrom] = useState(String(row?.["born_from"] ?? ""));
  const [to, setTo] = useState(String(row?.["born_to"] ?? ""));
  const [place, setPlace] = useState(str(row?.["place_text"]) ?? "");
  const [active, setActive] = useState(row === null || yes(row["active"]));
  const [a, b] = [yearOf(from), yearOf(to)];
  const wrong = (v: number | null | undefined) => (v === undefined ? t("office.set.yearWrong") : undefined);
  const turned = a != null && b != null && a > b;
  return (
    <Ask title={row === null ? t("office.set.newGroup", { department: str(department["name"]) ?? "" }) : (str(row["name"]) ?? "")} go={t("common.save")} saving={saving} off={name.trim() === "" || a === undefined || b === undefined || turned} onClose={onClose}
      onGo={() => keep({ name: name.trim(), born_from: a, born_to: b, place_text: place.trim() || null, active, ...(row === null ? { department_id: department["id"], position: next(all) } : {}) })}>
      <TextField label={t("office.set.name")} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="o-cols"><TextField label={t("office.set.bornFrom")} inputMode="numeric" maxLength={4} value={from} error={from.length === 4 ? wrong(a) : undefined} onChange={(e) => setFrom(e.target.value)} /><TextField label={t("office.set.bornTo")} inputMode="numeric" maxLength={4} value={to} error={turned ? t("office.set.yearsTurned") : to.length === 4 ? wrong(b) : undefined} onChange={(e) => setTo(e.target.value)} /></div>
      <p className="mut">{t("office.set.bornSay")}</p>
      <TextField label={t("office.set.place")} maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} />
      {row === null ? null : <Tick on={active} onChange={setActive} label={t("office.set.inUse")} sub={t("office.set.inUseGroup")} />}
    </Ask>
  );
}
function StaffSheet({ port, club, table, of, onClose }: Pick<PaneProps, "port" | "club"> & { table: "department_staff" | "group_staff"; of: Row; onClose: () => void }) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row: null, onClose }, table);
  const [who, setWho] = useState("");
  const [task, setTask] = useState<"head" | "helper">("head");
  return (
    <Ask title={str(of["name"]) ?? ""} go={t("common.save")} saving={saving} off={who === ""} onClose={onClose} onGo={() => keep({ [table === "group_staff" ? "group_id" : "department_id"]: of["id"], user_id: who, task, from_on: today(port) })}>
      <SelectField label={t("office.set.person")} hint={t("office.set.personHint")} options={[{ value: "", label: t("office.set.pick") }, ...club.signIns.map((s) => ({ value: s.id, label: s.name }))]} value={who} onChange={(e) => setWho(e.target.value)} />
      <Choose value={task} onPick={setTask} label={t("office.set.task")} list={[{ value: "head", label: t(table === "group_staff" ? "office.set.trains" : "office.set.leads") }, { value: "helper", label: t("office.set.helps") }]} />
    </Ask>
  );
}
function SlotSheet({ port, group, weekday, onClose }: { port: PaneProps["port"]; group: Row; weekday: (w: string) => string; onClose: () => void }) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row: null, onClose }, "training_slots");
  const [w, setW] = useState("");
  const [starts, setStarts] = useState("");
  const [minutes, setMinutes] = useState("60");
  const [from, setFrom] = useState(today(port));
  const long = Number(minutes);
  return (
    <Ask title={str(group["name"]) ?? ""} go={t("common.save")} saving={saving} off={w === "" || !/^\d\d:\d\d/.test(starts) || !Number.isInteger(long) || long < 5 || long > 600 || from === ""} onClose={onClose} onGo={() => keep({ group_id: group["id"], weekday: w, starts: starts.slice(0, 5), minutes: long, from_on: from, place: str(group["place_text"]) })}>
      <SelectField label={t("office.set.weekday")} options={[{ value: "", label: t("office.set.pick") }, ...WEEK.map((value) => ({ value, label: weekday(value) }))]} value={w} onChange={(e) => setW(e.target.value)} />
      <div className="o-cols"><TextField label={t("office.set.starts")} type="time" value={starts} onChange={(e) => setStarts(e.target.value)} /><TextField label={t("office.set.minutes")} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></div>
      <TextField label={t("office.set.from")} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
    </Ask>
  );
}
/** Somebody's task, a weekly training: it ends with a day and stays in the history. */
function EndSheet({ port, table, row, name, onClose }: { port: PaneProps["port"]; table: string; row: Row; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, table);
  const [on, setOn] = useState(today(port));
  return <Ask title={t("office.set.endTitle", { name })} go={t("common.save")} saving={saving} off={on === ""} onClose={onClose} onGo={() => keep({ to_on: on })}><TextField label={t("office.set.lastDay")} type="date" value={on} onChange={(e) => setOn(e.target.value)} /></Ask>;
}

// ── kinds of member ──
export function KindsPane({ port, club, go, onSaved }: PaneProps) {
  const { t, list } = useI18n();
  const [open, setOpen] = useState<{ row: Row | null } | null>(null);
  const rows = byPlace(club.tables.member_kinds ?? []);
  const { saving, keep } = useKeep({ port, row: null, onClose: () => undefined }, "member_kinds");
  return (
    <div>
      {rows.length === 0 ? (
        <Say tone="info" icon="id-card" title={t("office.set.noKinds")} act={<Btn busy={saving.busy} onClick={() => keep({ name: t("office.set.kindMember"), position: 1 })}>{t("office.set.kindOne")}</Btn>}>{t("office.set.noKindsSub")}</Say>
      ) : (
        <ul className="rows">
          {rows.map((k) => (
            <li key={String(k["id"])} className="row wrap" style={{ paddingBlock: 10 }}>
              <span className="grow"><b style={{ fontSize: 19 }}><bdi>{str(k["name"])}</bdi></b><br /><span className="mut">{list([t(yes(k["votes"]) ? "office.set.votes" : "office.set.votesNot"), t(yes(k["pays"]) ? "office.set.pays" : "office.set.paysNot"), ...(yes(k["counts_for_association"]) ? [] : [t("office.set.countsNot")])])}</span></span>
              {yes(k["active"]) ? null : <NotInUse />}
              <Btn icon="pencil" aria-label={t("office.set.changeWho", { name: str(k["name"]) ?? "" })} onClick={() => setOpen({ row: k })}>{t("office.change")}</Btn>
            </li>
          ))}
        </ul>
      )}
      <div style={{ paddingTop: 16 }}><Btn icon="plus" onClick={() => setOpen({ row: null })}>{t(rows.length === 0 ? "office.set.kindOwn" : "office.set.addKind")}</Btn></div>
      <On go={go} onSaved={onSaved} off={rows.length === 0} />
      {open === null ? null : <KindSheet port={port} row={open.row} all={rows} onClose={() => setOpen(null)} />}
    </div>
  );
}
function KindSheet({ port, row, all, onClose }: SheetOf) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, "member_kinds");
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [is, setIs] = useState({ votes: row === null || yes(row["votes"]), pays: row === null || yes(row["pays"]), counts_for_association: row === null || yes(row["counts_for_association"]), active: row === null || yes(row["active"]) });
  const put = (c: keyof typeof is) => (v: boolean) => setIs((was) => ({ ...was, [c]: v }));
  return (
    <Ask title={row === null ? t("office.set.newKind") : (str(row["name"]) ?? "")} go={t("common.save")} saving={saving} off={name.trim() === ""} onClose={onClose} onGo={() => keep({ name: name.trim(), ...is, ...(row === null ? { position: next(all) } : {}) })}>
      <TextField label={t("office.set.name")} autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <div><Tick on={is.votes} onChange={put("votes")} label={t("office.set.doesVotes")} /><Tick on={is.pays} onChange={put("pays")} label={t("office.set.doesPays")} /><Tick on={is.counts_for_association} onChange={put("counts_for_association")} label={t("office.set.doesCounts")} sub={t("office.set.countsSub")} />
        {row === null ? null : <Tick on={is.active} onChange={put("active")} label={t("office.set.inUse")} sub={t("office.set.inUseKind")} />}</div>
    </Ask>
  );
}

// ── offices and terms ──
export function OfficesPane({ port, club, go, onSaved }: PaneProps) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const read = useRegister(port);
  const [open, setOpen] = useState<{ what: "office"; row: Row | null } | { what: "term"; office: Row; now: Row | null } | { what: "until"; term: Row } | null>(null);
  const on = today(port);
  const [offices, terms] = [byPlace(club.tables.offices ?? []), club.tables.office_terms ?? []];
  const all = read.status === "ready" ? read.value : null;
  const over = all === null ? [] : passing(terms, offices, all, on);
  return (
    <div>
      {offices.length === 0 ? <p>{t("office.set.noOffices")}</p> : (
        <ul className="rows">
          {offices.map((o) => {
            const mine = terms.filter((x) => x["office_id"] === o["id"]).sort((a, b) => String(b["from_on"]).localeCompare(String(a["from_on"])));
            const current = mine.filter((x) => (day(x["to_on"]) ?? "9999-12-31") >= on);
            return (
              <li key={String(o["id"])} className="col" style={{ paddingBlock: 12, gap: 4 }}>
                <div className="row wrap"><b className="grow" style={{ fontSize: 19 }}><bdi>{str(o["name"])}</bdi></b>{yes(o["board_member"]) ? <Chip>{t("office.set.onBoard")}</Chip> : null}{yes(o["active"]) ? null : <NotInUse />}<Btn kind="quiet" aria-label={t("office.set.changeWho", { name: str(o["name"]) ?? "" })} onClick={() => setOpen({ what: "office", row: o })}>{t("office.change")}</Btn></div>
                {current.map((x) => (
                  <div key={String(x["id"])} className="row wrap">
                    <span className="grow"><bdi>{nameOf(all?.people.get(String(x["person_id"])))}</bdi> <span className="mut">{day(x["from_on"])! > on ? t("office.set.termFrom", { day: f.date(day(x["from_on"])!) }) : day(x["to_on"]) === null ? t("office.set.termSince", { day: f.date(day(x["from_on"])!) }) : t("office.set.termTo", { day: f.date(day(x["to_on"])!) })}</span></span>
                    <Btn kind="quiet" onClick={() => setOpen({ what: "until", term: x })}>{t("office.set.otherDay")}</Btn>
                  </div>
                ))}
                {over.some((p) => p.office["id"] === o["id"]) ? <p className="row"><Icon name="arrow-right-left" size={20} /><To view="today" className="o-link">{t("office.set.handover")}</To></p> : null}
                <div><Btn icon="user-plus" onClick={() => setOpen({ what: "term", office: o, now: current[0] ?? null })}>{t(current.length === 0 ? "office.set.whoHolds" : "office.set.somebodyNew")}</Btn></div>
              </li>
            );
          })}
        </ul>
      )}
      <div style={{ paddingTop: 16 }}><Btn icon="plus" onClick={() => setOpen({ what: "office", row: null })}>{t(offices.length === 0 ? "office.set.firstOffice" : "office.set.addOffice")}</Btn></div>
      <p className="mut" style={{ paddingTop: 14 }}>{t("office.set.rolesSay")}{gap}<a href="/settings/team" target="_top">{t("office.set.rolesGo")}</a></p>
      <On go={go} onSaved={onSaved} />
      {open?.what === "office" ? <OfficeSheet port={port} row={open.row} all={offices} onClose={() => setOpen(null)} /> : null}
      {open?.what === "term" && all !== null ? <TermSheet port={port} all={all} office={open.office} now={open.now} onClose={() => setOpen(null)} /> : null}
      {open?.what === "until" ? <UntilSheet port={port} term={open.term} name={nameOf(all?.people.get(String(open.term["person_id"])))} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
function OfficeSheet({ port, row, all, onClose }: SheetOf) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, "offices");
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [contact, setContact] = useState(str(row?.["public_contact"]) ?? "");
  const [board, setBoard] = useState(row === null || yes(row["board_member"]));
  const [active, setActive] = useState(row === null || yes(row["active"]));
  return (
    <Ask title={row === null ? t("office.set.newOffice") : (str(row["name"]) ?? "")} go={t("common.save")} saving={saving} off={name.trim() === ""} onClose={onClose} onGo={() => keep({ name: name.trim(), public_contact: contact.trim() || null, board_member: board, active, ...(row === null ? { position: next(all) } : {}) })}>
      <TextField label={t("office.set.name")} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("office.set.contact")} hint={t("office.set.contactHint")} maxLength={254} value={contact} onChange={(e) => setContact(e.target.value)} />
      <Tick on={board} onChange={setBoard} label={t("office.set.onBoard")} />
      {row === null ? null : <Tick on={active} onChange={setActive} label={t("office.set.inUse")} />}
    </Ask>
  );
}
function TermSheet({ port, all, office, now, onClose }: { port: PaneProps["port"]; all: Parameters<typeof FindPerson>[0]["all"]; office: Row; now: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [who, setWho] = useState<Row | null>(null);
  const [from, setFrom] = useState(today(port));
  const [to, setTo] = useState("");
  const [ends, setEnds] = useState(true);
  const before = now === null ? "" : nameOf(all.people.get(String(now["person_id"])));
  const keep = () => void saving.run(async () => {
    // The old term ends first: were the second save lost, the office would stand empty, never with two in it.
    if (now !== null && ends) await change(port, "office_terms", now, { to_on: addDays(from, -1) });
    await needAgain(port, who!["id"]);
    await port.save("office_terms", { office_id: office["id"], person_id: who!["id"], from_on: from, ...(to === "" ? {} : { to_on: to, warn_on: addDays(to, -90) }) });
    saved(t("office.set.saved"));
    onClose();
  });
  return (
    <Ask title={t("office.set.termTitle", { office: str(office["name"]) ?? "" })} go={t("common.save")} saving={saving} off={who === null || from === "" || (to !== "" && to <= from)} onClose={onClose} onGo={keep}>
      {who === null ? <FindPerson all={all} label={t("office.set.person")} hint={t("office.set.termHint")} not={now === null ? [] : [String(now["person_id"])]} onPick={setWho} /> : <p className="row"><Icon name="check" /><b className="grow"><bdi>{nameOf(who)}</bdi></b><Btn kind="quiet" onClick={() => setWho(null)}>{t("office.change")}</Btn></p>}
      <div className="o-cols"><TextField label={t("office.set.from")} type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><TextField label={t("office.set.until")} hint={t("office.set.untilHint")} type="date" value={to} error={to !== "" && to <= from ? t("office.set.untilWrong") : undefined} onChange={(e) => setTo(e.target.value)} /></div>
      {now === null ? null : <Tick on={ends} onChange={setEnds} label={t("office.set.beforeEnds", { name: before })} sub={t("office.set.beforeEndsSub")} />}
    </Ask>
  );
}
function UntilSheet({ port, term, name, onClose }: { port: PaneProps["port"]; term: Row; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row: term, onClose }, "office_terms");
  const [to, setTo] = useState(day(term["to_on"]) ?? "");
  const wrong = to !== "" && to <= day(term["from_on"])!;
  return <Ask title={name} go={t("common.save")} saving={saving} off={wrong} onClose={onClose} onGo={() => keep({ to_on: to === "" ? null : to, warn_on: to === "" ? null : addDays(to, -90) })}><TextField label={t("office.set.until")} hint={t("office.set.untilHint")} error={wrong ? t("office.set.untilWrong") : undefined} type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Ask>;
}

// ── closed days ──
export function ClosuresPane({ port, club, go, onSaved }: PaneProps) {
  const { t } = useI18n();
  const f = useFormat();
  const on = today(port);
  const [open, setOpen] = useState<{ row: Row | null } | "holidays" | null>(null);
  const rows = (club.tables.closures ?? []).filter((c) => yes(c["active"]) && day(c["to_on"])! >= on).sort((a, b) => String(a["from_on"]).localeCompare(String(b["from_on"])));
  return (
    <div>
      <p>{t("office.set.closedSay")}</p>
      {rows.length === 0 ? null : <ul className="rows" style={{ marginTop: 10 }}>{rows.map((c) => <li key={String(c["id"])} className="row wrap" style={{ paddingBlock: 8 }}><span className="grow"><b>{day(c["from_on"]) === day(c["to_on"]) ? f.dayYear(day(c["from_on"])!) : `${f.dayYear(day(c["from_on"])!)} – ${f.dayYear(day(c["to_on"])!)}`}</b> <bdi className="mut">{str(c["reason"])}</bdi></span><Btn icon="pencil" onClick={() => setOpen({ row: c })}>{t("office.change")}</Btn></li>)}</ul>}
      <div className="row wrap" style={{ paddingTop: 16 }}><Btn icon="plus" onClick={() => setOpen({ row: null })}>{t("office.set.addClosed")}</Btn>{hasCalendar(port) && port.me().can("closures", "create") ? <Btn icon="calendar-plus" onClick={() => setOpen("holidays")}>{t("office.set.hol.title")}</Btn> : null}</div>
      <On go={go} onSaved={onSaved} />
      {open === null ? null : open === "holidays" ? <Holidays port={port} country={str(club.row?.["country"])} closures={rows} onClose={() => setOpen(null)} /> : <ClosedSheet port={port} row={open.row} all={rows} onClose={() => setOpen(null)} />}
    </div>
  );
}
function ClosedSheet({ port, row, onClose }: SheetOf) {
  const { t } = useI18n();
  const { saving, keep } = useKeep({ port, row, onClose }, "closures");
  const [from, setFrom] = useState(day(row?.["from_on"]) ?? "");
  const [to, setTo] = useState(day(row?.["to_on"]) ?? "");
  const [reason, setReason] = useState(str(row?.["reason"]) ?? "");
  const wrong = to !== "" && to < from;
  const extra = row === null ? null : <div><Btn kind="quiet" icon="x" onClick={() => keep({ active: false })}>{t("office.set.openAgain")}</Btn></div>;
  return (
    <Ask title={t("office.set.closedTitle")} go={t("common.save")} saving={saving} off={from === "" || wrong} onClose={onClose} onGo={() => keep({ from_on: from, to_on: to === "" ? from : to, reason: reason.trim() || null })}>
      <div className="o-cols"><TextField label={t("office.set.firstDay")} type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><TextField label={t("office.set.lastDay")} hint={t("office.set.lastDayHint")} type="date" value={to} error={wrong ? t("office.set.untilWrong") : undefined} onChange={(e) => setTo(e.target.value)} /></div>
      <TextField label={t("office.set.reason")} maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
      {extra}
    </Ask>
  );
}
