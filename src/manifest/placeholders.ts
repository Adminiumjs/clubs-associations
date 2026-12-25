/**
 * What each `{{…}}` of a mail or a text reads. Adminium does not send a message with a name nothing fills, and says so only
 * then: hours later, in a list nobody looks at. So every name is looked up here, before the manifest is written.
 *
 * A row is read by the name the outbox gives its link (`training.why`), and what that row points at by its link without the
 * `_id` (`training.group.name`). Nothing further away, and no personal detail but the club's own.
 */
import type { Column, Table } from "./columns.ts";

type Word = Record<string, unknown>;
interface Outbox {
  links: Record<string, string>;
  kinds: Record<string, string>;
  producers: readonly Word[];
}
export interface Sent {
  tables: readonly Table[];
  outbox: Outbox;
  templates: readonly { key: string; locales: Record<string, unknown> }[];
}

/** Filled for every message, empty when there is nothing. */
const ALWAYS = new Set(["appName", "booking_url", "manage_url", "staff_url", "pay_url", "recipient.name", "recipient.first_name"]);
/** Filled by the kind of message that asks a parent to say yes. */
const INVITE = "inviteLink";
/** Names a person's detail goes by: Adminium takes such a column for personal unless it is told otherwise. */
const PERSONAL = /birth|born_on|phone|email|street|zip|town/;
const FORMS: Partial<Record<Column["type"], readonly string[]>> = {
  money: ["money", "number", "percent"], int: ["number", "percent", "money"], decimal: ["number", "percent", "money"],
  timestamptz: ["date", "time", "day_month", "relative_day"], date: ["day_month", "days_since"], enum: ["label"],
};

const isPersonal = (column: Column): boolean => {
  const says = column.rules?.["personal"];
  return says === true || (says === undefined && PERSONAL.test(column.ref));
};

/** One line for each name that nothing would fill: the message's key, the name and what is wrong with it. */
export function unfilled({ tables, outbox, templates }: Sent): string[] {
  const tableOf = (ref: string | undefined): Table | undefined => tables.find((t) => t.ref === ref);
  const messages = tables.find((t) => t.ref === "messages")!;
  const about = new Map(Object.entries(outbox.links).map(([name, column]) => [name, messages.columns.find((c) => c.ref === column)!]));

  /** `path` read from a row of `table`; null when it is filled. */
  const read = (table: Table, path: readonly string[], ownClub = false, far = false): string | null => {
    const [first, ...rest] = path;
    const column = table.columns.find((c) => c.ref === first);
    if (column !== undefined) {
      if (rest.length === 0) return isPersonal(column) && !ownClub ? `${table.ref}.${column.ref} is a personal detail` : null;
      if (rest.length === 1 && FORMS[column.type]?.includes(rest[0]!) === true) return isPersonal(column) && !ownClub ? `${table.ref}.${column.ref} is a personal detail` : null;
      return column.type === "fk" ? `a link is read without its "_id": ${column.ref.replace(/_id$/, "")}.${rest.join(".")}` : `${table.ref}.${column.ref} has no "${rest.join(".")}"`;
    }
    const link = table.columns.find((c) => c.ref === `${first!}_id` && c.type === "fk");
    if (link === undefined || far) return `${table.ref} has no "${first!}"`;
    if (rest.length === 0) return `"${first!}" is a row, not a word`;
    return read(tableOf(link.references)!, rest, false, true) ?? (link.nullable === true ? "OPEN" : null);
  };

  const wrong = new Set<string>();
  for (const { key, locales } of templates) {
    const kind = Object.entries(outbox.kinds).find(([, template]) => template === key)?.[0];
    const senders = outbox.producers.filter((p) => p["kind"] === kind);
    // Without a sender nobody knows which rows it has.
    const linked = new Set(senders.length === 0 ? [] : [...about.keys()].filter((name) => name === "person" ? senders.every((p) => p["recipient"] === undefined && p["staff"] === undefined) : senders.every((p) => p["link"] === about.get(name)!.ref)));
    const check = (name: string, empty: boolean, row?: Table) => {
      const path = name.split(".");
      const said = ((): string | null => {
        if (ALWAYS.has(name)) return null;
        if (name === INVITE) return linked.has("guardian") ? null : "only a message about a parent has it";
        if (path[0] === "row") return row === undefined ? "there is no list here" : read(row, path.slice(1));
        if (path[0] === "practice") return read(tableOf("settings")!, path.slice(1), true);
        const link = about.get(path[0]!);
        if (link === undefined) return `no row is called "${path[0]!}"`;
        if (!linked.has(path[0]!)) return `the message is not about a "${path[0]!}"`;
        return path.length === 1 ? `"${name}" is a row, not a word` : read(tableOf(link.references)!, path.slice(1));
      })();
      if (said === "OPEN" ? !empty : said !== null) wrong.add(`${key}: {{${name}}}: ${said === "OPEN" ? "the link may be empty, so it needs {{…|}}" : said!}`);
    };
    const walk = (value: unknown, row?: Table): void => {
      if (typeof value === "string") for (const [, name, or] of value.matchAll(/\{\{\s*([^}|\s]+)\s*(\|[^}]*)?\}\}/g)) check(name!, or !== undefined, row);
      if (Array.isArray(value)) for (const one of value) walk(one, row);
      else if (typeof value === "object" && value !== null) {
        const from = (value as { from?: { table?: string } }).from;
        for (const [k, one] of Object.entries(value)) {
          if (k === "onlyWith" && typeof one === "string") check(one, true, row);
          else walk(one, k === "row" ? tableOf(from?.table) : row);
        }
      }
    };
    for (const words of Object.values(locales)) walk(words);
  }
  return [...wrong];
}

/**
 * Columns that are called like a link and are none: `message_id` as a plain text beside a table `messages`. Adminium guesses a
 * link from such a name and follows it for a mail about the row; a database that is strict about types then refuses the mail.
 */
export function lookLikeLinks(tables: readonly Table[]): string[] {
  const names = new Set(tables.map((t) => t.ref));
  const named = (word: string) => [word, `${word}s`, `${word}es`, word.replace(/y$/, "ies"), word.replace(/person$/, "people")].some((n) => names.has(n));
  return tables.flatMap((t) => t.columns.filter((c) => {
    if (c.references !== undefined || !c.ref.endsWith("_id")) return false;
    const words = c.ref.slice(0, -"_id".length).split("_");
    return words.some((_, i) => named(words.slice(i).join("_")));
  }).map((c) => `${t.ref}.${c.ref}`));
}
