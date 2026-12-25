/**
 * The column makers every table module uses, and the table type.
 *
 * Money is `money`; instants are `timestamptz` and read on the club's clock;
 * the start of a training is `HH:MM` text, because it is not an instant.
 * Every label goes through `l()`, so a word with no translation is reported
 * when the manifest is written.
 */
import { l, type Labels } from "./labels.ts";

export type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "money" | "decimal" | "bool" | "enum" | "date" | "timestamptz" | "fk" | "json";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image" | "money";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  scale?: number | "currency";
  unique?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  /** Days a row takes of what it names: no other row of the same one may lie on them. */
  occupies?: { resource: string; day: string; until: string };
  /** Sets of columns that together name one row. */
  unique?: string[][];
  /** The life of a row: the moves its state may make, and the ones Adminium makes by itself. */
  states?: Record<string, unknown>;
  /** The law makes the club keep these rows: an erasure leaves them as they are. */
  keep?: { law: "tax" | "health" | "contract" | "safety" };
  /** Dated rows made from weekly ones, so many weeks ahead. */
  timetable?: Record<string, unknown>;
  /** Whose a row is, for a role that reaches its own rows only. */
  belongs?: Record<string, unknown>[];
  /** Read only by a role that names it. */
  access?: "named";
  /** Each time somebody opens a row, Adminium first writes down who, when and whose. */
  readLog?: { subject: string };
  /** The part of the app it belongs to: switched off, nobody writes it. */
  module?: string;
  columns: Column[];
}

export const id: Column = { ref: "id", type: "int", role: "pk" };
export const createdAt: Column = { ref: "created_at", type: "timestamptz", role: "created_at", default: "now", label: l("Created") };

/** A screen's per-action key: a retried create finds the row the first try saved. Kept hashed, so longer than what is sent. */
export const clientKey: Column = { ref: "client_key", type: "text", maxLength: 64, nullable: true, unique: true, label: l("Action key") };

export const opt = { nullable: true } as const;

export function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
export function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
export function bool(ref: string, label: string, value: boolean | null, more: Partial<Column> = {}): Column {
  return { ref, type: "bool", ...(value === null ? {} : { default: value }), label: l(label), ...more };
}
export function money(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "money", scale: "currency", label: l(label), ...more };
}
export function decimal(ref: string, label: string, scale: number | "currency", more: Partial<Column> = {}): Column {
  return { ref, type: "decimal", scale, label: l(label), ...more };
}
export function fk(ref: string, references: string, label: string, nullable = false, more: Partial<Column> = {}): Column {
  return { ref, type: "fk", references, label: l(label), ...(nullable ? opt : {}), ...more };
}
export function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
export function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}

/** An enum whose values read as words, with the tone each shows in. */
export function choice(
  ref: string,
  label: string,
  values: Record<string, string>,
  more: Partial<Column> & { tones?: Record<string, Tone> } = {},
): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}

/** `HH:MM` on the club's clock. */
export function hhmm(ref: string, label: string, nullable = false): Column {
  return { ref, type: "text", maxLength: 5, label: l(label), ...(nullable ? opt : {}), rules: { validation: { minLength: 5, maxLength: 5 } } };
}

export const WEEKDAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** Stamped with the moment `column` becomes one of `values`. */
export const stampNow = (column: string, values: (string | number | boolean)[]) => ({ stamp: { set: "now", on: { column, values } } });
/** Stamped with who is signed in, on create. */
export const stampWho = { stamp: { set: "user-name", on: "create" } };



export function table(ref: string, singular: string, plural: string, columns: Column[], more: Partial<Table> = {}): Table {
  return { ref, label: l(singular), labelPlural: l(plural), columns, ...more };
}

