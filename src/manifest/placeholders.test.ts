/** The names a mail reads: what Adminium would refuse to send, found before it is written down. */
import { describe, expect, it } from "vitest";

import { emailTemplates } from "../manifest-words/emails.ts";
import { textTemplates } from "../manifest-words/texts.ts";
import { l } from "./labels.ts";
import { OUTBOX } from "./outbox.ts";
import { lookLikeLinks, unfilled } from "./placeholders.ts";
import { TABLES } from "./tables.ts";

const about = (key: string, words: unknown) => unfilled({ tables: TABLES, outbox: OUTBOX, templates: [{ key, locales: { "en-US": words } }] });
const says = (key: string, text: string) => about(key, { subject: text }).map((line) => line.replace(/^.*\}\}: /, ""));

describe("the names in a mail", () => {
  it("are all filled, in every mail, every text and every language", () => {
    const templates = [...emailTemplates(l), ...textTemplates(l)];
    expect(templates.length).toBeGreaterThan(30);
    expect(unfilled({ tables: TABLES, outbox: OUTBOX, templates })).toEqual([]);
  });
  it.each([
    ["the column of a link", "clubs-training-cancelled", "{{training.group_id.name}}", ['a link is read without its "_id": group.name']],
    ["the same in a text", "clubs-training-cancelled-text", "{{training.group_id.name}}", ['a link is read without its "_id": group.name']],
    ["a column that is not there", "clubs-training-cancelled", "{{training.reason}}", ['trainings has no "reason"']],
    ["a row where a word belongs", "clubs-training-cancelled", "{{training.group}}", ['"group" is a row, not a word']],
    ["two links away", "clubs-training-cancelled", "{{training.group.department.name}}", ['groups has no "department"']],
    ["a row the message is not about", "clubs-training-cancelled", "{{meeting.title}}", ['the message is not about a "meeting"']],
    ["no row at all", "clubs-training-cancelled", "{{hall.name}}", ['no row is called "hall"']],
    ["a personal detail", "clubs-turn-18", "{{guardian.person.born_on}}", ["people.born_on is a personal detail"]],
    ["a link that may be empty", "clubs-notice", "{{bill.mandate.reference}}", ["the link may be empty, so it needs {{…|}}"]],
    ["a form the column has not", "clubs-training-cancelled", "{{training.why.date}}", ['trainings.why has no "date"']],
    ["what is filled", "clubs-training-cancelled", "{{appName}}: {{training.group.name}}, {{training.starts_at.time}} {{training.why|}} {{practice.phone|}} {{recipient.name}}", []],
    ["what may be empty and says so", "clubs-notice", "{{bill.mandate.reference|}}", []],
  ])("%s", (_, key, text, wrong) => expect(says(key, text)).toEqual(wrong));
  it("in a list are those of its own rows", () => {
    const list = (title: string) => ({ blocks: [{ block: "email.rows", data: { from: { link: "bill", table: "dues", via: "bill_id" }, row: { title } } }] });
    expect(about("clubs-owe", list("{{row.text}} {{row.amount.money}}"))).toEqual([]);
    expect(about("clubs-owe", list("{{row.sum}}"))).toHaveLength(1);
    expect(says("clubs-owe", "{{row.text}}")).toEqual(["there is no list here"]);
  });
  it("behind which a paragraph hangs are looked up too", () => {
    expect(about("clubs-training-cancelled", { blocks: [{ block: "email.text", data: { paras: ["x"], onlyWith: "training.reason" } }] })).toHaveLength(1);
  });
  it("follow no column that is only called like a link", () => {
    const [first, ...rest] = TABLES;
    expect(lookLikeLinks(TABLES)).toEqual([]);
    expect(lookLikeLinks([{ ...first!, columns: [...first!.columns, { ref: "last_message_id", type: "text", label: { "en-US": "Name" } }] }, ...rest])).toEqual([`${first!.ref}.last_message_id`]);
  });
});
