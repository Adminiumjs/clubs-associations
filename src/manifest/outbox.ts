/**
 * What queues each message, and which switch of the settings holds it back.
 *
 * Adminium sends one message a kind and row, for ever, so each hangs on the row it is about: a debit that came back on the
 * debit, thanks on the gift, a reminder on the reminder. None names another member, an account number or a birthday.
 */
import { ALL_KINDS, switchOf, templateKey, TEXT_KINDS } from "./message-kinds.ts";
import { ABOUT } from "./tables/messages.ts";

type Word = Record<string, unknown>;
type Producer = Word & { kind: string; link: string };

const link = (about: keyof typeof ABOUT) => ({ link: ABOUT[about][0] as string });
const onNew = (table: string, where?: Word | Word[]) => ({ onCreate: { table, ...(where === undefined ? {} : { where }) } });
const onTo = (table: string, column: string, to: string | string[] | boolean, where?: Word | Word[]) => ({ onChange: { table, column, to, ...(where === undefined ? {} : { where }) } });
const onMove = (table: string, columns: string[], where?: Word | Word[]) => ({ onChange: { table, columns, changed: true, ...(where === undefined ? {} : { where }) } });
const is = (column: string, eq: string | number | boolean) => ({ column, eq });
const there = (column: string) => ({ column, isNull: false });

// ── to whom ──
const toSetting = (column: string) => ({ recipient: { setting: { table: "settings", column } } });
const PARENTS = { table: "guardian_links", from: "person_id", to: "guardian_id", where: [{ column: "state", in: ["active"] }] };
/** The checked parents of the person the row is about, each their own message. */
const TO_PARENTS = { each: { from: "person_id", through: [PARENTS] } };
const GROUP = { table: "group_members", from: "group_id", to: "person_id", where: [{ column: "active", in: [true] }] };
const TO_GROUP = { each: { from: "group_id", through: [GROUP] } };
const TO_GROUPS_PARENTS = { each: { from: "group_id", through: [GROUP, PARENTS] } };
/**
 * Everybody the list of the meeting names, by mail: who gets a letter is on it too, and is printed for. A child is told through
 * whoever answers for it. One message to each of many reaches two thousand people and past that nobody, so the list is in parts.
 */
const TO_LISTED = [1, 2, 3, 4, 5].map((part) => ({ each: { from: "id", through: [{ table: "meeting_people", from: "meeting_id", to: "told_id", where: [{ column: "invited_how", in: ["mail", "both"] }, { column: "mail_block", in: [part] }] }] } }));

const FILE_UP = [{ column: "files_sent", gte: 1, reason: "no-longer-needed" }];
const MORNING = "08:00";

