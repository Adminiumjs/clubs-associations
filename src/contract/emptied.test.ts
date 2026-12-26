/** The made-up club beside a club's own first words: it is added, looked at, and taken out as Adminium proposes, and nothing of it stays. */
import { beforeAll, describe, expect, it } from "vitest";

import type { Row } from "../data/rows.ts";
import { KEY } from "../manifest/build.ts";
import { enter } from "../staff/enter.ts";
import { makeBook, saveClub } from "../staff/ports/office.ts";
import { clubOn, until, why } from "../testing/club.ts";
import { ENGINES, ok } from "../testing/contract-harness.ts";

/** What the made-up club says of itself. */
const MADE_UP = /Ahornfeld|0815|DE98ZZZ|99999|Kanzlei Beispiel/;
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "emptied", { staff: ["treasurer", "board"], bare: true });
    const add = async () => {
      const { jobId } = ok(await co.root.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`, {}));
      const job = await until(async () => { const r = await co.root.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null); return r !== null && ["succeeded", "failed"].includes(ok(r).data.status) ? ok(r).data : undefined; }, "the sample to be added", 600_000, 1_000);
      expect(job.lastError ?? null).toBeNull();
      // A code of the second factor counts once.
      await co.later(co.now() + 31_000);
      await co.again("board");
      await co.again("treasurer");
    };
    /** As Adminium proposes: "Keep the ones I changed" is ticked. */
    const remove = async () => {
      ok(await co.root.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
      ok(await co.root.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: true }));
      await until(async () => (ok(await co.root.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded ? undefined : true), "the sample to be removed", 600_000, 1_000);
    };
    const left = async (): Promise<Record<string, Row[]>> => {
      const out: Record<string, Row[]> = {};
      for (const ref of Object.keys(co.ids())) { const rows = await co.rows(ref); if (rows.length > 0) out[ref] = rows; }
      return out;
    };
    beforeAll(add, 900_000);

    it("brings no word about the club itself, and goes whole after a look at the staff side", async () => {
      for (const who of ["board", "treasurer"] as const) await enter(await co.portOf(who));
      expect(await co.rows("settings")).toEqual([]);
      await remove();
      const now = await left();
      for (const ref of ["settings", "accounts", "bills", "people", "entries", "book_years", "mandates", "payments", "debit_files", "donations", "receipts"]) expect(now[ref]?.length ?? 0, ref).toBe(0);
    }, 900_000);

    it("leaves the telephone number the board typed meanwhile, and nothing beside it", async () => {
      await add();
      await saveClub(await co.portOf("board"), { phone: "+49 351 5550 100" });
      await remove();
      const now = await left();
      expect(now["settings"]).toHaveLength(1);
      expect(now["settings"]![0]).toMatchObject({ phone: "+49 351 5550 100", club_name: null, creditor_iban: null, creditor_id: null, tax_office: null, receipt_wording_checked_by: null, open_year_id: null });
      expect(JSON.stringify(now)).not.toMatch(MADE_UP);
      for (const ref of ["accounts", "bills", "people", "book_years", "debit_files"]) expect(now[ref]?.length ?? 0, ref).toBe(0);
    }, 900_000);

    it("lets no book of the club's own be made on the sample's, and makes one once the sample is out", async () => {
      const names = { bank: "Bank", fees: "Fees", gifts: "Gifts", costs: "Costs" };
      await add();
      const treasurer = await co.portOf("treasurer");
      const book = async () => { const now = await left(); return [now["settings"], now["accounts"], now["categories"], now["book_years"]]; };
      const before = await book();
      await expect(makeBook(treasurer, names)).rejects.toThrow();
      expect(await book()).toEqual(before);
      await remove();
      expect((await left())["book_years"]?.length ?? 0).toBe(0);
      await makeBook(treasurer, names);
      const now = await left();
      expect([now["book_years"]?.length, now["accounts"]?.length]).toEqual([1, 1]);
      expect(JSON.stringify(now["settings"])).not.toMatch(MADE_UP);
      for (const ref of ["bills", "people", "payments", "debit_files", "donations"]) expect(now[ref]?.length ?? 0, ref).toBe(0);
    }, 900_000);
  });
