/** Every single message the club sent or is about to send, each a row the office can read. */
import { ALL_KINDS } from "../message-kinds.ts";
import { at, choice, createdAt, fk, id, longText, opt, personal, table, text, type Column, type Table } from "../columns.ts";

/** What a message may be about, by the name its words use. */
export const ABOUT = {
  person: ["person_id", "people", "To"],
  member: ["member_id", "members", "Member"],
  application: ["application_id", "applications", "Application"],
  leaving: ["notice_id", "notices", "Notice to leave"],
  guardian: ["guardian_link_id", "guardian_links", "Parent of a child"],
  no: ["photo_no_id", "photo_noes", "No to photos"],
  proof: ["proof_id", "proofs", "Proof"],
  bill: ["bill_id", "bills", "Bill"],
  debit: ["debit_line_id", "debit_lines", "Debit"],
  file: ["debit_file_id", "debit_files", "Bank file"],
  reminder: ["reminder_id", "reminders", "Reminder"],
  mandate: ["mandate_id", "mandates", "Mandate"],
  run: ["run_id", "fee_runs", "Fee run"],
  meeting: ["meeting_id", "meetings", "Meeting"],
  training: ["training_id", "trainings", "Training"],
  duty: ["duty_id", "duties", "Help wanted"],
  gift: ["donation_id", "donations", "Gift"],
  receipt: ["receipt_id", "receipts", "Gift receipt"],
  term: ["office_term_id", "office_terms", "Term of office"],
} as const;

export const MESSAGES: Table = table("messages", "Message", "Messages", [
  id,
  createdAt,
  choice("kind", "Kind", Object.fromEntries(ALL_KINDS.map((k) => [k.kind, k.name]))),
  choice("state", "State", { queued: "Waiting to go", held: "Kept back", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, { default: "queued", tones: { queued: "info", held: "warn", sent: "pos", failed: "danger", skipped: "neutral" } }),
  ...Object.values(ABOUT).map(([ref, to, label]): Column => fk(ref, to, label, true)),
  text("to_address", 254, "Sent to", { ...opt, rules: personal }),
  text("language", 16, "Language", opt),
  at("due_at", "Due at", opt),
  at("sent_at", "Sent at", opt),
  // Stamped when the mail server has taken it, emptied again when it comes back: "sent" alone only says that it was handed over.
  at("accepted_at", "Taken by the mail server", opt),
  text("error", 300, "Why", opt),
  text("skip_reason", 40, "Why not sent", opt),
  text("subject_override", 300, "Subject sent", opt),
  longText("body_override", "Words sent"),
  text("repeat_key", 64, "Repeat key", opt),
  text("was", 1_000, "Before the change", opt),
  text("text_reason", 40, "Why a text didn't go", opt),
]);
