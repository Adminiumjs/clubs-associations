/**
 * Somebody new, in one go: a name, a birthday, where they live and what they join. A number comes by itself. A family is
 * entered one after the other: the next one keeps the address, the household and who pays.
 */
import { useEffect, useRef, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, Patch } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, Pick, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { hrefOf } from "../../app/address.ts";
import { idOf, str, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { named } from "../../lib/names.ts";
import { carry } from "../../lib/pieces.tsx";
import { today } from "../../staff/port.ts";
import { addHousehold, addMember, alike, askGuardian, comeBack, intoHousehold, intoTheirGroups, isExampleClub, isHere, nameOf, payerOf, signInWith, type AsWhat } from "../../staff/ports/office.ts";
import { goStaff } from "../../staff/state.ts";
import { activeOf, ExampleHere, FindPerson, Line, Office, saved, Trouble, useRegister } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
interface Draft {
  first: string; last: string; born: string; kind: string; from: string; departments: string[];
  /** Somebody here they live with, or their household since the last one was saved. */
  with: string | null;
  street: string; zip: string; town: string; mail: string; phone: string;
  pays: "self" | "home" | "known" | "new"; payer: string | null; payerFirst: string; payerLast: string; payerMail: string; parent: boolean;
  /** Known already, and what of them was saved before a line broke. */
  known: string | null; asked: string[];
  made: { person?: Row; member?: Row; payer?: Row };
}
const BLANK: Draft = { first: "", last: "", born: "", kind: "", from: "", departments: [], with: null, street: "", zip: "", town: "", mail: "", phone: "", pays: "self", payer: null, payerFirst: "", payerLast: "", payerMail: "", parent: false, known: null, asked: [], made: {} };
/** Half a form is not lost when somebody looks a name up in between. */
let draft = BLANK;
carry("office-new-member", () => (draft === BLANK ? undefined : draft), (kept: Draft) => { draft = { ...BLANK, ...kept }; });

export default function AddMember({ port }: ScreenProps) {
  const { t } = useI18n();
  const read = useKept(useRegister(port));
  const saving = useSaving();
  const [form, setForm] = useState(draft);
  const [missing, setMissing] = useState(false);
  const [done, setDone] = useState<{ member: Row; name: string; shut: boolean } | null>(null);
  const first = useRef<HTMLDivElement>(null);
  const on = today(port);
  const set = (patch: Partial<Draft>) => setForm((was) => (draft = { ...was, ...patch }));
  useEffect(() => {
    if (done === null) first.current?.querySelector("input")?.focus();
  }, [done, read.status]);
  const title = t("office.new.title");
  const back = () => goStaff("members");
  if (read.status === "loading") return <Office title={title} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={title} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const all = read.value;
  const kinds = activeOf(all.kinds.values());
  const departments = activeOf(all.departments.values());
  const kind = form.kind !== "" ? form.kind : String(kinds[0]?.["id"] ?? "");
  const from = form.from !== "" ? form.from : on;
  const housemate = form.with === null ? null : (all.people.get(form.with) ?? null);
  const home = form.with === null ? undefined : all.householdOf.get(form.with);
  const known = form.known === null ? null : (all.people.get(form.known) ?? null);
  const born = form.born !== "" ? form.born : day(known?.["born_on"]);
  const child = born !== null && born <= on && ageOn(born, on) < 18;
  const homePayer = home !== undefined ? idOf(home["payer_id"]) : form.with === null ? null : (payerOf(all, all.members.find((m) => isHere(m) && String(m["person_id"]) === form.with) ?? { person_id: form.with }, on) ?? form.with);
  const pays = form.pays === "self" && child ? null : form.pays === "home" && homePayer === null ? null : form.pays;
  const same = form.known !== null || done !== null ? [] : alike(all, { first_name: form.first, last_name: form.last, born_on: form.born === "" ? null : form.born }).filter((p) => !form.asked.includes(String(p["id"])));
  const taken = form.mail.trim() === "" ? undefined : [...all.people.values()].find((p) => str(p["sign_in_email"])?.toLowerCase() === form.mail.trim().toLowerCase() && p["id"] !== known?.["id"]);
  const wrong = {
    last: form.last.trim() === "" && known === null, born: form.born !== "" && form.born > on, kind: kind === "",
    pays: pays === null || (pays === "known" && form.payer === null) || (pays === "new" && form.payerLast.trim() === ""),
  };
  const say = (bad: boolean, words: string) => (missing && bad ? words : undefined);

  const save = () => {
    if (Object.values(wrong).some(Boolean) || same.length > 0) return setMissing(true);
    void saving.run(async () => {
      const place = { street: form.street.trim() || null, zip: form.zip.trim() || null, town: form.town.trim() || null };
      const mail = form.mail.trim() || null;
      const made = { ...form.made };
      const keep = (patch: Draft["made"]) => { Object.assign(made, patch); set({ made: { ...made } }); };
      const values = { kind_id: kind, joined_on: from };
      if (known !== null) {
        const patch = Object.fromEntries(Object.entries({ ...place, phone: form.phone.trim() || null, ...(mail === null ? {} : { email: mail, ...(str(known["sign_in_email"]) === null ? { sign_in_email: await signInWith(port, mail) } : {}) }) }).filter(([c, v]) => v !== null && v !== str(known[c])));
        if (Object.keys(patch).length > 0) await port.update("people", String(known["id"]), patch);
        if (made.member === undefined) keep({ person: known, member: await comeBack(port, known, values, form.departments) });
      } else {
        if (made.person === undefined) keep({ person: await port.save("people", named({ first_name: form.first.trim() || null, last_name: form.last.trim(), born_on: form.born || null, birth_year: form.born === "" ? null : Number(form.born.slice(0, 4)), ...place, email: mail, sign_in_email: await signInWith(port, mail), phone: form.phone.trim() || null, language: str(housemate?.["language"]) })) });
        if (made.member === undefined) keep({ member: (await addMember(port, { person: made.person!, member: values, departments: form.departments })).member });
      }
      await intoTheirGroups(port, made.member!, form.departments, all.groups.values(), born);
      const me = String(made.person!["id"]);
      if (pays === "new" && made.payer === undefined) keep({ payer: await port.save("people", named({ first_name: form.payerFirst.trim() || null, last_name: form.payerLast.trim(), email: form.payerMail.trim() || null, sign_in_email: await signInWith(port, form.payerMail), ...place })) });
      const payer = pays === "new" ? String(made.payer!["id"]) : pays === "known" ? form.payer! : pays === "home" ? homePayer! : me;
      const as: AsWhat = child ? "child" : "adult";
      if (home !== undefined) {
        await intoHousehold(port, String(home["id"]), [{ id: me, as }]);
        if (payer !== idOf(home["payer_id"])) await port.update("members", String(made.member!["id"]), { payer_id: payer });
      } else if (housemate !== null || payer !== me) {
        const mates = housemate === null || housemate["id"] === me ? [] : [{ id: String(housemate["id"]), as: ((): AsWhat => { const b = day(housemate["born_on"]); return b !== null && ageOn(b, on) < 18 ? "child" : "adult"; })() }];
        await addHousehold(port, str(made.person!["last_name"]) ?? form.last.trim(), payer, [...mates, { id: me, as }]);
      }
      const shut = child && form.parent && payer !== me && !(await askGuardian(port, payer, made.person!));
      const name = nameOf(made.person!);
      // The next one of the family keeps what they share; the last name is typed again only where it differs.
      // Only for whoever goes on with the family: somebody who comes back later starts with an empty form, not in this household.
      draft = BLANK;
      setForm({ ...BLANK, last: str(made.person!["last_name"]) ?? "", kind, from, street: form.street, zip: form.zip, town: form.town, with: me, pays: "home", parent: form.parent });
      setMissing(false);
      setDone({ member: made.member!, name, shut });
      saved();
    });
  };
  if (done !== null)
    return (
      <Office
        title={t("office.new.done", { name: done.name })}
        say={<span className="row"><Patch no={done.member["number_seq"]} /><span>{t("office.new.doneSay")}</span></span>}
        onBack={back}
        act={<><Next icon="plus" line={t("office.new.nextLine")} onPress={() => { draft = form; setDone(null); }}>{t("office.new.next")}</Next><Btn wide icon="plus" onClick={() => { draft = BLANK; setForm(BLANK); setDone(null); }}>{t("office.new.another")}</Btn></>}
      >
        <div className="rule row wrap" style={{ paddingTop: 18 }}>
          {done.shut ? <Say tone="warn" icon="circle-alert">{t("office.new.shut")}</Say> : null}
          <NextLess id={String(done.member["id"])} name={done.name} />
          <Btn onClick={back}>{t("office.list.back")}</Btn>
        </div>
      </Office>
    );
  return (
    <Office form title={title} say={t("office.new.say")} onBack={back} act={<><Next icon="check" busy={saving.busy} line={form.first.trim() === "" ? t("office.new.lineNobody") : t("office.new.line", { name: form.first.trim() })} onPress={save}>{t("office.new.save")}</Next>{missing && (Object.values(wrong).some(Boolean) || same.length > 0) ? <p className="bad" role="alert">{t("office.new.missing")}</p> : null}<Trouble saving={saving} onRetry={save} />{draft === BLANK ? null : <Btn wide onClick={() => { draft = BLANK; setForm(BLANK); setMissing(false); saving.clear(); }}>{t("office.new.clear")}</Btn>}</>}>
      <form className="o-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {isExampleClub(kinds) ? <ExampleHere /> : null}
        <section ref={first} className="rule o-cols" style={{ paddingTop: 18 }}>
          <TextField label={t("office.f.first")} value={known === null ? form.first : (str(known["first_name"]) ?? "")} disabled={known !== null} autoComplete="off" maxLength={80} onChange={(e) => set({ first: e.target.value })} />
          <TextField label={t("office.f.last")} value={known === null ? form.last : (str(known["last_name"]) ?? "")} disabled={known !== null} autoComplete="off" maxLength={80} required error={say(wrong.last, t("office.f.lastMissing"))} onChange={(e) => set({ last: e.target.value })} />
          <TextField label={t("office.f.born")} type="date" max={on} value={form.born !== "" ? form.born : (day(known?.["born_on"]) ?? "")} disabled={known !== null && day(known["born_on"]) !== null} hint={form.born === "" && known === null ? t("office.f.bornHint") : undefined} error={wrong.born ? t("office.f.bornLater") : undefined} onChange={(e) => set({ born: e.target.value })} />
        </section>
        {same.map((p) => {
          const theirs = all.members.filter((m) => m["person_id"] === p["id"]).sort((a, b) => Number(b["id"]) - Number(a["id"]))[0];
          return (
            <Say key={String(p["id"])} tone="warn" icon="user-search" title={theirs === undefined ? t("office.same.known", { name: nameOf(p) }) : isHere(theirs) ? t("office.same.here", { name: nameOf(p), no: String(theirs["number_seq"]) }) : t("office.same.was", { name: nameOf(p), day: day(theirs["leaves_on"])?.slice(0, 4) ?? "–" })}
              act={<span className="row wrap" style={{ gap: 8 }}>{theirs !== undefined && isHere(theirs) ? <NextLess id={String(theirs["id"])} name={nameOf(p)} /> : <Btn onClick={() => set({ known: String(p["id"]), street: form.street || (str(p["street"]) ?? ""), zip: form.zip || (str(p["zip"]) ?? ""), town: form.town || (str(p["town"]) ?? ""), mail: form.mail || (str(p["email"]) ?? ""), phone: form.phone || (str(p["phone"]) ?? "") })}>{t("office.same.yes")}</Btn>}<Btn onClick={() => set({ asked: [...form.asked, String(p["id"])] })}>{t("office.same.no")}</Btn></span>}>
              {t("office.same.ask")}
            </Say>
          );
        })}
        {known === null ? null : <div className="row wrap"><Line icon="check">{t("office.same.taken", { name: nameOf(known) })}</Line><Btn kind="quiet" onClick={() => set({ known: null, asked: [] })}>{t("office.same.no")}</Btn></div>}

        <section className="col">
          <h2>{t("office.new.where")}</h2>
          {housemate === null ? (
            <FindPerson all={all} label={t("office.new.with")} hint={t("office.new.withHint")} onPick={(p) => set({ with: String(p["id"]), street: str(p["street"]) ?? form.street, zip: str(p["zip"]) ?? form.zip, town: str(p["town"]) ?? form.town, pays: "home", ...(form.last === "" ? { last: str(p["last_name"]) ?? "" } : {}) })} />
          ) : (
            <div className="row wrap"><Line icon="house">{t("office.new.lives", { name: nameOf(housemate) })}</Line><Btn kind="quiet" onClick={() => set({ with: null, pays: "self" })}>{t("office.new.livesNot")}</Btn></div>
          )}
          <div className="o-cols">
            <div className="wide"><TextField label={t("office.f.street")} value={form.street} autoComplete="off" maxLength={120} onChange={(e) => set({ street: e.target.value })} /></div>
            <TextField label={t("office.f.zip")} value={form.zip} autoComplete="off" maxLength={12} onChange={(e) => set({ zip: e.target.value })} />
            <TextField label={t("office.f.town")} value={form.town} autoComplete="off" maxLength={80} onChange={(e) => set({ town: e.target.value })} />
            <TextField label={t("office.f.mail")} type="email" value={form.mail} autoComplete="off" maxLength={254} hint={taken !== undefined ? t("office.f.mailShared", { name: nameOf(taken) }) : child ? t("office.f.mailChild") : t("office.f.mailHint")} onChange={(e) => set({ mail: e.target.value })} />
            <TextField label={t("office.f.phone")} type="tel" value={form.phone} autoComplete="off" maxLength={32} onChange={(e) => set({ phone: e.target.value })} />
          </div>
        </section>

        <section className="col">
          <h2>{t("office.new.what")}</h2>
          {departments.length === 0 ? <p className="mut">{t("office.new.noDepartments")}</p> : (
            <div className="row wrap" role="group" aria-label={t("office.new.departments")} style={{ gap: 8 }}>
              {departments.map((d) => { const id = String(d["id"]); const is = form.departments.includes(id); return <Pick key={id} size="plain" on={is} onPick={() => set({ departments: is ? form.departments.filter((x) => x !== id) : [...form.departments, id] })}>{str(d["name"])}</Pick>; })}
            </div>
          )}
          <div className="o-cols">
            <TextField label={t("office.f.from")} type="date" value={from} required onChange={(e) => set({ from: e.target.value })} />
            {kinds.length > 1 ? <SelectField label={t("office.f.kind")} value={kind} onChange={(e) => set({ kind: e.target.value })} options={kinds.map((k) => ({ value: String(k["id"]), label: str(k["name"]) ?? "" }))} /> : null}
          </div>
          {kinds.length === 0 ? <Say tone="warn" icon="circle-alert" title={t("office.new.noKinds")} act={<Btn busy={saving.busy} onClick={() => void saving.run(async () => { await port.save("member_kinds", { name: t("office.new.firstKind"), position: 1 }); saved(); })}>{t("office.new.makeKind", { name: t("office.new.firstKind") })}</Btn>}>{t("office.new.noKindsSub")}</Say> : null}
        </section>

        <section className="col">
          <Choose stack label={<span className="hd" style={{ fontSize: 22 }}>{t("office.new.pays")}</span>} value={pays} onPick={(v) => set({ pays: v })} list={[
            ...(child ? [] : [{ value: "self" as const, label: form.first.trim() === "" ? t("office.new.self") : t("office.new.selfName", { name: form.first.trim() }) }]),
            ...(homePayer === null || !all.people.has(homePayer) ? [] : [{ value: "home" as const, label: nameOf(all.people.get(homePayer)), sub: t("office.new.homePays") }]),
            { value: "known" as const, label: t("office.new.known") }, { value: "new" as const, label: t("office.new.payerNew") },
          ]} />
          {missing && wrong.pays ? <p className="bad" role="alert">{child ? t("office.new.childPays") : t("office.new.payerMissing")}</p> : null}
          {pays !== "known" ? null : form.payer === null ? <FindPerson all={all} label={t("office.new.payerFind")} onPick={(p) => set({ payer: String(p["id"]) })} /> : <div className="row wrap"><Line icon="check">{t("office.new.payerIs", { name: nameOf(all.people.get(form.payer)) })}</Line><Btn kind="quiet" onClick={() => set({ payer: null })}>{t("office.new.payerOther")}</Btn></div>}
          {pays !== "new" ? null : (
            <div className="o-cols">
              <TextField label={t("office.f.first")} value={form.payerFirst} autoComplete="off" maxLength={80} onChange={(e) => set({ payerFirst: e.target.value })} />
              <TextField label={t("office.f.last")} value={form.payerLast} autoComplete="off" maxLength={80} onChange={(e) => set({ payerLast: e.target.value })} />
              <TextField label={t("office.f.mail")} type="email" value={form.payerMail} autoComplete="off" maxLength={254} onChange={(e) => set({ payerMail: e.target.value })} />
            </div>
          )}
          {child && pays !== null ? <Tick on={form.parent} onChange={(parent) => set({ parent })} label={t("office.new.parent")} sub={t("office.new.parentSub")} /> : null}
        </section>
        <button type="submit" className="vh" tabIndex={-1} aria-hidden="true">{t("office.new.save")}</button>
      </form>
    </Office>
  );
}
/** Leads to somebody's page, without the club's colour. */
function NextLess({ id, name }: { id: string; name: string }) {
  const { t } = useI18n();
  return <a className="btn" href={hrefOf("member", id)} onClick={(e) => { e.preventDefault(); goStaff("member", id); }}><span>{t("office.new.see", { name })}</span></a>;
}
