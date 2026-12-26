/**
 * What waits for somebody today, worked out from the rows as they stand: nothing here is written down, so what is done is
 * gone from the list by itself. Each thing says since when, what, and its one step.
 */
import type { IconName } from "../../components/icons.ts";
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import type { Format } from "../../i18n/format.ts";
import { addDays } from "../../i18n/format.ts";
import type { I18n } from "../../i18n/index.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { dayAt, today, type StaffPort } from "../../staff/port.ts";
import { openForFile } from "../../staff/ports/money.ts";
import { namesOf, trainingsFrom, withoutCertificate, type Uncertain } from "../../staff/ports/sport.ts";
import { birthdayAt, dayByStatutes, isHere, listOf, nameOf, notNeeded, payerOf, register, type Register } from "../../staff/ports/office.ts";
import type { StaffView } from "../../surface-nav.ts";
import { stands, whoIsBehind } from "../money/logic/behind.ts";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
export interface TodayRows {
  all: Register;
  applications: Row[]; applicants: Row[]; notices: Row[]; proofs: Row[]; ties: Row[]; groupStaff: Row[]; terms: Row[]; offices: Row[]; meetings: Row[]; /** Letters of a meeting that nobody has posted yet. */ byPost: Row[]; /** Invitations by mail that did not go. */ notSent: Row[]; closures: Row[];
  runs: Row[]; bills: Row[]; files: Row[]; returned: Row[]; ready: Row[]; arrears: Row[];
  /** Who still owes after two reminders and nobody has decided about: the board alone sees them here. */
  forBoard: Row[];
  /** People whom nobody needs any more: looked for in the first month of the club's year, when the list is due. */
  nobody: number;
  /** Trainers of children without a certificate that counts, and what they are called. */
  uncertain: Uncertain[];
  /** Whether the club has any fee: asked for whoever makes the bills. */
  fees: boolean;
  signIns: ReadonlyMap<string, string>;
}
/** Everything the day's list is made of; what somebody may not read is not asked for, and what is switched off is not there. */
export async function readToday(port: StaffPort, all?: Register): Promise<TodayRows> {
  const me = port.me();
  const on = today(port);
  const office = me.roles.includes("board") || me.roles.includes("secretary");
  const money = me.roles.includes("treasurer");
  const read = (wanted: boolean, table: string, query?: Parameters<StaffPort["rows"]>[1]) => (wanted && me.can(table, "read") ? port.rows(table, query) : Promise.resolve<Row[]>([]));
  const people = all ?? (await register(port));
  const [applications, notices, proofs, ties, groupStaff, terms, offices, meetings, closures, runs, files, arrears] = await Promise.all([
    read(office, "applications", { where: [{ column: "state", op: "eq", value: "new" }] }),
    read(office, "notices", { where: [{ column: "state", op: "eq", value: "new" }] }),
    read(office, "proofs"),
    read(office, "guardian_links", { where: [{ column: "state", op: "eq", value: "waiting" }] }),
    read(office && port.has("sport"), "group_staff"),
    read(office, "office_terms"),
    read(office, "offices"),
    read(office && port.has("meetings"), "meetings", { where: [{ column: "state", op: "in", value: ["planned", "invited", "called_off", "held"] }] }),
    read(office, "closures", { where: [{ column: "to_on", op: "gte", value: on }] }),
    read(me.roles.includes("board") || money, "fee_runs", { where: [{ column: "state", op: "neq", value: "closed" }] }),
    read(money, "debit_files", { where: [{ column: "state", op: "in", value: ["made", "sent"] }] }),
    read(money, "arrears", { order: "id.asc" }),
  ]);
  const invited = meetings.filter((m) => m["state"] === "invited" && dayAt(port, m["starts_at"])! >= on);
  const toPost = [...invited, ...meetings.filter((m) => m["state"] === "called_off" && m["invited_at"] != null && dayAt(port, m["starts_at"])! >= on)];
  const inWindow = runs.filter((r) => r["state"] === "announced" && day(r["file_from"])! <= on);
  const [applicants, byPost, notSent, bills, returned, ready] = await Promise.all([
    applications.length === 0 ? [] : port.rows("application_people", { where: [{ column: "application_id", op: "in", value: applications.map((a) => a["id"]) }] }),
    toPost.length === 0 ? [] : port.rows("meeting_people", { where: [{ column: "meeting_id", op: "in", value: toPost.map((m) => m["id"]) }, { column: "invited_how", op: "in", value: ["post", "both"] }] }),
    read(invited.length > 0, "messages", { where: [{ column: "meeting_id", op: "in", value: invited.map((m) => m["id"]) }, { column: "kind", op: "eq", value: "invitation" }, { column: "state", op: "in", value: ["failed", "skipped"] }] }),
    read(money, "bills", { where: [{ column: "state", op: "eq", value: "announced" }, { column: "can_pay", op: "eq", value: 1 }] }),
    read(money, "debit_lines", { where: [{ column: "state", op: "eq", value: "returned" }, { column: "returned_on", op: "gte", value: addDays(on, -60) }] }),
    money && inWindow.length > 0 ? openForFile(port, inWindow.map((r) => day(r["due_on"])!).sort().at(-1)!) : [],
  ]);
  const forBoard = me.roles.includes("board") && me.can("arrears", "create") ? (await whoIsBehind(port, people.club)).board.map((l) => l.payer) : [];
  const watch = me.roles.includes("board") && port.has("sport") && me.can("certificate_notes", "read") && groupStaff.length > 0;
  const next = watch ? (await trainingsFrom(port, port.now())).filter((x) => x["state"] === "planned") : [];
  const uncertain = watch ? ((await withoutCertificate(port, { groups: [...people.groups.values()], staff: groupStaff, next, list: [...people.inGroups.values()].flat() })) ?? []) : [];
  const signIns = (uncertain.length === 0 ? null : await namesOf(port)) ?? new Map<string, string>();
  const firstMonth = Number(on.slice(5, 7)) === (num(people.club["year_starts_month"]) ?? 1);
  return { all: people, applications, applicants, notices, proofs, ties, groupStaff, terms, offices, meetings, byPost: byPost.filter((r) => r["posted_on"] == null), notSent, closures, runs, bills, files, returned, ready, arrears, forBoard, fees: !money || !me.can("fee_rules", "read") || (await port.rows("fee_rules")).length > 0, nobody: office && firstMonth ? (await notNeeded(port, people)).length : 0, uncertain, signIns };
}

