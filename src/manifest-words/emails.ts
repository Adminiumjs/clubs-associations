/**
 * The club's mails, one a kind, in every language that is written (`translations/mail`).
 *
 * The layout stands here once; a language is only its words, so none can lose a block another has. A mark such as `{N}` is
 * filled from the row the mail is about, so a translator never types a variable. No mail names an account number, a
 * birthday or another member, but for a child to its parent, nor repeats what a stranger typed.
 */
import { LOCALES, type Labels, type Tag } from "../manifest/labels.ts";
import { MAIL_KINDS, templateKey } from "../manifest/message-kinds.ts";
import { MAIL_WORDS } from "./words.ts";

interface Block { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string } }
type Marks = Record<string, string>;
type Fact = [label: string, value: string];
/** A mail's words in one language: a label, or a sentence with its marks filled. */
interface Words {
  label: (key: string) => string;
  say: (part: string) => string;
  /** A value that stands alone, running its own way. */
  own: (value: string) => string;
}
interface Layout {
  marks: Marks;
  /** Lines of the small table under the first sentence. */
  facts?: Fact[];
  /** What the office wrote on purpose. */
  body?: string;
  /** The way to the reader's own page, and what its button says. */
  link?: { url: string; label: string };
  /** What stands between the facts and the button. */
  more?: (w: Words) => Block[];
  /** Blocks that stay in every copy, whoever changed the words of it. */
  must?: string[];
}

const text = (id: string, para: string, when?: string): Block => ({ block: "email.text", id, data: { paras: [para], ...(when === undefined ? {} : { onlyWith: when }) } });
const facts = (id: string, lines: readonly Fact[], when?: string): Block => ({ block: "email.tax-breakdown", id, data: { lines: lines.map(([label, amount]) => ({ label, amount })), ...(when === undefined ? {} : { onlyWith: when }) } });

/** A day and its time; `fill` sets the mark each language wants between them. */
const day = (at: string) => `{{${at}.date}}, {{${at}.time}}`;
const BETWEEN: Partial<Record<Tag, string>> = { "ar-EG": "، ", "zh-CN": " ", "zh-TW": " " };
/** A screen of the members' page: the address of the page itself, and the rest of the way. */
const page = (path: string, label: string) => ({ url: `{{booking_url}}${path}`, label });

const COMMON: Marks = { "{CLUB}": "{{appName}}", "{NAME}": "{{recipient.name}}", "{PHONE}": "{{practice.phone|}}" };
const OF_BILL: Marks = { "{N}": "{{bill.number_seq}}", "{AMOUNT}": "{{bill.balance.money}}", "{TOTAL}": "{{bill.total.money}}", "{DAY}": "{{bill.due_on}}" };
/** One bill by its own link: the code rides behind the `#`, where no server log keeps it. */
const BILL_PAGE = { url: "{{booking_url}}bill#{{bill.link_token}}", label: "pay" };
const LINES: Block = { block: "email.rows", id: "lines", data: { from: { link: "bill", table: "dues", via: "bill_id", orderBy: "id", limit: 40 }, row: { title: "{{row.text}}", amount: "{{row.amount.money}}" } } };
const total = ({ label }: Words): Block => facts("total", [[label("total"), "{{bill.total.money}}"]]);
/** Where a transfer goes. Only what the club has filled in is printed. */
const account = ({ label, own }: Words): Block[] => [
  facts("account", [[label("holder"), own("{{practice.creditor_name|}}")], [label("iban"), own("{{practice.creditor_iban|}}")], [label("bank"), own("{{practice.bank_name|}}")], [label("reference"), "B-{{bill.number_seq}}"]]),
];
const OF_MEETING: Marks = { "{MEETING}": "{{meeting.title}}", "{WHEN}": day("meeting.starts_at"), "{PLACE}": "{{meeting.place|-}}" };
const MEETING_FACTS: Fact[] = [["meeting", "{MEETING}"], ["when", "{WHEN}"], ["where", "{PLACE}"]];
/**
 * Every item with its whole text. A change of the statutes is only called when everybody was told both wordings, the one of
 * today and the new one: they stand in the mail itself, which its reader keeps and opens without signing in.
 */
