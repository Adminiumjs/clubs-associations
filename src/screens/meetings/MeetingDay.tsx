/** The evening itself: the door, and in the hall one page for each item. Both work on one desk, so a press at the door counts at once in the hall. */
import { useEffect } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Empty, Say } from "../../components/ui.tsx";
import { useEvery } from "../../components/saving.tsx";
import { num, str } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today } from "../../staff/port.ts";
import { dayOf, type Evening } from "../../staff/ports/meetings.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useStore } from "../../state/store.ts";
import { MoneyPage, NotYet, useStay } from "../money/parts.tsx";
import { deskOf, type Desk, type DeskState } from "./desk.ts";
import { Door } from "./Door.tsx";
import { Hall } from "./Hall.tsx";

export interface DayProps extends ScreenProps { desk: Desk; state: DeskState; evening: Evening; id: string }
/** `12` is the door of a meeting, `12_5` its fifth item: a page that is opened again stands where it stood. */
export const restOf = (meeting: string, item?: number): string => (item === undefined ? meeting : `${meeting}_${String(item)}`);
const EVERY = 20_000;

export default function MeetingDay(props: ScreenProps) {
  const { port, rest } = props;
  const { t, rich } = useI18n();
  const f = useFormat();
  const [id = "", at] = (rest ?? "").split("_");
  const desk = deskOf(port, id);
  const state = useStore(desk.store, (s) => s);
  const version = useStaff((s) => s.version);
  useEffect(() => void desk.refresh(), [desk, version]);
  useEvery(EVERY, () => void desk.refresh());
  useStay(state.waiting.length > 0);
  const { evening } = state;
  const back = () => goStaff("meeting", id);
  if (evening === null) return <NotYet title={t("nav.meetingday")} read={state.error === null && !state.offline ? { status: "loading", reload: () => undefined } : { status: "error", error: state.error ?? new TypeError("offline"), reload: () => void desk.refresh() }} />;
  const { meeting } = evening;
  const day = dayOf(port, meeting);
  const on = today(port);
  const name = str(meeting["title"]) ?? t("nav.meetingday");
  // Closed, but not signed: a result that was forgotten is still written down, on the page of its item.
  const closed = meeting["state"] === "held" && at !== undefined;
  if (meeting["state"] !== "invited" && !closed) {
    const over = meeting["state"] === "held" || meeting["state"] === "signed";
    return <MoneyPage title={name} shown onBack={back}><Empty act={<Btn onClick={() => goStaff(over ? "minutes" : "meeting", id)}>{t(over ? "gm.act.minutes" : "nav.meeting")}</Btn>}>{t(over ? "gm.d.over" : meeting["state"] === "planned" ? "gm.nobodyYet" : "gm.offTitle")}</Empty></MoneyPage>;
  }
  // A day early everything can be tried and laid out; earlier than that a press would be a mistake.
  const early = on < addDays(day, -1);
  const item = at === undefined || early ? undefined : evening.items.find((i) => num(i["position"]) === Number(at));
  const more: DayProps = { ...props, desk, state, evening, id };
  const top = (
    <>
      {state.waiting.length > 0 || state.offline ? <Say tone="warn" icon="wifi-off" title={state.waiting.length > 0 ? t("gm.d.waiting", { n: state.waiting.length }) : t("gm.d.offline")}>{t("gm.d.waitingSay")}</Say> : null}
      {state.lost.length > 0 ? <Say tone="danger" icon="circle-alert" title={t("gm.d.lost", { n: state.lost.length })} act={<Btn onClick={desk.seen}>{t("gm.d.lostSeen")}</Btn>}>{state.lost.map((l, i) => { const row = evening.list.find((r) => String(r["id"]) === l.row); return <span key={i} style={{ display: "block" }}><bdi>{str(evening.people.get(String(row?.["person_id"]))?.["name"]) ?? "–"}</bdi>: {t(`gm.d.lost.${l.why}`)}</span>; })}</Say> : null}
      {closed ? <Say tone="info" icon="lock">{t("gm.v.closed")}</Say> : null}
      {early ? <Say tone="info" icon="calendar-clock">{rich("gm.d.early", { day: <b>{f.day(String(meeting["starts_at"]))}</b> })}</Say> : null}
    </>
  );
  return item === undefined ? <Door {...more} top={top} early={early} /> : <Hall key={String(item["id"])} {...more} item={item} top={top} />;
}
