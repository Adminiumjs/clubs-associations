/** A club whose Adminium can't send mail: the mail server does not answer, or there is none at all. Nobody is debited who was told nothing. */
import { beforeAll, describe, expect, it } from "vitest";

import type { Row } from "../data/rows.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { announce, lettersPosted, preview, readyForLook, saveRun } from "../staff/ports/money.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, until, why } from "../testing/club.ts";
import { ENGINES, ok } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "silent-mail", { staff: ["treasurer", "board"] });
    let murat: StaffPort;
    let petra: StaffPort;
    const on = async (d: string): Promise<void> => {
      if (d !== "") await co.later(Date.parse(`${d}T18:40:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    let ada: { person: Row };
    beforeAll(async () => {
      ada = await co.join("Ada", "Berg", "1984-03-01", { mail: "ada" });
      const bo = await co.join("Bo", "Falk", "1984-03-01", { mail: "bo" });
      await co.mandate(ada.person);
      await co.mandate(bo.person);
      // A mail server that does not answer: nobody listens on port 9.
      ok(await co.root.put("/api/v1/settings/email", { smtp: { host: "127.0.0.1", port: 9, user: "", from: "TSV <club@club-proof.dev>", secure: false } }));
      await on("");
    }, 600_000);

    it("nobody is debited whose notice never went out, without a word to the treasurer", async () => {
      const run = String((await saveRun(murat, { title: "First half", term: "2027-H1", dueOn: "2027-02-15" }, await preview(murat, { term: "2027-H1", dueOn: "2027-02-15" })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      for (const d of ["2027-01-12", "2027-01-14", "2027-01-20", "2027-02-03"]) { await on(d); await new Promise((r) => setTimeout(r, 3_000)); }
      await until(async () => { const all = (await co.rows("messages")).filter((m) => m["kind"] === "notice"); return all.length === 2 ? all : null; }, "the notices", 60_000, 500);
      const ready = (await readyFor(murat, { run }))!;
      expect((await co.mails()).filter((m) => m.to.includes("ada."))).toEqual([]);
      expect(ready.bills.length, "bills that go into the bank file, told to nobody").toBe(0);
    });

    it("with no mail server at all the treasurer is told of each, and a letter in the post takes the mail's place", async () => {
      ok(await co.root.put("/api/v1/settings/email", { smtp: null }));
      const days = { title: "Second half", term: "2027-H2", dueOn: "2027-08-16" };
      const run = String((await saveRun(murat, days, await preview(murat, { term: days.term, dueOn: days.dueOn })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      await on("2027-07-20");
      const before = (await readyFor(murat, { run }))!;
      expect([before.bills.length, before.apart.map((a) => a.why)]).toEqual([0, ["unsent", "unsent"]]);
      expect(await co.mails("ada.")).toEqual([]);
      const mine = before.apart.map((a) => a.bill);
      await lettersPosted(murat, mine, "2027-07-20");
      await on("2027-08-05");
      const after = (await readyFor(murat, { run }))!;
      expect([after.bills.length, after.apart.length]).toEqual([2, 0]);
    });
  });
