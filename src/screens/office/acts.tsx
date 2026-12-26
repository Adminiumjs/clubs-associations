/** What the office does at one member: each a small form over the page, with the day and the reason where the club has to be able to say why. */
import { useState, type ReactNode } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, Say, SelectField, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { PHOTO_ANSWERS } from "../../components/club.tsx";
import { lastDay, noticeRule } from "../../data/notice.ts";
import { isShown, str, yes, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { named } from "../../lib/names.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { addGuardian, answer, change, comeBack, confirmNotice, died, giveNotice, holds, intoGroup, isHere, isShutOut, join, nameOf, quit, seenProof, signInWith, strike, takeBack, tieOf, type Register } from "../../staff/ports/office.ts";
import { goStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { activeOf, Ask, FindPerson, Line, saved } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
export type Act = "menu" | "person" | "membership" | "places" | "photos" | "parent" | "notice" | "strike" | "died" | "back" | "day" | "takeBack" | "proof" | "signsIn" | { ends: Row };
export interface ActProps { port: StaffPort; all: Register; member: Row; person: Row; onClose: () => void }
const nameIn = (p: Row) => str(p["first_name"]) ?? nameOf(p);

/** What there is to change, in words; what somebody may not do is not there. */
export function Menu({ port, all, member, person, onClose, onPick }: ActProps & { onPick: (act: Act) => void }) {
  const { t } = useI18n();
  const born = day(person["born_on"]);
  const child = born !== null && ageOn(born, today(port)) < 18;
  const home = all.householdOf.get(String(person["id"]));
  const go = (act: Act, words: ReactNode) => <Btn wide onClick={() => onPick(act)}>{words}</Btn>;
  return (
    <Sheet title={t("office.menu.title", { name: nameIn(person) })} onClose={onClose}>
      <div className="col" style={{ gap: 8 }}>
        {go("person", t("office.menu.person"))}
        {isHere(member) ? go("places", t("office.menu.places")) : null}
        {isHere(member) ? go("photos", t("office.menu.photos")) : null}
        <Btn wide onClick={() => goStaff("household", home === undefined ? `p${String(person["id"])}` : String(home["id"]))}>{t("office.menu.payer")}</Btn>
        {child ? go("parent", t("office.menu.parent")) : null}
        {isHere(member) ? go("membership", t("office.menu.membership")) : null}
        {isHere(member) && port.me().can("proofs", "create") ? go("proof", t("office.menu.proof")) : null}
        {isHere(member) ? go("signsIn", t("office.menu.signsIn")) : null}
        {member["state"] === "active" ? go("notice", t("office.menu.notice")) : null}
        {isHere(member) && port.me().roles.includes("board") ? go("strike", t("office.menu.strike")) : null}
        {member["state"] !== "died" && isHere(member) ? go("died", t("office.menu.died")) : null}
      </div>
    </Sheet>
  );
}

export function Membership({ port, all, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const [kind, setKind] = useState(String(member["kind_id"]));
  const [joined, setJoined] = useState(day(member["joined_on"]) ?? "");
  const [phone, setPhone] = useState(str(member["trainer_phone"]) ?? "");
  const save = () => void saving.run(async () => {
    await change(port, "members", member, { kind_id: kind, joined_on: joined, trainer_phone: phone.trim() || null });
    saved(t("office.saved"));
    onClose();
  });
  const kinds = [...all.kinds.values()].filter((k) => yes(k["active"]) || String(k["id"]) === kind);
  return (
    <Ask title={t("office.membership.title", { name: nameIn(person) })} go={t("common.save")} saving={saving} onGo={save} onClose={onClose} off={joined === ""}>
      <SelectField label={t("office.f.kind")} hint={kind === String(member["kind_id"]) ? undefined : t("office.membership.kindHint")} value={kind} onChange={(e) => setKind(e.target.value)} options={kinds.map((k) => ({ value: String(k["id"]), label: str(k["name"]) ?? "" }))} />
      <TextField label={t("office.f.from")} type="date" value={joined} onChange={(e) => setJoined(e.target.value)} />
      <TextField label={t("office.membership.phone")} hint={t("office.membership.phoneHint")} type="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} />
    </Ask>
  );
}

/** Into a group, or into a department without one; from one group of a department to another is one step. */
export function Places({ port, all, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const on = today(port);
  const id = String(member["id"]);
  const places = (all.inDepartments.get(id) ?? []).filter((p) => holds(p, on));
  const mine = all.inGroups.get(id) ?? [];
  const [to, setTo] = useState<string | null>(null);
  const [from, setFrom] = useState(on);
  const [instead, setInstead] = useState(true);
  const groups = port.has("sport") ? activeOf(all.groups.values()).filter((g) => !mine.some((m) => m["group_id"] === g["id"])) : [];
  const free = activeOf(all.departments.values()).filter((d) => !places.some((p) => p["department_id"] === d["id"]));
  const group = to?.startsWith("g") === true ? all.groups.get(to.slice(1)) : undefined;
  const department = group !== undefined ? String(group["department_id"]) : to?.slice(1);
  const place = places.find((p) => String(p["department_id"]) === department);
  const old = group === undefined || place === undefined ? undefined : mine.find((m) => String(m["department_member_id"]) === String(place["id"]));
  const save = () => void saving.run(async () => {
    const at = place ?? (await join(port, member, department!, from));
    if (group !== undefined) await intoGroup(port, at, String(group["id"]), instead ? (old ?? null) : null);
    saved(t("office.places.done", { name: nameIn(person), where: str((group ?? all.departments.get(department!))?.["name"]) ?? "" }));
    onClose();
  });
  const departmentName = (d: unknown) => str(all.departments.get(String(d))?.["name"]) ?? "";
  return (
    <Ask title={t("office.places.title", { name: nameIn(person) })} go={t("office.places.go")} saving={saving} onGo={save} onClose={onClose} off={to === null || (place === undefined && from === "")}>
      {groups.length + free.length === 0 ? <p>{t("office.places.none")}</p> : null}
      <Choose stack label={t("office.places.where")} value={to} onPick={setTo} list={[
        ...groups.map((g) => ({ value: `g${String(g["id"])}`, label: str(g["name"]) ?? "", sub: departmentName(g["department_id"]) })),
        ...free.map((d) => ({ value: `d${String(d["id"])}`, label: str(d["name"]) ?? "", sub: t("office.places.only") })),
      ]} />
      {to !== null && place === undefined ? <TextField label={t("office.places.from", { department: departmentName(department) })} hint={t("office.places.fee")} type="date" value={from} onChange={(e) => setFrom(e.target.value)} /> : null}
      {old === undefined ? null : <Tick on={instead} onChange={setInstead} label={t("office.places.instead", { group: str(all.groups.get(String(old["group_id"]))?.["name"]) ?? "" })} />}
    </Ask>
  );
}
export function PlaceEnds({ port, all, person, place, onClose }: ActProps & { place: Row }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [last, setLast] = useState(day(place["to_on"]) ?? today(port));
  const name = str(all.departments.get(String(place["department_id"]))?.["name"]) ?? "";
  const save = () => void saving.run(async () => {
    await quit(port, place, last);
    saved(t("office.saved"));
    onClose();
  });
  return (
    <Ask title={t("office.ends.title", { name: nameIn(person), department: name })} go={t("office.ends.go")} saving={saving} onGo={save} onClose={onClose} off={last === "" || last < (day(place["from_on"]) ?? "")}>
      <p>{t("office.ends.say")}</p>
      <TextField label={t("office.ends.last")} type="date" min={day(place["from_on"]) ?? undefined} value={last} onChange={(e) => setLast(e.target.value)} />
    </Ask>
  );
}

export function Photos({ port, all, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const born = day(person["born_on"]);
  const child = born !== null && ageOn(born, today(port)) < 18;
  const home = all.householdOf.get(String(person["id"]));
  const mates = home === undefined ? [] : all.householdPeople.filter((h) => h["household_id"] === home["id"] && h["as_what"] !== "child").map((h) => all.people.get(String(h["person_id"]))).filter((p) => p !== undefined && p["id"] !== person["id"]) as Row[];
  const payer = home === undefined ? undefined : all.people.get(String(home["payer_id"]));
  const noes = useAsync(() => port.rows("photo_noes", { where: [{ column: "member_id", op: "eq", value: member["id"] }, { column: "state", op: "eq", value: "stands" }] }), [port, member]);
  const asked = [...(child ? [] : [person]), ...new Map([...mates, ...(payer === undefined || payer["id"] === person["id"] ? [] : [payer])].map((p) => [p["id"], p])).values()];
  const [by, setBy] = useState(String((asked[0] ?? person)["id"]));
  const [now, setNow] = useState(() => Object.fromEntries(Object.keys(PHOTO_ANSWERS).map((c) => [c, isShown(member, c)])));
  const save = () => void saving.run(async () => {
    for (const [purpose, given] of Object.entries(now)) if (given !== isShown(member, purpose)) await answer(port, member, purpose, given, by);
    saved(t("office.saved"));
    onClose();
  });
  return (
    <Ask title={t("office.photos.title", { name: nameIn(person) })} go={t("common.save")} saving={saving} onGo={save} onClose={onClose}>
      <p>{t(child ? "office.photos.child" : "office.photos.say")}</p>
      <div>{Object.entries(PHOTO_ANSWERS).map(([c, word]) => <Tick key={c} on={now[c]!} onChange={(on) => setNow({ ...now, [c]: on })} label={t(word)} />)}</div>
      {noes.status !== "ready" || noes.value.length === 0 ? null : (
        <Say tone="info" icon="info" title={t("office.photos.noes")}>
          {noes.value.map((no) => <span key={String(no["id"])} style={{ display: "block" }}>{t("office.photos.noBy", { who: str(no["said_by"]) ?? "", day: f.dayYear(f.dayOf(String(no["since_at"]))), what: t(PHOTO_ANSWERS[String(no["purpose"]) as keyof typeof PHOTO_ANSWERS]) })}</span>)}
          {t("office.photos.noHolds")}
        </Say>
      )}
      {asked.length > 1 ? <SelectField label={t("office.photos.by")} value={by} onChange={(e) => setBy(e.target.value)} options={asked.map((p) => ({ value: String(p["id"]), label: nameOf(p) }))} /> : null}
    </Ask>
  );
}

/** Somebody who may see a child's page: found among the people the club knows, or written down now. */
export function Parent({ port, all, person, onClose }: ActProps) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [who, setWho] = useState<string | null>(null);
  const [form, setForm] = useState({ first: "", last: str(person["last_name"]) ?? "", mail: "" });
  const [made, setMade] = useState<Row | null>(null);
  const known = who === null ? null : (all.people.get(who) ?? null);
  const mail = known === null ? form.mail.trim() : (str(known["email"]) ?? "");
  const before = useAsync(async () => (who === null ? undefined : tieOf(port, who, person)), [port, who, person]);
  const shut = before.status === "ready" && isShutOut(before.value) ? before.value! : null;
  const save = () => void saving.run(async () => {
    let parent = known ?? made;
    if (parent === null) {
      parent = await port.save("people", named({ first_name: form.first.trim() || null, last_name: form.last.trim(), email: form.mail.trim() || null, sign_in_email: await signInWith(port, form.mail) }));
      setMade(parent);
    }
    await addGuardian(port, String(parent["id"]), person);
    saved(t("office.parent.done", { name: nameOf(parent) }));
    onClose();
  });
  return (
    <Ask title={t("office.parent.title", { name: nameIn(person) })} go={t("office.parent.go")} saving={saving} onGo={save} onClose={onClose} off={known === null && form.last.trim() === ""} taken={t("office.parent.taken")}>
      <p>{t("office.parent.say")}</p>
      {known !== null ? <div className="row wrap"><Line icon="check">{nameOf(known)}</Line><Btn kind="quiet" onClick={() => setWho(null)}>{t("office.same.no")}</Btn></div> : (
        <>
          <FindPerson all={all} label={t("office.parent.find")} not={[String(person["id"])]} onPick={(p) => setWho(String(p["id"]))} />
          <h3>{t("office.parent.new")}</h3>
          <div className="o-cols">
            <TextField label={t("office.f.first")} maxLength={80} autoComplete="off" value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} />
            <TextField label={t("office.f.last")} maxLength={80} autoComplete="off" value={form.last} onChange={(e) => setForm({ ...form, last: e.target.value })} />
            <div className="wide"><TextField label={t("office.f.mail")} type="email" maxLength={254} autoComplete="off" value={form.mail} onChange={(e) => setForm({ ...form, mail: e.target.value })} /></div>
          </div>
        </>
      )}
      {shut === null ? null : <Say tone="warn" icon="circle-alert">{t("office.parent.shut", { name: nameOf(known ?? {}), day: f.dayYear(f.dayOf(String(shut["ended_at"]))) })}</Say>}
      {mail === "" && (known !== null || form.first !== "") ? <Say tone="warn" icon="mail-x">{t("office.parent.noMail")}</Say> : null}
    </Ask>
  );
}

/** A notice that came on paper, by mail or by word. The statutes say the day; the office may say another one. */
export function Notice({ port, all, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const on = today(port);
  const born = day(person["born_on"]);
  const child = born !== null && ageOn(born, on) < 18;
  const [received, setReceived] = useState(on);
  const [picked, setPicked] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const statutes = received === "" ? on : lastDay(received, noticeRule(all.club)).day;
  const last = picked ?? statutes;
  const save = () => void saving.run(async () => {
    await giveNotice(port, member, { received, last, reason, from: child ? "guardian" : "office" });
    saved(t("office.today.confirmed", { name: nameOf(person), day: f.dayYear(last) }));
    onClose();
  });
  return (
    <Ask title={t("office.notice.title", { name: nameIn(person) })} go={t("office.notice.go")} saving={saving} onGo={save} onClose={onClose} off={received === "" || last === "" || last < received}>
      <div className="o-cols">
        <TextField label={t("office.notice.received")} type="date" max={on} value={received} onChange={(e) => setReceived(e.target.value)} />
        <TextField label={t("office.notice.last")} type="date" min={received} value={last} hint={last === statutes ? t("office.notice.statutes") : t("office.notice.other", { day: f.dayYear(statutes) })} onChange={(e) => setPicked(e.target.value)} />
      </div>
      <TextArea label={t("office.notice.reason")} maxLength={300} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="mut">{t("office.notice.say")}</p>
    </Ask>
  );
}
export function OtherDay({ port, notice, person, onClose }: ActProps & { notice: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [last, setLast] = useState(day(notice["last_day"]) ?? "");
  const save = () => void saving.run(async () => {
    await confirmNotice(port, notice, last);
    saved(t("office.today.confirmed", { name: nameOf(person), day: f.dayYear(last) }));
    onClose();
  });
  return (
    <Ask title={t("office.notice.day", { name: nameIn(person) })} go={t("office.notice.confirm")} saving={saving} onGo={save} onClose={onClose} off={last === ""}>
      <TextField label={t("office.notice.last")} type="date" min={day(notice["received_on"]) ?? undefined} value={last} onChange={(e) => setLast(e.target.value)} hint={day(notice["wanted_on"]) === null ? undefined : t("office.notice.wanted", { day: f.dayYear(day(notice["wanted_on"])!) })} />
    </Ask>
  );
}

/** Only the board ends a membership against somebody's will: a day, and the reason that stands in the letter. */
export function Strike({ port, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const [how, setHow] = useState<"struck" | "excluded" | null>(null);
  const [on, setOn] = useState(today(port));
  const [reason, setReason] = useState("");
  const save = () => void saving.run(async () => {
    await strike(port, member, how!, on, reason);
    saved(t("office.strike.done", { name: nameOf(person) }));
    onClose();
  });
  return (
    <Ask title={t("office.strike.title", { name: nameIn(person) })} go={t("office.strike.go")} saving={saving} onGo={save} onClose={onClose} off={how === null || on === "" || reason.trim() === ""}>
      <Choose stack label={t("office.strike.how")} value={how} onPick={setHow} list={[{ value: "struck", label: t("office.strike.struck"), sub: t("office.strike.struckSub") }, { value: "excluded", label: t("office.strike.excluded"), sub: t("office.strike.excludedSub") }]} />
      <TextField label={t("office.strike.on")} type="date" max={today(port)} value={on} onChange={(e) => setOn(e.target.value)} />
      <TextArea label={t("office.strike.reason")} hint={t("office.strike.reasonHint")} maxLength={300} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />
      <Say tone="warn" icon="circle-alert">{t("office.strike.warn", { name: nameIn(person) })}</Say>
    </Ask>
  );
}
export function TakeBack({ port, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const save = () => void saving.run(async () => {
    await takeBack(port, member);
    saved(t("office.takeBack.done", { name: nameOf(person) }));
    onClose();
  });
  return (
    <Ask title={t("office.takeBack.title", { name: nameIn(person) })} go={t("office.takeBack.go")} saving={saving} onGo={save} onClose={onClose}>
      <p>{t("office.takeBack.say", { name: nameIn(person), no: String(member["number_seq"]) })}</p>
      <p>{t("office.takeBack.mail")}</p>
    </Ask>
  );
}
export function Proof({ port, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const on = today(port);
  const [what, setWhat] = useState<string | null>(null);
  const [until, setUntil] = useState("");
  const save = () => void saving.run(async () => {
    await seenProof(port, member, what!, until);
    saved(t("office.proof.done"));
    onClose();
  });
  return (
    <Ask title={t("office.proof.title", { name: nameIn(person) })} go={t("common.save")} saving={saving} onGo={save} onClose={onClose} off={what === null || until === "" || until < on}>
      <Choose stack label={t("office.proof.what")} value={what} onPick={setWhat} list={(["student", "unemployed", "other"] as const).map((value) => ({ value, label: t(`office.proof.${value}`) }))} />
      <TextField label={t("office.proof.until")} hint={t("office.proof.untilHint")} type="date" min={on} value={until} error={until !== "" && until < on ? t("office.proof.over") : undefined} onChange={(e) => setUntil(e.target.value)} />
      <Line icon="eye-off">{t("office.proof.noPaper")}</Line>
    </Ask>
  );
}
/** Which staff account is this person's: their certificate, their groups and what they hand over are found by it. It opens nothing. */
export function SignsInAs({ port, all, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const read = useAsync(() => port.signIns(), [port]);
  const [who, setWho] = useState(str(person["user_id"]) ?? "");
  if (read.status !== "ready") return <Sheet title={t("office.signsIn.title", { name: nameIn(person) })} onClose={onClose}>{read.status === "loading" ? <Loading /> : <NotRead error={read.error} onRetry={read.reload} />}</Sheet>;
  const taken = new Set([...all.people.values()].filter((p) => p["id"] !== person["id"]).map((p) => str(p["user_id"])));
  const free = (read.value ?? []).filter((s) => !taken.has(s.id));
  const save = () => void saving.run(async () => {
    await change(port, "people", person, { user_id: who === "" ? null : who });
    saved(t("office.saved"));
    onClose();
  });
  return (
    <Ask title={t("office.signsIn.title", { name: nameIn(person) })} go={t("common.save")} saving={saving} onGo={save} onClose={onClose}>
      <SelectField label={t("office.signsIn.who")} hint={t("office.signsIn.hint")} value={who} onChange={(e) => setWho(e.target.value)} options={[{ value: "", label: t("office.signsIn.nobody") }, ...free.map((s) => ({ value: s.id, label: s.name }))]} />
    </Ask>
  );
}
export function Died({ port, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const [on, setOn] = useState(today(port));
  const save = () => void saving.run(async () => {
    await died(port, member, on);
    saved();
    onClose();
  });
  return (
    <Ask title={t("office.died.title", { name: nameOf(person) })} go={t("office.died.go")} saving={saving} onGo={save} onClose={onClose} off={on === ""}>
      <p>{t("office.died.say")}</p>
      <TextField label={t("office.died.on")} type="date" max={today(port)} value={on} onChange={(e) => setOn(e.target.value)} />
    </Ask>
  );
}
/** Somebody who left and comes back is a member anew, with a new number; the old time stays as it was. */
export function Back({ port, all, member, person, onClose }: ActProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const kinds = activeOf(all.kinds.values());
  const [kind, setKind] = useState(kinds.some((k) => k["id"] === member["kind_id"]) ? String(member["kind_id"]) : String(kinds[0]?.["id"] ?? ""));
  const [from, setFrom] = useState(today(port));
  const departments = activeOf(all.departments.values());
  const [picked, setPicked] = useState<readonly string[]>(() => (all.inDepartments.get(String(member["id"])) ?? []).map((d) => String(d["department_id"])).filter((d) => departments.some((x) => String(x["id"]) === d)));
  const save = () => void saving.run(async () => {
    const made = await comeBack(port, person, { kind_id: kind, joined_on: from }, picked);
    saved(t("office.back.done", { name: nameOf(person), no: String(made["number_seq"]) }));
    onClose();
    goStaff("member", String(made["id"]));
  });
  return (
    <Ask title={t("office.back.title", { name: nameIn(person) })} go={t("office.back.go")} saving={saving} onGo={save} onClose={onClose} off={from === "" || kind === ""}>
      <p>{t("office.back.say", { no: String(member["number_seq"]) })}</p>
      <div className="o-cols">
        <TextField label={t("office.f.from")} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <SelectField label={t("office.f.kind")} value={kind} onChange={(e) => setKind(e.target.value)} options={kinds.map((k) => ({ value: String(k["id"]), label: str(k["name"]) ?? "" }))} />
      </div>
      <div role="group" aria-label={t("office.new.departments")}>{departments.map((d) => { const id = String(d["id"]); return <Tick key={id} on={picked.includes(id)} onChange={(on) => setPicked(on ? [...picked, id] : picked.filter((x) => x !== id))} label={str(d["name"])} />; })}</div>
    </Ask>
  );
}
