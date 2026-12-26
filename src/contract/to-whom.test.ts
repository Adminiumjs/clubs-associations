/** To whom a mail goes: nothing to whoever has died, and what they left open is somebody's to look at. */
import { describe, expect, it } from "vitest";

import { preview } from "../staff/ports/money.ts";
import { addMember, died, noMail } from "../staff/ports/office.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, until, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

interface One { person: Row; member: Row }
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "to-whom", { staff: ["secretary", "treasurer", "board"] });
    const billed = async (person: Row, member: Row, key: string): Promise<Row> => {
      const tr = co.staff.treasurer.caller;
      const run = await co.make("fee_runs", { title: "First half", term: "2027-H1", due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-11", payers_wanted: 1, wanted: "60.00" }, undefined, tr);
      await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 }, { bills: [{ payer_id: person["id"], way: "transfer", due_on: "2027-02-15", children: { dues: [{ member_id: member["id"], rule_id: co.at.base["id"], charge_key: key, kind: "fee", text: "Base fee", amount: "60.00" }] } }] }, tr);
      await co.set("fee_runs", run["id"], { state: "checked" }, tr);
      await co.set("fee_runs", run["id"], { looked: 1, state: "announced" }, co.staff.board.caller);
      return co.set("bills", (await co.find("bills", (b) => String(b["run_id"]) === String(run["id"])))["id"], { state: "announced" }, co.staff.board.caller);
    };
    /** Billed, and reminded a day later. */
    const bothFor = async (one: One, key: string): Promise<Row> => {
      const bill = await billed(one.person, one.member, key);
      const round = await co.make("reminder_rounds", { day: "2027-01-11", bank_list_until: "2027-01-10" });
      await co.make("reminders", { round_id: round["id"], bill_id: bill["id"], level: 1, open_then: "60.00" });
      return bill;
    };
    const somebody = async (s: StaffPort, name: string): Promise<One> => addMember(s, { person: { first_name: name, last_name: "Alt", born_on: "1935-01-01", email: co.mailbox(name), language: "en-US" }, member: { kind_id: co.at.active["id"], joined_on: "2020-01-01" } });

    it("neither a bill nor a reminder is mailed to whoever has died or wants no letters, and the treasurer finds both sums", async () => {
      const [s, t] = [await co.portOf("secretary"), await co.portOf("treasurer")];
      const [erna, gerd, ida] = [await somebody(s, "erna"), await somebody(s, "gerd"), await somebody(s, "ida")];
      await died(s, erna.member, "2027-01-10");
      await s.update("people", String(gerd.person["id"]), noMail("2027-01-10", "asked"));
      const [dead, silent] = [await bothFor(erna, "erna"), await bothFor(gerd, "gerd")];
      // Somebody who gets letters, billed last: once hers are out, theirs would be too.
      await bothFor(ida, "ida");
      await until(async () => ((await co.mails(co.mailbox("ida"))).length >= 2 ? true : null), "both mails to Ida", 90_000);
      expect([await co.mails(co.mailbox("erna")), await co.mails(co.mailbox("gerd"))]).toEqual([[], []]);
      expect((await co.rows("messages")).filter((m) => [dead["id"], silent["id"]].map(String).includes(String(m["bill_id"])) && m["accepted_at"] != null)).toEqual([]);
      const open = (await t.rows("bills")).filter((b) => [dead["id"], silent["id"]].map(String).includes(String(b["id"])));
      expect(open.map((b) => [b["state"], Number(b["balance"])])).toEqual([["announced", 60], ["announced", 60]]);
    });
    it("a run says whose payer has died before anything goes out", async () => {
      const [s, t] = [await co.portOf("secretary"), await co.portOf("treasurer")];
      const otto = await somebody(s, "otto");
      const child = await co.join("Lina", "Alt", "2016-05-05", { member: { payer_id: otto.person["id"] } });
      await died(s, otto.member, "2027-01-10");
      const plan = await preview(t, { term: "2027-H2", dueOn: "2027-08-15" });
      expect(JSON.stringify(plan.findings.filter((f) => f.kind === "payer_died"))).toContain(String(child.member["id"]));
      expect(plan.bills.some((b) => b.payerId === String(otto.person["id"]))).toBe(false);
    });
  });
