/** The made-up club taken out again after somebody of the club was named in it. */
import { describe, expect, it } from "vitest";

import { KEY } from "../manifest/build.ts";
import { clubOn, ok, until, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { waitsFor } from "../testing/waits.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "sample-out", { bare: true, staff: ["board", "auditor"] });
    const loaded = async () => ok(await co.root.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded;
    const add = async () => {
      ok(await co.root.post(`/api/v1/apps/${KEY}/sample-data`));
      await until(async () => ((await loaded()) && (await co.rows("entries")).length > 80 ? true : null), "the sample", 600_000, 2_000);
    };
    const take = async () => {
      ok(await co.root.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
      ok(await co.root.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: true }));
      await until(async () => ((await loaded()) ? null : true), "the sample gone", 600_000, 2_000);
    };
    const stays = async () => {
      const out: Record<string, number> = {};
      for (const t of Object.keys(co.ids())) { const n = (await co.rows(t)).length; if (n > 0) out[t] = n; }
      return out;
    };
    const names = async () => {
      const year = await co.find("book_years", (y) => y["name"] === "2026");
      return ok(await co.save(co.staff.board.caller, "auditors", { year_id: year["id"], user_id: co.staff.auditor.id, from_on: "2027-01-11", to_on: "2027-03-01" }), 201).data;
    };
    it("goes whole once the real auditor of its year is taken off again", async () => {
      await add();
      const own = await names();
      expect((await co.root.delete(`${co.url("auditors")}/${String(own["id"])}`)).status).toBeLessThan(300);
      await take();
      expect(await stays()).toEqual({});
    }, 1_200_000);
    waitsFor("sample-out", it, "leaves no made-up book behind when somebody real is still named in it", async () => {
      await add();
      await names();
      await take();
      expect(await stays()).toEqual({});
    });
  });
