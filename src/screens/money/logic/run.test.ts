/** The yearly run on the made-up club: nobody is billed twice, whatever stops, is lost or is pressed again. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { num } from "../../../data/rows.ts";
import { sampleWorld } from "../../../data/sample/index.ts";
import type { World } from "../../../data/world.ts";
import type { FeeResult } from "../../../fees/index.ts";
import { newKey, type StaffPort } from "../../../staff/port.ts";
import { announce, answersOf, askAgain, cancelBill, cents, correct, dropRun, finishRun, partSizes, preview, readyForLook, saveRun, setAgainst, setPrice, takeBack } from "../../../staff/ports/money.ts";
import { evening } from "../testing/evening.ts";
import { losing } from "../testing/slow.ts";
import { as, billOf, january, nameOf, personOf, saved, told } from "../testing/stories.ts";
import { again, isAnswered, later, NOTHING_SAID, questionsOf, rest, sameBills, seen, standing } from "./check.ts";

// A whole club is worked out many times over: slow on a busy machine, and no fault.
vi.setConfig({ testTimeout: 120_000 });

const evenings = { january: evening((w) => { january(w); return ""; }), saved: evening(saved), told: evening(told) };
const DAYS = { title: "Fees 2027", term: "2027", dueOn: "2027-02-15" };
const where = (run: unknown) => [{ column: "run_id", op: "eq" as const, value: run }];
let world: World;
let murat: StaffPort;
let result: FeeResult;
beforeEach(async () => {
  world = sampleWorld();
  january(world);
  murat = as(world, "murat");
  result = await preview(murat, DAYS);
});
const billed = async (run: unknown) => (await murat.rows("bills", { where: where(run) })).map((b) => String(b["payer_id"]));

describe("the questions before it is saved", () => {
  it("asks about the four who need a look, and only once each", () => {
    const list = questionsOf(result);
    expect(list.map((q) => [q.kind, nameOf(world, q.one.payerId)]).sort()).toEqual([["far_off_last", "Agnieszka Nowak"], ["mandate_ends", "Ewald Thiel"], ["proof_ended", "Carla Bruns"], ["turned_18", "Leon Marek"]]);
    expect(list.some((q) => isAnswered(q, NOTHING_SAID))).toBe(false);
  });
  it("takes an answer, and takes it back", () => {
    const [first] = questionsOf(result);
    for (const [say, key] of [[seen, "seen"], [later, "later"]] as const) {
      const said = say(first!, NOTHING_SAID);
      expect(said[key]).toHaveLength(1);
      expect(isAnswered(first!, said)).toBe(true);
      expect(say(first!, said)).toEqual(said);
      expect(again(first!, said)).toEqual(NOTHING_SAID);
    }
    expect(rest({ ...first!, all: [{ ...first!.one, key: "k" }] }, NOTHING_SAID).billRest).toEqual(["k"]);
  });
  it("makes one question of many of a kind, and keeps an answered one on the page", () => {
    const one = result.findings.find((f) => f.kind === "far_off_last")!;
    const many = questionsOf({ ...result, findings: Array.from({ length: 6 }, (_, i) => ({ ...one, id: `x${String(i)}`, payerId: `p${String(i)}` })) });
    expect(many).toHaveLength(1);
    expect(many[0]!.all).toHaveLength(6);
    const first = questionsOf(result);
    expect(standing(first, first.slice(1)).map((q) => q.id)).toEqual(first.map((q) => q.id));
  });
  it("leaves out whoever is billed later", async () => {
    const carla = String(personOf(world, "Carla Bruns")["id"]);
    const without = await preview(murat, DAYS, { ...NOTHING_SAID, later: [carla] });
    expect(result.totals.payers - without.totals.payers).toBe(1);
    expect(sameBills(result, without)).toBe(false);
    expect(sameBills(result, await preview(murat, DAYS))).toBe(true);
  });
  it("counts a price by hand, and sets it once", async () => {
    const line = result.bills.find((b) => b.payerId === String(personOf(world, "Agnieszka Nowak")["id"]))!.lines[0]!;
    // The price of a family stands on the line of its first member.
    const family = line.why.flatMap((w) => (w.step === "household" ? [w.ruleId] : []))[0]!;
    const one = { member: line.memberId, rule: family, term: "2027", amount: 50_00, reason: "The board agreed" };
    const first = await setPrice(murat, one);
    expect((await setPrice(murat, { ...one, amount: 40_00 }))["id"]).toBe(first["id"]);
    const now = await preview(murat, DAYS);
    expect(now.bills.flatMap((b) => b.lines).find((l) => l.key === line.key)?.amount).toBe(40_00);
  });
});

describe("saving", () => {
  it("keeps every bill once, with its lines and its sum", async () => {
    const heard: number[] = [];
    const run = await saveRun(murat, DAYS, result, (n) => heard.push(n));
    expect(heard.at(-1)).toBe(150);
    expect(heard).toHaveLength(partSizes(result).length);
    expect([num(run["payers"]), num(run["complete"]), cents(run["total"])]).toEqual([150, 1, result.totals.total]);
    expect(new Set(await billed(run["id"])).size).toBe(150);
    const lines = await murat.rows("dues", { where: where(run["id"]) });
    expect(lines).toHaveLength(result.bills.reduce((n, b) => n + b.lines.length, 0));
    expect(lines.every((l) => String(l["text"]).length > 3)).toBe(true);
  });
  it.each([["its answer is lost", true], ["it never arrived", false]])("goes on where it stopped when %s", async (_, kept) => {
    await expect(saveRun(losing(murat, "fee_run_parts", { at: 2, kept }), DAYS, result)).rejects.toThrow("Failed to fetch");
    const run = (await murat.rows("fee_runs", { where: [{ column: "term", op: "eq", value: "2027" }] }))[0]!;
    const before = (await billed(run["id"])).length;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(150);
    await expect(readyForLook(murat, String(run["id"])), "half a run is not shown to anybody").rejects.toThrow();
    const heard: number[] = [];
    expect(await finishRun(murat, run, await preview(murat, { id: String(run["id"]), ...DAYS }), (n) => heard.push(n))).toBe(true);
    expect(heard[0]).toBeGreaterThan(before);
    const all = await billed(run["id"]);
    expect([all.length, new Set(all).size]).toEqual([150, 150]);
    // Pressed again, it finds nothing left to do.
    expect(await finishRun(murat, run, await preview(murat, { id: String(run["id"]), ...DAYS }))).toBe(true);
    expect(await billed(run["id"])).toHaveLength(150);
  });
  it("does not go on when a price has changed since, and throws the half away whole", async () => {
    await expect(saveRun(losing(murat, "fee_run_parts", { at: 2 }), DAYS, result)).rejects.toThrow();
    const run = (await murat.rows("fee_runs", { where: [{ column: "term", op: "eq", value: "2027" }] }))[0]!;
    const base = (await murat.rows("fee_rules")).find((r) => r["code"] === "base")!;
    await murat.update("fee_rules", String(base["id"]), { amount: "99.00" });
    expect(await finishRun(murat, run, await preview(murat, { id: String(run["id"]), ...DAYS }))).toBe(false);
    await dropRun(murat, String(run["id"]));
    expect([await billed(run["id"]), await murat.row("fee_runs", String(run["id"]))]).toEqual([[], null]);
    expect((await preview(murat, DAYS)).totals.payers, "free to be billed").toBe(150);
  });
  it("bills nobody again who has their bill", async () => {
    await saveRun(murat, DAYS, result);
    const second = await preview(murat, DAYS);
    expect(second.bills).toEqual([]);
    // Two windows, both with the page open from before.
    await expect(saveRun(as(world, "murat"), { ...DAYS, title: "Once more" }, result)).rejects.toThrow();
    expect((await murat.rows("dues", { where: [{ column: "charge_key", op: "not_null" }] })).length).toBe(result.bills.reduce((n, b) => n + b.lines.length, 0));
  });
});

describe("a run that goes on elsewhere", () => {
  it("takes the answers from the run, whoever goes on and on whatever device", async () => {
    const { world } = await evenings.january();
    const murat = as(world, "murat");
    const carla = String(personOf(world, "Carla Bruns")["id"]);
    const answers = { ...NOTHING_SAID, later: [carla] };
    const result = await preview(murat, DAYS, answers);
    await expect(saveRun(losing(murat, "fee_run_parts", { at: 2 }), { ...DAYS, answers }, result)).rejects.toThrow();
    const [run] = await murat.rows("fee_runs", { order: "id.desc", limit: 1 });
    expect(answersOf(run!)).toEqual(answers);
    expect(await finishRun(murat, run!, await preview(murat, { id: String(run!["id"]), ...DAYS }, answersOf(run!)))).toBe(true);
    const bills = await murat.rows("bills", { where: [{ column: "run_id", op: "eq", value: run!["id"] }] });
    expect([bills.length, bills.some((b) => String(b["payer_id"]) === carla)]).toEqual([result.totals.payers, false]);
  });
});

describe("the second look", () => {
  it("is asked of one person by name, who can say what is wrong", async () => {
    const { world, it: run } = await evenings.saved();
    const [murat, petra] = [as(world, "murat"), as(world, "petra")];
    await takeBack(murat, run);
    await readyForLook(murat, run, "petra");
    const asked = (await murat.row("fee_runs", run))!;
    expect((await murat.rows("lookers")).map((l) => [l["id"], l["user_id"]])).toEqual([[asked["asked_id"], "petra"]]);
    world.setNow(world.now() + 60_000);
    await askAgain(murat, run, "petra");
    expect(await murat.rows("lookers")).toHaveLength(1);
    expect(String((await murat.row("fee_runs", run))!["asked_at"]) > String(asked["asked_at"])).toBe(true);
    await takeBack(petra, run, "The Wolf family pays too much.");
    expect(await murat.row("fee_runs", run)).toMatchObject({ state: "writing", sent_back_note: "The Wolf family pays too much.", sent_back_by: "petra" });
    // Given on again, to nobody in particular: the word is settled.
    await readyForLook(murat, run);
    expect(await murat.row("fee_runs", run)).toMatchObject({ state: "checked", sent_back_note: null, asked_id: null });
  });
  it("is another person's, who can give it back", async () => {
    const { world, it: run } = await evenings.saved();
    const murat = as(world, "murat");
    await expect(announce(murat, run), "whoever made it").rejects.toThrow();
    const petra = as(world, "petra");
    await takeBack(petra, run);
    expect((await murat.row("fee_runs", run))!["state"]).toBe("writing");
    await readyForLook(murat, run);
    const heard: number[] = [];
    await announce(petra, run, (n) => heard.push(n));
    expect(heard.at(-1)).toBe(150);
    expect([(await murat.row("fee_runs", run))!["state"], num((await murat.row("fee_runs", run))!["unsent"])]).toEqual(["announced", 0]);
    await announce(petra, run);
    await expect(takeBack(petra, run), "told is told").rejects.toThrow();
  });
  it("goes on telling when it stopped after half of them", async () => {
    const { world, it: run } = await evenings.saved();
    const petra = as(world, "petra");
    const broken: StaffPort = { ...petra, updateMany: async (table, ids, patch, more) => { await petra.updateMany(table, ids.slice(0, 60), patch, more); throw new TypeError("Failed to fetch"); } };
    await expect(announce(broken, run, undefined, [])).rejects.toThrow();
    expect(num((await petra.row("fee_runs", run))!["unsent"])).toBe(90);
    await announce(petra, run);
    expect(num((await petra.row("fee_runs", run))!["unsent"])).toBe(0);
  });
});

describe("telling, on a server that is slow", () => {
  /** Every third part of twenty: the page hears nothing, and Adminium is done with it `later` looks after. */
  const slow = (petra: StaffPort, { comes = true } = {}) => {
    let [parts, late] = [0, 0];
    const waiting: (() => Promise<void>)[] = [];
    const port: StaffPort = {
      ...petra,
      rows: async (table, query) => {
        if (table === "bills" && waiting.length > 0 && ++late % 2 === 0) await waiting.shift()!();
        return petra.rows(table, query);
      },
      updateMany: async (table, ids, patch, more) => {
        for (let i = 0; i < ids.length; i += 20) {
          const part = ids.slice(i, i + 20);
          if (++parts % 3 === 0) {
            if (comes) waiting.push(() => petra.updateMany(table, part, patch, { from: { state: "draft" } }));
            throw new Error("No answer from Adminium within 20 s.");
          }
          await petra.updateMany(table, part, patch, { from: { state: "draft" } });
          more?.onPart?.(Math.min(i + 20, ids.length), ids.length);
        }
      },
    };
    return port;
  };
  const looks = [1, 1, 1, 1];
  const unsent = async (petra: StaffPort, run: string) => num((await petra.row("fee_runs", run))!["unsent"]);
  it("waits for the part whose answer never came, and goes on with the rest by itself", async () => {
    const { world, it: run } = await evenings.saved();
    const petra = as(world, "petra");
    const heard: number[] = [];
    await announce(slow(petra), run, (n, of) => heard.push(n / of), looks);
    expect(await unsent(petra, run)).toBe(0);
    expect(heard).toEqual([...heard].sort((a, b) => a - b));
    expect(heard.at(-1)).toBeLessThanOrEqual(1);
  });
  it("believes the run itself where the first answer never came", async () => {
    const { world, it: run } = await evenings.saved();
    const petra = as(world, "petra");
    const mute = (kept: boolean): StaffPort => ({ ...petra, update: async (table, id, patch, ...more) => { if (kept) await petra.update(table, id, patch, ...more); throw new Error("No answer from Adminium within 20 s."); } });
    await expect(announce(mute(false), run, undefined, looks)).rejects.toThrow("No answer");
    expect((await petra.row("fee_runs", run))!["state"]).toBe("checked");
    await announce(mute(true), run, undefined, looks);
    expect(await unsent(petra, run)).toBe(0);
  });
  it("sends a part again that never arrived", async () => {
    const { world, it: run } = await evenings.saved();
    const petra = as(world, "petra");
    await announce(slow(petra, { comes: false }), run, undefined, looks);
    expect(await unsent(petra, run)).toBe(0);
  });
  it("gives up where nothing moves, and without a line at once", async () => {
    const { world, it: run } = await evenings.saved();
    const petra = as(world, "petra");
    let asked = 0;
    const dead: StaffPort = { ...petra, updateMany: () => Promise.reject(new TypeError("Failed to fetch")) };
    await expect(announce(dead, run, undefined, looks)).rejects.toThrow("Failed to fetch");
    const off: StaffPort = { ...dead, rows: (table, query) => (++asked > 1 ? Promise.reject(new TypeError("Failed to fetch")) : petra.rows(table, query)) };
    await expect(announce(off, run, undefined, looks)).rejects.toThrow("Failed to fetch");
    expect(asked).toBe(3);
  });
});

