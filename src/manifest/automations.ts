/** What happens by itself, each rule one the club can switch off. None writes money or ends a membership: they tell people, and end a place in a group. */
import { l } from "./labels.ts";
import { OBJECT_DAYS } from "./states.ts";
import { heldBack } from "./tables/members.ts";
import { PHOTO_PURPOSES } from "./tables/people.ts";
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
/**
 * A rule by the clock that looks again before it acts. Its rows are found at the tick and acted on a moment later: whoever
 * changed the row in between is never overruled by it.
 */
const stillSo = (key: string, name: string, trigger: Word, again: Word, title: string, action: Word) => {
  const one = rule(key, name, trigger, title, action);
  const [first, last] = [one.graph.nodes[0]!, one.graph.nodes[1]!];
  return { ...one, graph: { version: 1, nodes: [first, node("still", "condition", name, { condition: again }), last] } };
};
/** A name or a number reads the same in every language, and Adminium wants title and message in the same ones. */
const inEach = (title: Word, body: string) => ({ ...Object.fromEntries(Object.keys(title).map((tag) => [tag, body])), ...l(body) });
const tell = (roles: string[], title: string, body: string, urgent = false) => ({ kind: "notification", to: { roles }, title: l(title), body: inEach(l(title), body), ...(urgent ? { urgent: true } : {}) });

const many = (table: string, matchColumn: string, equalsField: string, op: "gt" | "is", where?: Word) => ({ left: { count: { table, matchColumn, equalsField, ...(where === undefined ? {} : { where }) } }, op, right: 0 });
const filled = (field: string) => ({ left: { field }, op: "not_empty" });
const empty = (field: string) => ({ left: { field }, op: "is_empty" });
const eachHour = (table: string, ...where: Word[]) => ({ kind: "schedule", schedule: { kind: "interval", everyMinutes: "60" }, forEach: { table, where, once: false } });
/** Early, before Adminium empties what is due that night. */
const eachDay = (table: string, ...where: Word[]) => ({ kind: "schedule", schedule: { kind: "daily", time: "01:30" }, forEach: { table, where, once: false } });
/** Empties a day. Written as "" it would be no day at all, which two of the three databases refuse. */
const NONE = { setting: { table: "settings", column: "no_day" } };
const write = (values: Word) => ({ kind: "record.update", values });
/** Goes on only while each condition holds; then the one step. */
const onlyIf = (key: string, name: string, trigger: Word, conditions: Word[], title: string, action: Word) => {
  const one = rule(key, name, trigger, title, action);
  const [first, last] = [one.graph.nodes[0]!, one.graph.nodes[1]!];
  return { ...one, graph: { version: 1, nodes: [first, ...conditions.map((condition, i) => node(`c${String(i + 1)}`, "condition", name, { condition })), last] } };
};
/** On no list of today: neither without a last day nor with one still to come. */
const NOW_ON = [empty("to_on"), soon("to_on", 3650)];
const trainsNobody = ["group_staff", "department_staff"].flatMap((table) => NOW_ON.map((where) => many(table, "user_id", "user_id", "is", where)));

