/**
 * What Adminium works out on a row (a copy, a formula, a total), worked out for the sample from the manifest's own rules, so
 * the made-up club adds up as a real one does. Only the parts of the rules this app uses are here; an unknown one throws.
 */
import type { Column, Table } from "../manifest/columns.ts";
import { groupBy, type Row } from "./rows.ts";

export type Rows = Map<string, Row[]>;
type Expr = number | string | Record<string, unknown>;
type Cell = string | number | boolean | null;
const near = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;
const same = (a: unknown, b: unknown): boolean => (typeof a === "boolean" || typeof b === "boolean" ? Number(a ?? 0) === Number(b ?? 0) && a != null && b != null : (a ?? null) === (b ?? null));

export function value(expr: Expr, row: Row): Cell {
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") return (row[expr] ?? null) as Cell;
  const [op, raw] = Object.entries(expr)[0] as [string, unknown];
  const args = (Array.isArray(raw) ? raw : [raw]) as Expr[];
  const all = (f: (ns: number[]) => number | null) => {
    const ns = args.map((a) => value(a, row)).map((v) => (v === null ? null : Number(v)));
    return ns.some((n) => n === null) ? null : f(ns as number[]);
  };
  switch (op) {
    case "add": return all((ns) => near(ns.reduce((a, b) => a + b, 0)));
    case "sub": return all(([a, b]) => near(a! - b!));
    case "mul": return all((ns) => near(ns.reduce((a, b) => a * b, 1)));
    case "div": return all(([a, b]) => (b === 0 ? null : a! / b!));
    case "min": return all((ns) => Math.min(...ns));
    case "max": return all((ns) => Math.max(...ns));
    case "ceil": return all(([a]) => Math.ceil(near(a!)));
    case "round": {
      const n = value(args[0]!, row);
      const places = 10 ** ((args[1] as number | undefined) ?? 0);
      return n === null ? null : Math.round((Number(n) + Number.EPSILON) * places) / places;
    }
    case "coalesce": return value(args[0]!, row) ?? value(args[1]!, row);
    case "if": return holds(args[0] as Record<string, unknown>, row) ? value(args[1]!, row) : value(args[2]!, row);
    case "daysBetween": {
      const [from, to] = (raw as [string, string]).map((c) => row[c]);
      return typeof from !== "string" || typeof to !== "string" || from === "" || to === "" ? null : Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000);
    }
    // Words put together: an empty one leaves nothing behind it, and no space at either end.
    case "join": return args.map((a) => (typeof a === "string" && Object.hasOwn(row, a) ? String(row[a] ?? "") : typeof a === "string" ? a : "")).join("").trim() || null;
    default: throw new Error(`the sample does not work out "${op}"`);
  }
}
export function holds(condition: Record<string, unknown>, row: Row): boolean {
  const [op, raw] = Object.entries(condition)[0] as [string, never];
  const compare = (f: (a: number, b: number) => boolean) => {
    const [a, b] = (raw as Expr[]).map((e) => value(e, row));
    return a === null || b === null || a === undefined || b === undefined ? false : f(Number(a), Number(b));
  };
  switch (op) {
    case "eq": return same(row[raw[0]], raw[1]);
    // An empty value is not "something else": Adminium answers no to both.
    case "neq": return row[raw[0]] != null && !same(row[raw[0]], raw[1]);
    case "gt": return compare((a, b) => a > b);
    case "gte": return compare((a, b) => a >= b);
    case "lt": return compare((a, b) => a < b);
    case "lte": return compare((a, b) => a <= b);
    // Two columns that hold the same, an empty one being like no other.
    case "same": return row[raw[0]] != null && String(row[raw[0]]) === String(row[raw[1]] ?? "");
    case "isNull": return (row[raw] ?? null) === null;
    case "and": return (raw as Record<string, unknown>[]).every((c) => holds(c, row));
    case "or": return (raw as Record<string, unknown>[]).some((c) => holds(c, row));
    default: throw new Error(`the sample does not judge "${op}"`);
  }
}

