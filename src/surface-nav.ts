/**
 * The app's screens as data: the one list the builds and the pages read. The kit keeps the address in step with it, and
 * a staff build writes it down for Adminium's sidebar.
 *
 * Icons are lucide names: the Vite config reads this module, so nothing here may touch the page.
 */
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/en.ts";

/** The `/apps/<key>/` part of an address: the manifest's key. */
export const APP_KEY = "clubs";
export const APP_LABEL_KEY: MessageKey = "app.name";

export type StaffView =
  // the office: who belongs to the club, who asks to join, who leaves
  | "today" | "members" | "member" | "household" | "applications" | "application" | "certificates" | "setup" | "settings"
  // the money: fees, the bank, who is behind
  | "fees" | "runs" | "run" | "bank" | "bankfile" | "returned" | "behind"
  // the general meeting
  | "meetings" | "meeting" | "meetingday" | "minutes"
  // gifts and the book
  | "gifts" | "book" | "year" | "audit"
  // departments, training, helping, and the figures
  | "department" | "training" | "duties" | "figures"
  // bringing a list in
  | "import";
export type CustomerView = "home" | "join" | "owe" | "account" | "leave" | "training" | "meeting" | "hours" | "papers" | "bill" | "stop" | "decision" | "legal";
export type View = CustomerView | StaffView;

type Entry = SurfaceNavEntry<View> & { labelKey: MessageKey };

/** What somebody must hold to be offered a page in Adminium's sidebar: a right that only those roles have who use it. */
const OFFICE = "table:@members:create";
const FEES = "table:@fee_runs:create";
const RUNS = "table:@fee_runs:update";
const MEETINGS = "table:@meetings:create";
const GIFTS = "table:@donations:create";
const BOOK = "table:@entries:create";
/** The board reads the book and not the bank: it has the page of the year instead, and so does the treasurer, from the book. */
const AUDIT = "table:@bank_lines:read";
const YEAR = "table:@arrears:create";
const TRAINING = "table:@attendance:create";
const DUTIES = "table:@duties:create";
const CERTIFICATES = "table:@certificate_notes:create";
/** Whoever opens the settings reads the kinds of member; child protection reads the club's name, and has no page there. */
const SETTINGS = "table:@member_kinds:read";
const SET_UP = "table:@settings:create";