const OFFICE = [SECRETARY, BOARD];
/** The last day in the department is over. */
const ENDED = { left: { field: "ends_on" }, op: "more_than_ago", right: { amount: 1, unit: "days" } };
export const AUTOMATIONS = [
  // A trainer sees nobody any more who has left the department.
  stillSo("end-places", "Places in groups end with the department", { kind: "schedule", schedule: { kind: "interval", everyMinutes: "60" }, forEach: { table: "group_members", where: [is("active", "true"), ENDED], once: "per-spell" } }, ENDED, "End the place", { kind: "record.update", values: { active: "false", left_on: { now: true } } }),
  rule("left-group", "Somebody leaves a group", updated("group_members", "active", is("active", "false"), empty("left_on")), "Write down the day", write({ left_on: { now: true } })),
  // Back in the group: whom to call for the child is not deleted because of the day they once left.
  rule("back-in-group", "Back in a group", updated("group_members", "active", is("active", "true")), "Empty the day they left", write({ left_on: NONE })),
  // ── ends that are none any more, and ends nobody wrote down ──
  rule("needed-again", "Somebody the club had let go is needed again", eachHour("people", filled("done_on"), is("needed", 1)), "Keep their details", write({ done_on: NONE })),
  // Whoever holds an office until a day to come: no total counts by today, so this one is looked up.
  onlyIf("needed-in-office", "Somebody the club had let go holds an office", eachHour("people", filled("done_on"), is("needed", 0)), [many("office_terms", "person_id", "id", "gt", soon("to_on", 3650))], "Keep their details", write({ done_on: NONE })),
  rule("no-mail", "Somebody gets no letters any more", updated("people", "no_mail_since", filled("no_mail_since")), "Send no mail either", write({ gets_mail: "false" })),
  // Asked as it stands when the rule runs: whoever was typed in so and may be written to again a moment later is left alone.
  onlyIf("no-mail-new", "Somebody new gets no letters", created("people", filled("no_mail_since")), [many("people", "id", "id", "gt", filled("no_mail_since"))], "Send no mail either", write({ gets_mail: "false" })),
  rule("mail-again", "Somebody gets letters again", updated("people", "no_mail_since", empty("no_mail_since")), "Send mail again", write({ gets_mail: "true" })),
  // Both are for good: a member taken back in between keeps the answer they gave.
  stillSo("consents-end", "A yes to photos ends with the membership", eachHour("consents", is("state", "given"), is("still_here", 0)), is("still_here", 0), "End it", write({ state: "withdrawn" })),
  rule("photos-end", "Nobody is shown who has left", updated("members", "state", is("stands", 0)), "Take the answers back", write({ photo_website: "false", photo_press: "false", photo_social: "false" })),
  // Not before the last day a strike can be taken back: a no that ended with it would let the other parent's yes count again.
  stillSo("noes-end", "A no to photos ends with the membership", eachHour("photo_noes", is("state", "stands"), is("still_here", 0), { left: { field: "left_on" }, op: "more_than_ago", right: { amount: OBJECT_DAYS, unit: "days" } }), is("still_here", 0), "End it", write({ state: "taken_back" })),
  ...Object.keys(PHOTO_PURPOSES).map((ref) => rule(`no-before-yes-${ref.replace("photo_", "")}`, "A no to photos counts before a yes", updated("members", heldBack(ref), is(heldBack(ref), 1)), "Take the yes back", write({ [ref]: "false" }))),
  onlyIf("certificate-ends", "Somebody trains no children any more", eachDay("certificate_notes", empty("last_duty_on"), filled("user_id")), [...trainsNobody, many("group_staff", "user_id", "user_id", "gt")], "Write down the last day", write({ last_duty_on: { now: true }, by_itself: "true" })),
  onlyIf("certificate-leaves", "Somebody with a certificate has left the club", eachDay("certificate_notes", empty("last_duty_on")), [...trainsNobody, many("members", "person_id", "person_id", "gt"), many("members", "person_id", "person_id", "is", is("stands", 1))], "Write down the last day", write({ last_duty_on: { now: true }, by_itself: "true" })),
  onlyIf("certificate-out", "A certificate ran out and nobody asked for it", eachDay("certificate_notes", empty("last_duty_on"), { left: { field: "next_on" }, op: "more_than_ago", right: { amount: 1, unit: "days" } }), trainsNobody, "Write down the last day", write({ last_duty_on: { now: true }, by_itself: "true" })),
  ...["group_staff", "department_staff"].flatMap((table) => NOW_ON.map((where) => ({ table, where }))).map(({ table, where }, i) => onlyIf(`certificate-again-${String(i + 1)}`, "Somebody trains children again", eachDay("certificate_notes", is("by_itself", "true"), filled("last_duty_on")), [many(table, "user_id", "user_id", "gt", where)], "Take the last day away", write({ last_duty_on: NONE, by_itself: "false" }))),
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
