/** The staff port on the made-up club: its rows in memory, under the manifest's own rules and the rights of whoever is at it. */
import type { Row } from "../data/rows.ts";
import { World, type Who } from "../data/world.ts";
import type { PartKey } from "../manifest/parts.ts";
import { ROLES } from "../manifest/roles.ts";
import { OWN_TEXTS, type Condition, type RowsQuery, type StaffPort } from "./port.ts";
import { rolesOf } from "./roles.ts";

const order = (a: unknown, b: unknown): number => (typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "").localeCompare(String(b ?? ""), "en", { numeric: true }));
function fits(row: Row, { column, op, value }: Condition): boolean {
  const v = row[column] ?? null;
  const text = (x: unknown) => (x === true ? "1" : x === false ? "0" : String(x));
  switch (op) {
    case "is_null": return v === null;
    case "not_null": return v !== null;
    case "eq": return v !== null && text(v) === text(value);
    case "neq": return v !== null && text(v) !== text(value);
    case "in": return v !== null && (value as unknown[]).some((x) => text(x) === text(v));
    // As a database reads it: `%` stands for any text, `_` for one letter, and without them the whole value is meant.
    case "ilike": return v !== null && new RegExp(`^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".")}$`, "isu").test(String(v));
    case "gt": return v !== null && order(v, value) > 0;
    case "gte": return v !== null && order(v, value) >= 0;
    case "lt": return v !== null && order(v, value) < 0;
    case "lte": return v !== null && order(v, value) <= 0;
  }
}

export interface SamplePerson extends Who {
  email: string;
  secondFactorNeeded?: boolean;
}
/** As Adminium does it: a role that asks for a second factor gives nothing until there is one, and the others stay. */
function heldNow(person: SamplePerson): SamplePerson {
  if (person.secondFactorNeeded !== true) return person;
  const roles = person.roles.filter((key) => !ROLES.some((r) => r.key === key && r.secondFactor === true));
  return { ...person, roles: roles.length > 0 ? roles : ["none"] };
}
/** What Holiday Calendars would hold for the rest of the sample's year. */
const HOLIDAYS = [["2027-03-26", "Karfreitag"], ["2027-03-29", "Ostermontag"], ["2027-05-01", "Tag der Arbeit"], ["2027-05-06", "Christi Himmelfahrt"], ["2027-05-17", "Pfingstmontag"], ["2027-10-03", "Tag der Deutschen Einheit"], ["2027-12-25", "Erster Weihnachtstag"], ["2027-12-26", "Zweiter Weihnachtstag"]] as const;
const beside = (table: string): Row[] => (table === "holiday-calendars/holidays" ? HOLIDAYS.map(([day, name], i) => ({ id: String(i + 1), country: "DE", region: null, day, name })) : []);
/** What the sample says where Adminium is asked beyond rows: by method and the start of the path (`POST /api/v1/payments/`). */
export type SampleCall = (at: { path: string; body: unknown; world: World; person: SamplePerson }) => unknown;
export function sampleStaff(world: World, someone: SamplePerson, { addOns = ["holiday-calendars"] as readonly string[], off = [] as readonly PartKey[], calls = {} as Readonly<Record<string, SampleCall>>, currency: starts = "EUR" as string | null } = {}): StaffPort {
  const files = new Map<string, string>();
  let currency = starts;
  const person = heldNow(someone);
  const me = { id: person.id, name: person.name, email: person.email, secondFactorNeeded: person.secondFactorNeeded === true, roles: rolesOf(someone.roles, someone.roles.length === 0), can: (table: string, action: "read" | "create" | "update" | "delete") => world.can(person, table, action) };
  // As a server answers: later, and never the rows themselves.
  const later = async <T,>(run: () => T): Promise<T> => {
    await Promise.resolve();
    return run();
  };
  const rows = (table: string, query: RowsQuery = {}) =>
    later(() => {
      const [column = "id", way = "asc"] = (query.order ?? "id.asc").split(",")[0]!.split(".");
      if (!table.includes("/")) world.asksBy(person, table, [...(query.where ?? []).map((w) => w.column), column]);
      const found = (table.includes("/") ? beside(table) : world.read(person, table)).filter((row) => (query.where ?? []).every((w) => fits(row, w))).sort((a, b) => (way === "desc" ? -1 : 1) * order(a[column], b[column]));
      return query.limit === undefined ? found : found.slice(0, query.limit);
    });
  return {
    source: "sample",
    me: () => me,
    now: () => world.now(),
    zone: () => world.zone,
    currency: () => currency ?? "EUR",
    addOns: () => addOns,
    has: (part) => !off.includes(part),
    rows,
    row: async (table, id) => (await rows(table, { where: [{ column: "id", op: "eq", value: id }] }))[0] ?? null,
    save: (table, values, { children, clientKey } = {}) =>
      later(() => {
        // Adminium's own rule: a key it would not take must not pass here either.
        if (clientKey !== undefined && !/^[\w-]{22,64}$/.test(clientKey)) throw new Error(`"${clientKey}" is no key for a retry: 22 to 64 letters, digits, - or _`);
        return world.save(person, table, values, children, clientKey);
      }),
    update: (table, id, patch, from, seen) => later(() => world.update(person, table, id, patch, from, seen)),
    updateMany: (table, ids, patch, { from, onPart } = {}) =>
      later(() => {
        ids.forEach((id) => void world.update(person, table, id, patch, from));
        onPart?.(ids.length, ids.length);
      }),
    remove: (table, id) => later(() => world.remove(person, table, id)),
    upload: (table, column, file, name) =>
      later(() => {
        const ref = `sample/${table}/${column}/${String(files.size + 1)}-${name}`;
        files.set(ref, typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "");
        return ref;
      }),
    fileUrl: (ref) => (typeof ref !== "string" || ref === "" ? null : (files.get(ref) ?? `${import.meta.env.BASE_URL}${ref}`)),
    published: async () => OWN_TEXTS,
    texts: async () => true,
    mails: async () => true,
    customerPage: async () => ({ state: "on", url: "https://club.example/apps/clubs/customer/" }),
    money: async () => ({ currency, mayChange: person.roles.length === 0 }),
    setCurrency: async (code) => {
      currency = code;
    },
    addresses: async () => null,
    signIns: async () => [{ id: person.id, name: person.name }, ...world.rows.get("people")!.flatMap((p) => (typeof p["user_id"] === "string" && p["user_id"] !== person.id ? [{ id: p["user_id"], name: String(p["name"]) }] : []))],
    call: <T,>(method: string, path: string, body?: unknown) =>
      later(() => {
        const [, answer] = Object.entries(calls).find(([start]) => `${method} ${path}`.startsWith(start)) ?? [];
        if (answer === undefined) throw new Error(`the sample has no answer to "${method} ${path}"`);
        return answer({ path, body, world, person }) as T;
      }),
    place: async (table) => ({ connectionId: "sample", table }),
    signOut: async () => undefined,
  };
}
