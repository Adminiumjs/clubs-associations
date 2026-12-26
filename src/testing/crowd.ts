/**
 * Two thousand members, written straight into the app's tables as an import would leave them: typed in one by one through the
 * server they would take an hour. Only the files `src/contract/large*.test.ts` ask for them.
 */
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ADMINIUM_REPO, type Engine } from "./contract-harness.ts";

type Value = string | number | boolean | null;
export const [MEMBERS, PAYERS] = [2_000, 1_300];
/** Every twentieth payer transfers; the others are debited. */
export const DEBITED = PAYERS - Math.floor(PAYERS / 20);
/** The app's own rows start at 1; these keep clear of them. */
const FIRST = 100_000;
// Not the club's own: its bank file refuses to debit itself.
const IBAN = "DE02120300000000202051";

type Rows = [table: string, columns: string[], rows: Value[][]];
const each = <T>(n: number, row: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => row(i + 1));
const at = "2026-12-01 00:00:00";
function crowd(kind: number, swimming: number): Rows[] {
  // The payers are grown up, whoever is paid for is a child of one of them.
  const born = (i: number) => (i <= PAYERS ? 1950 + (i % 50) : 2012 + (i % 8));
  return [
    ["people", ["id", "created_at", "first_name", "last_name", "name", "email", "born_on", "birth_year", "help_ok", "gets_mail", "has_mandate", "memberships", "pays_for", "parent_of", "needed"], each(MEMBERS, (i) => [FIRST + i, at, "Person", String(i), `Person ${String(i)}`, i <= PAYERS ? `person${String(i)}@club-proof.dev` : null, `${String(born(i))}-05-06`, born(i), false, true, 0, 1, i <= MEMBERS - PAYERS ? 1 : 0, 0, 1])],
    ["members", ["id", "created_at", "number_seq", "person_id", "kind_id", "payer_id", "state", "stands", "joined_on", "photo_website", "photo_press", "photo_social", "person_name", "birth_year"], each(MEMBERS, (i) => [FIRST + i, at, FIRST + i, FIRST + i, kind, i <= PAYERS ? null : FIRST + i - PAYERS, "active", 1, "2020-01-01", false, false, false, `Person ${String(i)}`, born(i)])],
    ["department_members", ["id", "created_at", "department_id", "member_id", "from_on", "person_id", "name", "birth_year"], each(MEMBERS / 2, (i) => [FIRST + i, at, swimming, FIRST + i * 2, "2021-01-01", FIRST + i * 2, `Person ${String(i * 2)}`, born(i * 2)])],
    ["mandates", ["id", "created_at", "payer_id", "link_token", "old_reference", "reference", "typed_holder", "typed_iban", "typed_last4", "holder", "iban", "last4", "signed_on", "how", "state", "last_used_on", "lapses_on"], each(PAYERS, (i) => i).filter((i) => i % 20 !== 0).map((i) => [FIRST + i, at, FIRST + i, `CROWD${String(i).padStart(19, "0")}`, `M-${String(i)}`, `M-${String(i)}`, `Person ${String(i)}`, IBAN, IBAN.slice(-4), `Person ${String(i)}`, IBAN, IBAN.slice(-4), "2020-01-01", "paper", "active", "2026-07-01", "2029-07-01"])],
  ];
}
const LINK = "UPDATE clubs_people SET mandate_id = id, has_mandate = 1 WHERE id IN (SELECT payer_id FROM clubs_mandates)";

