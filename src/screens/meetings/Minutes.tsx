/**
 * The minutes. They write themselves from the items and the results; somebody adds what was said, two people sign on paper, and
 * then the sheet is locked with exactly the words that were signed. A mistake that is found later goes on a sheet of its own.
 */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, Paper } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Chip, Empty, Icon, Say, TextArea, TextField } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { byName, lastFirst } from "../../lib/names.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { dayOf, evening, finish, inForce, keepDraft, lock, minutesOf, nextSheet, startMinutes, traceOf, type Evening } from "../../staff/ports/meetings.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { NotYet, Sect, useRows, useWide } from "../money/parts.tsx";
import { passedIn } from "./Hall.tsx";
import { fromText, notesOf, toText, withNote, type Block } from "./logic/sheet.ts";
import { cameIn, write, writeNext, type Written } from "./logic/write.ts";
import { restOf } from "./MeetingDay.tsx";
import { Ask, FindSomebody, inParts, MeetingPage, PageOf, Printing, Rule, Trouble } from "./parts.tsx";

interface Read { evening: Evening; sheets: Row[]; leader: string | null; writer: string | null; offices: Row[] }
async function readMinutes(port: StaffPort, id: string): Promise<Read | null> {
  const [e, sheets, offices, terms] = await Promise.all([evening(port, id), minutesOf(port, id), port.rows("offices"), port.rows("office_terms")]);
  if (e === null) return null;
  const day = dayOf(port, e.meeting);
  const me = port.me();
  const mine = [...e.people.values()].find((p) => me.id !== null && idOf(p["user_id"]) === me.id) ?? [...e.people.values()].find((p) => str(p["name"]) === me.name);
  return { evening: e, sheets, offices, leader: chairOf(offices, terms, day), writer: mine === undefined ? null : String(mine["id"]) };
}
/** Who holds the first of the club's offices on a day: proposed as the one in the chair, and changed with one press. Offices nobody has put in order propose nobody. */
function chairOf(offices: readonly Row[], terms: readonly Row[], on: string): string | null {
  const all = offices.filter((o) => o["active"] !== false && o["active"] !== 0);
  const placed = all.filter((o) => (num(o["position"]) ?? 0) > 0).sort((a, b) => num(a["position"])! - num(b["position"])!);
  const first = placed[0] ?? (all.length === 1 ? all[0] : undefined);
  const term = terms.find((x) => String(x["office_id"]) === String(first?.["id"]) && String(x["from_on"]).slice(0, 10) <= on && (str(x["to_on"])?.slice(0, 10) ?? "9999") >= on);
  return term === undefined ? null : String(term["person_id"]);
}