const AGENDA: Block = { block: "email.rows", id: "agenda", data: { from: { link: "meeting", table: "agenda_items", via: "meeting_id", orderBy: "position", limit: 50 }, row: { title: "{{row.position}}. {{row.title}}", meta: "{{row.question|}}", note: "{{row.text|}}" } } };
/** For whom a parent reads it. */
const children = ({ label }: Words): Block => ({ block: "email.rows", id: "children", data: { from: { link: "person", table: "guardian_links", via: "guardian_id", where: { column: "state", in: ["active"] }, orderBy: "id" }, row: { title: label("forChild").replace("{CHILD}", "{{row.person_name}}"), meta: label("forChildWhy") } } });
const JOIN = text("join", "{{meeting.how_to_join}}", "meeting.how_to_join");
const OF_RUN: Marks = { "{RUN}": "{{run.title}}", "{FROM}": "{{run.file_from}}", "{UNTIL}": "{{run.file_until}}", "{DAY}": "{{run.due_on}}" };
const RUN_FACTS: Fact[] = [["run", "{RUN}"], ["from", "{FROM}"], ["until", "{UNTIL}"], ["collected", "{DAY}"]];
const OF_REMINDER: Marks = { "{N}": "{{reminder.bill.number_seq}}", "{AMOUNT}": "{{reminder.open_then.money}}", "{DAY}": "{{reminder.bill.due_on}}" };
const REMINDER_FACTS: Fact[] = [["bill", "{N}"], ["due", "{DAY}"], ["amount", "{AMOUNT}"]];
const REMINDED: Layout = { marks: OF_REMINDER, facts: REMINDER_FACTS, link: page("owe", "pay") };