/** Grown-ups with an address and without one, and children whose parent is among the first of them; every third parent has two. */
export const INVITED = { MAILED: 2_000, POSTED: 50, CHILDREN: 350, PARENTS: 250 };
function invited(kind: number): Rows[] {
  const { MAILED, POSTED, CHILDREN, PARENTS } = INVITED;
  const grown = MAILED + POSTED;
  const born = (i: number) => (i <= grown ? 1950 + (i % 50) : 2012 + (i % 8));
  const parent = (child: number) => FIRST + 1 + ((child - 1) % PARENTS);
  return [
    ["people", ["id", "created_at", "first_name", "last_name", "name", "email", "born_on", "birth_year", "help_ok", "gets_mail", "has_mandate", "memberships", "pays_for", "parent_of", "needed"], each(grown + CHILDREN, (i) => [FIRST + i, at, "Person", String(i), `Person ${String(i)}`, i <= MAILED ? `person${String(i)}@club-proof.dev` : null, `${String(born(i))}-05-06`, born(i), false, true, 0, 1, 0, i <= CHILDREN - PARENTS ? 2 : i <= PARENTS ? 1 : 0, 1])],
    ["guardian_links", ["id", "created_at", "guardian_id", "person_id", "guardian_name", "person_name", "state", "stands", "guardian_proved_at", "office_confirmed_at"], each(CHILDREN, (i) => [FIRST + i, at, parent(i), FIRST + grown + i, `Person ${String(parent(i) - FIRST)}`, `Person ${String(grown + i)}`, "active", 1, at, at])],
    ["members", ["id", "created_at", "number_seq", "person_id", "kind_id", "state", "stands", "joined_on", "photo_website", "photo_press", "photo_social", "person_name", "birth_year"], each(grown + CHILDREN, (i) => [FIRST + i, at, FIRST + i, FIRST + i, kind, "active", 1, "2020-01-01", false, false, false, `Person ${String(i)}`, born(i)])],
  ];
}
export const seedCrowd = (engine: Engine, port: number, database: string, kind: number, swimming: number): Promise<void> => seed(engine, port, database, crowd(kind, swimming), LINK);
export const seedInvited = (engine: Engine, port: number, database: string, kind: number): Promise<void> => seed(engine, port, database, invited(kind));
async function seed(engine: Engine, port: number, database: string, sets: readonly Rows[], after?: string): Promise<void> {
  const load = createRequire(join(ADMINIUM_REPO, "apps", "e2e", "package.json"));
  if (engine === "sqlite") {
    const Database = load("better-sqlite3") as new (file: string) => { pragma: (s: string) => void; exec: (s: string) => void; prepare: (s: string) => { run: (...v: Value[]) => void }; close: () => void };
    const db = new Database(join(tmpdir(), `adminium-e2e-source-sqlite-${String(port)}.db`));
    db.pragma("busy_timeout=10000");
    db.exec("BEGIN IMMEDIATE");
    for (const [table, columns, rows] of sets) {
      const put = db.prepare(`INSERT INTO clubs_${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`);
      for (const row of rows) put.run(...row.map((v) => (typeof v === "boolean" ? Number(v) : v)));
    }
    if (after !== undefined) db.exec(after);
    db.exec("COMMIT");
    return db.close();
  }
  const url = new URL(process.env[engine === "postgres" ? "TEST_POSTGRES_URL" : "TEST_MYSQL_URL"]!);
  url.pathname = `/${database}`;
  if (engine === "postgres") {
    const { Client } = load("pg") as { Client: new (o: { connectionString: string }) => { connect: () => Promise<void>; query: (s: string, v?: Value[]) => Promise<unknown>; end: () => Promise<void> } };
    const client = new Client({ connectionString: url.toString() });
    await client.connect();
    for (const [table, columns, rows] of sets)
      for (let i = 0; i < rows.length; i += 500) {
        const part = rows.slice(i, i + 500);
        await client.query(`INSERT INTO clubs_${table} (${columns.join(",")}) VALUES ${part.map((_, r) => `(${columns.map((_c, c) => `$${String(r * columns.length + c + 1)}`).join(",")})`).join(",")}`, part.flat());
      }
    if (after !== undefined) await client.query(after);
    return client.end();
  }
  const mysql = load("mysql2/promise") as { createConnection: (o: { uri: string }) => Promise<{ query: (s: string, v?: unknown[]) => Promise<unknown>; end: () => Promise<void> }> };
  const connection = await mysql.createConnection({ uri: url.toString() });
  for (const [table, columns, rows] of sets) await connection.query(`INSERT INTO clubs_${table} (${columns.join(",")}) VALUES ?`, [rows]);
  if (after !== undefined) await connection.query(after);
  await connection.end();
}
