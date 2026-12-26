/** The fee run worked out a second time by a few plain lines of its own, two treasurers at once, and who still pays after going. */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { idOf, type Row } from "../data/rows.ts";
import { workOut, type Charge } from "../fees/index.ts";
import { clubOf, rule, run as runOf, type Home, type Someone } from "../fees/testing/build.ts";
import { KEY } from "../manifest/build.ts";
import { newAccount } from "../screens/money/logic/bank.ts";
import { announce, cents, day, dropRun, finishRun, preview, readyForLook, saveRun } from "../staff/ports/money.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, IBANS, why } from "../testing/club.ts";
import { Caller, ENGINES, ok } from "../testing/contract-harness.ts";

// ── the same sums, worked out another way ──
/** The same numbers on every run. */
const dice = (seed: number) => () => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed / 2_147_483_648; };
const YEAR = 2027;
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
/** Whole years on a day; somebody born on 29 February is a year older on 1 March, or on the 28th: such days are left out here. */
const ageAt = (born: string, on: string) => Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (on.slice(5) < born.slice(5) ? 1 : 0);
const BASE = 100_00;
/** Adults 100.00, from 14 to 17 70.00, below 14 50.00, students 75.00; by the month begun, to the nearest cent. */
function mine(one: Someone): number {
  const joined = one.joined ?? "2015-01-01";
  const from = joined > "2027-01-01" ? joined : "2027-01-01";
  const to = one.leaves !== undefined && one.leaves < "2027-12-31" ? one.leaves : "2027-12-31";
  if (from > to) return 0;
  const age = ageAt(one.born!, from);
  const student = one.proofs?.student !== undefined && one.proofs.student >= from;
  const price = age < 14 ? 50_00 : age < 18 ? 70_00 : student ? 75_00 : BASE;
  const months = Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  return Math.round((price * months) / 12);
}
const SHEET = [
  rule("base", BASE, { partYear: "months", bands: [{ ageTo: 13, amount: 50_00 }, { ageFrom: 14, ageTo: 17, amount: 70_00 }, { ageFrom: 18, withProof: "student", amount: 75_00 }] }),
  rule("family", 210_00, { for: "household", replaces: "base", partYear: "months" }),
  rule("swim", 24_00, { for: "department", departmentId: "swim", every: "half", partYear: "full" }),
];

