/** What happens by itself, each rule one the club can switch off. None writes money or ends a membership: they tell people, and end a place in a group. */
import { l } from "./labels.ts";
import { BOARD, CHILD_PROTECTION, SECRETARY, TREASURER } from "./role-keys.ts";

type Word = Record<string, unknown>;
const node = (id: string, kind: string, title: string, more: Word = {}) => ({ id, kind, title: l(title), ...more });
const is = (field: string, right: string | number) => ({ left: { field }, op: "is", right });
const soon = (field: string, amount: number) => ({ left: { field }, op: "within_next", right: { amount, unit: "days" } });
const updated = (table: string, changedColumn: string, ...when: Word[]) => ({ kind: "record", event: "updated", table, changedColumn, when });
const created = (table: string, ...when: Word[]) => ({ kind: "record", event: "created", table, ...(when.length === 0 ? {} : { when }) });
/** A rule on the clock asks a number or a day, never a word with a `_` in it. */
const hourly = (table: string, ...where: Word[]) => ({ kind: "schedule", schedule: { kind: "interval", everyMinutes: "60" }, forEach: { table, where, once: true } });
const rule = (key: string, name: string, trigger: Word, title: string, action: Word) => ({
  key,
  name: l(name),
  enabled: true,
  trigger,
  graph: { version: 1, nodes: [node("t", "trigger", name), node("a", "action", title, { action })] },
});
/** A name or a number reads the same in every language, and Adminium wants title and message in the same ones. */
const inEach = (title: Word, body: string) => ({ ...Object.fromEntries(Object.keys(title).map((tag) => [tag, body])), ...l(body) });
const tell = (roles: string[], title: string, body: string, urgent = false) => ({ kind: "notification", to: { roles }, title: l(title), body: inEach(l(title), body), ...(urgent ? { urgent: true } : {}) });

const OFFICE = [SECRETARY, BOARD];
export const AUTOMATIONS = [
  // A trainer sees nobody any more who has left the department.
  rule("end-places", "Places in groups end with the department", { kind: "schedule", schedule: { kind: "interval", everyMinutes: "60" }, forEach: { table: "group_members", where: [is("active", "true"), { left: { field: "ends_on" }, op: "more_than_ago", right: { amount: 1, unit: "days" } }], once: "per-spell" } }, "End the place", { kind: "record.update", values: { active: "false" } }),
  rule("tell-application", "Somebody wants to join", created("applications"), "Tell the office", tell(OFFICE, "A new application", "{{record.number_seq}}")),
  rule("tell-notice", "Somebody gives notice", created("notices"), "Tell the office", tell(OFFICE, "A notice to leave", "{{record.last_day}}")),
  rule("tell-parent", "A parent has to be checked", created("guardian_links", is("state", "waiting")), "Tell the office", tell(OFFICE, "Check a parent", "{{record.guardian_name}}")),
  rule("tell-second-look", "A run waits for a second look", updated("fee_runs", "state", is("state", "checked"), is("second_look", 1)), "Tell the board", tell([BOARD, TREASURER], "A fee run waits for a second look", "{{record.title}}")),
  rule("tell-returned", "A debit came back", updated("debit_lines", "state", is("state", "returned")), "Tell the treasurer", tell([TREASURER], "A debit came back", "{{record.end_to_end}}")),
  rule("tell-iban", "The club's IBAN was changed", updated("settings", "creditor_iban"), "Tell board and treasurer", tell([BOARD, TREASURER], "The club's IBAN was changed", "{{record.club_name|-}}", true)),
  rule("tell-mandate", "A mandate runs out soon", hourly("mandates", soon("lapses_on", 60)), "Tell the treasurer", tell([TREASURER], "A mandate runs out soon", "{{record.reference}}")),
  rule("tell-term", "A term of office ends soon", hourly("office_terms", soon("to_on", 60)), "Tell the board", tell([BOARD], "A term of office ends soon", "{{office_id.name}}")),
  rule("tell-certificate", "A certificate has to be looked at again", hourly("certificate_notes", soon("next_on", 30)), "Tell child protection", tell([CHILD_PROTECTION], "Look at a certificate again", "{{record.next_on}}")),
  rule("tell-not-made", "A weekly training could not be made", created("trainings_not_made"), "Tell the office", tell(OFFICE, "A training could not be made", "{{record.detail|-}}")),
  rule("tell-tax-notice", "The tax notice runs out", hourly("settings", soon("tax_notice_until", 60)), "Tell the treasurer", tell([TREASURER, BOARD], "The tax notice runs out soon", "{{record.tax_notice_until}}")),
];
