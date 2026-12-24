/** The club's texts: short and without a link; the mail beside each says the rest. Adminium adds how to stop. */
import { LOCALES, type Labels } from "../manifest/labels.ts";
import { TEXT_KINDS, templateKey } from "../manifest/message-kinds.ts";
import { fill, LAYOUTS } from "./emails.ts";
import { MAIL_WORDS } from "./words.ts";

export const textTemplates = (l: (label: string) => Labels) =>
  TEXT_KINDS.map(({ kind, name }) => {
    const layout = LAYOUTS[kind.replace(/_text$/, "")]!;
    const marks = { ...layout.marks, ...(layout.body === undefined ? {} : { "{WORDS}": layout.body }) };
    return {
      key: templateKey(kind),
      name: l(name),
      locales: Object.fromEntries(LOCALES.flatMap((tag) => (MAIL_WORDS[tag][`${kind}.text`] === undefined ? [] : [[tag, { body: fill(MAIL_WORDS[tag][`${kind}.text`]!, marks, tag) }]]))),
    };
  });
