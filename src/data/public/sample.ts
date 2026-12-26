/**
 * The members' port on the made-up club: the manifest's own doors (what each may read, write and how far it reaches) over
 * the rows in memory, so a page on the sample is told no more than on a real Adminium. Money goes nowhere: paying is done
 * at once.
 */
import { SessionPortError } from "@adminiumjs/app-kit/staff";

import { PART_IDS, type PartKey } from "../../manifest/parts.ts";
import { PUBLIC_ACCESS } from "../../manifest/public.ts";
import { TABLES } from "../../manifest/tables.ts";
import { idOf, num, str, yes, type Row } from "../rows.ts";
import { LEGAL } from "../sample/legal.ts";
import { ADMINIUM, type World } from "../world.ts";
import { ALL_DOORS, keyOf } from "./doors.ts";
import { Refused, type Door, type DoorQuery, type FamilyLink, type KeyName, type PublicPort } from "./port.ts";

interface Filter { column: string; op: string; value?: unknown }
interface Entry {
  table: string;
  key?: KeyName;
  name?: string;
  module?: PartKey;
  level?: string;
  methods: string[];
  select?: string[];
  filters?: Filter[];
  filterable?: string[];
  orderable?: string[];
  writable?: string[];
  writableValues?: Record<string, unknown[]>;
  writableWhen?: Record<string, unknown[] | { before: { column: string } }>;
  requires?: string[];
  defaults?: Row;
  claim?: { by?: string };
  claimedBy?: { table: string; column: string };
  guardian?: true | { writes: string[]; stamp: string };
  visibleWith?: { table: string; via: string; entry?: string };
  children?: Record<string, { via: string; writable: string[]; writableValues?: Record<string, unknown[]>; requires?: string[]; min?: number; max?: number }>;
}
const ENTRIES = PUBLIC_ACCESS as unknown as Entry[];
/** Each door's entry in the manifest: `doors.json` names them in the manifest's order. */
const DOORS = Object.fromEntries(ALL_DOORS.map((door, i) => [door, ENTRIES[i]!])) as Record<Door, Entry>;
/** What each private link opens: the one row that carries it. */
const LINKED: Record<Exclude<KeyName, "customer">, string> = { bill: "bills", mandate: "mandates", decision: "members" };

