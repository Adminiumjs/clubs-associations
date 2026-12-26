/** One application: what was typed, who is known already, and what one press makes of it. */
import { useRef, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Dep, Facts, Next, Patch, PhotoAnswers, StateChip } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon, Say, TextArea, Tick } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addMonths } from "../../sepa/index.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { accept, alike, applicantAmong, applicants, groupFor, isHere, isShutOut, listOf, nameOf, refuse, startedOn, type Register } from "../../staff/ports/office.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { activeOf, Line, Office, Part, registerOf, To, ToBtn, Trouble } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
interface Asked { all: Register; application: Row; list: Row[]; slots: Row[]; /** Links to a child that were ended by hand. */ shut: Row[]; started: Record<string, { person: Row; member?: Row }> }
type Known = { person: Row; member?: Row } | "other";

export default function Application({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async (): Promise<Asked | null> => {
    const application = await port.row("applications", rest ?? "0");
    if (application === null) return null;
    const [all, shut, list, slots] = await Promise.all([registerOf(port, version), port.rows("guardian_links", { where: [{ column: "state", op: "eq", value: "ended" }] }), applicants(port, String(application["id"])), port.has("sport") && port.me().can("training_slots", "read") ? port.rows("training_slots") : []]);
    return { all, application, list, slots, shut: shut.filter(isShutOut), started: application["state"] === "new" ? await startedOn(port, application, list) : {} };
  }, [port, version, rest]));
  const back = () => goStaff("applications");
  if (read.status === "loading") return <Office title={t("nav.applications")} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("nav.applications")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  if (read.value === null) return <Office title={t("nav.applications")} onBack={back}><div className="rule col" style={{ paddingTop: 18 }}><p>{t("office.app.nobody")}</p><p><ToBtn view="applications">{t("office.app.all")}</ToBtn></p></div></Office>;
  return <One key={String(read.value.application["id"])} port={port} asked={read.value} back={back} />;
}