export default function Minutes({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const [id = "", at] = (rest ?? "").split("_");
  const read = useRows(() => readMinutes(port, id), [port, id]);
  if (read.status !== "ready") return <NotYet title={t("nav.minutes")} read={read} />;
  const back = () => goStaff("meetings");
  const state = read.value?.evening.meeting["state"];
  if (read.value === null || (state !== "held" && state !== "signed")) return <MeetingPage title={t("nav.minutes")} shown onBack={back}><Empty act={read.value === null ? <Btn onClick={back}>{t("nav.meetings")}</Btn> : <Btn onClick={() => goStaff("meeting", id)}>{t("nav.meeting")}</Btn>}>{t(read.value === null ? "gm.gone" : "gm.p.notYet")}</Empty></MeetingPage>;
  const { sheets } = read.value;
  // Without a number: the sheet that is being written, or the first one.
  const draft = sheets.findIndex((s) => s["state"] !== "signed");
  const no = at === undefined ? (draft >= 0 ? draft : 0) : Math.min(Math.max(0, Number(at) - 1), Math.max(0, sheets.length - 1));
  const sheet = sheets[no];
  return sheet !== undefined && sheet["state"] === "signed" ? <Signed key={no} port={port} id={id} read={read.value} no={no} sheet={sheet} /> : <Draft key={no} port={port} id={id} read={read.value} no={no} sheet={sheet} />;
}

/** One sheet on paper. While it is written, `edit` puts a way in at each item. */
function SheetPaper({ label, blocks, edit, foot }: { label: string; blocks: readonly Block[]; edit?: (no: string) => ReactNode; foot?: ReactNode }) {
  const signs = blocks.filter((b) => b.kind === "sign");
  const groups: Block[][] = [];
  for (const b of blocks) {
    if (b.kind === "sign") continue;
    if (b.kind === "item" || groups.length === 0) groups.push([]);
    groups.at(-1)!.push(b);
  }
  const one = (b: Block, i: number) => (b.kind === "club" ? <p key={i}><b><bdi>{b.text}</bdi></b></p> : b.kind === "title" ? <h2 key={i}><bdi>{b.text}</bdi></h2> : b.kind === "quote" ? <p key={i} className="gm-quote"><bdi>{b.text}</bdi></p> : b.kind === "text" ? <p key={i}><bdi>{b.text}</bdi></p> : null);
  return (
    <Paper label={label}>
      <div className="gm-sheet">
        {groups.map((g, i) => {
          const first = g[0]!;
          if (first.kind !== "item") return <div key={i} className="gm-sheet-top">{g.map(one)}{edit?.("0")}</div>;
          return <section key={i}><b className="no">{first.no}</b><div><h3><bdi>{first.title}</bdi></h3>{g.slice(1).map(one)}{edit?.(first.no)}</div></section>;
        })}
      </div>
      <div className="gm-signs">{signs.map((s, i) => (s.kind === "sign" ? <div key={i}><b><bdi>{s.name}</bdi></b><br />{s.as}</div> : null))}</div>
      {foot}
    </Paper>
  );
}
const NAMES = 62;
/** The list that belongs to the first sheet: everybody whose vote was in the room, by their last name. */
function NamesPaper({ evening: e }: { evening: Evening }) {
  const { t, comma, gap, aside } = useI18n();
  const f = useFormat();
  const day = String(e.meeting["starts_at"]);
  const came = cameIn(e.list).map((r) => {
    const p = e.people.get(String(r["person_id"]));
    const last = str(p?.["last_name"]);
    return { key: String(r["id"]), no: str(r["member_no"]) ?? "–", name: last === null ? (str(p?.["name"]) ?? "–") : lastFirst(last, str(p?.["first_name"]), comma), online: r["here"] === "online", by: idOf(r["votes_through_id"]) === null ? null : (str(e.people.get(idOf(r["votes_through_id"])!)?.["name"]) ?? "–") };
  }).sort((a, b) => byName(a.name, b.name));
  const sheets = inParts(came, NAMES);
  return sheets.map((part, i) => (
    <Paper key={i} label={t("gm.p.list", { day: f.date(day) })}>
      <p><b>{str(e.rules.club["club_name"])}</b></p>
      <h2 className="gm-list-h">{t("gm.p.list", { day: f.date(day) })}</h2>
      {i > 0 ? null : <p>{t("gm.p.listSay", { n: came.length })}{came.some((c) => c.online) ? `${gap}${t("gm.p.listOnline")}` : ""}</p>}
      <ul className="gm-names">{part.map((c) => <li key={c.key}><span>{c.no}</span><span className="grow"><bdi>{c.name}</bdi>{c.by === null ? null : <small>{aside(t("gm.p.through", { name: c.by }))}</small>}</span>{c.online ? <span>o</span> : null}</li>)}</ul>
      <PageOf page={i + 1} of={sheets.length} />
    </Paper>
  ));
}

// ── a sheet that is being written ──
function Draft({ port, id, read, no, sheet }: { port: StaffPort; id: string; read: Read; no: number; sheet: Row | undefined }) {
  const { t, list, gap } = useI18n();
  const f = useFormat();
  const { evening: e, sheets } = read;
  const saving = useSaving();
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [sheetIs, setSheetIs] = useState<"lock" | "who" | null>(null);
  const [printing, setPrinting] = useState(false);
  const who = { leader: idOf(sheet?.["leader_id"]) ?? (sheet === undefined ? read.leader : null), writer: idOf(sheet?.["writer_id"]) ?? (sheet === undefined ? read.writer : null) };
  const draft = str(sheet?.["text"]);
  const on = today(port);
  const words = { t, f, list, gap };
  const w: Written = no === 0 ? write(words, e, draft, who, inForce, traceOf) : writeNext(words, e, draft, no, who, on);
  const blocks = [...w.head, ...w.parts.flatMap((p) => p.blocks), ...w.signs];
  const missing = w.parts.filter((p) => p.missing);
  const nobody = who.leader === null || who.writer === null;
  const first = (person: string | null) => str(e.people.get(person ?? "")?.["first_name"]) ?? "…";
  const title = no === 0 ? t("nav.minutes") : t("gm.p.sheet", { no: no + 1, day: f.date(String(e.meeting["starts_at"])) });
  const may = port.me().can("minutes", "update");
  /** The row is made with the first change, so that looking at the page writes nothing. */
  const row = async (): Promise<Row> => sheet ?? (await startMinutes(port, id, who));
  const note = (item: string, text: string) => void saving.run(async () => {
    const now = await row();
    await keepDraft(port, now, { text: withNote(str(now["text"]), item, text) });
    setOpen(null);
    changed();
  });
  const lockIt = async (signedOn: string) => {
    await lock(port, await row(), toText(blocks), signedOn);
    tell(t("gm.p.lockedNow"));
    changed();
    goStaff("minutes", restOf(id, no + 1));
  };
  const jump = (item: string) => document.getElementById(`gm-note-${item}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  const act = !may ? undefined : missing.length > 0 && no === 0 ? <Next icon="arrow-down" line={missing.length === 1 ? t("gm.p.noResult", { no: missing[0]!.no }) : t("gm.p.noResults", { list: list(missing.map((m) => m.no)) })} onPress={() => jump(missing[0]!.no)}>{t("gm.p.missing", { n: missing.length })}</Next>
    : missing.length > 0 ? <Next icon="arrow-down" line={t("gm.p.emptySheet")} onPress={() => { jump("0"); setTyped(""); setOpen("0"); }}>{t("gm.p.writeSheet")}</Next>
    : nobody ? <Next icon="arrow-down" line={t("gm.p.noSigners")} onPress={() => setSheetIs("who")}>{t("gm.p.setSigners")}</Next>
    : <Next icon="printer" line={t(no === 0 ? "gm.p.printSay" : "gm.p.printOne")} onPress={() => setPrinting(true)}>{t("gm.p.print")}</Next>;
  const locks = may && missing.length === 0 && !nobody ? <Btn wide icon="lock" onClick={() => setSheetIs("lock")}>{t("gm.p.lock")}</Btn> : null;
  const edit = (item: string): ReactNode => {
    const part = w.parts.find((p) => p.no === item);
    if (!may || part === undefined || (no === 0 && item === "0")) return null;
    if (open === item) return (
      <div className="gm-note no-print" id={`gm-note-${item}`}>
        <TextArea label={t(no === 0 ? "gm.p.add" : "gm.p.sheetText")} rows={4} autoFocus value={typed} onChange={(ev) => setTyped(ev.target.value)} />
        <div className="row wrap" style={{ gap: 8 }}><Btn kind="main" busy={saving.busy} onClick={() => note(item, typed)}>{t("common.save")}</Btn><Btn disabled={saving.busy} onClick={() => setOpen(null)}>{t("common.cancel")}</Btn></div>
      </div>
    );
    const start = () => { setTyped(notesOf(draft).get(item) ?? ""); setOpen(item); };
    return (
      <div className="gm-note no-print" id={`gm-note-${item}`}>
        {part.missing && no === 0 ? <p className="bad"><b>{t("gm.p.resultMissing")}</b></p> : null}
        <div className="row wrap" style={{ gap: "2px 14px" }}>
          <Btn kind="quiet" aria-label={t(part.note === null ? "gm.p.addTo" : "gm.p.changeIn", { no: item })} onClick={start}>{t(part.note === null ? "gm.p.add" : "gm.i.change")}</Btn>
          {part.missing && no === 0 ? <><Btn kind="quiet" onClick={() => goStaff("meetingday", restOf(id, Number(item)))}>{t("gm.p.writeResult")}</Btn><Btn kind="quiet" busy={saving.busy} onClick={() => note(item, t("gm.p.notVoted"))}>{t("gm.p.wasNotVoted")}</Btn></> : null}
        </div>
      </div>
    );
  };
  const step = (n: number, text: string, state: "done" | "now" | "later") => <li key={n} className={state} aria-current={state === "now" ? "step" : undefined}>{state === "done" ? <Icon name="check" size={20} /> : <b>{n}</b>}<span>{text}</span></li>;
  const ready = missing.length === 0 && !nobody;
  return (
    <MeetingPage title={title} shown onBack={() => goStaff("meetings")}
      side={<div><h2 className="gm-side-h">{t("gm.p.steps")}</h2><ol className="gm-steps">{step(1, t("gm.p.step1"), ready ? "done" : "now")}{step(2, t("gm.p.step2", { a: first(who.leader), b: first(who.writer) }), ready ? "now" : "later")}{step(3, t("gm.p.step3"), "later")}</ol></div>}
      next={act} more={<>{locks}<p>{t("gm.p.never")}</p></>}>
      <p style={{ fontSize: 19, marginTop: -18 }}>{t(no === 0 ? "gm.p.say" : "gm.p.sheetSay")}</p>
      <Trouble saving={saving} />
      <SheetPaper label={title} blocks={blocks} edit={edit} />
      {may ? <p><Btn icon="pencil" onClick={() => setSheetIs("who")}>{t("gm.p.who")}</Btn></p> : null}
      {sheets.length > 1 ? <Sheets id={id} sheets={sheets} at={no} /> : null}
      <Rule>{t("gm.p.rule")}</Rule>
      {sheetIs === "who" ? <Who people={e.people} who={who} onClose={() => setSheetIs(null)} onSave={async (next) => { if (sheet === undefined) await startMinutes(port, id, next); else await keepDraft(port, sheet, { leader_id: next.leader, writer_id: next.writer }); changed(); }} /> : null}
      {sheetIs === "lock" ? <LockSheet from={no === 0 ? dayOf(port, e.meeting) : (str(sheets[no - 1]?.["signed_on"])?.slice(0, 10) ?? dayOf(port, e.meeting))} on={on} names={[first(who.leader), first(who.writer)]} onClose={() => setSheetIs(null)} onLock={lockIt} /> : null}
      {printing ? <Printing onDone={() => setPrinting(false)}><SheetPaper label={title} blocks={blocks} />{no === 0 ? <NamesPaper evening={e} /> : null}</Printing> : null}
    </MeetingPage>
  );
}
function Who({ people, who, onSave, onClose }: { people: ReadonlyMap<string, Row>; who: { leader: string | null; writer: string | null }; onSave: (who: { leader: string | null; writer: string | null }) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [v, setV] = useState(who);
  return (
    <Ask title={t("gm.p.who")} go={t("common.save")} saving={saving} off={v.leader === null || v.writer === null} onGo={() => void saving.run(async () => { await onSave(v); onClose(); })} onClose={onClose}>
      {(["leader", "writer"] as const).map((k) => (v[k] === null ? <FindSomebody key={k} people={people} label={t(k === "leader" ? "gm.p.whoLed" : "gm.p.whoWrote")} onPick={(p) => setV((x) => ({ ...x, [k]: String(p["id"]) }))} /> : (
        <div key={k}><p className="lbl">{t(k === "leader" ? "gm.p.whoLed" : "gm.p.whoWrote")}</p><p className="row"><b className="grow"><bdi>{str(people.get(v[k])?.["name"])}</bdi></b><Btn kind="quiet" onClick={() => setV((x) => ({ ...x, [k]: null }))}>{t("gm.somebodyElse")}</Btn></p></div>
      )))}
    </Ask>
  );
}
function LockSheet({ from, on, names, onLock, onClose }: { from: string; on: string; names: readonly string[]; onLock: (day: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [day, setDay] = useState(on);
  return (
    <Ask title={t("gm.p.lock")} go={t("gm.p.lockGo")} saving={saving} off={day < from || day > on} onGo={() => void saving.run(async () => { await onLock(day); onClose(); })} onClose={onClose}>
      <p>{t("gm.p.lockSay", { a: names[0]!, b: names[1]! })}</p>
      <TextField label={t("gm.p.signedOn")} type="date" min={from} max={on} value={day} onChange={(ev) => setDay(ev.target.value)} />
    </Ask>
  );
}

// ── signed ──
function Sheets({ id, sheets, at }: { id: string; sheets: readonly Row[]; at: number }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div>
      <h2 className="gm-side-h">{t("gm.p.sheets", { n: sheets.length })}</h2>
      <ul className="gm-sheets">{sheets.map((s, i) => <li key={String(s["id"])}><button type="button" aria-current={i === at ? "true" : undefined} onClick={() => goStaff("minutes", restOf(id, i + 1))}><b>{i === 0 ? t("nav.minutes") : t("gm.p.sheetNo", { no: i + 1 })}</b><br /><span className="mut">{s["state"] === "signed" ? t("gm.p.signedAt", { day: f.dayYear(String(s["signed_on"])) }) : t("minutes.draft")}</span></button></li>)}</ul>
    </div>
  );
}
function Signed({ port, id, read, no, sheet }: { port: StaffPort; id: string; read: Read; no: number; sheet: Row }) {
  const { t, list, gap } = useI18n();
  const f = useFormat();
  const { evening: e, sheets, offices } = read;
  const saving = useSaving();
  const [printing, setPrinting] = useState(false);
  const wide = useWide();
  const open = sheets.some((s) => s["state"] !== "signed");
  const may = port.me().can("minutes", "create");
  const signed = sheets.filter((s) => s["state"] === "signed");
  const title = no === 0 ? t("gm.p.of", { day: f.date(String(e.meeting["starts_at"])) }) : t("gm.p.sheet", { no: no + 1, day: f.date(String(e.meeting["starts_at"])) });
  // Signed, but the line broke before the meeting was shut and the offices were filled.
  const half = e.meeting["state"] === "held";
  const won = inForce(e.results).filter((r) => passedIn(r));
  const item = (r: Row) => e.items.find((i) => String(i["id"]) === String(r["agenda_item_id"]));
  const board = won.filter((r) => yes(r["accepted"]) && offices.some((o) => String(o["id"]) === String(item(r)?.["office_id"]) && yes(o["board_member"])));
  const statutes = won.some((r) => item(r)?.["kind"] === "statutes");
  const more = () => void saving.run(async () => { await nextSheet(port, sheets.at(-1)!); changed(); goStaff("minutes", restOf(id, sheets.length + 1)); });
  const print = <Btn wide icon="printer" onClick={() => setPrinting(true)}>{t(signed.length > 1 ? "gm.p.printAll" : "gm.p.print", { n: signed.length })}</Btn>;
  return (
    <MeetingPage title={title} shown onBack={() => goStaff("meetings")} actions={wide ? <Chip icon="lock">{t("gm.p.signedLocked")}</Chip> : undefined} side={<Sheets id={id} sheets={sheets} at={no} />}
      next={half && may ? <Next busy={saving.busy} line={t("gm.p.halfSay")} onPress={() => void saving.run(async () => { await finish(port, id); changed(); })}>{t("gm.p.half")}</Next> : undefined} more={<>{print}{may && !open ? <Btn wide icon="plus" busy={saving.busy} onClick={more}>{t(sheets.length > 1 ? "gm.p.another" : "gm.p.second")}</Btn> : null}</>}>
      <Trouble saving={saving} />
      {wide ? null : <p><Chip icon="lock">{t("gm.p.signedLocked")}</Chip></p>}
      {no === 0 && (board.length > 0 || statutes) ? <Say tone="info" icon="landmark" title={t("gm.p.register")}>{[board.length > 0 ? t("gm.p.registerBoard", { names: list(board.map((r) => str(e.people.get(String(r["elected_id"]))?.["name"]) ?? "–")) }) : null, statutes ? t("gm.p.registerStatutes") : null, t("gm.noAdvice")].filter((x) => x !== null).join(gap)}</Say> : null}
      <SheetPaper label={title} blocks={fromText(str(sheet["text"]) ?? "")} />
      {no === 0 && e.list.length === 0 ? <p className="mut">{t("gm.p.listGone")}</p> : null}
      {no === 0 && e.list.length > 0 ? <Sect small title={t("gm.p.list", { day: f.date(String(e.meeting["starts_at"])) })}><p className="rule" style={{ paddingTop: 12 }}>{t("gm.p.listKept", { n: cameIn(e.list).length })}</p></Sect> : null}
      {printing ? <Printing onDone={() => setPrinting(false)}>{signed.map((s, i) => <SheetPaper key={i} label={title} blocks={fromText(str(s["text"]) ?? "")} foot={<p className="gm-page mut">{t("gm.p.signedAt", { day: f.dayYear(String(s["signed_on"])) })}</p>} />)}<NamesPaper evening={e} /></Printing> : null}
    </MeetingPage>
  );
}