export interface SamplePublic {
  /** Whoever is signed in, by their person's id. */
  signedIn?: string | null;
  /** The parts the club has switched off. */
  off?: readonly PartKey[];
}
export function samplePublic(world: World, { signedIn = null, off = [] }: SamplePublic = {}): PublicPort {
  const claimed = new Map<KeyName, string>(signedIn === null ? [] : [["customer", signedIn]]);
  const table = (ref: string): Row[] => world.read(ADMINIUM, ref);
  const no = (status: number, code: string, message = code): never => {
    throw new Refused(status, code, message);
  };
  const same = (a: unknown, b: unknown): boolean => String(a ?? "") === String(b ?? "");
  const holds = (row: Row, { column, op, value }: Filter): boolean => {
    const v = row[column];
    if (op === "in") return (value as unknown[]).some((x) => same(x, v));
    if (op === "eq") return typeof value === "boolean" ? yes(v) === value : same(v, value);
    const [a, b] = [str(v), String(value)];
    return a !== null && (op === "gte" ? a >= b : a <= b);
  };
  const reachesChild = (child: string): boolean => table("guardian_links").some((l) => same(l["guardian_id"], claimed.get("customer")) && same(l["person_id"], child) && l["state"] === "active");
  /** Whom a call is about: the child that was named, or whoever is signed in. */
  const about = (door: Door, child: string | null | undefined): string | undefined => {
    const mine = claimed.get(keyOf(door));
    if (child === null || child === undefined) return mine;
    if (mine === undefined || DOORS[door].guardian === undefined || !reachesChild(child)) no(404, "PUBLIC_REF_NOT_FOUND");
    return child;
  };
  /** The rows a door gives, whole. */
  const within = (door: Door, child?: string | null): Row[] => {
    const entry = DOORS[door];
    if (entry.module !== undefined && off.includes(entry.module)) no(404, "PUBLIC_REF_NOT_FOUND");
    const who = about(door, child);
    if ((entry.claim !== undefined || entry.level === "verified") && who === undefined) no(401, "PUBLIC_CLAIM_REQUIRED");
    let list = table(entry.table).filter((r) => (entry.filters ?? []).every((f) => holds(r, f)));
    if (entry.claim !== undefined) list = list.filter((r) => same(r["id"], who));
    if (entry.claimedBy !== undefined) list = list.filter((r) => same(r[entry.claimedBy!.column], who));
    if (entry.visibleWith !== undefined) {
      const { table: above, via, entry: named } = entry.visibleWith;
      const over = ALL_DOORS.find((d) => DOORS[d].table === above && (named === undefined ? DOORS[d].level === "verified" : DOORS[d].name === named))!;
      // A row hangs off the one its link names, or (a group of mine) is named by the row it hangs off.
      const parents = within(over, child);
      const byParent = list.some((r) => via in r);
      const keys = new Set(parents.map((r) => String(byParent ? r["id"] : r[via])));
      list = list.filter((r) => keys.has(String(byParent ? r[via] : r["id"])));
    }
    return list;
  };
  const shown = (entry: Entry, row: Row): Row => Object.fromEntries((entry.select ?? []).map((c) => [c, row[c] ?? null]));
  const rows = async (door: Door, { where = [], order, limit, child }: DoorQuery = {}): Promise<Row[]> => {
    await Promise.resolve();
    if (!DOORS[door].methods.includes("GET")) no(404, "PUBLIC_REF_NOT_FOUND");
    // A door sorts and narrows only by the columns it names; Adminium refuses the rest, and so does the sample.
    if (order !== undefined && DOORS[door].orderable?.includes(order.split(".")[0]!) !== true) no(400, "PUBLIC_QUERY_REFUSED", `"${door}" is not sorted by a page`);
    if (where.some((w) => DOORS[door].filterable?.includes(w.column) !== true)) no(400, "PUBLIC_QUERY_REFUSED", `"${door}" is not narrowed by a page`);
    const [column, way] = (order ?? "id.asc").split(".") as [string, string];
    const found = within(door, child).filter((r) => where.every((w) => holds(r, w)));
    found.sort((a, b) => (way === "desc" ? -1 : 1) * String(a[column] ?? "").localeCompare(String(b[column] ?? ""), "en", { numeric: true }));
    return found.slice(0, limit ?? found.length).map((r) => shown(DOORS[door], r));
  };
  const allowed = (rule: { writable?: string[]; writableValues?: Record<string, unknown[]>; requires?: string[] }, values: Row, whole: boolean): void => {
    for (const [column, v] of Object.entries(values)) {
      if (!(rule.writable ?? []).includes(column)) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is not written here`);
      if (rule.writableValues?.[column]?.includes(v) === false && v !== null) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is not written so`);
    }
    if (whole) for (const column of rule.requires ?? []) if (str(values[column]) === null) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is missing`);
  };
  /** What a save says no with, as a public page hears it. */
  const asPublic = <T,>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      if (error instanceof SessionPortError) throw new Refused(error.status, error.status === 422 ? "PUBLIC_WRITE_REFUSED" : error.code, error.message, (error.details ?? {}) as Record<string, unknown>);
      throw error;
    }
  };
  /** The columns a write sets by itself: whose row it is, and which parent wrote it. */
  const stamped = (door: Door, child: string | null | undefined): Row => {
    const entry = DOORS[door];
    const parent = child === null || child === undefined || typeof entry.guardian !== "object" ? {} : { [entry.guardian.stamp]: claimed.get("customer") };
    return { ...(entry.claimedBy === undefined ? {} : { [entry.claimedBy.column]: about(door, child) }), ...parent };
  };
  const writes = (door: Door, method: string, child: string | null | undefined): Entry => {
    const entry = DOORS[door];
    if (!entry.methods.includes(method) || (entry.module !== undefined && off.includes(entry.module))) no(404, "PUBLIC_REF_NOT_FOUND");
    if (entry.level === "verified" && about(door, child) === undefined) no(401, "PUBLIC_CLAIM_REQUIRED");
    if (child !== null && child !== undefined && (typeof entry.guardian !== "object" || !entry.guardian.writes.includes(method))) no(403, "PUBLIC_WRITE_REFUSED");
    return entry;
  };
  const linkOf = (l: Row, other: string): FamilyLink => {
    const person = table("people").find((p) => same(p["id"], l[other]));
    return { id: String(l["id"]), person: String(l[other]), name: str(person?.["name"]) ?? "", reaches: l["state"] === "active", ended: l["state"] === "ended", proved: l["guardian_proved_at"] !== null, checked: l["office_confirmed_at"] !== null, endsUnlessAgreed: null };
  };
  const mine = (): string => claimed.get("customer") ?? no(401, "PUBLIC_CLAIM_REQUIRED");
  const linkAs = (link: string, column: string): Row => table("guardian_links").find((l) => same(l["id"], link) && same(l[column], mine())) ?? no(404, "PUBLIC_REF_NOT_FOUND");
  const now = () => new Date(world.now()).toISOString();
  const activate = (link: string) => {
    const row = table("guardian_links").find((l) => same(l["id"], link))!;
    if (row["state"] === "waiting" && row["guardian_proved_at"] !== null && row["office_confirmed_at"] !== null) world.update(ADMINIUM, "guardian_links", link, { state: "active" });
  };
  const company = shown(DOORS.settings, table("settings")[0] ?? {});
  return {
    source: "sample",
    now: () => world.now(),
    zone: () => world.zone,
    currency: () => str(company["currency"]) ?? "EUR",
    company: () => company,
    has: (part) => PART_IDS.includes(part) && !off.includes(part),
    rows,
    row: async (door, id, whom) => (await rows(door, whom)).find((r) => String(r["id"]) === id) ?? null,
    picture: (_door, row, column) => (str(row[column]) === null ? null : `${import.meta.env.BASE_URL}${String(row[column])}`),
    make: async (door, values, { children = {}, clientKey, child } = {}) => {
      await Promise.resolve();
      const entry = writes(door, "POST", child);
      allowed(entry, values, true);
      for (const [ref, rule] of Object.entries(entry.children ?? {})) if ((children[ref]?.length ?? 0) < (rule.min ?? 0)) no(400, "PUBLIC_WRITE_REFUSED", `"${ref}" is missing`);
      for (const [ref, list] of Object.entries(children)) {
        const rule = entry.children?.[ref] ?? no(400, "PUBLIC_WRITE_REFUSED", `"${ref}" is not written here`);
        if (list.length > (rule.max ?? Number.POSITIVE_INFINITY)) no(400, "PUBLIC_WRITE_REFUSED", `too many of "${ref}"`);
        for (const one of list) allowed(rule, one, true);
      }
      return asPublic(() => shown(entry, world.save(ADMINIUM, entry.table, { ...entry.defaults, ...values, ...stamped(door, child) }, children as Record<string, Row[]>, clientKey)));
    },
    change: async (door, id, patch, whom) => {
      await Promise.resolve();
      const entry = writes(door, "PATCH", whom?.child);
      const row = within(door, whom?.child).find((r) => String(r["id"]) === id) ?? no(404, "PUBLIC_REF_NOT_FOUND");
      allowed(entry, patch, false);
      for (const [column, may] of Object.entries(entry.writableWhen ?? {})) {
        if (Array.isArray(may)) {
          if (!may.some((v) => same(v, row[column]))) no(404, "NOT_FOUND", "It is no longer changed.");
          continue;
        }
        const to = TABLES.find((t) => t.ref === entry.table)!.columns.find((c) => c.ref === column)!.references!;
        const moment = str(table(to).find((r) => same(r["id"], row[column]))?.[may.before.column]);
        if (moment !== null && Date.parse(moment) <= world.now()) no(404, "NOT_FOUND", "It is no longer changed.");
      }
      const { [entry.claimedBy?.column ?? ""]: _whose, ...parent } = stamped(door, whom?.child);
      return asPublic(() => shown(entry, world.update(ADMINIUM, entry.table, id, { ...patch, ...parent })));
    },
    family: async () => {
      const me = claimed.get("customer");
      const links = me === undefined ? [] : table("guardian_links");
      return { children: links.filter((l) => same(l["guardian_id"], me)).map((l) => linkOf(l, "person_id")), parents: links.filter((l) => same(l["person_id"], me)).map((l) => linkOf(l, "guardian_id")) };
    },
    prove: async (link) => {
      linkAs(link, "guardian_id");
      world.update(ADMINIUM, "guardian_links", link, { guardian_proved_at: now() });
      activate(link);
    },
    accept: async (link) => {
      linkAs(link, "person_id");
      world.update(ADMINIUM, "guardian_links", link, { child_accepted_at: now() });
      activate(link);
    },
    end: async (link) => {
      const by = table("guardian_links").find((l) => same(l["id"], link) && [l["guardian_id"], l["person_id"]].some((x) => same(x, mine()))) ?? no(404, "PUBLIC_REF_NOT_FOUND");
      world.update(ADMINIUM, "guardian_links", link, { state: "ended", ended_at: now(), ended_by: same(by["guardian_id"], mine()) ? "guardian" : "student" });
    },
    sendCode: async () => undefined,
    // Any six digits are right in the sample: there is no mail to read them in.
    proveMailbox: async (code) => /^\d{6}$/.test(code),
    open: async (key, token) => {
      const row = table(LINKED[key]).find((r) => r["link_token"] === token);
      if (row !== undefined) claimed.set(key, String(row["id"]));
      return row !== undefined;
    },
    holds: (key) => claimed.has(key),
    sendLink: async () => undefined,
    // A mail's link holds eight letters or more, so the person's id is filled up with noughts: `#00000001`.
    openSignIn: async (token) => {
      const id = token.replace(/^0+/, "");
      const person = table("people").find((p) => idOf(p["id"]) === id && str(p["sign_in_email"]) !== null);
      if (person !== undefined) claimed.set("customer", id);
      return person !== undefined;
    },
    enterCode: async (email, code) => {
      const person = table("people").find((p) => p["sign_in_email"] === email.trim().toLowerCase());
      if (person === undefined || !/^\d{6}$/.test(code)) return false;
      claimed.set("customer", String(person["id"]));
      return true;
    },
    signOut: async () => claimed.clear(),
    canPay: async () => true,
    pay: async (door, id) => {
      const row = within(door).find((r) => String(r["id"]) === id) ?? no(404, "PUBLIC_REF_NOT_FOUND");
      if (!yes(row["can_pay"]) || (num(row["balance"]) ?? 0) <= 0) no(409, "PUBLIC_PAYMENT_REFUSED", "There is nothing to pay.");
      asPublic(() => world.save(ADMINIUM, "payments", { bill_id: id, amount: row["balance"], method: "online", paid_at: now(), paid_on: world.today() }));
      return "";
    },
    payment: async (door, id) => (yes(within(door).find((r) => String(r["id"]) === id)?.["is_paid"]) ? "paid" : "none"),
    myData: async () => new Blob([JSON.stringify({ me: await rows("me"), members: await rows("members"), bills: await rows("bills") }, null, 2)], { type: "application/json" }),
    legal: async () => LEGAL,
  };
}
