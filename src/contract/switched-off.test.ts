/**
 * The add-ons the app suggests, used for a while and then switched off or taken away: what was paid with them stays paid, days they
 * brought stay days, and the club goes on by debit and transfer.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { num, type Row } from "../data/rows.ts";
import { HOLIDAYS } from "../manifest/add-ons.ts";
import { isHoliday } from "../screens/meetings/logic/days.ts";
import { whoIsBehind } from "../screens/money/logic/behind.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { paidIn } from "../staff/ports/book.ts";
import { rulesOf } from "../staff/ports/meetings.ts";
import { announce, cents, correct, noteRefund, preview, readyForLook, refundPaid, saveRun } from "../staff/ports/money.ts";
import { refOf } from "../data/public/doors.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, missingAddOns, until, why } from "../testing/club.ts";
import { ENGINES, ok, worksHere } from "../testing/contract-harness.ts";

const absent = missingAddOns(HOLIDAYS, "payments-stripe", "payments-paypal");
/** The public holidays join in with the first release of theirs that names this app. */
const holidays = absent === null && worksHere(HOLIDAYS);
const WITH = [...(holidays ? [HOLIDAYS] : []), "payments-stripe", "payments-paypal"];

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || absent !== null || !there)(engine, () => {
    const co = clubOn(engine, "switched-off", { staff: ["treasurer", "board"], online: true, addOns: WITH });
    let murat: StaffPort;
    let petra: StaffPort;
    let ada: { person: Row; member: Row };
    let bill: Row;
    const DAY = "2027-05-17";
    const on = async (d: string): Promise<void> => {
      if (d !== "") await co.later(Date.parse(`${d}T18:40:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    const announced = async (title: string, term: string, dueOn: string): Promise<string> => {
      const run = String((await saveRun(murat, { title, term, dueOn }, await preview(murat, { term, dueOn })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      return run;
    };
    const known = async () => {
      const mine = (await murat.rows("bills", { where: [{ column: "id", op: "eq", value: bill["id"] }] }))[0]!;
      return {
        bill: [mine["state"], cents(mine["paid"]), cents(mine["balance"])],
        paid: (await paidIn(murat, String(ada.person["id"]), "2027")).map((p) => [p.day, p.way, p.cents]),
        credits: (await whoIsBehind(murat, (await murat.rows("settings"))[0]!)).credits.map((c) => [c.payer["name"], c.sum]),
        entries: (await murat.rows("entries")).map((e) => [e["day"], cents(e["amount"])]),
        holiday: isHoliday(DAY, (await rulesOf(petra)).call),
      };
    };
    beforeAll(async () => {
      ada = await co.join("Ada", "Berg", "1984-03-01", { mail: "ada" });
      const bo = await co.join("Bo", "Falk", "1984-03-01", { mail: "bo" });
      await co.mandate(bo.person);
      await on("");
      await announced("First half of 2027", "2027-H1", "2027-02-15");
      // A bill for a shirt, paid by card.
      const extra = await co.make("fee_runs", { title: "Club shirts", term: "2027", due_on: "2027-02-15", file_from: "2027-02-15", file_until: "2027-02-15", payers_wanted: 1, wanted: "24.00" });
      const part = await co.make("fee_run_parts", { run_id: extra["id"], part_no: 1 });
      const made = await co.make("bills", { part_id: part["id"], payer_id: ada.person["id"], way: "transfer", due_on: "2027-02-15" }, { dues: [{ member_id: ada.member["id"], text: "Club shirt", amount: "24.00" }] });
      await co.set("fee_runs", extra["id"], { state: "checked" });
      await announce(petra, String(extra["id"]));
      bill = await co.row("bills", made["id"]);
      const till = await co.checkout("bill", refOf("bill"), String(bill["id"]), String(bill["link_token"]));
      ok(await till.finish("succeeds"));
      await until(async () => (cents((await murat.row("bills", String(bill["id"])))!["paid"]) === 24_00 ? true : null), "the bill paid online", 60_000, 500);
      await until(async () => ((await known()).entries.length > 0 ? true : null), "its line in the book", 60_000, 500);
      let holiday: unknown = null;
      if (holidays) {
        const schema = ok(await co.root.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${co.connection()}/schema`));
        const table = schema.model.tables.find((t) => t.name.endsWith("holidays"))!;
        holiday = ok(await co.root.get<{ data: Row[] }>(`/api/v1/data/${co.connection()}/${encodeURIComponent(table.id)}?limit=1`)).data[0]!["id"];
      }
      await co.make("closures", { from_on: DAY, to_on: DAY, reason: "Whit Monday", holiday_id: holiday });
      await on("2027-01-20");
    }, 600_000);

    it("switched off, they leave every payment, day and line where it was", async () => {
      const before = await known();
      expect(before).toMatchObject({ bill: ["announced", 24_00, 0], paid: [[expect.any(String), "online", 24_00]], holiday: true });
      for (const key of WITH) ok(await co.root.patch(`/api/v1/add-ons/${key}`, { attachedTo: "clubs", enabled: false }));
      ok(await co.root.post("/api/v1/payments/apps/switch", { connectionId: co.connection(), appKey: "clubs", enabled: false }));
      await on("");
      expect(await known()).toEqual(before);
    });
    it("taken away, they do so too, and the club bills, corrects, gives back and debits without them", async () => {
      const before = await known();
      for (const key of WITH) { const reply = await co.root.delete(`/api/v1/add-ons/${key}`); expect([200, 204], JSON.stringify(reply.body)).toContain(reply.status); }
      await on("2027-01-21");
      expect(await known()).toEqual(before);
      await correct(murat, { bill: String(bill["id"]), amount: -10_00, text: "Joined later" }, crypto.randomUUID());
      const refund = await noteRefund(murat, String(bill["id"]), 10_00, "Paid too much", crypto.randomUUID());
      await refundPaid(murat, String(refund["id"]), "2027-01-21");
      const after = await until(async () => { const k = await known(); return k.entries.length > before.entries.length ? k : null; }, "the line of the refund", 60_000, 500);
      expect(after).toMatchObject({ bill: ["announced", 24_00, 0], credits: [], paid: [[expect.any(String), "online", 24_00], ["2027-01-21", "refund", -10_00]] });
      const run = await announced("Second half of 2027", "2027-H2", "2027-08-16");
      await co.left("notice", 2);
      await on("2027-07-30");
      const ready = (await readyFor(murat, { run }))!;
      expect(ready.bills.map((b) => [cents(b["balance"]), num(b["in_file"])])).toEqual([[60_00, 0]]);
    });
  });