export const LAYOUTS: Record<string, Layout> = {
  application_received: { marks: {} },
  welcome: { marks: { "{NUMBERS}": "{{application.member_numbers|-}}" }, facts: [["numbers", "{NUMBERS}"]], link: page("", "myPage") },
  refused: { marks: {}, more: () => [text("words", "{{application.answer_text}}", "application.answer_text")] },
  confirm_parent: { marks: {}, link: { url: "{{inviteLink}}", label: "confirm" } },
  leaving_received: { marks: { "{DAY}": "{{leaving.last_day}}" }, facts: [["lastDay", "{DAY}"]] },
  goodbye: { marks: {} },
  // The reason is a personal detail, which no mail carries: it stands behind their own link. A parent is told whom to ask.
  struck: { marks: { "{DAY}": "{{member.leaves_on}}" }, facts: [["lastDay", "{DAY}"]], link: { url: "{{booking_url}}decision#{{member.link_token}}", label: "reason" } },
  struck_back: { marks: {} },
  photo_no: { marks: { "{CHILD}": "{{no.person_name}}", "{WHERE}": "{{no.purpose.label}}" }, link: page("account", "myPage") },
  struck_child: { marks: { "{DAY}": "{{member.leaves_on}}" }, facts: [["lastDay", "{DAY}"]] },
  proof_ends: { marks: { "{PROOF}": "{{proof.what.label}}", "{DAY}": "{{proof.valid_until}}" }, facts: [["proof", "{PROOF}"], ["until", "{DAY}"]] },
  turn_18: { marks: { "{DAY}": "{{guardian.of_age_on}}" }, link: page("", "myPage") },
  notice: {
    marks: OF_BILL,
    facts: [["amount", "{AMOUNT}"], ["collected", "{DAY}"], ["creditor", "{{practice.creditor_id|}}"], ["mandate", "{{bill.mandate.reference|}}"]],
    more: (w) => [LINES, total(w)],
    link: page("owe", "open"),
  },
  notice_again: {
    marks: OF_BILL,
    facts: [["amount", "{AMOUNT}"], ["collected", "{DAY}"], ["creditor", "{{practice.creditor_id|}}"], ["mandate", "{{bill.mandate.reference|}}"]],
    more: (w) => [LINES, total(w)],
    link: page("owe", "open"),
  },
  owe: { marks: OF_BILL, facts: [["bill", "{N}"], ["due", "{DAY}"], ["amount", "{AMOUNT}"]], more: (w) => [LINES, total(w), ...account(w)], link: BILL_PAGE },
  returned: { marks: { "{AMOUNT}": "{{debit.amount.money}}", "{DAY}": "{{debit.returned_on}}" }, facts: [["amount", "{AMOUNT}"], ["back", "{DAY}"]], link: page("owe", "open") },
  try_again: { marks: OF_BILL, facts: [["bill", "{N}"], ["amount", "{AMOUNT}"], ["collected", "{DAY}"]], link: page("owe", "open") },
  reminder: REMINDED,
  last_reminder: REMINDED,
  cancelled: { marks: OF_BILL, facts: [["bill", "{N}"], ["total", "{TOTAL}"]] },
  account_changed: {
    marks: { "{LAST}": "{{mandate.last4}}" },
    facts: [["mandate", "{{mandate.reference}}"], ["lastFour", "{LAST}"], ["signed", "{{mandate.signed_on}}"]],
    link: { url: "{{booking_url}}stop#{{mandate.link_token}}", label: "notMe" },
  },
  sign_mandate: { marks: {}, link: page("account", "account") },
  invitation: { marks: OF_MEETING, facts: MEETING_FACTS, more: (w) => [children(w), AGENDA, JOIN], must: ["agenda"], link: page("meeting", "open") },
  // Another day is a new call, so it says everything again.
  meeting_changed: { marks: OF_MEETING, facts: MEETING_FACTS, more: (w) => [children(w), AGENDA, JOIN], must: ["agenda"], link: page("meeting", "open") },
  meeting_off: { marks: OF_MEETING, facts: [["meeting", "{MEETING}"], ["when", "{WHEN}"]], more: (w) => [children(w), text("why", "{{meeting.why}}", "meeting.why")] },
  training_cancelled: { marks: { "{GROUP}": "{{training.group.name}}", "{WHEN}": day("training.starts_at"), "{WHY}": "{{training.why|}}" }, facts: [["group", "{GROUP}"], ["when", "{WHEN}"], ["why", "{WHY}"]] },
  training_moved: { marks: { "{GROUP}": "{{training.group.name}}", "{WHEN}": day("training.starts_at") }, facts: [["group", "{GROUP}"], ["when", "{{training.starts_at}}"], ["where", "{{training.place|-}}"]] },
  helpers_wanted: { marks: { "{DUTY}": "{{duty.title}}", "{DAY}": "{{duty.day}}" }, facts: [["duty", "{DUTY}"], ["day", "{DAY}"], ["where", "{{duty.place|-}}"]], link: page("hours", "help") },
  hours_half: { marks: { "{MINUTES}": "{{member.hours_open|0}}" }, facts: [["minutes", "{MINUTES}"]], link: page("hours", "open") },
  gift_thanks: { marks: { "{AMOUNT}": "{{gift.amount.money}}", "{DAY}": "{{gift.day}}" }, facts: [["amount", "{AMOUNT}"], ["day", "{DAY}"], ["purpose", "{{gift.purpose|-}}"]] },
  receipt: { marks: { "{N}": "{{receipt.number_seq}}" }, facts: [["receipt", "{N}"], ["day", "{{receipt.issued_on}}"]], link: page("papers", "papers") },
  office_new: { marks: { "{N}": "{{application.number_seq}}" }, facts: [["application", "{N}"]] },
  office_photo_no: { marks: { "{CHILD}": "{{no.person_name}}", "{WHO}": "{{no.said_by}}", "{WHERE}": "{{no.purpose.label}}" } },
  office_leaving: { marks: { "{DAY}": "{{leaving.last_day}}" }, facts: [["lastDay", "{DAY}"]] },
  office_returned: { marks: { "{FILE}": "{{file.bank_ref}}" }, facts: [["file", "{FILE}"]] },
  office_term_ends: { marks: { "{OFFICE}": "{{term.office.name}}", "{DAY}": "{{term.to_on}}" }, facts: [["office", "{OFFICE}"], ["until", "{DAY}"]] },
  run_look: { marks: { ...OF_RUN, "{PAYERS}": "{{run.payers}}", "{SUM}": "{{run.total.money}}" }, facts: [["run", "{RUN}"], ["bills", "{PAYERS}"], ["amount", "{SUM}"], ["collected", "{DAY}"]] },
  // What is wrong may name a member: it stands on the page of the run, and the mail says so.
  run_back: { marks: OF_RUN, facts: [["run", "{RUN}"]] },
  file_from: { marks: OF_RUN, facts: RUN_FACTS },
  file_last: { marks: OF_RUN, facts: RUN_FACTS },
};