interface Rollup { from: string; via: string; sum?: string; count?: true; where?: { column: string; eq: Cell }; balance?: { column: string; of: string; minus?: string[] } }

/** The columns nobody types, in the order a table names them. */
const WORKED = new WeakMap<Table, Column[]>();
const workedOut = (table: Table): Column[] => {
  if (!WORKED.has(table)) WORKED.set(table, table.columns.filter((c) => c.rules?.["formula"] !== undefined || c.rules?.["rollup"] !== undefined || c.rules?.["copy"] !== undefined || c.rules?.["band"] !== undefined));
  return WORKED.get(table)!;
};

/** A link to the row whose span a number of this one falls in: the one that begins last before it, if it does not end before. */
interface Band { table: string; min: string; max: string; value: string; scope: { column: string; equals: string }[]; over: "empty" }
interface Copy { via: string; from: string; mode?: "always" | "default"; follow?: true }
const copyOf = (c: Column): Copy | undefined => c.rules?.["copy"] as Copy | undefined;
/** A copy that only fills what a save left out: once it holds something, or was emptied by hand, it stays. */
export const fillsGap = (c: Column): boolean => copyOf(c) !== undefined && copyOf(c)!.mode !== "always";
/** A copy taken when the link was set: what held at that moment, and never again. */
export const takenOnce = (c: Column): boolean => copyOf(c)?.mode === "always" && copyOf(c)!.follow !== true;

/** Who reads a row of each table: those that copy from it through a link, those whose total it is in, and those that look for it by a number. */
interface Readers { copies: { ref: string; via: string }[]; sums: { ref: string; via: string }[]; bands: Set<string> }
const READERS = new WeakMap<readonly Table[], Map<string, Readers>>();
function readersOf(tables: readonly Table[]): Map<string, Readers> {
  const known = READERS.get(tables);
  if (known !== undefined) return known;
  const out = new Map(tables.map((t): [string, Readers] => [t.ref, { copies: [], sums: [], bands: new Set() }]));
  for (const table of tables)
    for (const c of workedOut(table)) {
      const [copy, sum, band] = [copyOf(c), c.rules!["rollup"] as Rollup | undefined, c.rules!["band"] as Band | undefined];
      const from = copy === undefined ? undefined : table.columns.find((x) => x.ref === copy.via)?.references;
      if (from !== undefined && !out.get(from)!.copies.some((r) => r.ref === table.ref && r.via === copy!.via)) out.get(from)!.copies.push({ ref: table.ref, via: copy!.via });
      if (sum !== undefined && !out.get(sum.from)!.sums.some((r) => r.ref === table.ref && r.via === sum.via)) out.get(sum.from)!.sums.push({ ref: table.ref, via: sum.via });
      if (band !== undefined) out.get(band.table)!.bands.add(table.ref);
    }
  READERS.set(tables, out);
  return out;
}
/** A row that was written, and how it stood before (null for a new one): the parents it had then are worked out again too. */
export interface Touched { ref: string; row: Row; before: Row | null }

/**
 * Fill every worked-out column until nothing moves: every row once, or, where everything else stands already, the rows that
 * were written; after that only those that read one that moved. `note` hears of a row before a value of it is written.
 */