export interface Waits {
  key: string;
  /** The oldest comes first. */
  at: string;
  since: string;
  title: string;
  sub?: string;
  act: { label: string; icon: IconName; go?: readonly [StaffView, (string | null)?]; mail?: string; notice?: Row; groups?: readonly string[] };
}
/** A proof that ran out is asked for so long; then the full fee stands, and the list lets go of it. */
const ASK_DAYS = 60;
const SOON = 30;

export function waiting(port: StaffPort, rows: TodayRows, { t, list, gap }: Pick<I18n, "t" | "list" | "gap">, f: Format): Waits[] {
  const { all } = rows;
  const on = today(port);
  const me = port.me();
  const opens = (view: StaffView) => mayOpen(me, port, view);
  const out: Waits[] = [];
  const since = (at: string) => (f.dayOf(at) === on ? (at.length > 10 ? t("office.today.at", { time: f.time(at) }) : t("office.today.now")) : t("office.today.since", { day: f.day(at) }));
  const until = (d: string) => (d === on ? t("office.today.until", { day: t("office.today.now") }) : t("office.today.until", { day: f.day(d) }));
  const ends = (d: string) => (d === on ? t("office.today.endsToday") : d === addDays(on, 1) ? t("office.today.endsTomorrow") : t("office.today.ends", { day: f.day(d) }));
  const look = (view: StaffView, rest?: string): Waits["act"] => ({ label: t("office.today.look"), icon: "arrow-right", go: [view, rest ?? null] });
  const memberOf = byId(all.members);
  const someone = (id: unknown) => nameOf(all.people.get(String(id)));
  const hereOf = new Map(all.members.filter(isHere).map((m) => [String(m["person_id"]), m]));

  // ── the club itself ──
  if (opens("setup") && (str(all.club["club_name"]) === null || all.kinds.size === 0)) out.push({ key: "setup", at: "0", since: t("office.today.first"), title: t("office.today.setup"), sub: t("office.today.setupSub"), act: { label: t("office.today.setupGo"), icon: "arrow-right", go: ["setup"] } });

  // ── what the money needs before the first bill ──
  if (me.roles.includes("treasurer")) {
    const has = (...columns: string[]) => columns.every((c) => str(all.club[c]) !== null || typeof all.club[c] === "number");
    const missing = (what: "club" | "bank" | "book" | "fees" | "tax", ...go: [StaffView, string?]) => out.push({ key: `money-${what}`, at: "0", since: t("office.today.first"), title: t(`office.today.no.${what}`), sub: t(`office.today.no.${what}Sub`), act: { label: t(what === "club" ? "office.today.look" : "office.today.fillIn"), icon: "arrow-right", go } });
    // Without a name there is nothing yet to write the rest beside, and that is the board's to say.
    if (!has("club_name")) { if (!opens("setup")) missing("club", "settings"); }
    else {
      if (!has("creditor_name", "creditor_id", "creditor_iban")) missing("bank", "settings", "bank");
      if (opens("book") && !has("open_year_id", "dues_category_id", "main_account_id")) missing("book", "settings", "book");
      if (!rows.fees) missing("fees", "fees");
      if (opens("gifts") && all.club["country"] === "DE" && !has("tax_office", "tax_number", "tax_notice_on")) missing("tax", "settings", "gifts");
    }
  }

  // ── who comes, and who goes ──
  const wanting = groupBy(rows.applicants, "application_id");
  for (const a of rows.applications) {
    const who = nameOf(a);
    const others = (wanting.get(String(a["id"])) ?? []).filter((p) => nameOf(p) !== who);
    const children = others.filter((p) => day(p["born_on"]) !== null && ageOn(day(p["born_on"])!, on) < 18);
    const wants = (wanting.get(String(a["id"])) ?? []).flatMap((p) => {
      const names = listOf(p["departments_wanted"]).flatMap((d) => str(all.departments.get(d)?.["name"]) ?? []);
      return names.length === 0 ? [] : [t("office.today.wants", { name: str(p["first_name"]) ?? "", what: list(names) })];
    });
    out.push({
      key: `application-${String(a["id"])}`, at: String(a["created_at"]), since: since(String(a["created_at"])),
      title: others.length === 0 ? t("office.today.joins", { name: who }) : t(children.length === others.length ? "office.today.joinsChildren" : "office.today.joinsOthers", { name: who, n: others.length }),
      ...(wants.length === 0 ? {} : { sub: wants.join(gap) }), act: look("application", String(a["id"])),
    });
  }
  for (const n of rows.notices) {
    const [who, by] = [someone(n["person_id"]), idOf(n["guardian_id"])];
    const statutes = dayByStatutes(port, all.club, n);
    const sooner = day(n["last_day"])! < on || statutes !== null;
    out.push({
      key: `notice-${String(n["id"])}`, at: String(n["created_at"]), since: since(String(n["created_at"])),
      title: by === null ? t("office.today.leaves", { name: who }) : t("office.today.leavesBy", { name: someone(by), child: str(all.people.get(String(n["person_id"]))?.["first_name"]) ?? who }),
      sub: statutes === null ? t("office.today.lastDay", { day: f.dayYear(day(n["last_day"])!) }) : t("office.notice.sooner", { day: f.dayYear(day(n["last_day"])!), by: f.dayYear(statutes) }),
      act: sooner || !isHere(memberOf.get(String(n["member_id"])) ?? {}) ? look("member", String(n["member_id"])) : { label: t("office.today.confirm"), icon: "check", notice: n },
    });
  }
  // ── what somebody has to bring, or to say ──
  const latest = new Map<string, Row>();
  for (const p of rows.proofs) {
    const key = `${String(p["member_id"])}/${String(p["what"])}`;
    if (day(p["valid_until"])! > (day(latest.get(key)?.["valid_until"]) ?? "")) latest.set(key, p);
  }
  for (const p of latest.values()) {
    const [end, member] = [day(p["valid_until"])!, memberOf.get(String(p["member_id"]))];
    if (member === undefined || member["state"] !== "active" || end >= on || end < addDays(on, -ASK_DAYS)) continue;
    const person = all.people.get(String(member["person_id"]))!;
    const mail = person["no_mail_since"] == null && person["bounced_at"] == null ? str(person["email"]) : null;
    out.push({
      key: `proof-${String(p["id"])}`, at: end, since: since(end), title: t("office.today.proof", { name: nameOf(person) }), sub: t("office.today.proofSub"),
      act: mail === null ? look("member", String(member["id"])) : { label: t("office.today.write", { name: str(person["first_name"]) ?? nameOf(person) }), icon: "mail", mail },
    });
  }
  const parents = groupBy(rows.ties.filter((g) => g["office_confirmed_at"] == null), "guardian_id");
  for (const [guardian, ties] of parents) {
    const children = ties.map((g) => hereOf.get(String(g["person_id"]))).filter((m) => m !== undefined);
    if (children.length === 0) continue;
    out.push({
      key: `parent-${guardian}`, at: String(ties[0]!["created_at"]), since: since(String(ties[0]!["created_at"])),
      title: t("office.today.parent", { name: someone(guardian), child: list(children.map((m) => str(all.people.get(String(m["person_id"]))?.["first_name"]) ?? "")) }), sub: t("office.today.parentSub"), act: look("member", String(children[0]!["id"])),
    });
  }
  if (me.can("notices", "update")) {
    // Whoever pays may be no member: then what is known of them stands with somebody they pay for.
    const reach = new Map(hereOf);
    for (const m of hereOf.values()) {
      const payer = payerOf(all, m, on);
      if (payer !== null && !reach.has(payer)) reach.set(payer, m);
    }
    for (const [person, member] of reach) {
      const row = all.people.get(person);
      if (row === undefined) continue;
      if (row["bounced_at"] != null && row["no_mail_since"] == null) out.push({ key: `bounced-${person}`, at: String(row["bounced_at"]), since: since(String(row["bounced_at"])), title: t("office.today.bounced", { name: nameOf(row) }), sub: t("office.today.bouncedSub"), act: look(all.householdOf.has(String(member["person_id"])) && !hereOf.has(person) ? "household" : "member", all.householdOf.has(String(member["person_id"])) && !hereOf.has(person) ? String(all.householdOf.get(String(member["person_id"]))!["id"]) : String(member["id"])) });
      if (!hereOf.has(person)) continue;
      const born = day(row["born_on"]);
      if (born === null || str(row["email"]) !== null || row["no_mail_since"] != null) continue;
      const of18 = birthdayAt(born, 18);
      if (of18 <= addDays(on, SOON) && of18 >= addDays(on, -ASK_DAYS)) out.push({ key: `eighteen-${person}`, at: addDays(of18, -SOON), since: of18 <= on ? since(of18) : until(of18), title: t(of18 <= on ? "office.today.isEighteen" : "office.today.eighteen", { name: nameOf(row), day: f.day(of18) }), sub: t("office.today.eighteenSub"), act: look("member", String(member["id"])) });
    }
    // Struck off by the board: a mail has gone by itself, and the statutes want it in writing.
    for (const m of all.members) if (["struck", "excluded"].includes(String(m["state"])) && m["told_on"] == null && (day(m["leaves_on"]) ?? "") >= addDays(on, -ASK_DAYS)) out.push({ key: `struck-${String(m["id"])}`, at: day(m["leaves_on"])!, since: since(day(m["leaves_on"])!), title: t("office.today.struck", { name: someone(m["person_id"]) }), sub: t("office.today.struckSub"), act: { label: t("office.today.letter"), icon: "printer", go: ["member", String(m["id"])] } });
    // Whoever has left, or left a department, and still stands on a trainer's list.
    const gone = all.members.flatMap((m) => {
      const groups = all.inGroups.get(String(m["id"])) ?? [];
      if (groups.length === 0) return [];
      const places = byId(all.inDepartments.get(String(m["id"])) ?? []);
      const over = groups.filter((g) => !isHere(m) || (day(places.get(String(g["department_member_id"]))?.["to_on"]) ?? "9999") < on);
      return over.length === 0 ? [] : [{ m, over }];
    });
    if (gone.length > 0) out.push({
      key: "gone", at: gone.map(({ m }) => day(m["leaves_on"]) ?? on).sort()[0]!, since: t("office.today.afterTwo"), title: t("office.today.gone", { n: gone.length }), sub: list(gone.slice(0, 6).map(({ m }) => someone(m["person_id"]))) + (gone.length > 6 ? " …" : ""),
      act: { label: t("office.today.goneGo"), icon: "check", groups: gone.flatMap(({ over }) => over.map((g) => String(g["id"]))) },
    });
  }

  // ── offices and trainers ──
  const accounts = new Map([...all.people.values()].flatMap((p) => (str(p["user_id"]) === null ? [] : [[String(p["user_id"]), nameOf(p)] as const])));
  const ending = groupBy(rows.groupStaff.filter((s) => { const last = day(s["to_on"]); return last !== null && last >= on && last <= addDays(on, 7); }), "user_id");
  for (const [user, places] of ending) {
    const groups = places.map((p) => all.groups.get(String(p["group_id"]))).filter((g) => g !== undefined);
    if (groups.length === 0) continue;
    const last = places.map((p) => day(p["to_on"])!).sort()[0]!;
    out.push({
      key: `trainer-${user}`, at: addDays(last, -7), since: ends(last), title: accounts.has(user) ? t("office.today.trainer", { name: accounts.get(user)!, day: f.day(last) }) : t("office.today.trainerOne", { day: f.day(last) }),
      sub: t("office.today.trainerSub", { groups: list(groups.map((g) => str(g["name"]) ?? "")), n: groups.reduce((n, g) => n + (num(g["size"]) ?? 0), 0) }), act: look("department", String(groups[0]!["department_id"])),
    });
  }
  // Children are not left with somebody whose certificate nobody has looked at. Those who never showed one are one line together.
  const called = (u: Uncertain) => accounts.get(u.user) ?? rows.signIns.get(u.user) ?? t("office.today.certSomebody");
  const taught = (u: Uncertain) => list(u.groups.map((g) => str(g["name"]) ?? ""));
  const never = rows.uncertain.filter((u) => u.until === null);
  if (never.length > 0) out.push({
    key: "cert-none", at: on, since: t("office.today.now"), title: never.length === 1 ? t("office.today.certNone", { name: called(never[0]!) }) : t("office.today.certNoneMany", { n: never.length }),
    sub: never.length === 1 ? t("office.today.certSub", { groups: taught(never[0]!) }) : `${list(never.slice(0, 6).map(called))}${never.length > 6 ? " …" : ""}`, act: look("department", String(never[0]!.groups[0]!["id"])),
  });
  for (const u of rows.uncertain) {
    if (u.until !== null) out.push({ key: `cert-${u.user}`, at: u.until, since: u.until < on ? since(u.until) : until(u.until), title: t(u.until < on ? "office.today.certOver" : "office.today.certEnds", { name: called(u), day: f.dayYear(u.until) }), sub: t("office.today.certSub", { groups: taught(u) }), act: look("department", String(u.groups[0]!["id"])) });
  }
  const offices = byId(rows.offices);
  for (const term of rows.terms) {
    const last = day(term["to_on"]);
    if (last === null || last < addDays(on, -ASK_DAYS) || last > addDays(on, SOON) || !yes(offices.get(String(term["office_id"]))?.["active"])) continue;
    if (rows.terms.some((x) => x !== term && x["office_id"] === term["office_id"] && day(x["from_on"])! > day(term["from_on"])!)) continue;
    out.push({
      key: `term-${String(term["id"])}`, at: addDays(last, -SOON), since: ends(last), title: t(last < on ? "office.today.termOver" : "office.today.term", { office: str(offices.get(String(term["office_id"]))?.["name"]) ?? "", name: someone(term["person_id"]), day: f.day(last) }), sub: t("office.today.termSub"),
      act: opens("settings") && me.can("office_terms", "update") ? { label: t("office.today.termGo"), icon: "arrow-right", go: ["settings", "offices"] } : look("member", String(hereOf.get(String(term["person_id"]))?.["id"] ?? "")),
    });
  }

  // ── the general meeting: its letters, the mails that did not go, and the minutes ──
  const [letters, notSent] = [groupBy(rows.byPost, "meeting_id"), groupBy(rows.notSent, "meeting_id")];
  for (const m of rows.meetings) {
    const [id, held] = [String(m["id"]), f.dayOf(String(m["starts_at"]))];
    const sub = t("office.today.postSub", { title: str(m["title"]) ?? "", day: f.day(String(m["starts_at"])) });
    const off = m["state"] === "called_off";
    // One letter to one address, whoever of a family it is for.
    const n = new Set((letters.get(id) ?? []).map((r) => idOf(r["told_id"]) ?? idOf(r["person_id"]))).size;
    const last = day(m["invite_by"]) ?? addDays(held, -(num(all.club["invite_days"]) ?? 14));
    // A letter that is late still has to go: it does not leave the list with its last day.
    if (n > 0) out.push({ key: `letters-${id}`, at: String(m["invited_at"]), since: off || last < on ? since(off ? String(m["invited_at"]) : last) : until(last), title: t(off ? "office.today.postOff" : "office.today.post", { n }), sub, act: { label: t("office.today.print", { n }), icon: "printer", go: ["meeting", id] } });
    const failed = new Set((notSent.get(id) ?? []).map((r) => idOf(r["person_id"]))).size;
    if (failed > 0 && held >= on) out.push({ key: `unsent-${id}`, at: String(m["invited_at"]), since: last < on ? since(last) : until(last), title: t("office.today.unsent", { n: failed }), sub, act: look("meeting", id) });
    if (m["state"] === "held" || (m["state"] === "invited" && held < on)) out.push({ key: `minutes-${id}`, at: held, since: since(held), title: t(m["state"] === "held" ? "office.today.minutes" : "office.today.notClosed"), sub, act: { label: t(m["state"] === "held" ? "office.today.minutesGo" : "office.today.closeGo"), icon: "arrow-right", go: [m["state"] === "held" ? "minutes" : "meetingday", id] } });
  }

  // ── money ──
  const treasurer = me.roles.includes("treasurer");
  for (const r of rows.runs) {
    const [id, title] = [String(r["id"]), str(r["title"]) ?? ""];
    const mine = String(r["made_by"] ?? "") === me.id;
    const [note, whole] = [str(r["sent_back_note"]), num(r["complete"]) === 1];
    if (r["state"] === "writing" && treasurer) out.push({ key: `run-${id}`, at: String(r["created_at"]), since: since(String(r["created_at"])), title: t(note !== null ? "office.today.sentBack" : whole ? "office.today.toLook" : "office.today.unsaved", { title }), sub: note ?? t(whole ? "office.today.toLookSub" : "office.today.unsavedSub"), act: { label: t("office.today.goOn"), icon: "arrow-right", go: ["run", id] } });
    if (r["state"] === "checked" && (!mine || num(r["second_look"]) === 0)) out.push({ key: `run-${id}`, at: String(r["created_at"]), since: since(String(r["created_at"])), title: t("office.today.secondLook", { title }), sub: t("office.today.secondLookSub", { n: num(r["payers"]) ?? 0, sum: f.money(num(r["total"]) ?? 0) }), act: look("run", id) });
  }
  if (treasurer) {
    // A debit that came back waits for an answer, on its own line below: it goes into no file before the bill has a new day.
    const waits = (b: Row) => rows.returned.some((l) => String(l["bill_id"]) === String(b["id"]) && day(l["due_on"])! >= day(b["due_on"])!);
    const by = groupBy(rows.ready.filter((b) => !waits(b)), "due_on");
    for (const [due, bills] of by) {
      const run = rows.runs.find((r) => day(r["due_on"]) === due.slice(0, 10));
      if (run === undefined) continue;
      const [from, last] = [day(run["file_from"])!, day(run["file_until"])!];
      out.push({ key: `file-${due}`, at: from, since: last < on ? since(last) : until(last), title: t("office.today.file", { day: f.day(due) }), sub: t("office.today.fileSub", { n: bills.length, sum: f.money(bills.reduce((n, b) => n + (num(b["balance"]) ?? 0), 0)) }), act: { label: t("office.today.fileGo"), icon: "arrow-right", go: ["bank"] } });
    }
    for (const file of rows.files) {
      const [id, due] = [String(file["id"]), day(file["due_on"])!];
      if (file["state"] === "made") out.push({ key: `made-${id}`, at: String(file["created_at"]), since: until(due), title: t("office.today.upload", { day: f.day(due) }), sub: t("office.today.fileSub", { n: num(file["count"]) ?? 0, sum: f.money(num(file["total"]) ?? 0) }), act: { label: t("office.today.fileGo"), icon: "arrow-right", go: ["bankfile", id] } });
      else if (due < on) out.push({ key: `sent-${id}`, at: due, since: since(due), title: t("office.today.credited", { day: f.day(due) }), sub: t("office.today.fileSub", { n: num(file["count"]) ?? 0, sum: f.money(num(file["total"]) ?? 0) }), act: { label: t("office.today.fileGo"), icon: "arrow-right", go: ["bankfile", id] } });
    }
    const open = byId(rows.bills);
    const back = rows.returned.filter((l) => open.has(String(l["bill_id"])));
    if (back.length > 0) out.push({ key: "returned", at: back.map((l) => day(l["returned_on"])!).sort()[0]!, since: since(back.map((l) => day(l["returned_on"])!).sort()[0]!), title: t("office.today.returned", { n: back.length }), sub: list(back.slice(0, 6).map((l) => someone(l["payer_id"]))) + (back.length > 6 ? " …" : ""), act: look("returned") });
    const decided = new Map(rows.arrears.map((a) => [String(a["payer_id"]), a]));
    const late = rows.bills.filter((b) => day(b["due_on"])! < on && !stands(decided.get(String(b["payer_id"])) ?? null, on) && !back.some((l) => l["bill_id"] === b["id"]));
    if (late.length > 0) out.push({ key: "late", at: late.map((b) => day(b["due_on"])!).sort()[0]!, since: since(late.map((b) => day(b["due_on"])!).sort()[0]!), title: t("office.today.late", { n: late.length }), sub: t("office.today.lateSub", { sum: f.money(late.reduce((n, b) => n + (num(b["balance"]) ?? 0), 0)) }), act: look("behind") });
  }
  if (rows.forBoard.length > 0) out.push({ key: "board", at: on, since: t("office.today.now"), title: t("office.today.board", { n: rows.forBoard.length }), sub: list(rows.forBoard.slice(0, 6).map((p) => str(p["name"]) ?? "")) + (rows.forBoard.length > 6 ? " …" : ""), act: look("behind") });
  if (rows.nobody > 0) out.push({ key: "nobody", at: "9999", since: t("office.today.yearly"), title: t("office.today.nobody", { n: rows.nobody }), sub: t("office.today.nobodySub"), act: { label: t("office.today.nobodyGo", { n: rows.nobody }), icon: "arrow-right", go: ["members", "nobody"] } });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** The next day that stands in the club's calendar. */
export function nextDay(port: StaffPort, rows: TodayRows): { at: string; what: string } | null {
  const now = new Date(port.now()).toISOString();
  const all = [
    ...rows.meetings.filter((m) => String(m["starts_at"]) > now).map((m) => ({ at: String(m["starts_at"]), what: str(m["title"]) ?? "" })),
    ...rows.closures.filter((c) => yes(c["active"]) && day(c["from_on"])! > today(port) && str(c["reason"]) !== null).map((c) => ({ at: day(c["from_on"])!, what: str(c["reason"])! })),
  ];
  return all.sort((a, b) => a.at.localeCompare(b.at))[0] ?? null;
}
/** Where the newest run stands on its way: checked, looked at, announced, in the bank's file, booked. */
export function runWay(rows: Pick<TodayRows, "runs" | "files">, on: string): { run: Row; now: number } | null {
  const run = [...rows.runs].sort((a, b) => Number(b["id"]) - Number(a["id"]))[0];
  if (run === undefined) return null;
  const files = rows.files.filter((x) => x["run_id"] === run["id"]);
  return { run, now: run["state"] === "writing" ? 0 : run["state"] === "checked" ? 1 : files.some((x) => x["state"] === "sent") ? 4 : files.length === 0 && day(run["due_on"])! < on ? 5 : 3 };
}
