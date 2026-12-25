/**
 * Training: who is here, ticked in a hall with one hand. Everybody is here at first; a press takes off whoever is not, one more
 * says "done". Without a rest in the address the page finds the training that is on.
 */
import { useEffect, useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, NextTo } from "../../components/club.tsx";
import { useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon, Pick, Say, TextField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { callOff, callOn, daysOf, keepsNotes, mayMoveTime, moveOf, moveTraining, tellsMoves, trainNow, type Days } from "../../staff/ports/sport.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useOffline } from "../member/useOffline.ts";
import { Ask, Line, Office, Part, saved, ToBtn, Trouble } from "../office/parts.tsx";
import { comeCount, doneAt, hallDesk, markOf, waitingHere } from "./hall.ts";
import { KnowBtn, KnowSheet, PhotoMark, PhotoSheet, ThumbPage } from "./parts.tsx";

export default function Training({ port, rest }: ScreenProps) {
  useSendWaiting(port);
  return rest === null ? <Today port={port} /> : <Hall key={rest} port={port} id={rest} onBack={() => goStaff("training")} />;
}
/** Lists of other days that are still on this phone go out as soon as there is a line, whatever page is open. */
function useSendWaiting(port: StaffPort): void {
  const go = () => { for (const id of waitingHere(port)) void hallDesk(port, id).refresh(); };
  useEffect(go, [port]);
  useEvery(30_000, go);
}

// ── which training ──
function Today({ port }: { port: StaffPort }) {
  const { t, rich, list } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => daysOf(port), [port, version]));
  const saving = useSaving();
  const [asking, setAsking] = useState(false);
  if (read.status === "loading") return <Office title={t("nav.training")}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.training")}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const days = read.value;
  if (days.now.length === 1) return <Hall key={String(days.now[0]!["id"])} port={port} id={String(days.now[0]!["id"])} days={days} />;
  if (days.ended !== null) return <Ended days={days.ended} />;
  const name = (x: Row) => str(days.groups.get(String(x["group_id"]))?.["name"]) ?? "–";
  const groups = [...days.groups.values()].filter((g) => yes(g["active"]));
  const planned = days.today.filter((x) => x["state"] !== "cancelled");
  // One line for each group: when it trains next.
  const nexts = groups.flatMap((g): Row[] => days.next.filter((x) => x["group_id"] === g["id"] && x["state"] === "planned").slice(0, 1)).sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
  const start = (group: Row) => void saving.run(async () => {
    const like = [...days.open, ...days.next].find((x) => x["group_id"] === group["id"]);
    const made = await trainNow(port, group, like);
    changed();
    goStaff("training", String(made["id"]));
  });
  const row = (x: Row) => (
    <li key={String(x["id"])} className="sp-day">
      <span><b><bdi>{name(x)}</bdi></b><br /><span className="mut">{f.when(String(x["starts_at"]))}{str(x["place"]) === null ? null : <>, <bdi>{str(x["place"])}</bdi></>}</span></span>
      {x["state"] === "cancelled" ? <span className="bad">{t("trainings.cancelled")}</span> : x["state"] === "held" ? <span>{t("sp.day.came", { n: num(x["came"]) ?? 0 })}</span> : null}
      <ToBtn view="training" rest={String(x["id"])}>{t("sp.day.open")}</ToBtn>
    </li>
  );
  const [open, ...older] = days.open;
  return (
    <Office
      title={planned.length === 0 ? t("sp.day.none") : t("nav.training")}
      say={groups.length === 0 ? t("sp.day.noGroup") : (
        <>{t("sp.day.today", { day: f.day(today(port)) })} {nexts.length === 0 ? t("sp.day.noNext") : nexts.length <= 3 ? nexts.map((x) => <span key={String(x["id"])}>{rich("sp.day.next", { group: <bdi>{name(x)}</bdi>, when: f.when(String(x["starts_at"])) })} </span>) : null}</>
      )}
      act={
        <>
          {open === undefined ? null : <NextTo line={<>{t("sp.day.still")}{groups.length > 1 ? <>, <bdi>{name(open)}</bdi></> : null}</>} href={hrefOf("training", String(open["id"]))} onGo={() => goStaff("training", String(open["id"]))}>{t("sp.day.fill", { day: f.day(String(open["starts_at"])) })}</NextTo>}
          {groups.length === 0 || !mayMoveTime(port) ? null : <Btn wide busy={saving.busy} onClick={() => (groups.length === 1 ? start(groups[0]!) : setAsking(true))}>{t("sp.day.allTheSame")}</Btn>}
          <Trouble saving={saving} />
        </>
      }
    >
      {days.today.length === 0 ? null : <Part title={t("sp.day.todays")}><ul className="rows">{days.today.map(row)}</ul></Part>}
      {older.length === 0 ? null : <Part title={t("sp.day.older")}><ul className="rows">{older.map(row)}</ul></Part>}
      {days.next.length === 0 ? null : <Part title={t("sp.day.coming")}><ul className="rows">{days.next.slice(0, 8).map(row)}</ul></Part>}
      {groups.length > 0 && days.today.length + days.next.length + days.open.length === 0 ? <div className="rule" style={{ paddingTop: 16 }}><p>{t("sp.day.noPlan", { names: list(groups.map((g) => str(g["name"]) ?? "")) })}</p></div> : null}
      {asking ? (
        <Ask title={t("sp.day.which")} go={t("sp.day.start")} off saving={saving} onGo={() => undefined} onClose={() => setAsking(false)}>
          <div className="col" style={{ gap: 8 }}>{groups.map((g) => <Pick key={String(g["id"])} on={false} onPick={() => start(g)}><bdi>{str(g["name"])}</bdi></Pick>)}</div>
        </Ask>
      ) : null}
    </Office>
  );
}
const Ended = ({ days }: { days: NonNullable<Days["ended"]> }) => {
  const { t, rich } = useI18n();
  const f = useFormat();
  return (
    <Office title={t("sp.ended.title")}>
      <div className="rule col" style={{ paddingTop: 16, gap: 14 }}>
        <p className="o-lead">{rich("sp.ended.say", { day: <b>{f.day(days.on)}</b>, n: days.groups })}</p>
        <p>{t("sp.ended.goOn")}</p>
      </div>
    </Office>
  );
};