describe("sums worked out twice", () => {
  it("3,000 single members of every age, joining and leaving in the year, with a proof that ends", () => {
    const next = dice(7);
    const homes: Record<string, Home> = {};
    const want = new Map<string, number>();
    for (let i = 0; i < 3000; i += 1) {
      const d = () => 1 + Math.floor(next() * 28);
      const one: Someone = { id: `p${i}`, born: iso(1940 + Math.floor(next() * 86), 1 + Math.floor(next() * 12), d()) };
      if (next() < 0.3) one.joined = iso(YEAR, 1 + Math.floor(next() * 12), d());
      if (next() < 0.3) one.leaves = iso(YEAR, 1 + Math.floor(next() * 12), d());
      if (one.joined !== undefined && one.leaves !== undefined && one.leaves < one.joined) delete one.leaves;
      if (next() < 0.2) one.proofs = { student: iso(next() < 0.5 ? 2026 : 2027, 1 + Math.floor(next() * 12), d()) };
      if (one.born! > (one.joined ?? "2015-01-01")) one.joined = undefined as never;
      // Somebody under 18 needs a payer; without one the app holds the line back and says so.
      one.payer = `payer of ${one.id}`;
      homes[one.id] = { people: [one] };
      const sum = mine(one);
      if (sum > 0) want.set(one.payer, sum);
    }
    const got = workOut({ ...clubOf(SHEET, homes), run: runOf(String(YEAR)) });
    const app = new Map(got.bills.map((b) => [b.payerId, b.total]));
    const unlike = [...new Set([...want.keys(), ...app.keys()])].filter((k) => want.get(k) !== app.get(k)).map((k) => ({ who: homes[k.replace("payer of ", "")]!.people[0], mine: want.get(k), app: app.get(k) }));
    expect({ n: unlike.length, first: unlike.slice(0, 5) }).toEqual({ n: 0, first: [] });
    expect(got.totals.total).toBe([...want.values()].reduce((a, b) => a + b, 0));
  });

  it("2,000 households there all year pay the family price or the singles, whichever is less, to the cent between two payers", () => {
    const next = dice(11);
    const homes: Record<string, Home> = {};
    const want = new Map<string, number>();
    for (let i = 0; i < 2000; i += 1) {
      const people: Someone[] = [];
      const [adults, children] = [1 + Math.floor(next() * 2), Math.floor(next() * 5)];
      for (let a = 0; a < adults; a += 1) people.push({ id: `h${i}a${a}`, born: iso(1970 + Math.floor(next() * 20), 1 + Math.floor(next() * 12), 5) });
      for (let c = 0; c < children; c += 1) people.push({ id: `h${i}c${c}`, as: "child", born: iso(2010 + Math.floor(next() * 14), 1 + Math.floor(next() * 12), 5) });
      if (people.length < 2) continue;
      const two = adults === 2 && next() < 0.4;
      if (two) people[1]!.payer = people[1]!.id;
      homes[`h${i}`] = { payerId: people[0]!.id, people };
      want.set(`h${i}`, Math.min(210_00, people.reduce((n, p) => n + mine(p), 0)));
    }
    const got = workOut({ ...clubOf(SHEET, homes), run: runOf(String(YEAR)) });
    const app = new Map<string, number>();
    for (const b of got.bills) { const h = /^h\d+/.exec(b.payerId)![0]; app.set(h, (app.get(h) ?? 0) + b.total); }
    const unlike = [...want.keys()].filter((k) => want.get(k) !== app.get(k)).map((k) => ({ k, mine: want.get(k), app: app.get(k), people: homes[k]!.people }));
    expect({ n: unlike.length, first: unlike.slice(0, 3) }).toEqual({ n: 0, first: [] });
  });

  it("a run after a run bills nothing twice, whoever joined, left or moved into a family between the two", () => {
    const homes: Record<string, Home> = { a: { payerId: "a", people: [{ id: "a", born: "1980-02-05" }, { id: "b", as: "child", born: "2015-02-05" }] }, c: { people: [{ id: "c", born: "1980-02-05" }] } };
    const first = workOut({ ...clubOf(SHEET, homes), run: runOf(String(YEAR)) });
    const charges: Charge[] = first.bills.flatMap((b) => b.lines.map((l) => ({ key: l.key, amount: l.amount, runId: "1", payerId: b.payerId })));
    expect(first.totals.total).toBe(250_00);
    // c marries into the family, and a second child is born into the club in July: 100 + 50 + 100 paid; four at the family price are 210.
    const later: Record<string, Home> = { a: { payerId: "a", people: [...homes["a"]!.people, { id: "c", born: "1980-02-05" }, { id: "d", as: "child", born: "2018-02-05", joined: "2027-07-01" }] } };
    const second = workOut({ ...clubOf(SHEET, later), charges, run: runOf(String(YEAR)) });
    expect(second.totals.total).toBeLessThanOrEqual(25_00);
  });
});

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "billing", { staff: ["treasurer", "board"] });
    const H1 = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
    const H2 = { title: "Second half of 2027", term: "2027-H2", dueOn: "2027-08-16" };
    const who: Record<string, { person: Row; member: Row }> = {};
    let murat: StaffPort;
    let petra: StaffPort;
    let sven: StaffPort;
    let two: { caller: Caller; email: string; password: string; secret: string };
    const on = async (d: string): Promise<void> => {
      if (d !== "") await co.later(Date.parse(`${d}T18:40:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
      await two.caller.signInWithCode(two.email, two.password, two.secret, co.now(), KEY);
      const load = async () => parseStaffConfig(ok(await two.caller.get(`/apps/${KEY}/staff/surface-config.json`)));
      sven = (await liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, two.caller.fetcher()))!;
    };
    beforeAll(async () => {
      const role = ok(await co.root.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles.find((r) => r.name === "Treasurer")!;
      const [email, password] = [`second.${engine}@club-proof.dev`, `${crypto.randomUUID()}Aa1!`];
      const invited = ok(await co.root.post<{ invite: { token: string } }>("/api/v1/users", { email, name: "second person", roleIds: [role.id] }), 201);
      ok(await new Caller(co.base, { origin: co.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
      const caller = new Caller(co.base, { origin: co.base });
      await caller.signInToScreens(email, password, KEY);
      two = { caller, email, password, secret: await caller.setUpSecondFactor(password, co.now()) };
      for (const [first, last, born] of [["Ada", "Berg", "1984-03-01"], ["Bo", "Falk", "1990-01-01"], ["Cem", "Gul", "1991-01-01"], ["Dana", "Hoff", "1992-01-01"], ["Eli", "Iser", "1993-01-01"]] as const)
        who[first] = await co.join(first, last, born, { mail: first.toLowerCase() });
      await co.mandate(who["Ada"]!.person);
      await on("");
    }, 600_000);

    it("two treasurers save the same run in the same moment: nobody has two bills, and one press finishes it", async () => {
      await Promise.allSettled([murat, sven].map(async (port) => saveRun(port, H1, await preview(port, { term: H1.term, dueOn: H1.dueOn }))));
      const runs = await murat.rows("fee_runs");
      const bills = await murat.rows("bills");
      const dues = await murat.rows("dues");
      const payers = bills.map((b) => idOf(b["payer_id"]));
      expect(new Set(payers).size).toBe(payers.length);
      expect(dues.reduce((n, d) => n + cents(d["amount"]), 0)).toBe(300_00);
      for (const r of runs) if (bills.every((b) => idOf(b["run_id"]) !== String(r["id"]))) await dropRun(murat, String(r["id"]));
      const [left, ...more] = await murat.rows("fee_runs");
      expect(more).toEqual([]);
      expect(await finishRun(murat, left!, await preview(murat, { term: H1.term, dueOn: H1.dueOn, id: String(left!["id"]) }))).toBe(true);
      await readyForLook(murat, String(left!["id"]));
      await announce(petra, String(left!["id"]));
      expect((await murat.rows("bills")).map((b) => [b["state"], cents(b["total"])])).toEqual(Array.from({ length: 5 }, () => ["announced", 60_00]));
    });

    it("a bill told for August is not debited in February because the account is a new one", async () => {
      const run = await saveRun(murat, H2, await preview(murat, { term: H2.term, dueOn: H2.dueOn }));
      await readyForLook(murat, String(run["id"]));
      await announce(petra, String(run["id"]));
      await newAccount(murat, (await murat.rows("settings"))[0]!, String(who["Ada"]!.person["id"]), { holder: "Ada Berg", iban: IBANS[2], signedOn: "2027-01-11" });
      const bills = await murat.rows("bills", { where: [{ column: "payer_id", op: "eq", value: who["Ada"]!.person["id"] }], order: "id.asc" });
      expect(bills.filter((b) => idOf(b["run_id"]) === String(run["id"])).map((b) => day(b["due_on"]))).toEqual([H2.dueOn]);
    });

    it("who was struck off in June pays for the months before, as somebody who left does", async () => {
      const [struck, left] = [await co.join("Gus", "Kern", "1990-01-01"), await co.join("Ida", "Lang", "1990-01-01")];
      await co.set("members", left.member["id"], { state: "leaving", leaves_on: "2027-01-31" });
      await co.set("members", struck.member["id"], { state: "struck", leaves_on: "2027-01-10", left_reason: "Three reminders" });
      const now = await preview(murat, { term: H1.term, dueOn: "2027-03-15" });
      const of = (p: Row) => now.bills.find((b) => b.payerId === String(p["id"]))?.total ?? null;
      expect({ struck: of(struck.person), left: of(left.person), said: now.findings.filter((f) => f.memberId === String(struck.member["id"])).map((f) => f.kind) }).toEqual({ struck: 60_00, left: 60_00, said: ["left"] });
    });
  });
