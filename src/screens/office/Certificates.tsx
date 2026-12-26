/** Certificates of good conduct: only that somebody looked, and when the next look is due. Never the paper, never what it says. One role sees this page. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Icon, TextField } from "../../components/ui.tsx";
import { byId, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { enough, finds } from "../../lib/names.ts";
import { addMonths } from "../../sepa/index.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { change, seenCertificate } from "../../staff/ports/office.ts";
import { changed, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Ask, Line, Office, Part, saved } from "./parts.tsx";

const day = (v: unknown) => str(v)?.slice(0, 10) ?? null;
/** The longest a look may lie back, in years. */
const YEARS = 5;
const SOON = 60;
export default function Certificates({ port }: ScreenProps) {
  const { t, list } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const trains = port.has("sport") && port.me().can("group_staff", "read");
    const [notes, people, staff, groups] = await Promise.all([port.rows("certificate_notes"), port.rows("people"), trains ? port.rows("group_staff") : [], trains ? port.rows("groups") : []]);
    return { notes, people: byId(people), staff, groups: byId(groups) };
  }, [port, version]));
  const [open, setOpen] = useState<{ what: "see"; person: Row | null } | { what: "end"; note: Row; name: string } | null>(null);
  if (read.status === "loading") return <Office title={t("nav.certificates")}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.certificates")}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const { notes, people, staff, groups } = read.value;
  const on = today(port);
  const name = (n: Row) => str(people.get(String(n["person_id"]))?.["name"]) ?? "–";
  // The newest look of each person counts; the ones before it went out with it.
  const newest = new Map<string, Row>();
  for (const n of [...notes].filter((x) => day(x["last_duty_on"]) === null).sort((a, b) => String(a["seen_on"]).localeCompare(String(b["seen_on"])) || (num(a["id"]) ?? 0) - (num(b["id"]) ?? 0))) newest.set(String(n["person_id"]), n);
  const rows = [...newest.values()].sort((a, b) => String(a["next_on"]).localeCompare(String(b["next_on"])));
  const due = rows.filter((n) => day(n["next_on"])! <= addDays(on, SOON));
  const rest = rows.filter((n) => !due.includes(n));
  // What Adminium ended by itself: nobody looked again in time, or they train nobody any more.
  const itself = notes.filter((n) => yes(n["by_itself"]) && !newest.has(String(n["person_id"])) && day(n["last_duty_on"])! >= addDays(on, -SOON));
  // Who trains a group today and has shown nothing yet. Somebody who is on no list of the club can't be named here.
  const accounts = new Map([...people.values()].flatMap((p) => (str(p["user_id"]) === null ? [] : [[String(p["user_id"]), p] as const])));
  const missing = new Map<string, { person: Row; groups: string[] }>();
  for (const s of staff) {
    const person = accounts.get(String(s["user_id"]));
    if (person === undefined || newest.has(String(person["id"])) || (day(s["to_on"]) ?? "9999") < on) continue;
    const one = missing.get(String(person["id"])) ?? { person, groups: [] };
    const group = str(groups.get(String(s["group_id"]))?.["name"]);
    if (group !== null && !one.groups.includes(group)) one.groups.push(group);
    missing.set(String(person["id"]), one);
  }
  const row = (n: Row) => {
    const next = day(n["next_on"])!;
    return (
      <li key={String(n["id"])} className="o-asked cert">
        <b style={{ fontSize: 19 }}><bdi>{name(n)}</bdi></b>
        <span className="mut">{t("office.cert.seen", { day: f.date(day(n["seen_on"])!) })}</span>
        <span>{next < on ? <Chip tone="danger" icon="clock-alert">{t("office.cert.over", { day: f.date(next) })}</Chip> : due.includes(n) ? <Chip tone="warn" icon="clock-alert">{t("office.cert.next", { day: f.date(next) })}</Chip> : <span>{t("office.cert.next", { day: f.date(next) })}</span>}</span>
        <span className="row wrap"><Btn icon="eye" aria-label={t("office.cert.seeWho", { name: name(n) })} onClick={() => setOpen({ what: "see", person: people.get(String(n["person_id"])) ?? null })}>{t("office.cert.see")}</Btn><Btn kind="quiet" aria-label={t("office.cert.endWho", { name: name(n) })} onClick={() => setOpen({ what: "end", note: n, name: name(n) })}>{t("office.cert.end")}</Btn></span>
      </li>
    );
  };
  return (
    <Office
      title={t("nav.certificates")}
      say={rows.length === 0 ? t("office.cert.none") : due.length === 0 ? t("office.cert.allRight", { n: rows.length }) : t("office.cert.due", { n: due.length })}
      act={<Btn kind="main" wide icon="plus" onClick={() => setOpen({ what: "see", person: null })}>{t("office.cert.add")}</Btn>}
      side={<Part title={t("office.cert.what")} small><div className="col" style={{ paddingTop: 12 }}><p>{t("office.cert.whatSay")}</p><p>{t("office.cert.who")}</p></div></Part>}
    >
      {rows.length === 0 ? <div className="rule col" style={{ paddingTop: 16 }}><p>{t("office.cert.noneSub")}</p></div> : null}
      {missing.size === 0 ? null : (
        <Part title={t("office.cert.missing")}>
          <ul className="rows">
            {[...missing.values()].map(({ person, groups: of }) => (
              <li key={String(person["id"])} className="o-asked cert">
                <b style={{ fontSize: 19 }}><bdi>{str(person["name"])}</bdi></b>
                <span className="mut">{list(of)}</span>
                <span><Chip tone="warn" icon="clock-alert">{t("office.cert.nothing")}</Chip></span>
                <span className="row wrap"><Btn icon="eye" aria-label={t("office.cert.seeWho", { name: str(person["name"]) ?? "" })} onClick={() => setOpen({ what: "see", person })}>{t("office.cert.see")}</Btn></span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {due.length === 0 ? null : <Part title={t("office.cert.soon")}><ul className="rows">{due.map(row)}</ul></Part>}
      {rest.length === 0 ? null : <Part title={t("office.cert.later")}><ul className="rows">{rest.map(row)}</ul></Part>}
      {itself.length === 0 ? null : (
        <Part title={t("office.cert.itself")}>
          <p style={{ paddingTop: 12 }}>{t("office.cert.itselfSay")}</p>
          <ul className="rows">{itself.map((n) => <li key={String(n["id"])} className="row wrap"><b className="grow"><bdi>{name(n)}</bdi></b><span className="mut">{f.date(day(n["last_duty_on"])!)}</span></li>)}</ul>
        </Part>
      )}
      {open?.what === "see" ? <See port={port} person={open.person} people={[...people.values()]} onClose={() => setOpen(null)} /> : null}
      {open?.what === "end" ? <End port={port} note={open.note} name={open.name} onClose={() => setOpen(null)} /> : null}
    </Office>
  );
}
function See({ port, person, people, onClose }: { port: StaffPort; person: Row | null; people: readonly Row[]; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const on = today(port);
  const [who, setWho] = useState(person);
  const [typed, setTyped] = useState("");
  const [issued, setIssued] = useState("");
  const [seen, setSeen] = useState(on);
  const [next, setNext] = useState<string | null>(null);
  const most = issued === "" ? addMonths(seen === "" ? on : seen, YEARS * 12) : addMonths(issued, YEARS * 12);
  const due = next ?? most;
  const found = !enough(typed) ? null : people.filter((p) => finds(typed, p["name"]));
  const wrong = { issued: issued !== "" && issued > seen, seen: seen > on, next: due <= seen || due > most };
  const keep = () => void saving.run(async () => {
    await seenCertificate(port, String(who!["id"]), issued, seen, due);
    saved(t("office.cert.saved"));
    changed();
    onClose();
  });
  return (
    <Ask title={who === null ? t("office.cert.add") : (str(who["name"]) ?? "")} go={t("common.save")} saving={saving} off={who === null || issued === "" || seen === "" || wrong.issued || wrong.seen || wrong.next} onClose={onClose} onGo={keep}>
      {who !== null ? null : (
        <div className="col" style={{ gap: 8 }}>
          <TextField label={t("office.set.person")} hint={t("office.set.termHint")} type="search" autoComplete="off" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
          {found === null ? null : found.length === 0 ? <p className="mut" role="status">{t("office.find.none")}</p> : <ul className="rows" aria-label={t("office.find.list")}>{found.slice(0, 6).map((p) => <li key={String(p["id"])} className="row" style={{ paddingBlock: 4 }}><b className="grow"><bdi>{str(p["name"])}</bdi></b><Btn aria-label={t("office.find.takeWho", { name: str(p["name"]) ?? "" })} onClick={() => setWho(p)}>{t("office.find.take")}</Btn></li>)}{found.length > 6 ? <li className="mut">{t("office.find.more", { n: found.length - 6 })}</li> : null}</ul>}
        </div>
      )}
      <div className="o-cols">
        <TextField label={t("office.cert.issued")} hint={t("office.cert.issuedHint")} type="date" max={on} value={issued} error={wrong.issued ? t("office.cert.issuedLater") : undefined} onChange={(e) => setIssued(e.target.value)} />
        <TextField label={t("office.cert.seenOn")} type="date" max={on} value={seen} error={wrong.seen ? t("office.cert.seenLater") : undefined} onChange={(e) => setSeen(e.target.value)} />
      </div>
      <TextField label={t("office.cert.nextOn")} hint={t("office.cert.nextHint", { n: YEARS })} type="date" value={due} error={issued !== "" && wrong.next ? t("office.cert.nextHint", { n: YEARS }) : undefined} onChange={(e) => setNext(e.target.value)} />
      <Line icon="eye-off">{t("office.cert.noPaper")}</Line>
    </Ask>
  );
}
function End({ port, note, name, onClose }: { port: StaffPort; note: Row; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [on, setOn] = useState(today(port));
  const keep = () => void saving.run(async () => { await change(port, "certificate_notes", note, { last_duty_on: on }); saved(t("office.saved")); changed(); onClose(); });
  return <Ask title={t("office.cert.endTitle", { name })} go={t("common.save")} saving={saving} off={on === ""} onClose={onClose} onGo={keep}><TextField label={t("office.cert.lastDuty")} type="date" value={on} onChange={(e) => setOn(e.target.value)} /><p className="row" style={{ alignItems: "flex-start" }}><Icon name="info" size={22} /><span>{t("office.cert.endSay")}</span></p></Ask>;
}
