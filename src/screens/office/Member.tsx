/** One member: the number, who they belong to, where they train, and what happened. What the office has to do next is red. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { billState, Dep, Facts, Next, Patch, PhotoAnswers, PrintBtn, StateChip, type Happened as Event } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Icon, Say } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { dayAt, today, type StaffPort } from "../../staff/port.ts";
import { ageOf, birthdayAt, canTakeBack, checkGuardian, confirmNotice, dayByStatutes, endGuardian, holds, isHere, mailOf, nameOf, payerOf, seenAgainBy, seenCertificate, showBoard, stay, told, withdrawNotice, type Register } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Back, Died, Membership, Menu, Notice, OtherDay, Parent, Photos, PlaceEnds, Places, Proof, SignsInAs, Strike, TakeBack, type Act } from "./acts.tsx";
import { StruckLetter } from "./Letter.tsx";
import { Happened, Office, Part, PersonSheet, registerOf, saved, To, ToBtn, Trouble, WriteTo } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

interface More { notices: Row[]; consents: Row[]; ties: Row[]; slots: Row[]; staff: Row[]; bills: Row[]; notes: Row[]; terms: Row[]; mails: Row[]; proofs: Row[] }
async function readMore(port: StaffPort, all: Register, member: Row): Promise<More> {
  const me = port.me();
  const id = String(member["person_id"]);
  const is = (column: string, value: unknown) => ({ column, op: "eq" as const, value });
  const read = (table: string, where: Parameters<typeof is>[]) => (me.can(table, "read") ? port.rows(table, { where: where.map((w) => is(...w)) }) : Promise.resolve<Row[]>([]));
  const groups = (all.inGroups.get(String(member["id"])) ?? []).map((g) => g["group_id"]);
  const inGroups = (table: string) => (groups.length === 0 || !port.has("sport") || !me.can(table, "read") ? Promise.resolve<Row[]>([]) : port.rows(table, { where: [{ column: "group_id", op: "in", value: groups }] }));
  const payer = payerOf(all, member, today(port));
  const [notices, consents, mine, over, slots, staff, bills, notes, terms, mails, proofs] = await Promise.all([
    read("notices", [["member_id", member["id"]]]), read("consents", [["person_id", id]]), read("guardian_links", [["person_id", id]]), read("guardian_links", [["guardian_id", id]]),
    inGroups("training_slots"), inGroups("group_staff"), payer === null ? [] : read("bills", [["payer_id", payer]]), port.me().can("certificate_notes", "create") ? read("certificate_notes", [["person_id", id]]) : [], read("office_terms", [["person_id", id]]), read("messages", [["person_id", id]]), read("proofs", [["member_id", member["id"]]]),
  ]);
  return { notices, consents, ties: [...mine, ...over], slots, staff, bills, notes, terms, mails, proofs };
}

export default function Member({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const all = await registerOf(port, version);
    const member = all.members.find((m) => String(m["id"]) === rest);
    return member === undefined ? null : { all, member, more: await readMore(port, all, member) };
  }, [port, version, rest]));
  const back = () => goStaff("members");
  if (read.status === "loading") return <Office title={t("office.member.title")} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("office.member.title")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  if (read.value === null || !read.value.all.people.has(String(read.value.member["person_id"])))
    return <Office title={t("office.member.title")} onBack={back}><div className="rule col" style={{ paddingTop: 18 }}><p>{t("office.member.nobody")}</p><p><ToBtn view="members">{t("office.list.back")}</ToBtn></p></div></Office>;
  return <One port={port} {...read.value} back={back} />;
}

function One({ port, all, member, more, back }: { port: StaffPort; all: Register; member: Row; more: More; back: () => void }) {
  const { t, locale, comma, gap, rich, quote } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [act, setAct] = useState<Act | null>(null);
  const [letter, setLetter] = useState(false);
  const on = today(port);
  const me = port.me();
  // The treasurer changes who pays, on the household's page, and nothing here.
  const writes = me.can("notices", "update");
  const person = all.people.get(String(member["person_id"]))!;
  const [id, state, here] = [String(person["id"]), String(member["state"]), isHere(member)];
  const first = str(person["first_name"]) ?? nameOf(person);
  const born = day(person["born_on"]);
  const age = ageOf(person, on);
  const child = age !== null && age < 18;
  const joined = day(member["joined_on"])!;
  const years = (until: string) => Math.max(0, Number(until.slice(0, 4)) - Number(joined.slice(0, 4)) - (until.slice(5) < joined.slice(5) ? 1 : 0));
  const others = all.members.filter((m) => m["person_id"] === member["person_id"] && m !== member);
  const current = others.find(isHere);
  const memberOf = (p: string) => all.members.filter((m) => String(m["person_id"]) === p).sort((a, b) => Number(isHere(b)) - Number(isHere(a)) || Number(b["id"]) - Number(a["id"]))[0];

  // ── who belongs together ──
  const home = all.householdOf.get(id);
  const payer = payerOf(all, member, on);
  const mates = home === undefined ? [] : all.householdPeople.filter((h) => h["household_id"] === home["id"] && String(h["person_id"]) !== id).map((h) => String(h["person_id"]));
  const ties = groupBy(more.ties.filter((g) => g["state"] !== "ended").map((g) => ({ ...g, other: String(g["person_id"]) === id ? String(g["guardian_id"]) : String(g["person_id"]) })), "other");
  const together = [...new Set([...mates, ...ties.keys(), ...(payer === null || payer === id ? [] : [payer])])].filter((p) => all.people.has(p));
  const paidBy = (p: string) => all.members.filter((m) => isHere(m) && payerOf(all, m, on) === p).length;
  const relation = (p: string): string => {
    const tie = ties.get(p)?.[0];
    const theirs = ageOf(all.people.get(p), on);
    return [
      ...(tie === undefined ? [t(theirs !== null && theirs < 18 ? "office.member.child" : "office.member.same")] : [t(String(tie["person_id"]) === id ? (tie["state"] === "active" ? "office.member.parent" : "office.member.parentWaits") : tie["state"] === "active" ? "office.member.theirChild" : "office.member.child", { name: first })]),
      ...(p === payer ? [here && paidBy(p) > 1 ? t("office.member.paysAll", { n: paidBy(p) }) : t("office.member.pays", { name: first })] : []),
    ].join(comma);
  };
  const toCheck = more.ties.filter((g) => String(g["person_id"]) === id && g["state"] === "waiting" && g["office_confirmed_at"] == null);

  // ── places ──
  const places = (all.inDepartments.get(String(member["id"])) ?? []).filter((p) => !here || holds(p, on));
  const inGroups = all.inGroups.get(String(member["id"])) ?? [];
  const accounts = new Map([...all.people.values()].flatMap((p) => (str(p["user_id"]) === null ? [] : [[String(p["user_id"]), nameOf(p)] as const])));
  const when = (group: string) => [
    ...more.slots.filter((s) => String(s["group_id"]) === group && yes(s["active"]) && (day(s["to_on"]) ?? "9999") >= on).map((s) => `${weekdayText(locale, addDays("2027-03-01", Math.max(0, WEEK.indexOf(String(s["weekday"])))), "long")} ${String(s["starts"]).slice(0, 5)}`),
    ...more.staff.filter((s) => String(s["group_id"]) === group && holds(s, on)).flatMap((s) => accounts.get(String(s["user_id"])) ?? []),
  ].join(comma);

  // ── what it says beside the number ──
  const open = more.notices.find((n) => n["state"] === "new");
  const due = open === undefined ? null : dayByStatutes(port, all.club, open);
  const confirm = (to?: string) => does(() => confirmNotice(port, open!, to), t("office.today.confirmed", { name: nameOf(person), day: f.dayYear(to ?? day(open!["last_day"])!) }));
  const confirmed = more.notices.find((n) => n["state"] === "confirmed");
  const last = day(member["leaves_on"]) ?? day(open?.["last_day"]);
  const bornWords = born !== null ? t("office.member.born", { day: f.date(born) }) : str(person["birth_year"]) !== null ? t("office.member.bornIn", { year: String(person["birth_year"]) }) : null;
  const since = years(on) < 1 ? t("office.member.since", { day: f.date(joined) }) : t("office.member.for", { years: f.count(years(on), "year") });
  const say: ReactNode = state === "died" ? <>{t("office.member.died", { day: f.date(last ?? on) })}{gap}{t("office.member.was", { years: f.count(years(last ?? on), "year") })}</>
    : state === "struck" ? t("office.member.struck", { day: f.day(last ?? on) }) : state === "excluded" ? t("office.member.excluded", { day: f.day(last ?? on) }) : state === "left" ? <>{t("office.member.left", { day: f.date(last ?? on) })}{gap}{t("office.member.was", { years: f.count(years(last ?? on), "year") })}</>
      : last !== null ? <>{bornWords}{gap}{rich("office.member.lastDay", { day: <b className="d">{f.dayYear(last)}</b> })}</> : <>{bornWords}{gap}{since}</>;
  const chip = state === "leaving" && last !== null ? <Chip tone="warn" icon="calendar-x">{t("office.member.leaving", { day: f.date(last) })}</Chip> : <StateChip of="members" state={state} />;

  // ── money, in a word ──
  const thisYear = more.bills.filter((b) => b["state"] === "announced").sort((a, b) => String(b["due_on"]).localeCompare(String(a["due_on"])))[0];
  const mail = mailOf(all, member, on);
  const minutes = num(member["hours_open"]);
  const facts: [ReactNode, ReactNode][] = here
    ? [
        ...(me.can("bills", "read") ? [[t("office.member.fee"), thisYear === undefined ? <span key="n" className="mut">{t("office.member.noBill")}</span> : <StateChip key="b" of="bills" state={billState(thisYear, on)} />] as [ReactNode, ReactNode]] : []),
        [t("office.member.mail"), mail === null ? <Chip key="p" icon="mail-x">{t("person.byPost")}</Chip> : <bdi key="m">{nameOf(mail)}</bdi>],
        ...(str(person["phone"]) === null ? [] : [[t("office.f.phone"), <a key="p" href={`tel:${String(person["phone"]).replace(/\s/g, "")}`}><bdi>{str(person["phone"])}</bdi></a>] as [ReactNode, ReactNode]]),
        [t("office.membership.phone"), <bdi key="t">{str(member["trainer_phone"]) ?? "–"}</bdi>],
        [t("office.f.kind"), str(all.kinds.get(String(member["kind_id"]))?.["name"]) ?? "–"],
        ...(port.has("hours") && minutes !== null ? [[t("office.member.hours"), minutes <= 0 ? t("office.member.hoursDone") : t("office.member.hoursOpen", { n: Math.round((minutes / 60) * 10) / 10 })] as [ReactNode, ReactNode]] : []),
      ]
    : [[t("office.col.born"), born === null ? (str(person["birth_year"]) ?? "–") : f.date(born)], [t("office.member.memberSince"), f.date(joined)], ...(thisYear !== undefined && state !== "died" ? [[t("office.member.fee"), <StateChip key="b" of="bills" state={billState(thisYear, on)} />] as [ReactNode, ReactNode]] : [])];

  // ── what happened, the newest first ──
  const who = (p: unknown) => nameOf(all.people.get(String(p)));
  const events: Event[] = [
    { key: "joined", at: joined, what: t("office.past.joined") },
    ...others.map((m) => ({ key: `old-${String(m["id"])}`, at: day(m["leaves_on"]) ?? day(m["joined_on"])!, what: <To view="member" rest={String(m["id"])}>{isHere(m) ? t("office.past.again", { no: String(m["number_seq"]) }) : t("office.past.before", { no: String(m["number_seq"]), from: day(m["joined_on"])!.slice(0, 4), to: day(m["leaves_on"])?.slice(0, 4) ?? "–" })}</To> })),
    ...(all.inDepartments.get(String(member["id"])) ?? []).flatMap((p) => { const d = str(all.departments.get(String(p["department_id"]))?.["name"]) ?? ""; const end = day(p["to_on"]); return [...(day(p["from_on"]) === joined ? [] : [{ key: `in-${String(p["id"])}`, at: day(p["from_on"])!, what: t("office.past.in", { what: d }) }]), ...(end === null || end > on || end === last ? [] : [{ key: `out-${String(p["id"])}`, at: end, what: t("office.past.out", { what: d }) }])]; }),
    ...more.consents.flatMap((c) => { const what = t(`photos.${String(c["purpose"]).slice(6)}` as "photos.website"); const by = str(c["given_by_id"]) === null ? nameOf(person) : who(c["given_by_id"]); return [{ key: `yes-${String(c["id"])}`, at: String(c["given_at"]), what: t("office.past.yes", { name: by, what }) }, ...(c["state"] === "withdrawn" && c["withdrawn_at"] != null ? [{ key: `no-${String(c["id"])}`, at: String(c["withdrawn_at"]), what: t("office.past.no", { what }) }] : [])]; }),
    ...more.notices.map((n) => ({ key: `n-${String(n["id"])}`, at: day(n["received_on"]) ?? dayAt(port, n["created_at"])!, what: <>{idOf(n["guardian_id"]) === null ? t("office.past.notice") : t("office.past.noticeBy", { name: who(n["guardian_id"]) })}{str(n["reason"]) === null ? null : <> <bdi>{quote(str(n["reason"])!)}</bdi></>} <StateChip of="notices" state={n["state"]} /></> })),
    ...more.proofs.map((p) => ({ key: `p-${String(p["id"])}`, at: dayAt(port, p["created_at"])!, what: t(`office.past.${String(p["what"]) as "student"}`, { day: f.date(day(p["valid_until"])!) }) })),
    ...more.terms.map((x) => ({ key: `t-${String(x["id"])}`, at: day(x["from_on"])!, what: t("office.past.office", { until: day(x["to_on"]) === null ? "…" : f.date(day(x["to_on"])!) }) })),
    ...(state === "struck" || state === "excluded" ? [{ key: "end", at: last ?? on, what: t(state === "struck" ? "office.past.struck" : "office.past.excluded") }] : state === "left" && last !== null ? [{ key: "end", at: last, what: t("office.past.left") }] : state === "died" && last !== null ? [{ key: "end", at: last, what: t("office.past.died") }] : []),
    ...(dayAt(port, member["taken_back_at"]) === null ? [] : [{ key: "taken-back", at: dayAt(port, member["taken_back_at"])!, what: t("office.past.takenBack") }]),
    ...(day(member["told_on"]) === null ? [] : [{ key: "told", at: day(member["told_on"])!, what: t("office.past.told") }]),
    ...more.mails.filter((m) => m["sent_at"] != null).slice(-6).map((m) => ({ key: `m-${String(m["id"])}`, at: dayAt(port, m["sent_at"])!, what: t("office.past.mail", { what: t(`office.mail.${String(m["kind"])}` as "office.mail.welcome") }) })),
  ];

  const does = (work: () => Promise<unknown>, words?: ReactNode) => void saving.run(async () => { await work(); saved(words); });
  const props = { port, all, member, person, onClose: () => setAct(null) };
  const sheet = act === null ? null : typeof act === "object" ? <PlaceEnds {...props} place={act.ends} />
    : act === "menu" ? <Menu {...props} onPick={setAct} /> : act === "person" ? <PersonSheet {...props} /> : act === "membership" ? <Membership {...props} /> : act === "places" ? <Places {...props} /> : act === "photos" ? <Photos {...props} />
      : act === "parent" ? <Parent {...props} /> : act === "notice" ? <Notice {...props} /> : act === "strike" ? <Strike {...props} /> : act === "died" ? <Died {...props} /> : act === "back" ? <Back {...props} /> : act === "takeBack" ? <TakeBack {...props} /> : act === "proof" ? <Proof {...props} /> : act === "signsIn" ? <SignsInAs {...props} /> : open === undefined ? null : <OtherDay {...props} notice={open} />;

  const sentStruck = more.mails.find((m) => (m["kind"] === "struck" || m["kind"] === "struck_child") && dayAt(port, m["created_at"])! >= (last ?? on));
  const ended = state === "struck" || state === "excluded";
  // Why: the office reads it, and the board only where an appeal goes to it. Nobody prints a letter with a hole in it.
  const reason = str(member["left_reason"]) ?? str(member["board_reason"]);
  if (letter && ended && reason !== null)
    return (
      <Office title={t("office.letter.title", { name: nameOf(person) })} onBack={() => setLetter(false)}
        act={<><PrintBtn kind="main">{t("office.letter.print")}</PrintBtn><Btn wide icon="check" busy={saving.busy} onClick={() => void saving.run(async () => { await told(port, member, on); setLetter(false); saved(t("office.letter.kept")); })}>{t("office.letter.posted")}</Btn><Trouble saving={saving} /></>}>
        <StruckLetter club={all.club} member={member} person={person} to={(child && payer !== null ? all.people.get(payer) : undefined) ?? person} on={on} />
      </Office>
    );

  const next = !writes ? null
    : open !== undefined && here ? <Next icon="check" busy={saving.busy} line={t("office.member.waits", { name: str(all.people.get(String(open["guardian_id"]))?.["first_name"]) ?? first })} onPress={() => confirm(due ?? undefined)}>{due === null ? t("office.member.confirm") : t("office.notice.confirmDay", { day: f.dayYear(due) })}</Next>
      : ended && reason !== null && member["told_on"] == null ? <Next icon="printer" line={t("office.member.mustHear", { name: first })} onPress={() => setLetter(true)}>{t("office.today.letter")}</Next>
        : here && child && payer === null ? <Next icon="arrow-right" line={t("office.member.noPayer")} onPress={() => goStaff("household", home === undefined ? `p${id}` : String(home["id"]))}>{t("office.member.choosePayer")}</Next>
          : null;
  return (
    <Office
      title={nameOf(person)}
      no={String(member["number_seq"] ?? "–")}
      size={196}
      say={say}
      note={<>{chip}{current === undefined || here ? null : <To view="member" rest={String(current["id"])} className="o-link">{t("office.member.nowNo", { no: String(current["number_seq"]) })}</To>}</>}
      onBack={back}
      side={<>
        <Facts rows={facts} />
        {here ? <Part title={t("office.member.photos")}><PhotoAnswers member={member} /></Part> : null}
      </>}
      act={<>
        {next}
        {open !== undefined && due !== null && writes && here ? <Btn wide disabled={saving.busy} onClick={() => confirm()}>{t("office.notice.confirmDay", { day: f.dayYear(day(open["last_day"])!) })}</Btn> : null}
        {open !== undefined && writes && here ? <><Btn wide disabled={saving.busy} onClick={() => setAct("day")}>{t("office.member.otherDay")}</Btn><Btn wide disabled={saving.busy} onClick={() => does(() => withdrawNotice(port, open), t("office.member.stayed", { name: first }))}>{t("office.member.stays", { name: first })}</Btn></> : null}
        {state === "leaving" && open === undefined && writes ? <Btn wide disabled={saving.busy} onClick={() => does(() => (confirmed === undefined ? stay(port, member) : withdrawNotice(port, confirmed)), t("office.member.stayed", { name: first }))}>{t("office.member.stays", { name: first })}</Btn> : null}
        {ended && reason !== null && member["told_on"] != null ? <Btn wide icon="printer" onClick={() => setLetter(true)}>{t("office.member.letterAgain")}</Btn> : null}
        {mail === null || state === "died" ? null : <WriteTo wide to={mail}>{t("office.today.write", { name: str(mail["first_name"]) ?? nameOf(mail) })}</WriteTo>}
        {writes && here ? <Btn wide icon="pencil" onClick={() => setAct("menu")}>{t("office.member.change")}</Btn> : null}
        {ended && current === undefined && me.roles.includes("board") && canTakeBack(member, on) ? <Btn wide icon="undo-2" onClick={() => setAct("takeBack")}>{t("office.member.takeBack")}</Btn> : null}
        {writes && !here && state !== "died" && current === undefined ? <Btn wide icon="user-plus" onClick={() => setAct("back")}>{t("office.member.back", { name: first })}</Btn> : null}
        <Trouble saving={saving} />
      </>}
    >
      {state === "died" ? <Say tone="n" icon="mail-x" title={t("office.member.nothing", { name: first })}>{t("office.member.nothingSub")}</Say> : null}
      {here && person["bounced_at"] != null ? <Say tone="warn" icon="mail-x" title={t("office.home.bounced", { name: nameOf(person), day: f.date(String(person["bounced_at"])) })} act={writes ? <Btn onClick={() => setAct("person")}>{t("office.home.newMail")}</Btn> : undefined}>{t("office.home.bouncedSub")}</Say> : null}
      {here && born !== null && birthdayAt(born, 18) <= addDays(on, 30) && birthdayAt(born, 18) >= addDays(on, -365) && str(person["email"]) === null ? <Say tone="warn" icon="cake" title={t(age! >= 18 ? "office.today.isEighteen" : "office.today.eighteen", { name: nameOf(person), day: f.date(birthdayAt(born, 18)) })} act={writes ? <Btn onClick={() => setAct("person")}>{t("office.member.ownMail")}</Btn> : undefined}>{t("office.today.eighteenSub")}</Say> : null}
      {open !== undefined && due !== null && here ? <Say tone="warn" icon="calendar-x">{t("office.notice.sooner", { day: f.dayYear(day(open["last_day"])!), by: f.dayYear(due) })}</Say> : null}
      {toCheck.map((g) => (
        <Say key={String(g["id"])} tone="warn" icon="eye" title={t("office.tie.ask", { name: who(g["guardian_id"]), child: first })}
          act={me.can("guardian_links", "update") ? <span className="row wrap" style={{ gap: 8 }}><Btn disabled={saving.busy} onClick={() => does(() => checkGuardian(port, g), t("office.tie.checked"))}>{t("office.tie.yes")}</Btn><Btn disabled={saving.busy} onClick={() => does(() => endGuardian(port, g), t("office.tie.ended"))}>{t("office.tie.no")}</Btn></span> : undefined}>
          {t(g["guardian_proved_at"] == null ? "office.tie.open" : "office.tie.proved")}
        </Say>
      ))}
      {ended ? (
        <>
          <Part title={t("office.member.decided")}>{reason === null ? <p style={{ marginTop: 14 }}>{t("office.member.noReason")}</p> : <blockquote dir="auto" className="o-quote" style={{ margin: "14px 0 10px", whiteSpace: "pre-line" }}>{quote(reason)}</blockquote>}<p>{t("office.member.decidedOn", { day: f.dayYear(last ?? on) })}</p>{writes && str(member["left_reason"]) !== null && yes(all.club["appeal_to_board"]) ? member["board_reason"] != null ? <p className="mut">{t("office.member.boardReads")}</p> : <p style={{ marginTop: 10 }}><Btn disabled={saving.busy} onClick={() => does(() => showBoard(port, member))}>{t("office.member.showBoard")}</Btn></p> : null}</Part>
          <Part title={t("office.member.letter")}>
            <div className="row wrap" style={{ paddingTop: 12 }}>
              <p className="grow">{member["told_on"] == null ? t("office.member.letterSay") : t("office.member.letterSent", { day: f.dayYear(day(member["told_on"])!) })}</p>
              {sentStruck === undefined ? null : <Chip tone={sentStruck["sent_at"] != null ? "pos" : "n"} icon={sentStruck["sent_at"] != null ? "mail-check" : "mail"}>{t(sentStruck["sent_at"] != null ? "office.member.mailSent" : "office.member.mailGoes")}</Chip>}
            </div>
          </Part>
        </>
      ) : null}
      {together.length === 0 && !here ? null : (
        <Part title={t("office.member.belongs", { name: first })} right={here ? <ToBtn view="household" rest={home === undefined ? `p${id}` : String(home["id"])}>{t("office.member.household")}</ToBtn> : undefined}>
          {together.length === 0 ? <p style={{ paddingTop: 12 }}>{t("office.member.alone", { name: first })}</p> : (
            <ul className="rows">
              {together.map((p) => {
                const theirs = memberOf(p);
                const tie = more.ties.find((g) => String(g["guardian_id"]) === p && String(g["person_id"]) === id && g["state"] !== "ended");
                return (
                  <li key={p} className="row wrap">
                    {theirs === undefined ? <span className="patch small" aria-hidden="true">–</span> : <Patch no={theirs["number_seq"]} small />}
                    <span className="grow">{theirs === undefined ? <b><bdi>{who(p)}</bdi></b> : <To view="member" rest={String(theirs["id"])} className="o-link"><b><bdi>{who(p)}</bdi></b></To>} <span className="mut">{relation(p)}</span></span>
                    {tie !== undefined && tie["office_confirmed_at"] != null && me.can("guardian_links", "update") ? <Btn kind="quiet" disabled={saving.busy} aria-label={t("office.tie.endWho", { name: who(p) })} onClick={() => does(() => endGuardian(port, tie), t("office.tie.ended"))}>{t("office.tie.end")}</Btn> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Part>
      )}
      {!here && places.length === 0 ? null : (
        <Part title={t("office.member.places")}>
          {places.length === 0 ? <p style={{ paddingTop: 12 }}>{t("office.member.noPlace", { name: first })}</p> : (
            <ul className="rows">
              {places.map((p) => {
                const department = all.departments.get(String(p["department_id"]));
                const mine = inGroups.filter((g) => String(g["department_member_id"]) === String(p["id"])).flatMap((g) => all.groups.get(String(g["group_id"])) ?? []) as Row[];
                const end = day(p["to_on"]);
                return (
                  <li key={String(p["id"])} className="o-line" style={{ borderTop: undefined }}>
                    {department === undefined ? <span /> : <Dep department={department} />}
                    <span>{mine.length === 0 ? <span className="mut">{t("office.member.noGroup")}</span> : mine.map((g) => <span key={String(g["id"])} style={{ display: "block" }}><b>{str(g["name"])}</b> <span className="mut">{when(String(g["id"]))}</span></span>)}</span>
                    <span className="row" style={{ gap: 4 }}><span className="mut">{end !== null ? t("office.member.until", { day: f.date(end) }) : t("office.member.from", { year: day(p["from_on"])!.slice(0, 4) })}</span>{writes && here ? <Btn kind="quiet" aria-label={t("office.ends.title", { name: first, department: str(department?.["name"]) ?? "" })} onClick={() => setAct({ ends: p })}>{t("office.member.stops")}</Btn> : null}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {writes && here ? <div className="li" style={{ paddingTop: 12 }}><Btn onClick={() => setAct("places")}>{t(places.length === 0 ? "office.member.firstGroup" : "office.member.group")}</Btn></div> : null}
        </Part>
      )}
      {more.notes.length > 0 || (me.can("certificate_notes", "create") && here) ? <Certificate port={port} person={person} notes={more.notes} does={does} busy={saving.busy} /> : null}
      <section><h2 style={{ fontSize: 19, paddingBottom: 12 }}>{t("office.member.past")}</h2><Happened events={events} /></section>
      {sheet}
    </Office>
  );
}

function Certificate({ port, person, notes, does, busy }: { port: StaffPort; person: Row; notes: readonly Row[]; does: (work: () => Promise<unknown>, words?: ReactNode) => void; busy: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const on = today(port);
  const note = [...notes].sort((a, b) => String(b["seen_on"]).localeCompare(String(a["seen_on"])))[0];
  return (
    <Part title={t("office.cert.one")} right={<ToBtn view="certificates">{t("office.cert.all")}</ToBtn>}>
      <div className="row" style={{ paddingTop: 14, alignItems: "flex-start" }}>
        <Icon name={note === undefined ? "shield-alert" : "shield-check"} size={24} />
        <div>
          <p style={{ fontSize: 18 }}><b>{note === undefined ? t("office.cert.none") : t("office.cert.seen", { day: f.dayYear(day(note["seen_on"])!) })}</b></p>
          {note === undefined ? null : <p>{t("office.cert.again", { day: f.dayYear(day(note["next_on"])!) })}</p>}
          <p className="mut" style={{ marginTop: 8 }}>{t("office.cert.only")}</p>
          {me(port) ? <p style={{ marginTop: 10 }}><Btn busy={busy} onClick={() => does(() => seenCertificate(port, String(person["id"]), on, on, seenAgainBy(on)), t("office.saved"))}>{t("office.cert.today")}</Btn></p> : null}
        </div>
      </div>
    </Part>
  );
}
const me = (port: StaffPort) => port.me().can("certificate_notes", "create");