function One({ port, asked: { all, application, list, slots, shut, started }, back }: { port: StaffPort; asked: Asked; back: () => void }) {
  const { t, list: say, locale, gap, comma, quote } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [known, setKnown] = useState<Record<string, Known>>({});
  const [moves, setMoves] = useState<ReadonlySet<string>>(new Set());
  const [refusing, setRefusing] = useState(false);
  const [line, setLine] = useState("");
  const [done, setDone] = useState<Row[] | null>(null);
  const questions = useRef<HTMLDivElement>(null);
  const on = today(port);
  const id = String(application["id"]);
  const applicant = applicantAmong(application, list);
  const name = nameOf(application);
  const first = str(application["first_name"]) ?? name;
  const others = list.filter((p) => p !== applicant);
  const child = (p: Row) => day(p["born_on"]) !== null && ageOn(day(p["born_on"])!, on) < 18;
  const mail = str(application["email"])?.toLowerCase() ?? null;

  // ── whom the club knows already ──
  const memberOf = (person: Row): Row | undefined => all.members.filter((m) => m["person_id"] === person["id"]).sort((a, b) => Number(isHere(b)) - Number(isHere(a)) || Number(b["id"]) - Number(a["id"]))[0];
  const candidates = (key: string, who: { first_name?: unknown; last_name?: unknown; born_on?: unknown }, byMail: boolean): Row[] => {
    if (started[key] !== undefined) return [];
    const same = alike(all, who);
    const mailed = byMail && mail !== null ? [...all.people.values()].filter((p) => str(p["sign_in_email"])?.toLowerCase() === mail && str(p["last_name"])?.toLowerCase() === str(who.last_name)?.toLowerCase()) : [];
    return [...new Set([...same, ...mailed])];
  };
  const asks = [...list.map((p) => ({ key: String(p["id"]), who: p, byMail: p === applicant })), ...(applicant === undefined && name !== "" ? [{ key: "applicant", who: application, byMail: true }] : []), ...(application["payer_is"] === "other" ? [{ key: "payer", who: { last_name: application["payer_name"] }, byMail: false }] : [])]
    .flatMap(({ key, who, byMail }) => candidates(key, who, byMail).slice(0, 1).map((person) => ({ key, who, person })));
  // Whoever filled it in may have been shut out of a child's page: this form doesn't open it again, and the office is told.
  const isIt = (key: string): string[] => { const k = known[key]; return k === "other" ? [] : k !== undefined ? [String(k.person["id"])] : started[key] !== undefined ? [String(started[key].person["id"])] : asks.filter((q) => q.key === key).map((q) => String(q.person["id"])); };
  const by = isIt(applicant === undefined ? "applicant" : String(applicant["id"]));
  const barred = list.filter((p) => p !== applicant).flatMap((p) => shut.filter((g) => by.includes(String(g["guardian_id"])) && isIt(String(p["id"])).includes(String(g["person_id"]))).map((g) => ({ p, g })));
  const stays = barred.map(({ p, g }) => <Say key={String(g["id"])} tone="warn" icon="circle-alert">{t("office.app.shut", { name, child: str(p["first_name"]) ?? nameOf(p), day: f.dayYear(f.dayOf(String(g["ended_at"]))) })}</Say>);
  const open = asks.filter((q) => known[q.key] === undefined);

  const groups = Object.fromEntries(list.map((p) => [String(p["id"]), port.has("sport") ? listOf(p["departments_wanted"]).flatMap((d) => groupFor(activeOf(all.groups.values()), d, p["born_on"]) ?? []) : []])) as Record<string, Row[]>;
  const weekdays = (group: Row) => say(slots.filter((s) => s["group_id"] === group["id"] && yes(s["active"]) && (day(s["to_on"]) ?? "9999") >= on).map((s) => weekdayText(locale, addDays("2027-03-01", Math.max(0, WEEK.indexOf(String(s["weekday"])))), "long")));
  const kind = String(activeOf(all.kinds.values())[0]?.["id"] ?? "");
  const take = () => void saving.run(async () => {
    const found = Object.fromEntries(Object.entries(known).flatMap(([key, k]) => (k === "other" ? [] : [[key, k] as const])));
    const { members } = await accept(port, application, kind, found, { moves, groups: Object.fromEntries(Object.entries(groups).map(([key, g]) => [key, g.map((x) => String(x["id"]))])) });
    setDone(members);
    changed();
  });
  const names = say(list.map((p) => str(p["first_name"]) ?? nameOf(p)));
  const title = name === "" ? t("office.app.one", { no: String(application["number_seq"] ?? id) }) : others.length === 0 ? t("office.app.title", { name }) : t(others.every(child) ? "office.app.titleChildren" : "office.app.titleOthers", { name, n: others.length });
  const placeWords = (p: Row) => {
    const mine = groups[String(p["id"])] ?? [];
    return listOf(p["departments_wanted"]).map((d) => {
      const [department, group] = [all.departments.get(d), mine.find((g) => String(g["department_id"]) === d)];
      return department === undefined ? null : <span key={d} className="row wrap" style={{ gap: 8 }}><Dep department={department} />{group === undefined ? null : <span className="mut">{say([str(group["name"]) ?? "", weekdays(group)].filter((x) => x !== ""))}</span>}</span>;
    });
  };

  // ── taken in, just now ──
  if (done !== null)
    return (
      <Office title={<span className="row" style={{ gap: 14 }}><Icon name="check" size={40} /><span>{t("office.app.done", { n: done.length, names })}</span></span>} onBack={back} act={<ToBtn wide view="today">{t("office.app.toToday")}</ToBtn>}>
        <ul className="rule rows">
          {done.map((m, i) => <li key={String(m["id"])} className="row wrap"><Patch no={m["number_seq"]} /><span className="grow"><To view="member" rest={String(m["id"])} className="o-link"><b style={{ fontSize: 19 }}>{list[i] === undefined ? "" : nameOf(list[i])}</b></To>{list[i] === undefined ? null : placeWords(list[i]!)}</span><span className="mut">{t("office.app.from", { day: f.day(day(m["joined_on"])!) })}</span></li>)}
        </ul>
        <p>{mail === null ? t("office.app.noMail") : t("office.app.mailed", { name: first, n: done.length })}</p>
        {stays}
        {others.some(child) && mail !== null && stays.length === 0 ? <Line icon="eye">{t("office.app.check", { name: first })}</Line> : null}
      </Office>
    );
  // ── the refusal, with one line ──
  if (refusing)
    return (
      <Office title={t("office.app.refuseTitle")} onBack={() => setRefusing(false)}>
        <form className="o-form" onSubmit={(e) => { e.preventDefault(); void saving.run(async () => { await refuse(port, id, line); setRefusing(false); changed(); }); }}>
          <TextArea label={t("office.app.line", { name: first })} maxLength={400} rows={4} value={line} onChange={(e) => setLine(e.target.value)} />
          <p>{mail === null ? t("office.app.refuseNoMail") : t("office.app.refuseSay", { name: first })}{gap}{t("office.app.refuseKept", { day: f.date(addMonths(on, 6)) })}</p>
          <Trouble saving={saving} />
          <div className="row wrap"><Btn kind="main" type="submit" busy={saving.busy}>{t(line.trim() === "" ? "office.app.refuseGo" : "office.app.refuseLine")}</Btn><Btn onClick={() => setRefusing(false)}>{t("office.notNow")}</Btn></div>
        </form>
      </Office>
    );

  const isNew = application["state"] === "new";
  const makes = [
    t("office.app.makesPeople", { n: list.length + (applicant === undefined && name !== "" ? 1 : 0) + (application["payer_is"] === "other" ? 1 : 0) }),
    t("office.app.makesMembers", { n: list.length, names }),
    ...(list.length > 1 || applicant === undefined ? [t("office.app.makesHome", { name: application["payer_is"] === "other" ? (str(application["payer_name"]) ?? "") : first })] : []),
    ...(yes(application["mandate_wanted"]) ? [t("office.app.makesMandate")] : []),
    ...(Object.values(groups).flat().length > 0 ? [t("office.app.makesPlaces", { n: Object.values(groups).flat().length })] : []),
  ];
  return (
    <Office
      title={title}
      say={<>{t("office.app.sent", { day: f.dayYear(f.dayOf(String(application["typed_at"] ?? application["created_at"]))), time: f.time(String(application["typed_at"] ?? application["created_at"])) })}{gap}{day(application["wanted_from"]) === null ? null : t("office.app.wanted", { day: f.dayYear(day(application["wanted_from"])!) })}</>}
      note={isNew ? undefined : <><StateChip of="applications" state={application["state"]} />{str(application["member_numbers"]) === null ? null : <span>{t("office.app.numbers", { list: str(application["member_numbers"])! })}</span>}</>}
      onBack={back}
      side={isNew ? <Part title={t("office.app.makes")} small><ul className="rows">{makes.map((m) => <li key={m}>{m}</li>)}</ul></Part> : undefined}
      act={isNew ? <>
        {list.length === 0 ? null : open.length > 0 ? <Next icon="arrow-down" line={t("office.app.before")} onPress={() => { questions.current?.querySelector<HTMLElement>(".say button")?.focus(); questions.current?.querySelector(".say")?.scrollIntoView({ block: "center" }); }}>{t("office.app.questions", { n: open.length })}</Next>
          : <Next busy={saving.busy} line={mail === null ? t("office.app.noMail") : t("office.app.gets", { name: first, n: list.length })} onPress={take}>{t("office.app.take")}</Next>}
        <Btn wide disabled={saving.busy} onClick={() => setRefusing(true)}>{t("office.app.refuse")}</Btn>
        <Trouble saving={saving} onRetry={take} />
      </> : undefined}
    >
      {isNew ? stays : null}
      {isNew ? barred.map(({ p }) => {
        const [key, child] = [String(p["id"]), str(p["first_name"]) ?? nameOf(p)];
        return <Tick key={key} on={moves.has(key)} onChange={(on) => setMoves((was) => { const now = new Set(was); if (on) now.add(key); else now.delete(key); return now; })} label={t("office.app.shutMoves", { child, name })} sub={t("office.app.shutKeeps", { child })} />;
      }) : null}
      <div ref={questions} className="rule">
        {Object.keys(started).length > 0 && isNew ? <div style={{ paddingTop: 16 }}><Say tone="info" icon="hourglass" title={t("office.app.broke")}>{t("office.app.brokeSub")}</Say></div> : null}
        {list.length === 0 ? <p style={{ paddingTop: 16 }}>{t(isNew ? "office.app.noPeople" : "office.app.emptiedSub")}</p> : null}
        {list.map((p, i) => (
          <div key={String(p["id"])} className={i === 0 ? "col" : "li col"} style={{ paddingBlock: 16 }}>
            <div className="o-who">
              <div className="col" style={{ gap: 6 }}>
                <h3 style={{ fontSize: 23 }}><bdi>{nameOf(p)}</bdi></h3>
                <p>{say([...(day(p["born_on"]) === null ? [] : [t("office.app.born", { day: f.date(day(p["born_on"])!) })]), ...(["female", "male", "diverse"].includes(String(p["gender"])) ? [t(`office.app.gender.${String(p["gender"]) as "female"}`)] : []), ...(all.kinds.size > 1 && str(p["kind_id"]) !== null ? [str(all.kinds.get(String(p["kind_id"]))?.["name"]) ?? ""] : [])])}</p>
                {placeWords(p)}
              </div>
              <PhotoAnswers member={Object.fromEntries(listOf(p["consents"]).map((c) => [c, true]))} />
            </div>
            <Question asks={asks} at={String(p["id"])} known={known} memberOf={memberOf} onAnswer={(key, k) => setKnown((was) => { const next = { ...was }; if (k === null) delete next[key]; else next[key] = k; return next; })} />
          </div>
        ))}
        {["applicant", "payer"].map((key) => asks.some((q) => q.key === key) ? <div key={key} className="li" style={{ paddingBlock: 16 }}><Question asks={asks} at={key} known={known} memberOf={memberOf} onAnswer={(k, v) => setKnown((was) => { const next = { ...was }; if (v === null) delete next[k]; else next[k] = v; return next; })} /></div> : null)}
      </div>
      {name === "" ? null : (
        <Part title={others.length > 0 && others.every(child) ? t("office.app.parentOf", { name: first }) : first}>
          <Facts rows={[
            [t("office.home.address"), <bdi key="a">{[str(application["street"]), [str(application["zip"]), str(application["town"])].filter((x) => x !== null).join(" ")].filter((x) => x !== null && x !== "").join(comma) || "–"}</bdi>],
            [t("office.f.mail"), mail === null ? "–" : <a key="m" href={`mailto:${mail}`}><b><bdi>{mail}</bdi></b></a>],
            [t("office.f.phone"), <bdi key="p">{str(application["phone"]) ?? "–"}</bdi>],
            [t("office.app.pays"), application["payer_is"] === "other" ? <bdi key="o">{[str(application["payer_name"]), str(application["payer_email"])].filter((x) => x !== null).join(comma)}</bdi> : t("office.app.paysSelf")],
            [t("office.app.account"), yes(application["mandate_wanted"]) ? t("office.app.debit") : t("office.app.transfer")],
            ...(str(application["statutes_version"]) === null ? [] : [[t("office.app.statutes"), t("common.yes")] as [string, string]]),
          ]} />
        </Part>
      )}
      {str(application["answer_text"]) === null ? null : <Part title={t("office.app.answer")} small><blockquote dir="auto" className="o-quote" style={{ margin: "14px 0" }}>{quote(str(application["answer_text"])!)}</blockquote></Part>}
    </Office>
  );
}

