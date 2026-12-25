/** A list on its way in and out of the club in memory: once, however often it is pressed, and gone without a trace. */
import { describe, expect, it } from "vitest";

import { World, type Who } from "../../data/world.ts";
import { TABLES } from "../../manifest/tables.ts";
import type { StaffPort } from "../../staff/port.ts";
import { announce, preview, readyForLook, saveRun } from "../../staff/ports/money.ts";
import { bringIn, imports, NAMED_IN, readClub, StillUsed, Stopped, takeBack, UnderWay, whyNot, type Club } from "../../staff/ports/import.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { check, type Checked, type Choices } from "./logic/check.ts";
import { guess } from "./logic/fields.ts";
import { forecast } from "./logic/forecast.ts";
import { fingerprintOf, readText } from "./logic/sheet.ts";
import { madeUp } from "./testing/lists.ts";

const NOW = Date.parse("2027-01-11T08:40:00Z");
const words = { run: "Open from before", open: "Open from before", free: "Free in the old list" };
const people: Record<string, Who & { email: string }> = {
  nils: { id: "nils", name: "Nils", email: "nils@club.dev", roles: ["set-up"] }, lena: { id: "lena", name: "Lena", email: "lena@club.dev", roles: ["secretary"] },
  murat: { id: "murat", name: "Murat", email: "murat@club.dev", roles: ["treasurer"] }, petra: { id: "petra", name: "Petra", email: "petra@club.dev", roles: ["board"] }, ada: { id: "ada", name: "Ada", email: "ada@club.dev", roles: ["set-up"] },
};
function emptyClub(): { world: World; as: (who: string) => StaffPort } {
  const world = new World(new Map(), { now: NOW, zone: "Europe/Berlin" });
  const as = (who: string) => sampleStaff(world, people[who]!);
  const boss: Who = { id: "", name: "", roles: [] };
  world.save(boss, "settings", { club_name: "SV Example", year_starts_month: 1, notice_days: 21 });
  world.save(boss, "member_kinds", { name: "Active" });
  const swim = world.save(boss, "departments", { name: "Swimming" });
  world.save(boss, "fee_rules", { code: "base", name: "Member", for_what: "club", amount: "120.00", from_on: "2027-01-01", position: 1 }, { fee_bands: [{ age_to: 17, amount: "60.00" }] });
  world.save(boss, "fee_rules", { code: "family", name: "Family", for_what: "household", replaces_code: "base", amount: "240.00", from_on: "2027-01-01", position: 2 }, { fee_bands: [{ adults_from: 1, children_from: 1, amount: "240.00" }] });
  world.save(boss, "fee_rules", { code: "swim", name: "Swimming", for_what: "department", department_id: swim["id"], amount: "24.00", from_on: "2027-01-01", position: 3 });
  return { world, as };
}
const looked = (club: Club, text: string, more: Partial<Choices> = {}): { done: Checked; sheet: string } => {
  const sheet = readText(text);
  const done = check(sheet, { map: guess(sheet.heads, sheet.rows, club.there.departments).map, edits: {}, ways: {}, answers: {}, ...more }, club.there, { today: "2027-01-11", yearStart: club.yearStart, words: { credit: (c) => `Credit ${String(c)}`, member: "Member" } });
  return { done, sheet: fingerprintOf(sheet) };
};
const TOUCHED = ["people", "members", "households", "household_people", "department_members", "proofs", "fee_exceptions", "mandates", "fee_runs", "fee_run_parts", "bills", "dues", "import_parts"];
const counts = (world: World) => Object.fromEntries(TOUCHED.map((t) => [t, world.rows.get(t)!.length]));