/** In a sentence that runs from right to left a phone number keeps its own direction, or its groups are read backwards. */
const PHONE = `\u2066${COMMON["{PHONE}"]!}\u2069`;
const RIGHT_TO_LEFT: Marks = { "{PHONE}": PHONE };
export const fill = (words: string, marks: Marks, tag: Tag): string =>
  words.replace(/\{[A-Z]+\}/g, (mark) => marks[mark] ?? (tag.startsWith("ar") ? RIGHT_TO_LEFT[mark] : undefined) ?? COMMON[mark] ?? mark).replace(/(?<=\.date\}\}), (?=\{\{)/g, BETWEEN[tag] ?? ", ");
/** A value that stands alone runs its own way: "TSV Ahornfeld 1921 e.V." keeps its full stop at the end on an Arabic line too. */
const alone = (value: string, tag: Tag): string => (tag.startsWith("ar") ? `\u2068${value}\u2069` : value);
const FOOTER = ["{{appName}}", "{{practice.street|}}", "{{practice.town|}}"];

function letter(kind: string, tag: Tag) {
  const w = MAIL_WORDS[tag];
  const layout = LAYOUTS[kind]!;
  const say = (part: string) => fill(w[`${kind}.${part}`]!, layout.marks, tag);
  // A language still to be written says a label in English.
  const label = (key: string) => (w[`label.${key}`] ?? MAIL_WORDS["en-US"][`label.${key}`])!;
  const blocks: Block[] = [
    { block: "email.heading", id: "heading", data: { text: say("heading") } },
    { block: "email.text", id: "body", data: { paras: [say("body")] } },
  ];
  if (layout.body !== undefined) blocks.push({ block: "email.text", id: "words", data: { paras: [layout.body] } });
  if (layout.facts !== undefined) blocks.push(facts("facts", layout.facts.map(([key, value]) => [label(key), alone(fill(value, layout.marks, tag), tag)])));
  if (layout.more !== undefined) blocks.push(...layout.more({ label, say, own: (value) => alone(value, tag) }));
  if (layout.link !== undefined) blocks.push({ block: "email.button", id: "page", data: { label: label(layout.link.label), url: layout.link.url } });
  return { subject: say("subject"), preheader: say("preheader"), blocks, footer: [...FOOTER.map((x) => alone(x, tag)), tag.startsWith("ar") ? PHONE : COMMON["{PHONE}"]!].join(" · ") };
}
/** The languages a mail is written in: a language with a kind's words missing is left out, and Adminium sends the English one. */
const writtenIn = (kind: string) => LOCALES.filter((tag) => ["subject", "preheader", "heading", "body"].every((part) => MAIL_WORDS[tag][`${kind}.${part}`] !== undefined));

export const emailTemplates = (l: (label: string) => Labels) =>
  MAIL_KINDS.map(({ kind, name }) => ({ key: templateKey(kind), name: l(name), ...(LAYOUTS[kind]!.must === undefined ? {} : { mustCarry: LAYOUTS[kind]!.must }), locales: Object.fromEntries(writtenIn(kind).map((tag) => [tag, letter(kind, tag)])) }));
