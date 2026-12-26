/** Giving notice, in two presses: for whom, and yes. The last day stands there before anybody presses, and no reason is asked. */
import { useState } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Shirt, StateChip } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Btn } from "../../components/ui.tsx";
import { lastDay, noticeRule } from "../../data/notice.ts";
import { giveNotice, lastDayOf, noticeOf } from "../../data/public/leave.ts";
import { belongs, checkDays, dayOf, keyOf, today, type Family, type Someone } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { str, type Row } from "../../data/rows.ts";
import { dayIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { lookAtFirstFault, Radios, Read, Sect, Signed, useNames, useSigned, WriteTo } from "./parts.tsx";

export default function Leave({ port, rest }: MemberProps) {
  const { t } = useI18n();
  const back = () => goCustomer("account");
  return (
    <Signed port={port} title={t("member.leave")} back={back}>
      {(family) => <MemberPage title={t("member.leave")} onBack={back}><Which port={port} family={family} asked={rest} /></MemberPage>}
    </Signed>
  );
}
function Which({ port, family, asked }: { port: PublicPort; family: Family; asked: string | null }) {
  const { t } = useI18n();
  const people = family.people.filter((p) => belongs(p.member));
  const read = useAsync(() => Promise.all(people.map((p) => noticeOf(port, p))).then((all) => new Map(people.map((p, i) => [keyOf(p), all[i] ?? null]))), [port, family]);
  const [key, setKey] = useState<string | null>(people.find((p) => keyOf(p) === asked) !== undefined ? asked : people.length === 1 ? keyOf(people[0]!) : null);
  const [tried, setTried] = useState(false);
  if (people.length === 0) return <p>{t("mb.leave.nobody")}</p>;
  const one = people.find((p) => keyOf(p) === key) ?? null;
  return (
    <Read of={read}>
      {(notices) => (
        <div className="mb-two leave">
          <div className="mb-col">
            {people.length === 1 ? null : (
              <Sect title={t("mb.leave.who")}>
                <Radios label={t("mb.leave.who")} value={key} onPick={setKey} error={tried && one === null ? t("mb.fault.way") : undefined} list={people.map((p) => ({ value: keyOf(p), label: <><bdi>{p.first}</bdi>{p.year === null ? null : <span className="mut" style={{ fontWeight: 400 }}> {p.year}</span>}</>, ...(notices.get(keyOf(p)) == null ? {} : { sub: t("mb.leave.given") }) }))} />
              </Sect>
            )}
            {one === null ? <Btn kind="main" size="big" onClick={() => { setTried(true); lookAtFirstFault(); }}>{t("mb.leave.go")}</Btn> : null}
          </div>
          {one === null ? null : <One key={keyOf(one)} port={port} one={one} others={people.filter((p) => p !== one && notices.get(keyOf(p)) == null)} notice={notices.get(keyOf(one)) ?? null} onDone={read.reload} />}
        </div>
      )}
    </Read>
  );
}

function One({ port, one, others, notice, onDone }: { port: PublicPort; one: Someone; others: readonly Someone[]; notice: Row | null; onDone: () => void }) {
  const { t, rich, gap } = useI18n();
  const f = useFormat();
  const names = useNames();
  const saving = useSigned();
  const [given, setGiven] = useState<{ row: Row; at: string } | null>(null);
  const rule = noticeRule(port.company());
  const day = today(port);
  const { day: end, missed } = lastDay(day, rule);
  const row = given?.row ?? notice;
  const last = row === null ? end : lastDayOf(row);
  const self = one.child === null;
  const first = <bdi>{one.first}</bdi>;
  const give = () =>
    void saving.run(async () => {
      const made = await giveNotice(port, one, end);
      setGiven({ row: made, at: new Date(port.now()).toISOString() });
      onDone();
    });
  const received = dayOf(row?.["received_on"]) ?? (str(row?.["created_at"]) === null ? null : dayIn(String(row!["created_at"]), port.zone()));
  const after = (
    <Sect title={t(self ? "mb.leave.changesYou" : "mb.leave.changes")}>
      <ul className="rows">
        <li>{t("mb.leave.untilThen", { d: f.date(last) })}</li>
        {others.length === 0 ? null : <li>{t("mb.leave.stay", { n: others.length, k: names(others.map((p) => p.first)) })}</li>}
        {others.length === 0 ? null : <li>{t("mb.leave.price")}</li>}
      </ul>
    </Sect>
  );
  return (
    <div className="mb-col">
      <div className="mb-last">
        <div className="col" style={{ gap: 10 }}>
          <Shirt name={self ? t("mb.leave.lastYou") : rich("mb.leave.last", { name: first })} no={String(Number(last.slice(8, 10)))} hollow={row === null} />
          <p className="hd" style={{ fontSize: 27 }}>{f.month(last)}</p>
        </div>
        <div className="col" style={{ gap: 16 }}>
          {row === null ? (
            <>
              {missed === null ? null : <p>{t(self ? "mb.leave.lateYou" : "mb.leave.late", { d: f.date(day), a: f.date(missed.end), b: f.date(missed.by), name: one.first })}</p>}
              <p>{rule.onlyAtYearEnd ? t("mb.leave.ruleYear", { n: rule.months }) : rule.months === 0 ? t("mb.leave.ruleNow") : t("mb.leave.ruleMonths", { n: rule.months })}{gap}{t("mb.leave.nothing")}</p>
              <Failed saving={saving} onRetry={give} />
              <Btn kind="main" size="big" wide busy={saving.busy} onClick={give}>{self ? t("mb.leave.giveYou") : rich("mb.leave.give", { name: first })}</Btn>
              <p className="sm mut">{t("mb.leave.noReason")}</p>
            </>
          ) : (
            <>
              <div className="col" style={{ gap: 8 }} role="status">
                <p className="mb-lead">{given !== null ? rich("mb.leave.received", { d: <b>{f.day(given.at)}</b>, t: f.time(given.at) }) : received === null ? t("mb.leave.given") : rich("mb.leave.receivedOn", { d: <b>{f.day(received)}</b> })}</p>
                {row["state"] === "confirmed" ? <p><StateChip of="notices" state="confirmed" /></p> : <p>{t("mb.leave.mail", { n: checkDays(port) })}</p>}
              </div>
              {row["state"] === "confirmed" ? null : <p>{rich("mb.leave.takeBack", { m: <WriteTo port={port} /> })}</p>}
            </>
          )}
        </div>
      </div>
      {after}
    </div>
  );
}
