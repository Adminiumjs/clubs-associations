/**
 * The door. Three letters of a name, one press, and the number goes up. What is pressed counts on this phone at once and is
 * sent when there is a connection. Whose vote somebody else casts, a parent or somebody with a written word, is seen in the row.
 */
import { useRef, useState, type ReactNode } from "react";

import { Day, Next, Patch, Shirt } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Icon, IconBtn, Say, TextArea } from "../../components/ui.tsx";
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";

import { begin, bringUpToDate, changedSince, dayOf, everybody, voteByHand, type Changed } from "../../staff/ports/meetings.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Sect } from "../money/parts.tsx";
import { quorumOf } from "./logic/count.ts";
import { comes, freeProxy, gives, heldBy, isThere, leaves, mayGive, mayHold, never, parentComes, parentLeaves, takesBack, votesHere, votesIn, votesOf, type Seat } from "./logic/door.ts";
import { restOf, type DayProps } from "./MeetingDay.tsx";
import { Ask, inParts, ListPaper, MeetingPage, plain, Printing, Trouble } from "./parts.tsx";

export function Door({ port, desk, state, evening, id, top, early }: DayProps & { top: ReactNode; early: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { rules, meeting, people } = evening;
  const seats = desk.seats(state);
  const saving = useSaving();
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [all, setAll] = useState(false);
  const [gone, setGone] = useState<{ id: string; at: string } | null>(null);
  const [came, setCame] = useState<string | null>(null);
  const [paper, setPaper] = useState(false);
  const [sheet, setSheet] = useState<{ give: Seat } | { hand: Seat } | null>(null);
  const now = () => new Date(port.now()).toISOString();
  const here = votesHere(seats);
  const online = votesIn(seats, "online");
  const mute = seats.filter((s) => s.here !== "no" && !s.votes && (!s.young || s.came !== null)).length;
  const need = quorumOf(rules.vote.quorum, votesOf(seats));
  const both = meeting["way"] !== "hall";
  const nameOf = (person: string | null) => str(people.get(person ?? "")?.["name"]) ?? "–";
  const started = str(meeting["began_at"]) !== null || evening.results.length > 0;
  const due = Date.parse(String(meeting["starts_at"])) <= port.now();
  const first = nextOpen(evening);

  const words = plain(typed).split(/\s+/).filter((w) => w !== "");
  const looking = typed.trim().length >= 2 || /^\d+$/.test(typed.trim());
  // The beginning of a name, first or last: "bra" is Brandt, and not every Ibrahim.
  const fits = (s: Seat, w: string) => plain([s.name, ...(s.young ? s.parents.map(nameOf) : [])].join(" ")).split(/[\s-]+/).some((part) => part.startsWith(w));
  /** Found by the name of a parent: they stand below whoever has the name themselves. */
  const byParent = (s: Seat) => !words.every((w) => plain(s.name).split(/[\s-]+/).some((part) => part.startsWith(w)));
  const found = !looking ? [] : seats.filter((s) => (/^\d+$/.test(typed.trim()) ? s.no === typed.trim() : words.every((w) => fits(s, w)))).sort((a, b) => Number(byParent(a)) - Number(byParent(b)) || a.name.localeCompare(b.name));
  const done = () => {
    setTyped("");
    field.current?.focus();
  };
  const enter = (s: Seat, where: "hall" | "online") => {
    desk.press(comes(seats, s, where, now()));
    setCame(s.id);
    setGone(null);
    done();
  };
  const go = (s: Seat) => {
    const at = now();
    desk.press(s.young && s.came === null ? [parentLeaves(s, at)] : leaves(seats, s, at));
    setGone({ id: s.id, at });
    setCame(null);
  };
  const parent = (s: Seat, who: string) => {
    const own = seats.find((x) => x.person === who);
    const where = own !== undefined && own.here !== "no" ? own.here : meeting["way"] === "online" ? "online" : "hall";
    // "Is here" is said of the parent: a member themselves, they are counted with the same press.
    desk.press([...(own === undefined || own.here !== "no" || own.votes ? [] : comes(seats, own, where, now())), parentComes(s, who, where, now())]);
    setGone(null);
    done();
  };
  /** What stands under a name: since when, and in whose hand the vote is. */
  const under = (s: Seat): ReactNode => {
    const parts: ReactNode[] = [];
    if (s.votes && s.through !== null && s.through !== s.person) parts.push(rich(s.proxy === null ? "gm.d.parentVotes" : "gm.d.proxyVotes", { name: nameOf(s.through) }));
    else if (s.here !== "no") parts.push(<>{t(s.here === "online" ? "gm.d.onlineSince" : "gm.d.since", { time: s.came === null ? "" : f.time(s.came) })}</>);
    else if (s.left !== null) parts.push(t("gm.d.leftAt", { time: f.time(s.left) }));
    if (!s.vote) parts.push(<span className="bad">{s.why === null ? t("gm.d.noVote") : t(`gm.d.no.${s.why as "kind" | "age" | "owes"}`)}</span>);
    const hands = heldBy(seats, s.person).filter((h) => h.votes).length;
    if (hands > 0) parts.push(t("gm.d.alsoFor", { n: hands }));
    return parts.length === 0 ? null : parts.map((p, i) => <span key={i}>{i === 0 ? null : ", "}{p}</span>);
  };
  const row = (s: Seat, one: boolean): ReactNode => {
    const inIt = s.here !== "no";
    const minors = came === s.id && rules.vote.parents === true ? seats.filter((c) => c.young && c.vote && !c.votes && c.parents.includes(s.person)) : [];
    return (
      <li key={s.id} className="gm-seat">
        <Patch no={s.no} />
        <div className="who"><b><bdi>{s.name}</bdi></b>{under(s) === null ? null : <p className="mut">{under(s)}</p>}</div>
        <div className="do">
          {s.votes && s.through !== null && s.through !== s.person ? <Btn onClick={() => desk.press([takesBack(s, now())])}>{t(s.proxy === null ? "gm.d.childNot" : "gm.d.takeBack")}</Btn>
            : inIt && isThere(s) ? <><Btn onClick={() => go(s)}>{t("gm.d.leaves")}</Btn><IconBtn quiet icon="undo-2" label={t("gm.d.mistake", { name: s.name })} onClick={() => { desk.press(never(seats, s, now())); setCame(null); }} /></>
            : s.young && s.vote ? s.parents.length === 0 ? <span className="mut">{t("gm.d.noParent")}</span> : s.parents.map((p) => <Btn key={p} icon="check" onClick={() => parent(s, p)}>{t("gm.d.parentHere", { name: nameOf(p) })}</Btn>)
            : <>
              {one && meeting["way"] !== "online" ? <Next slim icon="check" onPress={() => enter(s, "hall")}>{t(s.left === null ? "gm.d.here" : "gm.d.isBack")}</Next> : meeting["way"] === "online" ? null : <Btn icon="check" onClick={() => enter(s, "hall")}>{t(s.left === null ? "gm.d.here" : "gm.d.isBack")}</Btn>}
              {both ? <Btn icon="globe" onClick={() => enter(s, "online")}>{t("gm.d.online")}</Btn> : null}
              {rules.full && rules.vote.proxies > 0 && mayGive(s) ? <Btn onClick={() => setSheet({ give: s })}>{t("gm.d.give")}</Btn> : null}
            </>}
          {!s.vote ? <Btn kind="quiet" onClick={() => setSheet({ hand: s })}>{t("gm.d.byHand")}</Btn> : null}
        </div>
        {minors.length === 0 ? null : <div className="kids">{minors.map((c) => <Btn key={c.id} icon="plus" onClick={() => desk.press([parentComes(c, s.person, s.here === "no" ? "hall" : s.here, now())])}>{t("gm.d.votesFor", { name: c.name })}</Btn>)}</div>}
      </li>
    );
  };
  const there = seats.filter((s) => isThere(s) && s.came !== null).sort((a, b) => String(b.came).localeCompare(String(a.came)));
  const left = gone === null ? undefined : seats.find((s) => s.id === gone.id && s.here === "no");
  const start = () => void saving.run(async () => {
    await begin(port, rules, meeting);
    changed();
    goStaff("meetingday", restOf(id, first));
  });
  const to = started ? t("gm.d.toItem", { n: first }) : t("gm.d.begin");
  const print = <Btn wide icon="printer" onClick={() => setPaper(true)}>{t("gm.d.print")}</Btn>;
  const begins = early ? undefined : due && !started ? <Next busy={saving.busy} line={t("gm.d.itIs", { time: f.time(now()) })} onPress={start}>{to}</Next> : <Btn wide icon="arrow-right" busy={saving.busy} onClick={start}>{to}</Btn>;
  return (
    <MeetingPage title={str(meeting["title"]) ?? t("nav.meetingday")} onBack={() => goStaff("meeting", id)} top={top} next={begins} more={print}>
      <Trouble saving={saving} />
      <div className="gm-count">
        <Shirt name={t("gm.d.votesHere")} no={String(here)} size={230} hollow={here === 0} />
        <span className="of">{t("gm.d.of", { n: votesOf(seats) })}</span>
        <p>{both ? t("gm.d.split", { hall: here - online, online }) : t("gm.d.inHall", { n: here })}{mute > 0 ? `, ${t("gm.d.mute", { n: mute })}` : ""}</p>
        {need === null ? null : <p className="row" style={{ gap: 8 }}><Icon name={here >= need ? "check" : "circle-alert"} size={20} /><span className={here >= need ? undefined : "bad"}>{t(here >= need ? "gm.d.enough" : "gm.d.tooFew", { n: need })}</span></p>}
      </div>
      {early ? null : <Fresh port={port} evening={evening} />}
      {early ? null : (
        <>
          <label className="gm-find"><Icon name="search" size={24} /><span className="gm-vh">{t("gm.d.find")}</span><input ref={field} type="search" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={t("gm.d.find")} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          {left === undefined ? null : (
            <Say tone="info" icon="log-out" act={<Btn onClick={() => { desk.press(comes(seats, left, "hall", now())); setGone(null); }}>{t("gm.d.isBack")}</Btn>}>{rich("gm.d.leftSay", { name: <b>{left.name}</b>, time: <Day>{f.time(gone!.at)}</Day>, n: here })}</Say>
          )}
          {looking ? (
            <Sect title={found.length === 0 ? t("gm.d.foundNone") : t("gm.d.found", { n: found.length })}><ul className="gm-seats rule">{found.slice(0, 8).map((s) => row(s, found.length === 1))}</ul>{found.length === 0 ? <p className="mut" style={{ paddingTop: 12 }} role="status">{t("gm.d.nobody")}</p> : found.length > 8 ? <p className="mut" style={{ paddingTop: 10 }}>{t("gm.andMore", { n: found.length - 8 })}</p> : null}</Sect>
          ) : there.length > 0 ? (
            <Sect title={t(all ? "gm.d.allHere" : "gm.d.last")} right={there.length > 5 ? <Btn kind="quiet" onClick={() => setAll(!all)}>{t(all ? "gm.d.fewer" : "gm.showAll", { n: there.length })}</Btn> : undefined}><ul className="gm-seats rule">{(all ? there : there.slice(0, 5)).map((s) => row(s, false))}</ul></Sect>
          ) : null}
        </>
      )}
      {sheet === null ? null : "give" in sheet ? <Give seat={sheet.give} seats={seats} most={rules.vote.proxies} onClose={() => setSheet(null)} onPick={(holder, no) => { desk.press([gives(sheet.give, holder, no, now())]); setSheet(null); done(); }} />
        : <ByHand seat={sheet.hand} onClose={() => setSheet(null)} onSave={async (note) => { if (!(await desk.settled())) throw new TypeError("offline"); await voteByHand(port, rules, sheet.hand.id, true, note); changed(); }} />}
      {paper ? <Printing onDone={() => setPaper(false)}><ListPaper sign size={25} label={t("gm.d.print")} club={str(rules.club["club_name"]) ?? ""} title={t("gm.d.paper", { title: str(meeting["title"]) ?? "" })} say={`${f.when(String(meeting["starts_at"]))}${str(meeting["place"]) === null ? "" : `, ${str(meeting["place"])!}`}`} heads={[t("gm.h.no"), t("gm.h.name"), t("gm.h.vote"), t("gm.h.sign")]} rows={[...seats].sort((a, b) => a.name.split(" ").at(-1)!.localeCompare(b.name.split(" ").at(-1)!) || a.name.localeCompare(b.name)).map((s) => ({ key: s.id, cells: [s.no, <b key="n">{s.name}</b>, !s.vote ? t("gm.h.none") : s.young ? t("gm.h.parent", { names: s.parents.map(nameOf).join(", ") || "–" }) : t("gm.h.own"), ""] }))} /></Printing> : null}
    </MeetingPage>
  );
}
/** The item the evening goes on with: the first one after the last that has a result. */
export function nextOpen(e: DayProps["evening"]): number {
  const done = new Set(e.results.map((r) => String(r["agenda_item_id"])));
  const last = Math.max(0, ...e.items.filter((i) => done.has(String(i["id"]))).map((i) => num(i["position"]) ?? 0));
  return e.items.map((i) => num(i["position"]) ?? 0).find((p) => p > last) ?? num(e.items.at(-1)?.["position"]) ?? 1;
}

/** Who joined, left or came of age since the invitation: put right before the first vote, seen by whoever presses it. */
function Fresh({ port, evening }: Pick<DayProps, "port" | "evening">) {
  const { t, list } = useI18n();
  const saving = useSaving();
  const version = useStaff((s) => s.version);
  const { rules, meeting, people } = evening;
  const read = useAsync(() => everybody(port, rules), [port, version, String(meeting["id"])]);
  if (read.status !== "ready") return null;
  const news = changedSince(read.value, rules, evening.list, dayOf(port, meeting));
  if (news.length === 0) return null;
  const names = (what: Changed["what"]) => news.filter((n) => n.what === what).map((n) => str(people.get(String(n.member["person_id"]))?.["name"]) ?? "–");
  const apply = () => void saving.run(async () => { for (const part of inParts(news, 200)) await bringUpToDate(port, rules, String(meeting["id"]), part); changed(); });
  return (
    <>
      <Trouble saving={saving} />
      <Say tone="warn" icon="users-round" title={t("gm.d.fresh", { n: news.length })} act={<Btn busy={saving.busy} icon="check" onClick={apply}>{t("gm.d.freshGo")}</Btn>}>
        {(["joined", "left", "gained", "lost"] as const).map((what) => { const all = names(what); return all.length === 0 ? null : <span key={what} style={{ display: "block" }}>{t(`gm.d.fresh.${what}`, { names: list(all.slice(0, 4)) })}{all.length > 4 ? ` ${t("gm.andMore", { n: all.length - 4 })}` : ""}</span>; })}
      </Say>
    </>
  );
}
function Give({ seat, seats, most, onPick, onClose }: { seat: Seat; seats: readonly Seat[]; most: number; onPick: (holder: Seat, no: number) => void; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [typed, setTyped] = useState("");
  const [to, setTo] = useState<Seat | null>(null);
  const list = typed.trim().length < 2 ? [] : seats.filter((s) => mayHold(s) && s.id !== seat.id && plain(`${s.name} ${s.no}`).includes(plain(typed.trim()))).slice(0, 6);
  const free = to === null ? null : freeProxy(seats, to.person, most);
  return (
    <Ask title={t("gm.d.giveTitle", { name: seat.name })} go={t("gm.d.giveGo")} saving={saving} off={free === null} onGo={() => { if (to !== null && free !== null) onPick(to, free); }} onClose={onClose}>
      <p>{t("gm.d.giveSay", { n: most })}</p>
      {to !== null ? <p className="row"><b className="grow"><bdi>{to.name}</bdi></b><Btn kind="quiet" onClick={() => setTo(null)}>{t("gm.somebodyElse")}</Btn></p> : (
        <>
          <label className="gm-find small"><Icon name="search" size={22} /><span className="gm-vh">{t("gm.d.giveTo")}</span><input type="search" autoComplete="off" placeholder={t("gm.d.giveTo")} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          <ul className="rows">{list.map((s) => { const full = freeProxy(seats, s.person, most) === null; return <li key={s.id} className="row"><Patch small no={s.no} /><span className="grow"><b><bdi>{s.name}</bdi></b>{full ? <><br /><span className="mut">{t("gm.d.giveFull")}</span></> : null}</span><Btn disabled={full} onClick={() => setTo(s)}>{t("gm.find.take")}</Btn></li>; })}</ul>
          {typed.trim().length >= 2 && list.length === 0 ? <p className="mut" role="status">{t("gm.d.giveNobody")}</p> : null}
        </>
      )}
    </Ask>
  );
}
function ByHand({ seat, onSave, onClose }: { seat: Seat; onSave: (note: string) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [note, setNote] = useState("");
  return (
    <Ask title={t("gm.d.handTitle", { name: seat.name })} go={t("gm.d.handGo")} saving={saving} off={note.trim() === ""} onGo={() => void saving.run(async () => { await onSave(note.trim()); onClose(); })} onClose={onClose}>
      <p>{seat.why === null ? null : `${t(`gm.d.no.${seat.why as "kind" | "age" | "owes"}`)}. `}{t("gm.d.handSay")}</p>
      <TextArea label={t("gm.d.handWhy")} hint={t("gm.d.handHint")} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
    </Ask>
  );
}
