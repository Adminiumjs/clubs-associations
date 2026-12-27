/** The first steps of a new club. Each is saved by itself, so somebody can leave after any of them and go on another evening. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, Icon, type IconName } from "../../components/ui.tsx";
import { str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { BOOK, PART_IDS } from "../../manifest/parts.ts";
import type { PageState, StaffPort } from "../../staff/port.ts";
import { isExampleClub } from "../../staff/ports/office.ts";
import { mayOpen } from "../../staff/nav.ts";
import { PANES } from "./Settings.tsx";
import { needsCurrency, Reading, useClub, useDrafts, type Club, type PaneProps } from "./panes.tsx";
import { ExampleHere, Office, ToBtn } from "./parts.tsx";

const STEPS = ["club", "departments", "kinds", "year", "bank", "book", "fees", "page", "people", "offices"] as const;
export type SetUpStep = (typeof STEPS)[number];
/** Without these the club cannot take anybody in; the others can wait. */
const FIRST: readonly SetUpStep[] = ["club", "kinds"];
/** The steps still open, for whoever reads all they are told by: a step nobody can see is not called open. */
export const openSteps = (club: Club, port: Pick<StaffPort, "has">): SetUpStep[] => STEPS.filter((s) => (s !== "book" || port.has(BOOK)) && !isDone(s, club));
export function isDone(step: SetUpStep, club: Club): boolean {
  const { row, tables } = club;
  const has = (c: string) => str(row?.[c]) !== null || typeof row?.[c] === "number";
  switch (step) {
    case "club": return has("club_name") && has("country") && has("email") && !needsCurrency(club);
    case "departments": return (tables.departments ?? []).length > 0;
    case "kinds": return (tables.member_kinds ?? []).length > 0;
    case "year": return yes(row?.["voting_said"]);
    case "bank": return has("creditor_name") && has("creditor_id") && has("creditor_iban");
    case "book": return has("open_year_id") && has("dues_category_id") && has("main_account_id");
    case "fees": return (tables.fee_rules ?? []).length > 0;
    case "page": return club.page?.state === "on" && club.published.length === 2 && club.mails !== false;
    case "people": return club.members === true;
    case "offices": return (tables.office_terms ?? []).length > 0;
  }
}