const WRITTEN: Producer[] = [
  // ── joining and leaving ──
  { kind: "application_received", ...link("application"), ...onNew("applications") },
  // Accepting is the last step of it, when members and mandate are there; an import of members greets nobody.
  { kind: "welcome", ...link("application"), ...onTo("applications", "state", "accepted") },
  { kind: "refused", ...link("application"), ...onTo("applications", "state", "refused") },
  { kind: "confirm_parent", ...link("guardian"), recipient: { column: "guardian_email", name: "guardian_name" }, ...onNew("guardian_links", is("state", "waiting")) },
  { kind: "leaving_received", ...link("leaving"), ...onNew("notices") },
  { kind: "leaving_received", ...link("leaving"), ...TO_PARENTS, ...onNew("notices") },
  { kind: "goodbye", ...link("member"), ...onTo("members", "state", "left") },
  // Each time: the board may take it back, and decide again a year later.
  { kind: "struck", ...link("member"), repeat: true, ...onTo("members", "state", ["struck", "excluded"]) },
  { kind: "struck_child", ...link("member"), repeat: true, ...TO_PARENTS, ...onTo("members", "state", ["struck", "excluded"]) },
  ...[{}, TO_PARENTS].map((whom): Producer => ({ kind: "struck_back", ...link("member"), repeat: true, ...whom, ...onMove("members", ["taken_back_at"], [is("state", "active"), there("taken_back_at")]) })),
  { kind: "proof_ends", ...link("proof"), ...onNew("proofs"), due: { date: "remind_on", days: 0, at: MORNING }, dropWhen: [{ column: "still_here", in: [0], reason: "no-longer-needed" }] },
  { kind: "turn_18", ...link("guardian"), ...onTo("guardian_links", "state", "active", there("warn_on")), due: { date: "warn_on", days: 0, at: MORNING }, dropWhen: [{ column: "state", in: ["ended"], reason: "no-longer-needed" }] },
  // Whoever said it knows it; the other parents hear that it holds, and not from whom.
  { kind: "photo_no", ...link("no"), ...TO_PARENTS, except: [{ is: "by_id" }], ...onNew("photo_noes", { column: "how", in: ["page", "office"] }) },
  { kind: "office_photo_no", ...link("no"), ...toSetting("office_email"), ...onNew("photo_noes", is("how", "page")) },
  // ── what is owed ──
  { kind: "notice", ...link("bill"), ...onTo("bills", "state", "announced", is("way", "debit")) },
  { kind: "owe", ...link("bill"), ...onTo("bills", "state", "announced", is("way", "transfer")) },
  { kind: "returned", ...link("debit"), ...onTo("debit_lines", "state", ["returned", "refused"]) },
  // Told once more: another day, a higher sum or a new account; after a debit that came back, in other words.
  { kind: "notice_again", ...link("bill"), repeat: true, ...onMove("bills", ["due_on", "told_again_at"], [is("state", "announced"), is("way", "debit"), is("tried", 0)]) },
  { kind: "try_again", ...link("bill"), repeat: true, ...onMove("bills", ["due_on", "told_again_at"], [is("state", "announced"), is("way", "debit"), is("tried", 1)]) },
  { kind: "reminder", ...link("reminder"), ...onNew("reminders", is("level", 1)) },
  { kind: "last_reminder", ...link("reminder"), ...onNew("reminders", is("level", 2)) },
  { kind: "cancelled", ...link("bill"), ...onTo("bills", "state", "cancelled", there("noticed_on")) },
  { kind: "account_changed", ...link("mandate"), holdSeconds: 120, ...onNew("mandates", is("how", "typed")) },
  { kind: "sign_mandate", ...link("person"), repeat: true, ...onMove("people", ["mandate_asked_at"], there("mandate_asked_at")) },
  // ── the club ──
  ...TO_LISTED.flatMap((listed): Producer[] => [
    { kind: "invitation", ...link("meeting"), ...listed, ...onTo("meetings", "state", "invited") },
    { kind: "meeting_changed", ...link("meeting"), repeat: true, ...listed, ...onMove("meetings", ["starts_at", "place", "how_to_join"], is("state", "invited")) },
    { kind: "meeting_off", ...link("meeting"), ...listed, ...onTo("meetings", "state", "called_off", there("invited_at")) },
  ]),
  // Called off, back again, and off once more: each time the families hear it.
  ...(["training_cancelled", "training_cancelled_text"] as const).flatMap((kind): Producer[] =>
    [TO_GROUP, TO_GROUPS_PARENTS].map((whom) => ({ kind, ...link("training"), repeat: true, ...whom, ...onTo("trainings", "state", "cancelled") })),
  ),
  // A press, not each change: the timetable moves trainings too, and nobody wants two mails for a new time and a new place.
  ...[TO_GROUP, TO_GROUPS_PARENTS].map((whom): Producer => ({ kind: "training_moved", ...link("training"), repeat: true, ...whom, ...onMove("trainings", ["told_at"], [is("state", "planned"), there("told_at")]) })),
  { kind: "helpers_wanted", ...link("duty"), each: { from: "department_id", through: [{ table: "department_members", from: "department_id", to: "person_id" }] }, ...onTo("duties", "open", true) },
  { kind: "hours_half", ...link("member"), repeat: true, ...onMove("members", ["hours_told_at"], there("hours_told_at")) },
  { kind: "gift_thanks", ...link("gift"), ...onNew("donations") },
  { kind: "receipt", ...link("receipt"), ...onTo("receipts", "state", "issued") },
  // ── the office itself ──
  { kind: "office_new", ...link("application"), ...toSetting("office_email"), ...onNew("applications") },
  { kind: "office_leaving", ...link("leaving"), ...toSetting("office_email"), ...onNew("notices", { column: "from_whom", in: ["member", "guardian"] }) },
  { kind: "office_returned", ...link("file"), ...toSetting("treasurer_email"), batchMinutes: 60, onChange: { table: "debit_lines", via: "file_id", column: "state", to: ["returned", "refused"] } },
  { kind: "office_term_ends", ...link("term"), ...toSetting("board_email"), ...onNew("office_terms", there("warn_on")), due: { date: "warn_on", days: 0, at: MORNING }, dropWhen: [{ column: "handed_over_on", isNull: false, reason: "no-longer-needed" }] },
  // To the very person who was asked, at the address they sign in with; asked once more, it goes once more.
  { kind: "run_look", ...link("run"), repeat: true, staff: { from: "asked_id", user: { table: "lookers", column: "user_id" } }, ...onMove("fee_runs", ["asked_at"], [is("state", "checked"), there("asked_id"), there("asked_at")]) },
  { kind: "run_back", ...link("run"), ...toSetting("treasurer_email"), repeat: true, ...onMove("fee_runs", ["sent_back_note"], [is("state", "writing"), there("sent_back_note")]) },
  { kind: "file_from", ...link("run"), ...toSetting("treasurer_email"), ...onTo("fee_runs", "state", "announced"), due: { date: "file_from", days: 0, at: MORNING }, dropWhen: FILE_UP },
  { kind: "file_last", ...link("run"), ...toSetting("treasurer_email"), ...onTo("fee_runs", "state", "announced"), due: { date: "file_last_call", days: 0, at: MORNING }, dropWhen: FILE_UP },
];