export const SURFACE_NAV = [
  // ── the members' page: home takes the empty path, so a club's own domain opens on it. A private link's key stands behind a # ──
  { id: "home", path: "", view: "home", side: "customer", labelKey: "member.home" },
  { id: "join", path: "join", view: "join", side: "customer", labelKey: "member.join" },
  { id: "owe", path: "owe", view: "owe", side: "customer", labelKey: "member.owe" },
  { id: "account", path: "account", view: "account", side: "customer", labelKey: "member.account" },
  { id: "leave", path: "leave", view: "leave", side: "customer", labelKey: "member.leave" },
  { id: "my-training", path: "training", view: "training", side: "customer", labelKey: "member.training" },
  { id: "my-meeting", path: "meeting", view: "meeting", side: "customer", labelKey: "member.meeting" },
  { id: "hours", path: "hours", view: "hours", side: "customer", labelKey: "member.hours" },
  { id: "papers", path: "papers", view: "papers", side: "customer", labelKey: "member.papers" },
  { id: "bill", path: "bill", view: "bill", side: "customer", labelKey: "member.bill" },
  { id: "stop", path: "stop", view: "stop", side: "customer", labelKey: "member.stop" },
  { id: "decision", path: "decision", view: "decision", side: "customer", labelKey: "member.decision" },
  // ── the staff side: a row is offered in Adminium's sidebar to whoever holds its `requires` ──
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "nav.today", requires: "app:@:staff" },
  { id: "members", path: "members", view: "members", side: "staff", icon: "users", labelKey: "nav.members", requires: OFFICE },
  { id: "applications", path: "applications", view: "applications", side: "staff", icon: "file-pen", labelKey: "nav.applications", requires: OFFICE },
  { id: "fees", path: "fees", view: "fees", side: "staff", icon: "list", labelKey: "nav.fees", requires: FEES },
  { id: "runs", path: "runs", view: "runs", side: "staff", icon: "repeat", labelKey: "nav.runs", requires: RUNS },
  { id: "bank", path: "bank", view: "bank", side: "staff", icon: "landmark", labelKey: "nav.bank", requires: FEES },
  { id: "behind", path: "behind", view: "behind", side: "staff", icon: "clock-alert", labelKey: "nav.behind", requires: FEES },
  { id: "meetings", path: "meetings", view: "meetings", side: "staff", icon: "gavel", labelKey: "nav.meetings", requires: MEETINGS },
  { id: "gifts", path: "gifts", view: "gifts", side: "staff", icon: "gift", labelKey: "nav.gifts", requires: GIFTS },
  { id: "book", path: "book", view: "book", side: "staff", icon: "book-open", labelKey: "nav.book", requires: BOOK },
  { id: "year", path: "year", view: "year", side: "staff", icon: "calendar-check", labelKey: "nav.year", requires: YEAR },
  { id: "audit", path: "audit", view: "audit", side: "staff", icon: "calendar-check", labelKey: "nav.audit", requires: AUDIT },
  { id: "training", path: "training", view: "training", side: "staff", icon: "calendar-days", labelKey: "nav.training", requires: TRAINING },
  { id: "department", path: "department", view: "department", side: "staff", icon: "layers", labelKey: "nav.department", requires: DUTIES },
  { id: "duties", path: "duties", view: "duties", side: "staff", icon: "hand-helping", labelKey: "nav.duties", requires: DUTIES },
  { id: "figures", path: "figures", view: "figures", side: "staff", icon: "chart-column", labelKey: "nav.figures", requires: OFFICE },
  { id: "certificates", path: "certificates", view: "certificates", side: "staff", icon: "shield-check", labelKey: "nav.certificates", requires: CERTIFICATES },
  { id: "import", path: "import", view: "import", side: "staff", icon: "file-up", labelKey: "nav.import", requires: SET_UP },
  { id: "setup", path: "set-up", view: "setup", side: "staff", icon: "list-checks", labelKey: "nav.setup", requires: SET_UP },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "nav.settings", requires: SETTINGS },
] as const satisfies readonly Entry[];

/** A row's id, a term, a season or a day. */
const ID = /^[A-Za-z0-9_-]{1,120}$/;
const staff = <V extends StaffView>(view: V, path: string) => ({ id: `${view}-of`, path, view, side: "staff" as const, rest: ID });
const member = <V extends CustomerView>(view: V, path: string) => ({ id: `${view}-of`, path, view, side: "customer" as const, rest: ID });

/** The screens an address with one more part reaches: the part says which row, or which tab of the page. Never in a menu. */
export const SURFACE_PARAMS = [
  member("join", "join"),
  member("owe", "owe"),
  member("leave", "leave"),
  member("training", "training"),
  member("meeting", "meeting"),
  member("legal", "legal"),
  staff("members", "members"),
  staff("member", "member"),
  staff("household", "household"),
  staff("applications", "applications"),
  staff("application", "application"),
  staff("certificates", "certificates"),
  staff("fees", "fees"),
  staff("run", "run"),
  staff("bankfile", "bank-file"),
  staff("returned", "returned"),
  staff("behind", "behind"),
  staff("meeting", "meeting"),
  staff("meetingday", "meeting-day"),
  staff("minutes", "minutes"),
  staff("gifts", "gifts"),
  staff("book", "book"),
  staff("year", "year"),
  staff("audit", "audit"),
  staff("department", "department"),
  staff("training", "training"),
  staff("duties", "duties"),
  staff("figures", "figures"),
  staff("import", "import"),
  staff("setup", "set-up"),
  staff("settings", "settings"),
] as const satisfies readonly SurfaceParamEntry<View>[];
