/**
 * Half a year's fees for two thousand members and thirteen hundred payers, through the ports the treasurer's and the board's
 * screens use: worked out, saved in parts, stopped and gone on with, told, sent to the bank in two files, booked. Ten minutes a
 * database, so it runs on a word (`CONTRACT_LARGE=1`) and not with every push.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { num, yes, type Row } from "../data/rows.ts";
import { inParts } from "../fees/index.ts";
import { announce, booked, cameBack, finishRun, makeFiles, openForFile, preview, readyForLook, saveRun, textOf, uploaded } from "../staff/ports/money.ts";
import { hanging } from "../screens/money/testing/slow.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, PORT_BASE, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { DEBITED, MEMBERS, PAYERS, seedCrowd } from "../testing/crowd.ts";
import { FILES } from "../testing/files.ts";

const asked = process.env["CONTRACT_LARGE"] === "1";
vi.setConfig({ testTimeout: 1_800_000, hookTimeout: 900_000 });

for (const [i, [engine, there]] of ENGINES.entries())
  describe.skipIf(!asked || why !== null || !there)(engine, () => {
    const co = clubOn(engine, "large", { staff: ["treasurer", "board"] });
    const days = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
    let murat: StaffPort;
    let petra: StaffPort;
    let run: Row = {};
    const took: string[] = [];
    const timed = async <T>(what: string, work: () => Promise<T>): Promise<T> => {
      const from = Date.now();
      const out = await work();
      took.push(`${what} ${((Date.now() - from) / 1000).toFixed(1)} s`);
      return out;
    };
    const total = async () => (await murat.row("fee_runs", String(run["id"])))!;
    /** Signed in for half an hour of the server's clock at a time. */
    const back = async () => {
      for (const who of ["treasurer", "board"] as const) await co.again(who);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    beforeAll(async () => {
      await seedCrowd(engine, PORT_BASE + FILES.indexOf("large") * 12 + i * 4, `clb_large_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`, Number(co.at.active["id"]), Number(co.at.swimming["id"]));
      await back();
    });

    it("is worked out, saved in parts, and gone on with where it stopped", async () => {
      const result = await timed("worked out", () => preview(murat, { term: days.term, dueOn: days.dueOn }));
      expect(result.problems).toEqual([]);
      expect([result.bills.length, result.totals.payers]).toEqual([PAYERS, PAYERS]);
      expect(new Set(result.bills.flatMap((b) => b.lines.map((l) => l.memberId))).size).toBe(MEMBERS);
      // Closed after the second part.
      let parts = 0;
      await saveRun(murat, days, result, () => { parts += 1; if (parts === 2) throw new Error("closed"); }).catch((e: Error) => expect(e.message).toBe("closed"));
      run = (await murat.rows("fee_runs"))[0]!;
      const saved = (await murat.rows("bills")).length;
      expect(saved).toBeGreaterThan(40);
      await expect(readyForLook(murat, String(run["id"])), "an unfinished run").rejects.toThrow();
      // The second part once more, as a browser sends it whose answer was lost; and one with a last row that is wrong.
      const [, second, third] = inParts(String(run["id"]), result.bills, { rows: 100 });
      const rows = (part: typeof second, spoil = false) => part!.bills.map((b, n) => ({ payer_id: b.payerId, way: b.way, due_on: days.dueOn, children: { dues: b.lines.map((l) => ({ member_id: spoil && n === part!.bills.length - 1 ? "999999" : l.memberId, rule_id: l.ruleId, charge_key: l.key, kind: l.kind, text: "Fee", amount: (l.amount / 100).toFixed(2) })) } }));
      await expect(murat.save("fee_run_parts", { run_id: run["id"], part_no: 90 }, { children: { bills: rows(second) } }), "billed a second time").rejects.toThrow();
      await expect(murat.save("fee_run_parts", { run_id: run["id"], part_no: 91 }, { children: { bills: rows(third, true) } }), "a wrong last row").rejects.toThrow();
      expect((await murat.rows("bills")).length).toBe(saved);
      const again = await preview(murat, { id: String(run["id"]), term: days.term, dueOn: days.dueOn });
      expect(await timed("the other parts", () => finishRun(murat, run, again))).toBe(true);
      const whole = await total();
      expect([num(whole["payers"]), yes(whole["complete"]), Number(whole["total"])]).toEqual([PAYERS, true, result.totals.total / 100]);
      expect((await murat.rows("dues")).length).toBe(result.bills.reduce((n, b) => n + b.lines.length, 0));
    });
    it("is told to every payer, each once", async () => {
      await readyForLook(murat, String(run["id"]));
      await timed("announced", () => announce(petra, String(run["id"])));
      expect([(await total())["state"], num((await total())["unsent"])]).toEqual(["announced", 0]);
      const told = await timed("mails written", () => co.until(async () => {
        const list = (await co.rows("messages")).filter((m) => ["notice", "owe"].includes(String(m["kind"])));
        return list.length >= PAYERS ? list : null;
      }, "a mail for each payer", 600_000, 5_000).catch(async (e: Error) => { throw new Error(`${e.message}; ${JSON.stringify((await co.rows("messages")).reduce<Record<string, number>>((n, m) => ({ ...n, [String(m["kind"])]: (n[String(m["kind"])] ?? 0) + 1 }), {}))}`); }));
      expect(new Set(told.map((m) => String(m["bill_id"]))).size).toBe(PAYERS);
      expect(told).toHaveLength(PAYERS);
    });
    it("goes to the bank in two files, and stands in the book once it is credited", async () => {
      await co.later(Date.parse("2027-02-05T08:40:00Z"));
      await back();
      const ready = await openForFile(murat, days.dueOn);
      expect(ready).toHaveLength(DEBITED);
      let silences = 0;
      let pressed: Promise<Row[] | Error> | undefined;
      const files = await timed("two files saved", () => makeFiles(hanging(murat, "debit_files", 3_000), days.dueOn, ready, { run: String(run["id"]), lead: "Fees", onSilence: () => { silences += 1; pressed = (async () => makeFiles(await co.portOf("treasurer"), days.dueOn, ready, { run: String(run["id"]), lead: "Fees" }))().catch((e: Error) => e); } }));
      expect(silences, "the page heard nothing for a while").toBe(1);
      const other = await pressed;
      if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: the second press: ${other instanceof Error ? other.message : JSON.stringify(other?.map((f) => f["id"]))}\n`);
      expect(await murat.rows("debit_files")).toHaveLength(2);
      expect(files.map((f) => num(f["count"]))).toEqual([1_000, DEBITED - 1_000]);
      expect(await openForFile(murat, days.dueOn)).toEqual([]);
      for (const file of files) {
        const text = await timed("the file's text", () => textOf(murat, String(file["id"])));
        if (!text.ok) throw new Error(JSON.stringify(text.problems).slice(0, 500));
        expect(text.count).toBe(num(file["count"]));
        await uploaded(murat, String(file["id"]), text.fingerprint);
      }
      await co.later(Date.parse("2027-02-16T08:40:00Z"));
      await back();
      const lines = await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: files[0]!["id"] }] });
      await timed("a thousand booked", () => booked(murat, String(files[0]!["id"]), [String(lines[0]!["id"]), String(lines[1]!["id"])]));
      await booked(murat, String(files[1]!["id"]));
      await cameBack(murat, String(lines[2]!["id"]), "AM04", "2027-02-16");
      const open = (await murat.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }] })).filter((b) => !yes(b["is_paid"])).map((b) => String(b["id"]));
      expect(open.sort()).toEqual(lines.slice(0, 3).map((l) => String(l["bill_id"])).sort());
      const entries = await co.until(async () => { const list = await murat.rows("entries"); return list.length === 3 ? list : null; }, "two files and one return in the book", 600_000, 5_000);
      const billed = (await murat.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }] })).reduce((n, b) => n + Math.round(Number(b["owed"] ?? b["total"]) * 100), 0);
      const missing = lines.slice(0, 3).reduce((n, l) => n + Math.round(Number(l["amount"]) * 100), 0);
      expect(entries.reduce((n, e) => n + Math.round(Number(e["amount"]) * 100), 0)).toBe(billed - missing);
      if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: ${took.join("; ")}\n`);
    });
  });
