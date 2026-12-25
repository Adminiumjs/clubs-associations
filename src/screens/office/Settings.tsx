/** The settings: each part of the club by itself. What is typed stays while somebody looks at another part. */
import type { ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Icon, type IconName } from "../../components/ui.tsx";
import { num, str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { BOOK, GIFTS } from "../../manifest/parts.ts";
import { ALL_KINDS, switchOf } from "../../manifest/message-kinds.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { mayOpen } from "../../staff/nav.ts";
import { goStaff } from "../../staff/state.ts";
import { ClosuresPane, DepartmentsPane, KindsPane, OfficesPane } from "./lists.tsx";
import Look from "./Look.tsx";
import { BankPane, BookPane, GiftsPane, LatePane, MailsPane, monthName, Reading, useClub, useDrafts, WhoPane, YearPane, type Club, type PaneProps } from "./panes.tsx";
import { activeOf, Office, To, ToBtn } from "./parts.tsx";

export const PARTS = ["club", "departments", "kinds", "offices", "closures", "year", "bank", "late", "gifts", "book", "mails", "look"] as const;
export type PartOf = (typeof PARTS)[number];
const ICONS: Record<PartOf, IconName> = { club: "id-card", departments: "users-round", kinds: "user-round", offices: "key-round", closures: "calendar-x", year: "calendar-range", bank: "credit-card", late: "clock-alert", gifts: "heart-handshake", book: "book-open", mails: "mail", look: "smartphone" };
/** The treasurer's own; everything else is the board's. */
const MONEY: readonly PartOf[] = ["bank", "late", "gifts", "book"];
export const PANES: Record<Exclude<PartOf, "look">, (props: PaneProps) => ReactNode> = { club: WhoPane, departments: DepartmentsPane, kinds: KindsPane, offices: OfficesPane, closures: ClosuresPane, year: YearPane, bank: BankPane, late: LatePane, gifts: GiftsPane, book: BookPane, mails: MailsPane };
/** The lists the secretary keeps too. */
const LISTS: Partial<Record<PartOf, string>> = { departments: "departments", kinds: "member_kinds", offices: "offices", closures: "closures" };
export const partsFor = (port: StaffPort): PartOf[] => {
  const me = port.me();
  const whole = me.roles.includes("board");
  return PARTS.filter((p) => (whole || (MONEY.includes(p) ? me.roles.includes("treasurer") : LISTS[p] !== undefined && me.can(LISTS[p], "create"))) && (p !== "gifts" || port.has(GIFTS)) && (p !== "book" || port.has(BOOK)));
};

/** How each part stands, in a line. */
export function useStanding(port: StaffPort, club: Club) {
  const { t, list, locale, comma } = useI18n();
  const row = club.row;
  const names = (rows: Club["tables"]["departments"]) => list(activeOf(rows ?? []).slice(0, 5).map((r) => str(r["name"]) ?? ""));
  const none = t("office.set.nothing");
  return (part: PartOf): string => {
    switch (part) {
      case "club": return [str(row?.["club_name"]) ?? "", str(row?.["town"]) ?? ""].filter((x) => x !== "").join(comma) || none;
      case "departments": return names(club.tables.departments) || none;
      case "kinds": return names(club.tables.member_kinds) || none;
      case "offices": return names(club.tables.offices) || none;
      case "closures": { const n = activeOf(club.tables.closures ?? []).filter((c) => String(c["to_on"]).slice(0, 10) >= today(port)).length; return n === 0 ? none : t("office.set.closedN", { n }); }
      case "year": return yes(row?.["voting_said"]) ? t("office.set.yearState", { month: monthName(locale, num(row?.["year_starts_month"]) ?? 1), age: num(row?.["vote_from_age"]) ?? 0 }) : t("office.set.votingOpen");
      case "bank": return str(row?.["creditor_id"]) !== null && str(row?.["creditor_iban"]) !== null ? t("office.set.bankState", { last4: str(row?.["creditor_iban"])!.slice(-4) }) : t("office.set.bankOpen");
      case "late": return t("office.set.lateState", { n: num(row?.["first_after_days"]) ?? 14 });
      case "gifts": return t(yes(row?.["receipts_ok"]) ? "office.set.receiptsOk" : "office.set.receiptsNot");
      case "book": return str((club.tables.book_years ?? []).find((y) => y["id"] === row?.["open_year_id"])?.["name"]) ?? none;
      case "mails": { if (row !== null && !yes(row["mails_on"] ?? true)) return t("office.set.mailsOff"); const off = ALL_KINDS.filter((k) => k.always !== true && !yes(row?.[switchOf(k.kind)] ?? k.starts)).length; return off === 0 ? t("office.set.mailsAll") : t("office.set.mailsSome", { n: off }); }
      case "look": return [t(`office.look.${(str(row?.["page_look"]) ?? "jersey") as "jersey"}`), str(row?.["color"]) ?? ""].filter((x) => x !== "").join(comma);
    }
  };
}

export default function Settings({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const read = useClub(port);
  const [drafts, onDraft] = useDrafts();
  const mine = partsFor(port);
  const part = mine.find((p) => p === rest);
  const back = () => goStaff("settings");
  if (read.status !== "ready") return <Office title={t("nav.settings")}><Reading read={read} /></Office>;
  const club = read.value;
  if (part === "look") return <Look port={port} club={club} drafts={drafts} onDraft={onDraft} onBack={back} />;
  if (part !== undefined) {
    const Pane = PANES[part];
    return <Office className="o-narrow" key={part} title={t(`office.set.p.${part}`)} onBack={back}><div className="rule" style={{ paddingTop: 18 }}><Pane port={port} club={club} drafts={drafts} onDraft={onDraft} /></div></Office>;
  }
  return <All port={port} club={club} mine={mine} typed={Object.keys(drafts).length > 0} />;
}
function All({ port, club, mine, typed }: { port: StaffPort; club: Club; mine: PartOf[]; typed: boolean }) {
  const { t } = useI18n();
  const state = useStanding(port, club);
  return (
    <Office title={t("nav.settings")} say={typed ? t("office.set.typed") : undefined} act={mayOpen(port.me(), port, "setup") ? <ToBtn wide view="setup" icon="list-checks">{t("nav.setup")}</ToBtn> : undefined}>
      <ul className="rule rows">
        {mine.map((p) => (
          <li key={p} className="row o-setting"><Icon name={ICONS[p]} size={24} /><span className="grow"><To view="settings" rest={p} className="o-link"><b style={{ fontSize: 19 }}>{t(`office.set.p.${p}`)}</b></To><br /><span className="mut"><bdi>{state(p)}</bdi></span></span><Icon name="chevron-right" /></li>
        ))}
      </ul>
    </Office>
  );
}
