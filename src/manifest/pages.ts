/** The app's pages in the dashboard: plain pages over the tables, for whoever runs the server and for what no screen covers. */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "members", label: l("Members"), order: 1 },
  { key: "money", label: l("Money"), order: 2 },
  { key: "sport", label: l("Training and helping"), order: 3 },
  { key: "club", label: l("The club"), order: 4 },
];

type Field = Record<string, unknown>;
const f = (column: string, control?: string): Field => ({ column, ...(control === undefined ? {} : { control }) });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string): Field => ({ column, control: "textarea", span: 2 });
const yes = (column: string): Field => f(column, "toggle-row");
const ref = (column: string) => f(column, "reference");
const sel = (column: string) => f(column, "select");
const when = (column: string) => f(column, "datetime");
const day = (column: string) => f(column, "date");
const num = (column: string) => f(column, "number");
const sumOf = (column: string) => f(column, "currency");
const mail = (column: string) => f(column, "email");

interface Spec { ref: string; title: string; group: string; icon: string; order: number; table: string; fields: Field[] }
const page = (key: string, name: string, group: string, icon: string, order: number, table: string, fields: Field[]): Spec => ({ ref: `clubs-${key}`, title: name, group, icon, order, table, fields });

const SPECS: Spec[] = [
  page("members", "Members", "members", "users", 1, "members", [ref("person_id"), ref("kind_id"), ref("payer_id"), sel("state"), day("joined_on"), day("leaves_on")]),
  page("people", "People", "members", "contact", 2, "people", [title("first_name"), f("last_name"), yes("last_first"), mail("email"), mail("sign_in_email"), f("phone"), f("street"), f("zip"), f("town"), day("born_on"), sel("gender"), wide("note")]),
  page("households", "Households", "members", "house", 3, "households", [title("name"), ref("payer_id"), wide("price_reason"), day("price_until")]),
  page("applications", "Applications", "members", "file-pen", 4, "applications", [f("first_name"), f("last_name"), mail("email"), sel("state"), wide("answer_text")]),
  page("notices", "Notices to leave", "members", "door-open", 5, "notices", [ref("person_id"), ref("member_id"), day("received_on"), sel("from_whom"), day("last_day"), sel("state")]),
  page("messages", "Messages", "members", "mail", 6, "messages", [sel("kind"), ref("person_id"), f("to_address"), sel("state"), when("due_at"), when("sent_at"), f("error")]),
  page("fee-rules", "Fee sheet", "money", "list", 1, "fee_rules", [title("name"), f("code"), sel("for_what"), ref("department_id"), ref("kind_id"), sel("every"), sumOf("amount"), sel("part_year"), day("from_on"), day("to_on")]),
  page("runs", "Fee runs", "money", "repeat", 2, "fee_runs", [title("title"), f("term"), day("due_on"), sel("state")]),
  page("bills", "Bills", "money", "receipt", 3, "bills", [ref("payer_id"), sel("way"), day("due_on"), sel("state"), wide("cancel_reason")]),
  page("payments", "Payments", "money", "credit-card", 4, "payments", [ref("bill_id"), sumOf("amount"), sel("method"), f("till_receipt"), when("paid_at"), yes("voided")]),
  page("files", "Bank files", "money", "landmark", 5, "debit_files", [title("bank_ref"), ref("run_id"), day("due_on"), sel("state")]),
  page("gifts", "Gifts", "money", "gift", 6, "donations", [ref("person_id"), day("day"), sumOf("amount"), sel("way"), f("purpose"), sel("state")]),
  page("book", "Cash book", "money", "book-open", 7, "entries", [day("day"), sumOf("amount"), ref("account_id"), ref("category_id"), f("text"), yes("sorted")]),
  page("years", "Book years", "money", "calendar", 8, "book_years", [title("name"), day("from_on"), day("to_on"), sel("state")]),
  page("departments", "Departments", "sport", "layers", 1, "departments", [title("name"), sel("strip"), f("sport_code"), f("head_note"), num("position"), yes("active")]),
  page("groups", "Groups", "sport", "users-round", 2, "groups", [title("name"), ref("department_id"), num("born_from"), num("born_to"), f("place_text"), yes("active")]),
  page("weekly", "Weekly trainings", "sport", "calendar-days", 3, "training_slots", [ref("group_id"), sel("weekday"), f("starts"), num("minutes"), f("place"), day("from_on"), day("to_on"), yes("active")]),
  page("duties", "Help wanted", "sport", "hand-helping", 4, "duties", [title("title"), day("day"), f("place"), num("people_wanted"), ref("department_id"), yes("open")]),
  page("closures", "Closed days", "sport", "calendar-off", 5, "closures", [title("reason"), day("from_on"), day("to_on"), yes("active")]),
  page("meetings", "Meetings", "club", "gavel", 1, "meetings", [title("title"), when("starts_at"), f("place"), sel("way"), sel("state")]),
  page("offices", "Offices", "club", "briefcase", 2, "offices", [title("name"), yes("board_member"), f("public_contact"), num("position"), yes("active")]),
  page("terms", "Terms of office", "club", "calendar-clock", 3, "office_terms", [ref("office_id"), ref("person_id"), day("from_on"), day("to_on")]),
  page("settings", "Club settings", "club", "settings", 4, "settings", [title("club_name"), f("short_name"), f("street"), f("zip"), f("town"), f("country"), mail("email"), f("phone"), f("creditor_id"), f("creditor_iban"), num("notice_months"), num("vote_from_age")]),
];

export const pages = (): unknown[] =>
  SPECS.map((spec) => ({
    ref: spec.ref,
    template: "page-crud",
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    bindings: { rows: spec.table },
    config: { form: { v: 2, sections: [{ id: "s1", fields: spec.fields }] } },
  }));
export const PAGE_TABLES: Record<string, string> = Object.fromEntries(SPECS.map((spec) => [spec.ref, spec.table]));
