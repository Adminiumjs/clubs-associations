/** The club's meetings: the one that is due, with what comes next for it, and the ones that were. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import { Day, NextTo, StateChip } from "../../components/club.tsx";
import { Btn, Empty, Go, Icon } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { today } from "../../staff/port.ts";
import { dayOf } from "../../staff/ports/meetings.ts";
import { goStaff } from "../../staff/state.ts";
import type { StaffView } from "../../surface-nav.ts";
import { MoneyPage, NotYet, Sect, useRows, useWide } from "../money/parts.tsx";
import { PlanSheet } from "./PlanSheet.tsx";

/** Where a meeting is gone on with: called, held, written down. */
export const viewOf = (meeting: Row, day: string, on: string): StaffView => (meeting["state"] === "held" || meeting["state"] === "signed" ? "minutes" : meeting["state"] === "invited" && day <= on ? "meetingday" : "meeting");

export default function Meetings({ port }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const wide = useWide();
  const [plan, setPlan] = useState(false);
  const read = useRows(() => port.rows("meetings"), [port]);
  if (read.status !== "ready") return <NotYet title={t("nav.meetings")} read={read} />;
  const on = today(port);
  const by = [...read.value].sort((a, b) => String(b["starts_at"]).localeCompare(String(a["starts_at"])));
  const open = by.filter((m) => m["state"] === "planned" || m["state"] === "invited" || m["state"] === "held").reverse();
  const past = by.filter((m) => !open.includes(m));
  const mayPlan = port.me().can("meetings", "create");
  const first = open[0];
  const add = <Btn icon="plus" onClick={() => setPlan(true)}>{t("gm.plan")}</Btn>;
  const row = (m: Row) => {
    const id = String(m["id"]);
    const view = m["state"] === "signed" || m["state"] === "held" ? "minutes" : "meeting";
    return (
      <li key={id}>
        <span className="when"><Day>{f.dayYear(String(m["starts_at"]))}</Day></span>
        <span className="grow" style={{ flexBasis: 220 }}><Go href={hrefOf(view, id)} onGo={() => goStaff(view, id)}><b style={{ fontSize: 18 }}><bdi>{str(m["title"])}</bdi></b></Go>{m["state"] === "called_off" && str(m["why"]) !== null ? <><br /><span className="mut">{str(m["why"])}</span></> : null}</span>
        <StateChip of="meetings" state={m["state"]} />
      </li>
    );
  };
  return (
    <MoneyPage
      title={t("nav.meetings")} shown
      actions={mayPlan && by.length > 0 && wide ? add : undefined}
      {...(first === undefined ? {} : {
        act: (
          <NextTo href={hrefOf(viewOf(first, dayOf(port, first), on), String(first["id"]))} onGo={() => goStaff(viewOf(first, dayOf(port, first), on), String(first["id"]))} line={<>{str(first["title"])}, <bdi>{f.day(String(first["starts_at"]))}</bdi></>}>
            {t(first["state"] === "planned" ? "gm.next.planned" : first["state"] === "held" ? "gm.next.held" : dayOf(port, first) <= on ? "gm.next.today" : "gm.next.invited")}
          </NextTo>
        ),
      })}
    >
      {by.length === 0 ? (
        <Empty act={mayPlan ? <Btn kind="main" size="big" icon="plus" onClick={() => setPlan(true)}>{t("gm.planFirst")}</Btn> : undefined}>{t("gm.none")}</Empty>
      ) : (
        <>
          <Sect title={t("gm.ahead")} right={mayPlan && !wide ? add : undefined}>{open.length === 0 ? <p className="row rule" style={{ paddingTop: 14 }}><Icon name="calendar-plus" size={22} /><span>{rich("gm.noneAhead")}</span></p> : <ul className="mo-rows">{open.map(row)}</ul>}</Sect>
          {past.length === 0 ? null : <Sect title={t("gm.past")}><ul className="mo-rows">{past.map(row)}</ul></Sect>}
        </>
      )}
      {plan ? <PlanSheet port={port} before={by.find((m) => m["state"] !== "called_off") ?? null} onClose={() => setPlan(false)} onDone={(id) => goStaff("meeting", id)} /> : null}
    </MoneyPage>
  );
}