describe("a bill that was wrong", () => {
  it("is put right by a line of its own, or cancelled and billed anew once", async () => {
    const { world } = await evenings.told();
    const murat = as(world, "murat");
    const bill = billOf(world, "Agnieszka Nowak");
    const id = String(bill["id"]);
    const before = cents((await murat.row("bills", id))!["balance"]);
    await correct(murat, { bill: id, amount: -12_00, text: "Joined later" }, newKey());
    expect(cents((await murat.row("bills", id))!["balance"])).toBe(before - 12_00);
    await cancelBill(murat, id, "Billed to the wrong person");
    await cancelBill(murat, id, "Billed to the wrong person");
    expect((await murat.row("bills", id))!["state"]).toBe("cancelled");
    const next = await preview(murat, DAYS);
    expect(next.bills.map((b) => nameOf(world, b.payerId))).toEqual(["Agnieszka Nowak"]);
  });
  it("sets a credit against another bill once, also when it broke off between the two lines", async () => {
    world = sampleWorld();
    murat = as(world, "murat");
    const [ulla, words] = [billOf(world, "Ulla Haas"), { out: "Set against bill 200", in: "Credit of bill 133" }];
    const other = await murat.save("bills", { payer_id: ulla["payer_id"], way: "transfer", due_on: "2027-03-20" }, { children: { dues: [{ kind: "fee", text: "Course", amount: "60.00" }] } });
    const [from, to] = [(await murat.row("bills", String(ulla["id"])))!, (await murat.row("bills", String(other["id"])))!];
    expect(cents(from["balance"])).toBe(-24_00);
    await expect(setAgainst(losing(murat, "dues", { at: 2, kept: false }), from, to, words)).rejects.toThrow();
    const now = async (r: typeof from) => (await murat.row("bills", String(r["id"])))!;
    expect(await setAgainst(murat, await now(from), await now(to), words)).toBe(24_00);
    expect([cents((await now(from))["balance"]), cents((await now(to))["balance"])]).toEqual([0, 36_00]);
    expect(await setAgainst(murat, await now(from), await now(to), words)).toBe(0);
  });
});
