/** The staff menu by role, and which screens a role opens: `can` and Adminium decide what a screen may read and write. */
import type { IconName } from "../components/icons.ts";
import type { MessageKey } from "../i18n/en.ts";
import { BOOK, GIFTS, HOURS, MEETINGS, SPORT, type PartKey } from "../manifest/parts.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import type { StaffMe, StaffPort, StaffRole } from "./port.ts";

export interface StaffItem {
  view: StaffView;
  label: MessageKey;
  icon: IconName;
}
const item = (view: StaffView): StaffItem => {
  const row = SURFACE_NAV.find((e) => e.view === view && e.side === "staff") as { icon?: string; labelKey: MessageKey } | undefined;
  if (row?.icon === undefined) throw new Error(`"${view}" has no row in the menu`);
  return { view, label: row.labelKey, icon: row.icon as IconName };
};
const OFFICE: readonly StaffRole[] = ["board", "secretary"];
const MONEY: readonly StaffRole[] = ["treasurer"];
const RUNS: readonly StaffRole[] = ["board", "treasurer"];
const SPORTS: readonly StaffRole[] = ["head"];
/** Who may open each screen. */
export const OPENS: Record<StaffView, readonly StaffRole[]> = {
  today: ["board", "treasurer", "secretary"],
  members: OFFICE, applications: OFFICE, application: OFFICE, member: ["board", "secretary", "treasurer"], household: ["board", "secretary", "treasurer"],
  certificates: ["child-protection"], setup: ["set-up", "board"], settings: ["board", "treasurer", "secretary"],
  fees: MONEY, runs: RUNS, run: RUNS, bank: MONEY, bankfile: MONEY, returned: MONEY, behind: RUNS,
  meetings: OFFICE, meeting: OFFICE, meetingday: OFFICE, minutes: OFFICE,
  gifts: MONEY, book: MONEY, year: RUNS, audit: ["auditor"],
  department: ["head", ...OFFICE], training: ["head", "trainer"], duties: [...SPORTS, ...OFFICE], figures: OFFICE,
  import: ["set-up"],
};
/** The part of the app a screen belongs to; the others are always there. */
export const PART_OF: Partial<Record<StaffView, PartKey>> = {
  meetings: MEETINGS, meeting: MEETINGS, meetingday: MEETINGS, minutes: MEETINGS, gifts: GIFTS, book: BOOK, year: BOOK, audit: BOOK, training: SPORT, duties: HOURS,
};
export type Group = "bar" | "more";
/** The words on the bar, and the few behind "More". A phone has the first four at its bottom and the rest behind the face. */
const MENU: Record<StaffRole, Partial<Record<Group, readonly StaffView[]>>> = {
  board: { bar: ["today", "members", "runs", "meetings", "figures"], more: ["year", "department", "duties", "settings"] },
  treasurer: { bar: ["today", "fees", "bank", "behind", "gifts", "book"], more: ["settings"] },
  secretary: { bar: ["today", "members", "applications", "meetings", "figures"], more: ["department", "duties", "settings"] },
  head: { bar: ["training", "department", "duties"] },
  trainer: { bar: ["training"] },
  "child-protection": { bar: ["certificates"] },
  auditor: { bar: ["audit"] },
  "set-up": { bar: ["setup", "import"] },
};
/** The board reads the fee runs as "Money": its menu speaks in the five words a board uses. */
const AS_MONEY = (roles: readonly StaffRole[], i: StaffItem): StaffItem => (i.view === "runs" && roles.includes("board") ? { ...i, label: "nav.money" } : i);
type Has = Pick<StaffPort, "has">;
const offered = (port: Has, view: StaffView): boolean => PART_OF[view] === undefined || port.has(PART_OF[view]);
/** The rows of somebody's menu; whoever holds two roles has the words of both, each once. */
export function menuOf(roles: readonly StaffRole[], port: Has): Record<Group, StaffItem[]> {
  const seen = new Set<StaffView>();
  const rows = (group: Group) => roles.flatMap((r) => MENU[r][group] ?? []).filter((v) => offered(port, v) && !seen.has(v) && seen.add(v)).map((v) => AS_MONEY(roles, item(v)));
  return { bar: rows("bar"), more: rows("more") };
}
export const firstOf = (roles: readonly StaffRole[], port: Has): StaffView | undefined => menuOf(roles, port).bar[0]?.view;
export const mayOpen = (me: Pick<StaffMe, "roles">, port: Has, view: StaffView): boolean => offered(port, view) && OPENS[view].some((r) => me.roles.includes(r));

/** The menu word a screen reached from another one stands under. */
const UNDER: Partial<Record<StaffView, readonly StaffView[]>> = {
  member: ["members"], household: ["members"], application: ["applications", "members"], applications: ["members"], runs: ["fees"], run: ["runs", "fees"], bankfile: ["bank"], returned: ["bank"], behind: ["runs"],
  meeting: ["meetings"], meetingday: ["meetings"], minutes: ["meetings"], year: ["book", "runs"], setup: ["settings"], import: ["setup"],
};
export function underOf(roles: readonly StaffRole[], port: Has, view: StaffView): StaffView {
  const menu = menuOf(roles, port);
  const has = (v: StaffView) => [...menu.bar, ...menu.more].some((i) => i.view === v);
  return has(view) ? view : ((UNDER[view] ?? []).find(has) ?? view);
}