export function workOut(tables: readonly Table[], rows: Rows, written?: readonly Touched[], note: (row: Row) => void = () => undefined): void {
  const reading = readersOf(tables);
  const indexed = new Map<string, Map<string, Row>>();
  const index = { get: (ref: string) => {
    if (!indexed.has(ref)) indexed.set(ref, new Map((rows.get(ref) ?? []).map((row) => [String(row["id"]), row])));
    return indexed.get(ref);
  } };
  const under = new Map<string, Map<string, Row[]>>();
  const childrenOf = (ref: string, via: string, key: string): readonly Row[] => {
    const at = `${ref}.${via}`;
    if (!under.has(at)) under.set(at, groupBy(rows.get(ref) ?? [], via));
    return under.get(at)!.get(key) ?? [];
  };
  let next = new Map<string, Set<Row>>();
  const again = (ref: string, row: Row | undefined): void => {
    if (row === undefined) return;
    if (!next.has(ref)) next.set(ref, new Set());
    next.get(ref)!.add(row);
  };
  /** Everybody who reads this row; `were`: the parents it had. */
  const tell = (ref: string, row: Row, were: readonly unknown[]): void => {
    const { copies, sums, bands } = reading.get(ref)!;
    again(ref, row);
    for (const { ref: child, via } of copies) for (const one of childrenOf(child, via, String(row["id"]))) again(child, one);
    sums.forEach(({ ref: parent, via }, i) => {
      for (const id of new Set([were[i], row[via]])) if (id != null) again(parent, index.get(parent)?.get(String(id)));
    });
    for (const reader of bands) for (const one of rows.get(reader) ?? []) again(reader, one);
  };
  for (const { ref, row, before } of written ?? []) tell(ref, row, reading.get(ref)!.sums.map(({ via }) => before?.[via]));
  for (let pass = 0; pass < 24; pass += 1) {
    const now = next;
    next = new Map();
    const all = pass === 0 && written === undefined;
    for (const table of tables) {
      const list = all ? (rows.get(table.ref) ?? []) : (now.get(table.ref) ?? []);
      const columns = workedOut(table);
      if (columns.length === 0) continue;
      const { sums } = reading.get(table.ref)!;
      for (const row of list) {
        let moved = false;
        const were = sums.map(({ via }) => row[via]);
        for (const column of columns) {
          const rules = column.rules!;
          let v: unknown = row[column.ref] ?? null;
          if ((fillsGap(column) || takenOnce(column)) && row[column.ref] !== undefined) continue;
          if (rules["copy"] !== undefined) {
            const { via, from } = rules["copy"] as { via: string; from: string };
            const to = table.columns.find((c) => c.ref === via)?.references;
            const parent = row[via] == null || to === undefined ? undefined : index.get(to)?.get(String(row[via]));
            if (parent !== undefined) v = parent[from] ?? null;
          } else if (rules["rollup"] !== undefined) {
            const rule = rules["rollup"] as Rollup;
            const mine = childrenOf(rule.from, rule.via, String(row["id"])).filter((child) => rule.where === undefined || same(child[rule.where.column], rule.where.eq));
            v = rule.count === true ? mine.length : near(mine.reduce((sum, child) => sum + Number(child[rule.sum!] ?? 0), 0));
          } else if (rules["band"] !== undefined) {
            const band = rules["band"] as Band;
            const at = row[band.value];
            const beside = at == null ? [] : (rows.get(band.table) ?? []).filter((r) => band.scope.every((s) => row[s.equals] != null && String(r[s.column]) === String(row[s.equals])) && r[band.min] != null && Number(r[band.min]) <= Number(at));
            const last = beside.reduce<Row | null>((best, r) => (best === null || Number(r[band.min]) > Number(best[band.min]) ? r : best), null);
            v = last === null || Number(last[band.max]) < Number(at) ? null : last["id"];
          } else v = value(rules["formula"] as Expr, row);
          const left = (rules["rollup"] as Rollup | undefined)?.balance;
          if (left !== undefined) {
            const rest = near(Number(row[left.of] ?? 0) - Number(v) - (left.minus ?? []).reduce((sum, c) => sum + Number(row[c] ?? 0), 0));
            if (row[left.column] !== rest) {
              note(row);
              row[left.column] = rest;
              moved = true;
            }
          }
          if (row[column.ref] === undefined && v === null) row[column.ref] = null;
          if ((row[column.ref] ?? null) !== v) {
            note(row);
            row[column.ref] = v;
            moved = true;
            // A link that is itself a copy moves its row under another parent.
            if (column.type === "fk") under.delete(`${table.ref}.${column.ref}`);
          }
        }
        if (moved) tell(table.ref, row, were);
      }
    }
    if (next.size === 0) return;
  }
  throw new Error("the sample's worked-out columns never settle");
}