export default function SetUp({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const read = useClub(port);
  const [drafts, onDraft] = useDrafts();
  // Undefined: not read yet, so the first one still open will be shown. Null: all are shut.
  const [picked, setPicked] = useState<SetUpStep | null | undefined>(() => STEPS.find((s) => s === rest));
  if (read.status !== "ready") return <Office title={t("nav.setup")}><Reading read={read} /></Office>;
  const club = read.value;
  const steps = STEPS.filter((s) => s !== "book" || port.has(BOOK));
  const done = steps.filter((s) => isDone(s, club));
  const now = picked === undefined ? (steps.find((s) => !isDone(s, club)) ?? null) : picked;
  // Fixed once it is shown: a first department makes its step done, and the page must not move on under somebody's hands.
  if (picked === undefined) setPicked(now);
  const after = (s: SetUpStep) => { const later = steps.slice(steps.indexOf(s) + 1); setPicked(later.find((x) => !isDone(x, club)) ?? later[0] ?? null); };
  const ready = FIRST.every((s) => isDone(s, club));
  return (
    <Office
      className="o-narrow"
      title={t("nav.setup")}
      say={done.length === steps.length ? t("office.start.all") : t("office.start.say", { n: done.length, all: steps.length })}
      note={<span>{t(ready ? "office.start.ready" : "office.start.need")}</span>}
    >
      {isExampleClub(club.tables.member_kinds ?? []) ? <ExampleHere /> : null}
      <ol className="rule rows o-steps">
        {steps.map((s, i) => {
          const is = isDone(s, club);
          return (
            <li key={s}>
              <h2 style={{ fontSize: 21 }}>
                <button type="button" aria-expanded={now === s} className="row o-step" onClick={() => setPicked(now === s ? null : s)}>
                  <span className={is ? "o-no done" : "o-no"}>{is ? <Icon name="check" size={20} /> : i + 1}</span>
                  <span className="grow">{t(`office.start.s.${s}`)}</span>
                  {is ? <span className="vh">{t("office.start.isDone")}</span> : FIRST.includes(s) ? <Chip tone="warn">{t("office.start.must")}</Chip> : null}
                  <Icon name={now === s ? "chevron-up" : "chevron-down"} />
                </button>
              </h2>
              {now !== s ? null : (
                <div className="col o-step-in">
                  <p>{t(`office.start.w.${s}`)}</p>
                  <One step={s} port={port} club={club} drafts={drafts} onDraft={onDraft} go={t(isDone(s, club) || s === "club" || s === "year" || s === "bank" ? "office.start.save" : "office.start.on")} onSaved={() => after(s)} />
                  {is ? null : <div><Btn kind="quiet" onClick={() => after(s)}>{t("office.start.later")}</Btn></div>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {done.length < steps.length ? null : <p className="row"><Icon name="check" size={24} /><span>{t("office.start.allSub")}</span></p>}
    </Office>
  );
}
function One({ step, ...props }: PaneProps & { step: SetUpStep }) {
  if (step === "fees") return <Fees {...props} />;
  if (step === "page") return <Page {...props} />;
  if (step === "people") return <People port={props.port} />;
  const Pane = PANES[step];
  return <Pane {...props} />;
}
function Fees({ port, club }: PaneProps) {
  const { t } = useI18n();
  const n = club.tables.fee_rules?.length ?? 0;
  return <div className="col">{n === 0 ? null : <p>{t("office.start.feesN", { n })}</p>}{mayOpen(port.me(), port, "fees") ? <div><ToBtn view="fees" icon="arrow-right">{t("nav.fees")}</ToBtn></div> : <p className="mut">{t("office.start.feesWho")}</p>}</div>;
}
/** How the page is opened, where it is not. */
const PAGE: Partial<Record<PageState, MessageKey>> = { off: "office.start.pageOff", unserved: "office.start.pageUnserved" };
/** What Adminium itself has to say yes to before a member can open the page. Its own settings are reached from here. */
function Page({ port, club }: PaneProps) {
  const { t, comma } = useI18n();
  const on = club.page?.state === "on";
  const rows: { ok: boolean | null; what: MessageKey; why: MessageKey; href: string }[] = [
    { ok: club.page === null || club.page.state === "unknown" ? null : on, what: "office.start.page", why: PAGE[club.page?.state ?? "unknown"] ?? "office.start.pageSub", href: club.page?.state === "off" ? "/studio/settings" : "/studio/public-api" },
    { ok: club.published.includes("privacy"), what: "office.start.privacy", why: "office.start.privacySub", href: "/studio/legal" },
    { ok: club.published.includes("legal_notice"), what: "office.start.notice", why: "office.start.noticeSub", href: "/studio/legal" },
    { ok: club.mails, what: "office.start.mails", why: "office.start.mailsSub", href: "/studio/settings#email" },
  ];
  const icon = (ok: boolean | null): IconName => (ok === true ? "circle-check" : ok === null ? "circle-help" : "circle-alert");
  const line = (key: string, ok: boolean | null, what: ReactNode, why: ReactNode, href: string) => (
    <li key={key} className="row" style={{ alignItems: "flex-start", paddingBlock: 10 }}><Icon name={icon(ok)} size={24} /><span className="grow"><b>{what}</b> <span className="vh">{t(ok === true ? "office.start.isDone" : "office.start.isOpen")}</span><br /><span className="mut">{why}</span></span>{ok === true ? null : <a className="btn" href={href} target="_top">{t("office.start.toAdminium")}</a>}</li>
  );
  const off = PART_IDS.filter((p) => !port.has(p));
  return (
    <div className="col">
      <ul className="rows">
        {rows.map((r) => line(r.what, r.ok, t(r.what), t(r.why), r.href))}
        <li className="row" style={{ alignItems: "flex-start", paddingBlock: 10 }}><Icon name="sliders-horizontal" size={24} /><span className="grow"><b>{t("office.start.parts")}</b><br /><span className="mut">{PART_IDS.map((p) => t(`office.start.part.${p}`)).join(comma)}<br />{off.length === 0 ? t("office.start.partsAll") : t("office.start.partsOff", { list: off.map((p) => t(`office.start.part.${p}`)).join(comma) })}</span></span><a className="btn" href="/studio/apps" target="_top">{t("office.start.toAdminium")}</a></li>
      </ul>
      {on && club.page?.url != null ? <p><a href={club.page.url} target="_blank" rel="noreferrer">{t("office.start.look")}</a></p> : null}
      <p className="mut">{t("office.start.adminSay")}</p>
    </div>
  );
}
function People({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const me = port.me();
  const [list, one] = [mayOpen(me, port, "import"), mayOpen(me, port, "members")];
  return (
    <div className="row wrap">
      {list ? <ToBtn view="import" icon="file-up">{t("nav.import")}</ToBtn> : null}
      {one ? <ToBtn view="members" rest="new" icon="user-plus">{t("office.start.one")}</ToBtn> : null}
      {list ? null : <p className="mut">{t("office.start.listWho")}</p>}
      {one ? null : <p className="mut">{t("office.start.oneWho")}</p>}
    </div>
  );
}
