/** Who is behind, and one reminder a step, whoever presses. */
import { describe, expect, it, vi } from "vitest";

import type { Row } from "../../../data/rows.ts";
import { addDays } from "../../../sepa/index.ts";
import { today, type StaffPort } from "../../../staff/port.ts";
import { cents, noteRefund, refundPaid } from "../../../staff/ports/money.ts";
import { evening } from "../testing/evening.ts";
import { losing } from "../testing/slow.ts";
import { as, billOf } from "../testing/stories.ts";
import { decide, isFresh, remind, roundOf, whoIsBehind, type Late } from "./behind.ts";

// A whole club is worked out many times over: slow on a busy machine, and no fault.
vi.setConfig({ testTimeout: 120_000 });

const fresh = evening(() => null);
const open = async () => {
  const { world } = await fresh();
  const murat = as(world, "murat");
  return { world, murat, club: (await murat.rows("settings"))[0]! };
};
const names = (list: readonly Late[]): string[] => list.map((l) => String(l.payer["name"])).sort();
const options = { charge: true, until: "2027-02-24", words: (level: number) => `Reminder ${String(level)}` };
const send = async (port: StaffPort, club: Row, more: Partial<typeof options> = {}) => remind(port, club, (await whoIsBehind(port, club)).remind, { ...options, ...more });

describe("who is behind", () => {
  it("lists each payer once, where they belong", async () => {
    const { murat, club, world } = await open();
    const now = await whoIsBehind(murat, club);
    expect(names(now.remind)).toEqual(["Anke Weiss", "Irina Petrov", "Rita Olsen", "Sven Lüders"]);
    expect(names(now.board)).toEqual(["Kurt Behrens"]);
    expect([now.payers, now.bills, now.open]).toEqual([5, 6, 650_50]);
    expect(now.credits.map((c) => [c.payer["name"], c.sum])).toEqual([["Ulla Haas", 24_00]]);
    // The board sees the same people, with less about them.
    const board = await whoIsBehind(as(world, "petra"), club);
    expect([names(board.remind), names(board.board), board.open]).toEqual([names(now.remind), names(now.board), now.open]);
  });
  it("does not remind whoever is debited again soon", async () => {
    const { murat, club, world } = await open();
    await murat.update("bills", String(billOf(world, "Sven Lüders")["id"]), { due_on: "2027-03-15" });
    const now = await whoIsBehind(murat, club);
    expect([names(now.again), names(now.remind)]).toEqual([["Sven Lüders"], ["Anke Weiss", "Irina Petrov", "Rita Olsen"]]);
    expect(roundOf(now.again, today(murat))).toEqual([]);
  });
  it("trusts a list of the bank for three days", () => {
    expect([isFresh("2027-02-26", "2027-03-01"), isFresh("2027-02-25", "2027-03-01"), isFresh(null, "2027-03-01")]).toEqual([true, false, false]);
  });
});

describe("a round of reminders", () => {
  it("goes out once, though its answer is lost and two people press", async () => {
    const { murat, club, world } = await open();
    const late = (await whoIsBehind(murat, club)).remind;
    await expect(remind(losing(murat, "reminder_rounds"), club, late, options)).rejects.toThrow();
    for (const port of [murat, as(world, "murat")]) await remind(port, club, late, options);
    const anke = String(billOf(world, "Anke Weiss")["id"]);
    expect(await murat.rows("reminders", { where: [{ column: "bill_id", op: "eq", value: anke }] })).toHaveLength(1);
    expect(cents((await murat.row("bills", anke))!["balance"])).toBe(134_50);
    const now = await whoIsBehind(murat, club);
    expect([names(now.remind), now.today, now.next]).toEqual([[], 4, "2027-03-29"]);
  });
  it("comes a second time after four weeks, without a charge if somebody says so, and then it is the board's", async () => {
    const { murat, club, world } = await open();
    await send(murat, club);
    world.setNow(Date.parse("2027-03-29T17:00:00Z"));
    expect(names((await whoIsBehind(murat, club)).remind)).toEqual(["Anke Weiss", "Irina Petrov", "Rita Olsen", "Sven Lüders"]);
    expect(await send(murat, club, { charge: false })).toBe(4);
    const rita = String(billOf(world, "Rita Olsen")["id"]);
    expect(cents((await murat.row("bills", rita))!["balance"])).toBe(38_50);
    expect((await whoIsBehind(murat, club)).board).toHaveLength(1);
    world.setNow(Date.parse(`${addDays("2027-03-29", 14)}T17:00:00Z`));
    expect(names((await whoIsBehind(murat, club)).board)).toEqual(["Anke Weiss", "Irina Petrov", "Kurt Behrens", "Rita Olsen", "Sven Lüders"]);
  });
  it("waits until the day the board has named, and then it is the board's once more", async () => {
    const { murat, club, world } = await open();
    const petra = as(world, "petra");
    const kurt = (await whoIsBehind(petra, club)).board[0]!;
    await expect(decide(murat, kurt, "wait", "2027-04-15", ""), "the treasurer decides nothing").rejects.toThrow();
    await decide(petra, kurt, "wait", "2027-03-15", "");
    // Decided anew: the last word counts, and the first one stays as it was.
    await decide(petra, (await whoIsBehind(petra, club)).waiting[0]!, "parts", "2027-04-15", " 20 euros a month ");
    for (const port of [murat, petra]) {
      const now = await whoIsBehind(port, club);
      expect([names(now.board), names(now.waiting), now.payers]).toEqual([[], ["Kurt Behrens"], 5]);
      expect(now.waiting[0]!.decided).toMatchObject({ what: "parts", until_on: "2027-04-15", note: "20 euros a month", decided_by: "petra" });
    }
    expect(await murat.rows("arrears")).toHaveLength(2);
    world.setNow(Date.parse("2027-04-16T10:00:00Z"));
    expect(names((await whoIsBehind(petra, club)).board)).toContain("Kurt Behrens");
  });
  it("reminds nobody the board waits for", async () => {
    const { murat, club, world } = await open();
    const anke = (await whoIsBehind(murat, club)).remind.find((l) => l.payer["name"] === "Anke Weiss")!;
    await decide(as(world, "petra"), anke, "meeting", "2027-03-20", "");
    expect(names((await whoIsBehind(murat, club)).remind)).toEqual(["Irina Petrov", "Rita Olsen", "Sven Lüders"]);
  });
  it("is not the board's to send", async () => {
    const { world, club } = await open();
    await expect(send(as(world, "petra"), club)).rejects.toThrow();
  });
});

describe("a credit", () => {
  it("is paid back once", async () => {
    const { murat, club, world } = await open();
    const bill = String(billOf(world, "Ulla Haas")["id"]);
    const key = "refund-0000000000000000000000";
    const [one, two] = [await noteRefund(murat, bill, 24_00, "Paid too much", key), await noteRefund(murat, bill, 24_00, "Paid too much", key)];
    expect(one["id"]).toBe(two["id"]);
    expect((await whoIsBehind(murat, club)).credits[0]!.refund!["id"]).toBe(one["id"]);
    await refundPaid(murat, String(one["id"]), "2027-03-01");
    expect((await whoIsBehind(murat, club)).credits).toEqual([]);
  });
});
