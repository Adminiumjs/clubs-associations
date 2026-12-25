/** The ports of the staff's screens, in memory: a club's first days from an empty app, as each of them. The same story runs on real databases. */
import { describe, expect, it } from "vitest";

import { samplePublic } from "../../data/public/sample.ts";
import { TEAM } from "../../data/sample/team.ts";
import { SAMPLE_PEOPLE, SAMPLE_ZONE, sampleWorld } from "../../data/sample/index.ts";
import { World } from "../../data/world.ts";
import { instantIn } from "../../i18n/format.ts";
import { playFirstDays, type Somebody } from "../../testing/first-day.ts";
import { sampleStaff } from "../sample.ts";
import { dropRun, finishRun, preview, saveRun } from "./money.ts";
import { addMember } from "./office.ts";

const ROLE: Record<Somebody, string> = { setup: "set-up", board: "board", treasurer: "treasurer", secretary: "secretary", trainer: "trainer" };
const person = (who: Somebody) => SAMPLE_PEOPLE.find((p) => p.id === TEAM.find((t) => (t.role as string) === ROLE[who])!.key)!;

describe("a club's first days", () => {
  it("go through from an empty app, each step by whoever does it", async () => {
    const world = new World(new Map(), { now: Date.parse("2027-01-11T08:40:00Z"), zone: SAMPLE_ZONE });
    await playFirstDays({
      as: async (who) => sampleStaff(world, person(who)),
      idOf: (who) => person(who).id,
      stranger: (run) => run(samplePublic(world)),
      goTo: async (day) => world.setNow(Date.parse(instantIn(day, "09:40", SAMPLE_ZONE))),
      until: async (look, what) => {
        world.tick();
        const found = await look();
        if (found === null || found === undefined) throw new Error(`never: ${what}`);
        return found;
      },
      mailbox: (name) => `${name}@example.com`,
    });
  });
});
describe("a run on the made-up club", () => {
  it("bills everybody once, and goes on where it stopped", async () => {
    const world = sampleWorld();
    const port = sampleStaff(world, person("treasurer"));
    const days = { title: "2028", term: "2028", dueOn: "2028-02-15" };
    const result = await preview(port, { term: days.term, dueOn: days.dueOn });
    expect([result.problems, result.held]).toEqual([[], []]);
    const billed = new Set(result.bills.flatMap((b) => b.lines.map((l) => l.memberId)));
    expect([result.bills.length, billed.size]).toEqual([150, 239]);
    // The window closes after the first part.
    await saveRun(port, days, result, () => { throw new Error("closed"); }).catch(() => undefined);
    const run = String((await port.rows("fee_runs", { order: "id.desc", limit: 1 }))[0]!["id"]);
    const before = (await port.rows("bills", { where: [{ column: "run_id", op: "eq", value: run }] })).length;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(result.bills.length);
    const again = await preview(port, { id: run, term: days.term, dueOn: days.dueOn });
    expect(await finishRun(port, (await port.row("fee_runs", run))!, again)).toBe(true);
    expect((await port.row("fee_runs", run))!["complete"]).toBe(1);
  }, 90_000);
  it("is thrown away rather than finished once somebody has joined since", async () => {
    const world = sampleWorld();
    const [murat, lena] = [sampleStaff(world, person("treasurer")), sampleStaff(world, person("secretary"))];
    const days = { title: "2028", term: "2028", dueOn: "2028-02-15" };
    await saveRun(murat, days, await preview(murat, { term: days.term, dueOn: days.dueOn }), () => { throw new Error("closed"); }).catch(() => undefined);
    const run = (await murat.rows("fee_runs", { order: "id.desc", limit: 1 }))[0]!;
    await addMember(lena, { person: { first_name: "New", last_name: "One", born_on: "1990-01-01" }, member: { kind_id: "1", joined_on: "2027-03-01" } });
    expect(await finishRun(murat, run, await preview(murat, { id: String(run["id"]), term: days.term, dueOn: days.dueOn }))).toBe(false);
    await dropRun(murat, String(run["id"]));
    expect([(await murat.rows("fee_runs")).filter((r) => r["term"] === "2028").length, (await murat.rows("bills")).filter((b) => b["run_id"] === run["id"]).length]).toEqual([0, 0]);
  });
});
it("a mandate brought along keeps its own reference, and one typed where Adminium makes them is lost, as on a real server", () => {
  const world = sampleWorld();
  const boss = { id: "", name: "", roles: [] };
  const payer = world.rows.get("mandates")![0]!["payer_id"];
  const make = (more: Record<string, unknown>) => world.save(boss, "mandates", { payer_id: payer, typed_holder: "Selin Brandt", typed_iban: "DE89370400440532013000", typed_last4: "3000", signed_on: "2020-01-01", how: "paper", ...more });
  expect(make({ old_reference: "SV-77" })["reference"]).toBe("SV-77");
  expect(make({ made_reference: "M-MINE" })["reference"]).toMatch(/^M-(?!MINE$)/);
});
