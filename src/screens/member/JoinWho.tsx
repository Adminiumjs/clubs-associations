/** Step 1: who joins, who fills this in, and a parent's yes. */
import { readFrame } from "@adminiumjs/public-client/frame";
import { useState, type ReactNode } from "react";

import { MemberPage } from "../../components/MemberPage.tsx";
import { Next } from "../../components/club.tsx";
import { Btn, Choose, Say, TextField, Tick } from "../../components/ui.tsx";
import { alone, birthdayOf, speaksFor, whoFaults, type Applicant, type JoiningPerson } from "../../data/public/join.ts";
import { ageOn } from "../../fees/index.ts";
import { clubName, today } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useStore } from "../../state/store.ts";
import { addPerson, change, changePerson, joinForm, joinToo, pickWho, removePerson } from "./joinState.ts";
import { Fold, LinkTo, lookAtFirstFault, Sample, Sect, Steps, useNames, WriteTo, Wrong } from "./parts.tsx";
import { useOffline } from "./useOffline.ts";

const GENDERS = ["female", "male", "diverse", "no_answer"] as const;

export function JoinWho({ port }: { port: PublicPort }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const names = useNames();
  const offline = useOffline();
  const draft = useStore(joinForm, (s) => s.draft);
  const [tried, setTried] = useState(false);
  const day = today(port);
  const faults = tried ? whoFaults(draft, day) : {};
  const said = (at: string): string | undefined => (faults[at] === undefined ? undefined : t(`mb.fault.${faults[at]}` as MessageKey));
  const { who, me } = draft;
  const mine = (field: keyof Applicant) => ({ value: me[field], onChange: (e: { target: { value: string } }) => change({ me: { ...me, [field]: e.target.value } }), error: said(`me.${field}`) });

  const birthday = (p: JoiningPerson, at: string, own: boolean) => {
    const born = birthdayOf(p.born);
    return <TextField label={t("mb.born")} inputMode="numeric" autoComplete={own ? "bday" : "off"} value={p.born} onChange={(e) => changePerson(p.key, { born: e.target.value })} hint={born === null || born > day ? t("mb.bornHint") : f.date(born)} error={said(at) ?? (born !== null && born > day ? t("mb.fault.future") : undefined)} />;
  };
  const gender = (p: JoiningPerson, hint: boolean) => (
    <div>
      <Choose label={t("mb.gender")} cols={2} value={p.gender as (typeof GENDERS)[number] | null} onPick={(g) => changePerson(p.key, { gender: p.gender === g ? null : g })} list={GENDERS.map((g) => ({ value: g, label: t(`mb.gender.${g}`) }))} />
      {hint ? <p className="hint" style={{ paddingTop: 7 }}>{t("mb.genderHint")}</p> : null}
    </div>
  );
  const address = (
    <>
      <TextField label={t("mb.street")} autoComplete="street-address" {...mine("street")} />
      <div className="mb-pair zip">
        <TextField label={t("mb.zip")} autoComplete="postal-code" {...mine("zip")} />
        <TextField label={t("mb.town")} autoComplete="address-level2" {...mine("town")} />
      </div>
      <TextField label={t("mb.mail")} type="email" inputMode="email" autoComplete="email" {...mine("email")} />
      <TextField label={<>{t("mb.phone")} <span className="mut" style={{ fontWeight: 400 }}>{t("common.optional")}</span></>} type="tel" autoComplete="tel" {...mine("phone")} />
    </>
  );
  const myName = (
    <div className="mb-pair">
      <TextField label={t("mb.first")} autoComplete="given-name" {...mine("first")} />
      <TextField label={t("mb.last")} autoComplete="family-name" {...mine("last")} />
    </div>
  );
  const listed = who === "several" ? draft.people : draft.people.slice(0, 1);
  const calls = (p: JoiningPerson, i: number) => (p.first.trim() !== "" ? p.first.trim() : t(who === "child" ? "mb.yourChild" : "mb.person", { n: i + 1 }));
  const person = (p: JoiningPerson, i: number) => (
    <Sect key={p.key} title={<bdi>{calls(p, i)}</bdi>} right={who === "several" && listed.length > 1 ? <Btn kind="quiet" aria-label={t("mb.removeWho", { name: calls(p, i) })} onClick={() => removePerson(p.key)}>{t("mb.remove")}</Btn> : undefined}>
      <div className="mb-form">
        <div className="mb-pair">
          <TextField label={t("mb.first")} autoComplete="off" value={p.first} onChange={(e) => changePerson(p.key, { first: e.target.value })} error={said(`people.${p.key}.first`)} />
          <TextField label={t("mb.last")} autoComplete="off" value={p.last} onChange={(e) => changePerson(p.key, { last: e.target.value })} error={said(`people.${p.key}.last`)} />
        </div>
        {birthday(p, `people.${p.key}.born`, false)}
        {gender(p, i === 0)}
      </div>
    </Sect>
  );

  const self = who === "me" ? draft.people[0] : undefined;
  const young = alone(draft, day);
  const { children, others } = speaksFor(draft, day);
  const called = (list: readonly JoiningPerson[]) => <b><bdi>{names(list.map((p) => calls(p, listed.indexOf(p))))}</bdi></b>;
  const next = () => {
    setTried(true);
    if (Object.keys(whoFaults(draft, day)).length > 0) return lookAtFirstFault();
    goCustomer("join", "2");
  };
  const right: ReactNode = who === null ? null : (
    <>
      {who === "me" ? null : (
        <Sect title={t("mb.andYou")}>
          <div className="mb-form">
            {myName}
            {who === "several" ? <Tick on={draft.meToo !== null} onChange={joinToo} label={t("mb.meToo")} /> : null}
            {who === "several" && draft.meToo !== null ? <>{birthday(draft.meToo, "meToo.born", true)}{gender(draft.meToo, false)}</> : null}
            {address}
          </div>
        </Sect>
      )}
      {who === "me" ? null : (
        <div className={faults["promise"] === undefined ? undefined : "mb-bad"}>
          <Promise children={children} others={others} called={called} on={draft.promisedAt !== null} port={port} />
          {faults["promise"] === undefined ? null : <Wrong>{t(children.length > 0 ? "mb.fault.promise" : "mb.fault.promiseOthers")}</Wrong>}
        </div>
      )}
      <Fold icon="scroll-text" title={t("mb.statutes")}><p>{t("mb.statutesSub")}{gap}<WriteTo port={port} /></p></Fold>
    </>
  );
  return (
    <MemberPage title={t("mb.join.who")}>
      <Steps now={1} of={3} />
      {offline ? <Say tone="warn" icon="wifi-off">{t("mb.offline")}</Say> : null}
      <div className="mb-two mb-join">
        <div className="mb-col">
          <Choose cols={3} value={who} onPick={pickWho} label={<span className="vh">{t("mb.join.who")}</span>} list={[{ value: "me", label: t("mb.who.me") }, { value: "child", label: t("mb.who.child") }, { value: "several", label: t("mb.who.several") }]} />
          {faults["who"] === undefined ? null : <Wrong>{t("mb.fault.who")}</Wrong>}
          {self === undefined ? null : (
            <Sect title={t("mb.you")}>
              <div className="mb-form">{myName}{birthday(self, `people.${self.key}.born`, true)}{gender(self, true)}{address}</div>
            </Sect>
          )}
          {self === undefined || !young ? null : (
            <>
              <Say tone="info" icon="users" title={t("mb.parentNeeded")}>{t("mb.parentNeededSub", { name: me.first.trim() === "" ? t("mb.you") : me.first.trim(), n: ageOn(birthdayOf(self.born)!, day) })}</Say>
              <Sect title={t("mb.parent")}>
                <div className="mb-form">
                  <TextField label={t("mb.parentName")} autoComplete="off" value={draft.parent.name} onChange={(e) => change({ parent: { ...draft.parent, name: e.target.value } })} error={said("parent.name")} />
                  <TextField label={t("mb.parentMail")} type="email" inputMode="email" autoComplete="off" value={draft.parent.email} onChange={(e) => change({ parent: { ...draft.parent, email: e.target.value } })} error={said("parent.email")} />
                </div>
              </Sect>
            </>
          )}
          {who === null || who === "me" ? null : <div className="mb-side">{listed.map(person)}</div>}
          {who === "several" && listed.length < (draft.meToo === null ? 10 : 9) ? <Btn icon="plus" onClick={addPerson}>{t("mb.addPerson")}</Btn> : null}
        </div>
        <div className="mb-col">
          {right}
          <div className="mb-foot"><Next slim line={t("mb.notBinding")} onPress={next}>{t("mb.goOn")}</Next></div>
          {/* On the club's own website only the form stands in the frame. */}
          {readFrame() !== null || port.holds("customer") ? null : <LinkTo icon="user-round" view="home">{t("mb.already", { club: clubName(port) })}</LinkTo>}
        </div>
      </div>
    </MemberPage>
  );
}
/** A parent's yes, and the promise to pay: one tick for the very names on the form, never set beforehand. */
export function Promise({ children, others, called, on, port }: { children: readonly JoiningPerson[]; others: readonly JoiningPerson[]; called: (list: readonly JoiningPerson[]) => ReactNode; on: boolean; port: PublicPort }) {
  const { rich, gap } = useI18n();
  return (
    <>
      <Tick
        on={on}
        onChange={(yes) => change({ promisedAt: yes ? new Date(port.now()).toISOString() : null })}
        label={<>{children.length === 0 ? null : rich("mb.promise", { k: called(children) })}{children.length > 0 && others.length > 0 ? gap : null}{others.length === 0 ? null : rich("mb.promiseOthers", { k: called(others) })}</>}
      />
      <Sample />
    </>
  );
}