// ── one training ──
type Open = { what: "photos" | "know" | "write"; of: Row } | { what: "off" | "move" | "whom" };
function Hall({ port, id, days, onBack }: { port: StaffPort; id: string; days?: Days; onBack?: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const desk = hallDesk(port, id);
  const s = useStore(desk.store, (x) => x);
  const cut = useOffline() || s.offline;
  const mails = useMails(port);
  const version = useStaff((x) => x.version);
  const [open, setOpen] = useState<Open | null>(null);
  const [changing, setChanging] = useState(false);
  const [guest, setGuest] = useState<string | null>(null);
  const saving = useSaving();
  useEffect(() => void desk.refresh(), [desk, version]);
  useEvery(60_000, () => void desk.refresh());
  if (s.hall === null)
    return <Office title={t("nav.training")} {...(onBack === undefined ? {} : { onBack })}>{s.gone ? <div className="rule col" style={{ paddingTop: 16 }}><p>{t("sp.hall.gone")}</p></div> : s.error === null ? <Loading /> : <NotRead error={s.error} onRetry={() => void desk.refresh()} />}</Office>;

  const { training, group, list, guests } = s.hall;
  const starts = String(training["starts_at"]);
  const [off, before] = [training["state"] === "cancelled", f.dayOf(starts) > today(port)];
  const done = doneAt(s);
  const ticks = !off && !before && (done === null || changing);
  const here = comeCount(s);
  const place = str(training["place"]) ?? str(group["place_text"]);
  const others = days === undefined ? [] : days.today.filter((x) => String(x["id"]) !== id);
  const names = new Map(list.map((m) => [String(m["id"]), str(m["name"]) ?? "–"]));
  const finish = () => {
    setChanging(false);
    desk.done();
  };
  const writeDown = () => {
    if (guest === null || guest.trim() === "") return;
    desk.guest(guest);
    setGuest(null);
  };
  const foot = ticks
    ? <Next slim icon="check" onPress={finish}>{cut ? t("sp.hall.keep") : t("sp.hall.done", { n: here })}</Next>
    : off || before ? undefined : <Btn wide size="big" onClick={() => setChanging(true)}>{t("sp.hall.change")}</Btn>;
  const says = done === null || off ? null : s.draft.done !== null
    ? <Line icon={cut ? "wifi-off" : "hourglass"}><b>{t(cut ? "sp.hall.kept" : "sp.hall.sending", { time: f.time(done) })}</b> {cut ? t("sp.hall.keptSay") : null}</Line>
    : <Line icon="check"><b>{done === "" ? t("sp.hall.isDone") : f.dayOf(done) === today(port) ? t("sp.hall.doneAt", { time: f.time(done) }) : t("sp.hall.doneOn", { day: f.date(done) })}</b></Line>;
  const tools = (
    <div className="sp-tools">
      {off || before ? null : guest !== null ? (
        <form className="col" onSubmit={(e) => { e.preventDefault(); writeDown(); }}>
          <TextField label={t("sp.guest.who")} hint={str(group["head_note"]) === null ? t("sp.guest.hint") : t("sp.guest.hintWho", { name: str(group["head_note"])! })} maxLength={80} autoComplete="off" autoFocus value={guest} onChange={(e) => setGuest(e.target.value)} />
          <Btn wide size="big" type="submit" disabled={guest.trim() === ""}>{t("sp.guest.write")}</Btn>
        </form>
      ) : port.me().can("training_guests", "create") ? <Btn wide size="big" icon="plus" onClick={() => setGuest("")}>{t("sp.guest.add")}</Btn> : null}
      {keepsNotes(port) && list.length > 0 ? <Btn wide icon="pencil" onClick={() => setOpen({ what: "whom" })}>{t("sp.know.write")}</Btn> : null}
      {training["state"] === "planned" && s.draft.done === null ? <Btn wide icon="calendar-clock" onClick={() => setOpen({ what: "move" })}>{t("sp.move.open")}</Btn> : null}
      {training["state"] === "planned" && s.draft.done === null ? <Btn wide icon="calendar-x" onClick={() => setOpen({ what: "off" })}>{t("sp.off.open")}</Btn> : null}
      {off && Date.parse(starts) > port.now() ? <Btn wide icon="undo-2" busy={saving.busy} onClick={() => void saving.run(async () => { await callOn(port, training); saved(t(mails && tellsMoves(training) ? "sp.off.back" : "sp.off.backTell")); })}>{t("sp.off.on")}</Btn> : null}
      <Trouble saving={saving} />
      {others.length === 0 ? null : (
        <Part small title={t("sp.hall.others")}>
          <ul className="rows">{others.map((x) => <li key={String(x["id"])} className="sp-day"><span><b><bdi>{str(days!.groups.get(String(x["group_id"]))?.["name"])}</bdi></b> <span className="mut">{f.time(String(x["starts_at"]))}</span></span><ToBtn view="training" rest={String(x["id"])}>{t("sp.day.open")}</ToBtn></li>)}</ul>
        </Part>
      )}
    </div>
  );
  return (
    <ThumbPage
      band={group["strip"]}
      title={<bdi>{str(group["name"])}</bdi>}
      no={String(before || off ? list.length - list.filter((m) => markOf(s, String(m["id"])) === "excused").length : here)}
      say={before ? t("sp.hall.expected", { n: list.length }) : off ? t("sp.hall.offOf", { n: list.length }) : t("sp.hall.of", { n: list.length })}
      foot={foot}
      onBack={onBack}
      side={tools}
      note={
        <>
          <p>{f.when(starts)}{place === null ? null : <>, <bdi>{place}</bdi></>}</p>
          {off ? <Say tone="danger" icon="calendar-x" title={t("sp.off.title")}>{str(training["why"])}</Say> : null}
          {cut && s.draft.done === null ? <Say tone="warn" icon="wifi-off" title={t("sp.hall.noSignal")}>{t("sp.hall.noSignalSay")}</Say> : null}
          {s.lost.length === 0 ? null : <Say tone="danger" icon="circle-alert" title={s.lost.includes("list") ? t("sp.hall.notTaken") : t("sp.hall.lost", { n: s.lost.length })} act={<Btn onClick={desk.seen}>{t("sp.hall.seen")}</Btn>}>{s.lost.includes("list") ? null : s.lost.map((x) => names.get(x) ?? x).join(", ")}</Say>}
          {says === null ? null : <div role="status">{says}</div>}
        </>
      }
    >
      <ul className="sp-list" aria-label={t("sp.hall.list", { name: str(group["name"]) ?? "" })}>
        {list.map((m) => {
          const key = String(m["id"]);
          const how = markOf(s, key);
          const why = str(s.hall!.marks.get(key)?.["note"]);
          const phone = str(m["trainer_phone"]);
          const sub = how === "excused" ? (why === null ? t("sp.hall.cantCome") : t("sp.hall.cantComeWhy", { why })) : how === "away" ? t("sp.hall.notHere") : undefined;
          return (
            <li key={key} className={how === "here" ? "in" : "out"}>
              {before || off ? <span className="sp-name"><span>{str(m["name"])}</span>{how === "excused" ? <span className="sm mut">{sub}</span> : null}</span> : <Tick on={how === "here"} disabled={!ticks} onChange={(on) => desk.tick(key, on)} label={<bdi>{str(m["name"])}</bdi>} sub={sub} />}
              <span className="sp-marks">
                <PhotoMark of={m} onOpen={() => setOpen({ what: "photos", of: m })} />
                {phone === null ? null : <a className="btn sq q" href={`tel:${phone.replace(/[^\d+]/g, "")}`} aria-label={t("sp.hall.call", { name: str(m["name"]) ?? "" })}><Icon name="phone" size={22} /></a>}
              </span>
              {yes(m["has_note"]) && keepsNotes(port) ? <KnowBtn of={m} onOpen={() => setOpen({ what: "know", of: m })} /> : null}
            </li>
          );
        })}
        {[...guests.map((g) => ({ key: String(g["id"]), name: str(g["name"]) })), ...s.draft.guests].map((g) => <li key={g.key} className="in guest"><span className="sp-name"><b><bdi>{g.name}</bdi></b><span className="sm mut">{t("sp.guest.not")}</span></span></li>)}
      </ul>
      {list.length === 0 ? <p>{t("sp.hall.nobody")}</p> : null}
      {open === null ? null : open.what === "photos" ? <PhotoSheet of={open.of} onClose={() => setOpen(null)} />
        : open.what === "know" || open.what === "write" ? <KnowSheet port={port} place={open.of} write={open.what === "write"} onClose={() => setOpen(null)} />
        : open.what === "whom" ? <Whom list={list} onPick={(of) => setOpen({ what: yes(of["has_note"]) ? "know" : "write", of })} onClose={() => setOpen(null)} />
        : open.what === "off" ? <CallOff port={port} training={training} onClose={() => setOpen(null)} />
        : <MoveSheet port={port} training={training} onClose={() => setOpen(null)} />}
    </ThumbPage>
  );
}
function Whom({ list, onPick, onClose }: { list: readonly Row[]; onPick: (of: Row) => void; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  return (
    <Ask title={t("sp.know.whom")} go={t("common.save")} off saving={saving} onGo={() => undefined} onClose={onClose}>
      <div className="col" style={{ gap: 8 }}>{list.map((m) => <Pick key={String(m["id"])} on={false} onPick={() => onPick(m)}><bdi>{str(m["name"])}</bdi></Pick>)}</div>
    </Ask>
  );
}
/** Whether Adminium can send mails at all; until it has said so, nobody is promised one. */
const useMails = (port: StaffPort): boolean => {
  const read = useAsync(() => port.mails().catch(() => null), [port]);
  return read.status === "ready" && read.value === true;
};
function CallOff({ port, training, onClose }: { port: StaffPort; training: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const mails = useMails(port);
  const [why, setWhy] = useState("");
  const go = () => void saving.run(async () => {
    await callOff(port, training, why);
    saved(t("sp.off.done", { day: f.day(String(training["starts_at"])) }));
    onClose();
  });
  return (
    <Ask title={t("sp.off.ask", { when: f.when(String(training["starts_at"])) })} go={t("sp.off.go")} off={why.trim() === ""} saving={saving} onGo={go} onClose={onClose}>
      <TextField label={t("sp.off.why")} hint={t("sp.off.whyHint")} maxLength={200} required value={why} onChange={(e) => setWhy(e.target.value)} />
      <Line icon={mails ? "mail" : "mail-x"}>{t(mails ? "sp.tells" : "sp.tellsNot")}</Line>
    </Ask>
  );
}
function MoveSheet({ port, training, onClose }: { port: StaffPort; training: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const mails = useMails(port) && tellsMoves(training);
  const was = moveOf(port, training);
  const [to, setTo] = useState(was);
  const time = mayMoveTime(port);
  const past = to.day < today(port);
  const same = to.day === was.day && to.from === was.from && to.to === was.to && to.place.trim() === was.place;
  const go = () => void saving.run(async () => {
    await moveTraining(port, training, to);
    tell(t("sp.move.done"));
    changed();
    onClose();
  });
  return (
    <Ask title={t("sp.move.title")} go={t("sp.move.go")} off={same || past || to.from === "" || to.to === "" || to.day === ""} saving={saving} onGo={go} onClose={onClose}>
      {time ? (
        <div className="o-cols">
          <TextField label={t("sp.move.day")} type="date" min={today(port)} value={to.day} error={past ? t("sp.move.past") : undefined} onChange={(e) => setTo({ ...to, day: e.target.value })} />
          <TextField label={t("sp.move.from")} type="time" value={to.from} onChange={(e) => setTo({ ...to, from: e.target.value })} />
          <TextField label={t("sp.move.to")} type="time" value={to.to} onChange={(e) => setTo({ ...to, to: e.target.value })} />
        </div>
      ) : null}
      <TextField label={t("sp.move.place")} maxLength={120} value={to.place} onChange={(e) => setTo({ ...to, place: e.target.value })} />
      <Line icon={mails ? "mail" : "mail-x"}>{t(mails ? "sp.tells" : "sp.tellsNot")}</Line>
    </Ask>
  );
}