/** Not to somebody on the list of people: to an address of the settings, to staff, or to the address a link brings along. */
const TO_ANYBODY = ["recipient", "staff"];
const KIND = new Map(ALL_KINDS.map((k) => [k.kind, k]));
/** Its own switch, unless a payer or member has to be told, and the part of the app it belongs to. */
export const PRODUCERS: Producer[] = WRITTEN.map((producer) => {
  const kind = KIND.get(producer.kind);
  if (kind === undefined) throw new Error(`no message "${producer.kind}"`);
  return {
    ...producer,
    // Whoever has died, moved away or wants no letters gets none, whatever it is about; the app prints what they must have.
    ...(TO_ANYBODY.some((word) => word in producer) || producer.link === ABOUT.application[0] ? {} : { optIn: true }),
    ...(kind.always === true ? {} : { gate: { setting: { table: "settings", column: switchOf(kind.kind) } } }),
    ...(kind.module === undefined ? {} : { module: kind.module }),
  };
});

export const OUTBOX = {
  table: "messages",
  columns: { kind: "kind", status: "state", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", relayAcceptedAt: "accepted_at", error: "error", skipReason: "skip_reason", subjectOverride: "subject_override", bodyOverride: "body_override", repeatKey: "repeat_key", was: "was", textReason: "text_reason" },
  links: Object.fromEntries(Object.entries(ABOUT).map(([name, [column]]) => [name, column])),
  recipient: {
    via: "person_id", table: "people", email: "email", name: "name", language: "language", phone: "phone", bounced: "bounced_at", optIn: "gets_mail",
    // Whoever applied is on no list of the club yet.
    fallback: { via: "application_id", email: "email", name: "first_name", language: "language" },
  },
  settings: { table: "settings", enabled: "mails_on", name: "club_name", phone: "phone", replyTo: "email" },
  // The members' page itself; what stands behind it in an address, the mails write.
  pages: { booking: "/" },
  kinds: Object.fromEntries(ALL_KINDS.map(({ kind }) => [kind, templateKey(kind)])),
  channels: Object.fromEntries(TEXT_KINDS.map(({ kind }) => [kind, "sms"])),
  classes: Object.fromEntries(ALL_KINDS.map(({ kind }) => [kind, kind === "helpers_wanted" ? "marketing" : "service"])),
  purposes: { helpers_wanted: "newsletter" },
  producers: PRODUCERS,
};
