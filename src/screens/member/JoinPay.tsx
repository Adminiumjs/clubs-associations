/** Step 3: how it is paid, where photos may be shown, and the press that sends it. Nothing is answered beforehand. */
import { useState } from "react";

import { MemberPage } from "../../components/MemberPage.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Next, PHOTO_ANSWERS, Shirt } from "../../components/club.tsx";
import { Choose, Say, TextField, Tick } from "../../components/ui.tsx";
import { alone, answersFor, apply, draftPrice, firstDebit, joining, payFaults, speaksFor, startOf, whoFaults, type JoiningPerson } from "../../data/public/join.ts";
import { clubMail, today } from "../../data/public/people.ts";
import { PHOTO_PURPOSES } from "../../data/public/photos.ts";
import { isTooOften, type PublicPort } from "../../data/public/port.ts";
import { nextYearStart, yearName, type Prices } from "../../data/public/prices.ts";
import { str } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { wholeName } from "../../lib/names.ts";
import { goCustomer } from "../../state/customer.ts";
import { useStore } from "../../state/store.ts";
import { change, changePerson, finish, joinForm } from "./joinState.ts";
import { Promise as ParentsYes } from "./JoinWho.tsx";
import { lookAtFirstFault, Radios, Sample, Sect, Steps, useNames, Why, WriteTo, Wrong } from "./parts.tsx";
import { useOffline } from "./useOffline.ts";

