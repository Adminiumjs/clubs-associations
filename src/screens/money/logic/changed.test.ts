/** Bills that would be another sum by now, on the made-up club: told once, put right once, and never by themselves. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idOf, type Row } from "../../../data/rows.ts";
import type { World } from "../../../data/world.ts";
import { sampleWorld } from "../../../data/sample/index.ts";
import { newKey, type StaffPort } from "../../../staff/port.ts";
import { cents, correct } from "../../../staff/ports/money.ts";
import { evening } from "../testing/evening.ts";
import { as, billOf, personOf, told } from "../testing/stories.ts";
import { changedSince, keepBilled, putChanged } from "./changed.ts";

vi.setConfig({ testTimeout: 60_000 });
const story = evening(told);
let world: World;
let murat: StaffPort;
let member: Row;
let before: number;
const mine = async () => (await changedSince(murat, 1)).filter((x) => x.member === String(member["id"]));
const total = async () => cents((await murat.row("bills", String(billOf(world, "Ulla Haas")["id"])))!["total"]);
beforeEach(async () => {
  const made = await story();
  world = sampleWorld();
  world.setNow(made.world.now());
  for (const [ref, rows] of made.world.rows) world.rows.set(ref, rows.map((r) => ({ ...r })));
  murat = as(world, "murat");
  member = world.rows.get("members")!.find((m) => m["person_id"] === personOf(world, "Ulla Haas")["id"])!;
  before = await total();
});
/** She leaves in the middle of the year, and only now somebody hears of it. */
const leaves = () => Object.assign(member, { leaves_on: "2027-06-30", state: "leaving" });

describe("a bill that would be another sum by now", () => {
  it("is not there while nothing changed", async () => expect(await mine()).toEqual([]));
  it("is told, changes nothing by itself, and is put right by one line, also pressed twice", async () => {
    leaves();
    const list = await mine();
    expect(list.length).toBeGreaterThan(0);
    const sum = list.reduce((n, x) => n + x.amount, 0);
    expect(sum).toBeLessThan(0);
    expect(await total()).toBe(before);
    for (const x of list) await putChanged(murat, x, "Left on 30 June");
    const right = world.rows.get("dues")!.filter((d) => d["kind"] === "correction").length;
    await putChanged(murat, list[0]!, "Left on 30 June").catch(() => undefined);
    expect(world.rows.get("dues")!.filter((d) => d["kind"] === "correction")).toHaveLength(right);
    expect([await total(), await mine()]).toEqual([before + sum, []]);
  });
  it("counts what was put right by hand on the bill", async () => {
    leaves();
    const list = await mine();
    const sum = list.reduce((n, x) => n + x.amount, 0);
    await correct(murat, { bill: String(billOf(world, "Ulla Haas")["id"]), member: null, rule: null, amount: sum, text: "Left in June" }, newKey());
    expect(await mine()).toEqual([]);
  });
  it("stays as it was billed, with the reason beside it", async () => {
    leaves();
    const list = await mine();
    for (const x of list.filter((one) => one.alone)) await keepBilled(murat, x, "The statutes give nothing back");
    expect((await mine()).filter((x) => x.alone)).toEqual([]);
    expect(await total()).toBe(before);
    expect(world.rows.get("fee_exceptions")!.filter((e) => idOf(e["member_id"]) === String(member["id"]) && e["reason"] === "The statutes give nothing back").length).toBeGreaterThan(0);
  });
});