describe("a list", () => {
  it("comes in, the first run bills what the list says, and it goes again without a trace", async () => {
    const { world, as } = emptyClub();
    const nils = as("nils");
    const before = counts(world);
    const club = await readClub(nils);
    const made = madeUp(40);
    const { done, sheet } = looked(club, made.text);
    expect(done.questions.filter((q) => !q.answered)).toEqual([]);
    expect(done.count).toMatchObject({ members: 40, out: 0 });
    const ahead = forecast(club.fees, done, club.next, club.kinds, club.departments);
    expect([ahead.ready, ahead.total, ahead.list, ahead.differs]).toEqual([true, made.cents, made.cents, []]);
    const steps: string[] = [];
    const list = await bringIn(nils, done.plan, { sheet, words, onStep: (s) => steps.push(`${s.step} ${String(s.done)}/${String(s.of)}`) });
    expect(list).toMatchObject({ state: "done", people: 40, by: "Nils" });
    expect(steps[0]).toBe(`people ${String(done.plan.people.length)}/${String(done.plan.people.length)}`);
    expect(world.rows.get("members")!.map((m) => Number(m["number_seq"])).sort((a, b) => a - b)).toEqual(made.numbers);
    // The same again finds the first one's rows.
    const there = counts(world);
    expect(await bringIn(nils, done.plan, { sheet, words })).toMatchObject({ id: list.id, state: "done" });
    expect(counts(world)).toEqual(there);
    const again = looked(await readClub(nils), made.text);
    expect([again.done.count.members, again.done.count.here, again.sheet]).toEqual([0, 40, sheet]);
    const run = await preview(as("murat"), club.next);
    expect([run.problems, run.held, run.totals.total]).toEqual([[], [], made.cents]);
    expect(run.findings.filter((f) => ["far_off_last", "nothing_to_compare", "no_payer"].includes(f.kind))).toEqual([]);
    // What was open before is a run of its own that nobody was told of.
    const [open] = world.rows.get("fee_runs")!;
    expect(open).toMatchObject({ title: words.run, term: "2026", state: "writing", complete: 1, total: Number(made.open / 100) });
    expect(await whyNot(nils, list.id)).toBeNull();
    const parts: number[] = [];
    expect(await takeBack(nils, list.id, (n) => parts.push(n))).toMatchObject({ state: "undone" });
    expect(counts(world)).toEqual(before);
    expect((await imports(nils)).map((i) => [i.state, i.busy])).toEqual([["undone", false]]);
    // And in once more: another import, not the one that was taken back.
    expect(await bringIn(nils, done.plan, { sheet, words })).toMatchObject({ state: "done" });
    expect(counts(world)).toEqual(there);
  });
  it("that was stopped goes on where it was, or goes back to nothing; nobody else brings one in meanwhile", async () => {
    const { world, as } = emptyClub();
    const nils = as("nils");
    const club = await readClub(nils);
    const { done, sheet } = looked(club, madeUp(30).text);
    let list = "";
    await expect(bringIn(nils, done.plan, { sheet, words, onStart: (x) => void (list = x), stopped: () => world.rows.get("members")!.length > 0 })).rejects.toBeInstanceOf(Stopped);
    expect([world.rows.get("members")!.length, world.rows.get("mandates")!.length]).toEqual([30, 0]);
    const other = looked(await readClub(as("ada")), "Vorname;Nachname;Eintritt\nEva;Neu;1.1.2020");
    await expect(bringIn(as("ada"), other.done.plan, { sheet: other.sheet, words })).rejects.toBeInstanceOf(UnderWay);
    // Opened again after the page was closed: the same file, looked at beside the club without its own half.
    const half = looked(await readClub(nils, list), madeUp(30).text);
    expect(half.done.plan).toEqual(done.plan);
    expect(await bringIn(as("ada"), half.done.plan, { sheet, words })).toMatchObject({ id: list, state: "done" });
    expect(world.rows.get("people")!.length).toBe(done.plan.people.length);
    expect(world.rows.get("people")!.filter((p) => p["mandate_id"] != null).length).toBe(done.plan.mandates.length);

    const second = looked(await readClub(as("ada")), "Vorname;Nachname;Eintritt\nEva;Neu;1.1.2020");
    const before = counts(world);
    await expect(bringIn(as("ada"), second.done.plan, { sheet: second.sheet, words, onStart: (x) => void (list = x), stopped: () => true })).rejects.toBeInstanceOf(Stopped);
    await takeBack(as("ada"), list);
    expect(counts(world)).toEqual(before);
  });
  it("can't be taken back once somebody billed them, and says since when", async () => {
    const { as } = emptyClub();
    const nils = as("nils");
    const club = await readClub(nils);
    const { done, sheet } = looked(club, madeUp(12).text);
    const list = await bringIn(nils, done.plan, { sheet, words });
    const murat = as("murat");
    const result = await preview(murat, club.next);
    const run = await saveRun(murat, { title: "Fees 2027", ...club.next }, result);
    expect(await whyNot(nils, list.id)).toEqual({ used: "run", on: "2027-01-11", n: result.bills.length });
    await readyForLook(murat, String(run["id"]));
    await announce(as("petra"), String(run["id"]));
    await expect(takeBack(nils, list.id)).rejects.toBeInstanceOf(StillUsed);
    expect((await imports(nils))[0]!.state).toBe("done");
  });
  it("joins new children to a household that is here, and leaves whoever was here as they were", async () => {
    const { world, as } = emptyClub();
    const nils = as("nils");
    const text = "Nr;Vorname;Nachname;Geb.;Haushalt;Eintritt\n1;Selin;Brandt;1.5.1985;7;1.1.2015\n2;Mila;Brandt;9.6.2015;7;1.1.2020";
    const first = looked(await readClub(nils), text);
    await bringIn(nils, first.done.plan, { sheet: first.sheet, words });
    const was = JSON.stringify(world.rows.get("people")!.slice(0, 2));
    const more = looked(await readClub(nils), `${text}\n3;Ole;Brandt;3.3.2018;7;1.1.2027`);
    const list = await bringIn(nils, more.done.plan, { sheet: more.sheet, words });
    expect([world.rows.get("households")!.length, world.rows.get("household_people")!.length, JSON.stringify(world.rows.get("people")!.slice(0, 2)) === was]).toEqual([1, 3, true]);
    await takeBack(nils, list.id);
    expect([world.rows.get("people")!.length, world.rows.get("household_people")!.length]).toEqual([2, 2]);
  });
  it("is for whoever sets the club up, and nobody else", async () => {
    const { world, as } = emptyClub();
    const club = await readClub(as("nils"));
    const { done, sheet } = looked(club, madeUp(5).text);
    for (const who of ["lena", "murat", "petra"]) await expect(bringIn(as(who), done.plan, { sheet, words }), who).rejects.toMatchObject({ status: 403 });
    expect(world.rows.get("people")).toEqual([]);
  });
});
it("every table that names somebody of a list is asked before it is taken back", () => {
  const ours = ["people", "members", "households", "mandates", "department_members"];
  const asked = new Set(NAMED_IN.map(([table]) => table));
  // Below a row that is asked about, or made only from one.
  const below = new Set(["dues", "money_events", "receipt_lines", "minutes", "applications", "results"]);
  const linked = TABLES.filter((t) => !ours.includes(t.ref) && t.columns.some((c) => c.references !== undefined && ours.includes(c.references))).map((t) => t.ref);
  expect(linked.filter((t) => !asked.has(t) && !below.has(t))).toEqual([]);
  for (const [table, columns] of NAMED_IN) for (const c of columns) expect(TABLES.find((t) => t.ref === table)!.columns.some((x) => x.ref === c), `${table}.${c}`).toBe(true);
});