export function JoinPay({ port, prices }: { port: PublicPort; prices: Prices }) {
  const { t, rich, locale, colon } = useI18n();
  const f = useFormat();
  const names = useNames();
  const offline = useOffline();
  const { draft, key } = useStore(joinForm, (s) => s);
  const [tried, setTried] = useState(false);
  const saving = useSaving();
  const day = today(port);
  const start = startOf(day);
  const people = joining(draft);
  const young = alone(draft, day);
  const price = draftPrice(prices, draft, day);
  const all = { ...whoFaults(draft, day), ...payFaults(draft, day) };
  const faults = tried ? all : {};
  const said = (at: string): string | undefined => (faults[at] === undefined ? undefined : t(`mb.fault.${faults[at]}` as MessageKey));
  const { children, others } = speaksFor(draft, day);
  const payer = wholeName(draft.me.first, draft.me.last);
  const lacksYes = draft.who !== "me" && draft.promisedAt === null;

  const send = () => {
    setTried(true);
    if (Object.keys(all).length > 0) return lookAtFirstFault();
    void saving.run(async () => {
      const row = await apply(port, draft, locale, key);
      finish({ no: str(row["number_seq"]), names: people.map((p) => p.first.trim()), from: start, debit: draft.way === "debit" && !young ? firstDebit(day) : null, mail: draft.me.email.trim(), parent: young ? draft.parent.name.trim() : null });
      goCustomer("join", "sent");
    });
  };
  if (isTooOften(saving.error))
    return (
      <MemberPage title={t("mb.tooOften")} onBack={saving.clear}>
        <Steps now={3} of={3} />
        <p>{t("mb.tooOftenSub")}</p>
        {clubMail(port) === null ? null : <p>{rich("mb.tooOftenWrite", { m: <WriteTo port={port} /> })}</p>}
        <Why icon="clock">{t("mb.tooOftenOn")}</Why>
      </MemberPage>
    );
  const photos = (p: JoiningPerson, i: number) => (
    <div key={p.key} className={i > 0 ? "li" : "rule"} style={{ padding: "12px 0 14px" }}>
      <h3 style={{ paddingBottom: 6 }}><bdi>{p.first}</bdi></h3>
      {answersFor(draft, p, day) ? PHOTO_PURPOSES.map((purpose) => (
        <div key={purpose} className="mb-photo">
          <span aria-hidden="true">{t(`mb.photo.${purpose}`)}</span>
          <Choose
            label={<span className="vh">{`${p.first}${colon}${t(PHOTO_ANSWERS[purpose])}`}</span>} cols={2} value={p.photos[purpose] === null ? null : p.photos[purpose] ? "yes" : "no"}
            onPick={(v) => changePerson(p.key, { photos: { ...p.photos, [purpose]: v === "yes" } })} list={[{ value: "yes", label: t("common.yes") }, { value: "no", label: t("common.no") }]}
          />
        </div>
      )) : <p>{t(young ? "mb.photosParent" : "mb.photosOwn")}</p>}
    </div>
  );
  return (
    <MemberPage title={t("mb.join.pay")} onBack={() => goCustomer("join", "2")}>
      <Steps now={3} of={3} />
      {offline ? <Say tone="warn" icon="wifi-off">{t("mb.offline")}</Say> : null}
      <div className="mb-two">
        <div className="mb-col">
          {lacksYes ? (
            <Sect title={t("mb.oneMissing")}>
              <div className="mb-bad" style={{ paddingTop: 8 }}>
                <ParentsYes children={children} others={others} called={(list) => <b><bdi>{names(list.map((p) => p.first))}</bdi></b>} on={false} port={port} />
                <Wrong>{t(children.length > 0 ? "mb.fault.promise" : "mb.fault.promiseOthers")}</Wrong>
              </div>
            </Sect>
          ) : null}
          {young ? (
            <Sect title={t("mb.payHow")} ><p style={{ paddingTop: 12 }}>{t("mb.payParent", { name: draft.parent.name.trim() })}</p></Sect>
          ) : (
            <Sect title={t("mb.payHow")}>
              <Radios
                label={t("mb.payHow")} value={draft.way} error={said("way")} onPick={(way) => change({ way, ...(way === "debit" && draft.holder === "" ? { holder: payer } : {}) })}
                list={[
                  { value: "debit", label: t("mb.byDebit"), sub: t("mb.byDebitSub"), under: (
                    <div className="mb-form" style={{ padding: "6px 0 20px" }}>
                      <TextField label={t("mb.iban")} mono autoComplete="off" autoCapitalize="characters" spellCheck={false} value={draft.iban} onChange={(e) => change({ iban: e.target.value })} error={said("iban")} />
                      <TextField label={t("mb.holder")} autoComplete="off" value={draft.holder} onChange={(e) => change({ holder: e.target.value, mandateAt: null })} error={said("holder")} hint={draft.holder.trim() !== "" && draft.holder.trim().toLowerCase() !== payer.toLowerCase() ? t("mb.holderOther", { name: draft.holder.trim() }) : undefined} />
                      <div className={faults["mandate"] === undefined ? undefined : "mb-bad"}>
                        <Tick on={draft.mandateAt !== null} onChange={(on) => change({ mandateAt: on ? new Date(port.now()).toISOString() : null })} label={t("mb.mandate")} />
                        <Sample />
                        {faults["mandate"] === undefined ? null : <Wrong>{t("mb.fault.mandate")}</Wrong>}
                      </div>
                      <Why icon="calendar-days">{rich("mb.firstDebit", { d: <b>{f.day(firstDebit(day))}</b> })}</Why>
                    </div>
                  ) },
                  { value: "transfer", label: t("mb.byTransfer"), sub: t("mb.byTransferSub") },
                ]}
              />
            </Sect>
          )}
          <Sect title={t("mb.photosMay")} plain>
            {people.map(photos)}
            {people.some((p) => answersFor(draft, p, day)) ? <p className="sm mut">{t("mb.photosLater")}</p> : null}
          </Sect>
        </div>
        <div className="mb-foot">
          <p className="sm">{t("mb.noContract")}</p>
          <div className="mb-lines">
            {price === null ? null : (
              <>
                <Shirt name={t("mb.forYear", { y: yearName(prices, start) })} no={f.money(price.now / 100)} />
                <p>{t("mb.sumUp", { k: names(people.map((p) => p.first)), d: f.day(start), y: yearName(prices, nextYearStart(prices, start)), m: f.money(price.year / 100) })}</p>
              </>
            )}
          </div>
          <Failed saving={saving} onRetry={send} />
          <Next slim busy={saving.busy} line={price === null ? t("mb.noPrice") : t("mb.forYearSum", { y: yearName(prices, start), m: f.money(price.now / 100) })} onPress={send}>{t(saving.busy ? "mb.sending" : "mb.send")}</Next>
        </div>
      </div>
    </MemberPage>
  );
}