/** A value copied from the row a link points at, when the row is written. */
export const copied = (via: string, from: string) => ({ copy: { via, from } });
/** The same, kept in step when that row changes. */
export const followed = (via: string, from: string) => ({ copy: { via, from, mode: "always", follow: true } });
/** A link into an add-on's table. */
export function addOnLink(ref: string, addOn: string, table: string, label: string): Column {
  return { ref, type: "int", nullable: true, label: l(label), rules: { addOnLink: { addOn, table } } };
}
/** Free text with no limit of its own. */
export function longText(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", label: l(label), nullable: true, ...more };
}
/** A few values kept together, such as the departments somebody ticked. */
export function json(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "json", nullable: true, label: l(label), ...more };
}
/** The Adminium sign-in of a member of staff. */
export function staffUser(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength: 64, label: l(label), ...more, rules: { staff: true, ...more.rules } };
}
/** 1 or 0, worked out. */
export function flag(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { formula: { if: [condition, 1, 0] } } };
}
/** 1 or 0, by a formula of its own. */
export function decided(ref: string, label: string, formula: unknown): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { formula } };
}
/** 1 or 0, worked out over a total: rules, mails and the rows Adminium makes hear it change. */
export function heard(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { announce: true, formula: { if: [condition, 1, 0] } } };
}
/** How many rows of `from` name this one. */
export function count(ref: string, label: string, from: string, via: string, more: Record<string, unknown> = {}): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { rollup: { from, via, count: true, ...more } } };
}
/** A column of `from`, added up. */
export function sum(ref: string, label: string, from: string, via: string, column: string, more: Record<string, unknown> = {}, type: "money" | "int" = "money"): Column {
  return { ref, type, ...(type === "money" ? { scale: "currency" as const } : {}), default: 0, label: l(label), rules: { rollup: { from, via, sum: column, ...more } } };
}
/** Money worked out from the row's own columns. */
export function worked(ref: string, label: string, formula: unknown, more: Partial<Column> = {}): Column {
  return { ref, type: "money", scale: "currency", ...(more.nullable === true ? {} : { default: 0 }), label: l(label), ...more, rules: { ...more.rules, formula } };
}
/** Shown to everybody, so no larger than Adminium serves to a stranger. */
export function photo(ref: string, label: string): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, semantic: "image", label: l(label), rules: { file: { accept: ["jpeg", "png", "webp"], maxBytes: 5_242_880 } } };
}
/** Personal data: masked for a role that may not read it, found and erased with its person. */
export const personal = { personal: true } as const;

/** Copied when the link is set, whatever is typed, and never again: what held at that moment. */
export const taken = (via: string, from: string) => ({ copy: { via, from, mode: "always" } });
export const zero = (column: string) => ({ coalesce: [column, 0] });
export const eq = (column: string, value: string | number | boolean) => ({ eq: [column, value] });
/** One of several values. */
export const among = (column: string, ...values: (string | number)[]) => ({ or: values.map((value) => eq(column, value)) });
/** The day on which it became so, by the club's clock. */
export const stampDay = (column: string, ...values: (string | boolean)[]) => ({ stamp: { set: "today", on: { column, values } } });
/** A day so many days after another one of the row. */
export const daysAfter = (column: string, days: number) => ({ stamp: { set: { addDays: { date: column, days } }, on: { columns: [column] } } });
/** Who did it, by their sign-in: on the create, or when a column says so. */
export const who = (on: "create" | { column: string; values: (string | number)[] } | { columns: string[] }) => ({ stamp: { set: "user-id", on } });
/** Filled from the settings row where nothing is typed. */
export const fromSettings = (column: string) => ({ default: { from: { table: "settings", column } } });
/** The key of one press of a save button: the same press sent again finds the first one's row. */
export const pressKey: Column = { ...clientKey, rules: { retryKey: true } };
/** The next number of a row; `gapless` where the law wants none missing. */
export const running = (label: string, gapless = false): Column => ({ ref: "number_seq", type: "int", nullable: true, label: l(label), rules: { sequence: { start: 1, ...(gapless ? { gapless: true } : {}) } } });
/** May be empty in the database, and is asked for on every save. */
export const asked = (more: Record<string, unknown> = {}) => ({ nullable: true, rules: { required: true, ...more } }) as const;
/** Asked for once another column holds one of these. */
export const askedWhen = (column: string, ...values: string[]) => ({ requiredWhen: { column, in: values } });
/** The same sum with its sign turned: what goes out of the book. */
export const turned = (label: string): Column => worked("back", label, { mul: ["amount", -1] }, { nullable: true });
/** From when to when somebody is on a list. */
export const SPAN: Column[] = [date("from_on", "From", opt), date("to_on", "Until", opt)];
/** The days a listing counts, for `belongs`. */
export const listed = (listing: string, link: string, on?: string) => ({ through: { table: listing, link, ...(on === undefined ? {} : { on }), user: "user_id", from: "from_on", to: "to_on" } });