/** "Is it the same person?", and what was answered. */
function Question({ asks, at, known, memberOf, onAnswer }: { asks: readonly { key: string; who: Row; person: Row }[]; at: string; known: Record<string, Known>; memberOf: (p: Row) => Row | undefined; onAnswer: (key: string, k: Known | null) => void }) {
  const { t } = useI18n();
  const ask = asks.find((q) => q.key === at);
  if (ask === undefined) return null;
  const member = memberOf(ask.person);
  const answered = known[at];
  const no = String(member?.["number_seq"] ?? "");
  if (answered !== undefined)
    return <div className="row wrap"><Line icon="check">{answered === "other" ? t("office.app.isOther") : member === undefined ? t("office.app.isKnown") : t(isHere(member) ? "office.app.isHere" : "office.app.isSame", { no })}</Line><Btn kind="quiet" onClick={() => onAnswer(at, null)}>{t("office.change")}</Btn></div>;
  return (
    <Say tone="warn" icon="user-search" title={member === undefined ? t("office.same.known", { name: nameOf(ask.person) }) : isHere(member) ? t("office.same.here", { name: nameOf(ask.person), no }) : t("office.same.was", { name: nameOf(ask.person), day: day(member["leaves_on"])?.slice(0, 4) ?? "–" })}
      act={<span className="row wrap" style={{ gap: 10 }}><Btn onClick={() => onAnswer(at, { person: ask.person, ...(member !== undefined && isHere(member) ? { member } : {}) })}>{t("office.same.yes")}</Btn><Btn onClick={() => onAnswer(at, "other")}>{t("office.same.no")}</Btn></span>}>
      {t("office.same.ask")}
    </Say>
  );
}
