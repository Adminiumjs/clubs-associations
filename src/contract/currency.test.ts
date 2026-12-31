/**
 * What a member is asked to pay stands in the currency their page shows. A payment is asked in the currency of the club's
 * settings, everything is shown in Adminium's own: a new club takes that one, and where the two differ nothing is paid until
 * the board has said which is right. The club with two is the last release, installed as published and updated in place.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import type { PublicPort } from "../data/public/port.ts";
import { KEY, VERSION } from "../manifest/build.ts";
import { chooseCurrency } from "../staff/TwoCurrencies.tsx";
import { announce } from "../staff/ports/money.ts";
import { saveClub } from "../staff/ports/office.ts";
import { clubOn, ok, why, type Club, type Row } from "../testing/club.ts";
import { appBundle, ENGINES, lastRelease } from "../testing/contract-harness.ts";

const LAST = why === null ? lastRelease() : null;
if (LAST === null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error("CONTRACT_LAST_TARBALL names no package of the last release");

/** What the payment service was asked for, the newest first. */
const asked = async (co: Club) => ok(await co.root.get<{ data: { rows: { asked: { amount: string; currency: string } }[] } }>("/api/v1/payments/activity")).data.rows.map((r) => r.asked);

for (const [engine, there] of ENGINES) {
  describe.skipIf(why !== null || !there)(`${engine}, a new club`, () => {
    const co = clubOn(engine, "currency", { bare: true, currency: "GBP", staff: ["board"] });
    it("takes Adminium's own currency with its first words, and keeps any other that is chosen", async () => {
      const board = await co.portOf("board");
      expect((await saveClub(board, { club_name: "Quay Rowing Club", email: co.mailbox("club"), country: "GB" }))["currency"]).toBe("GBP");
      expect((await saveClub(board, { currency: "CHF" }))["currency"]).toBe("CHF");
      expect((await saveClub(board, { phone: "01947 000042" }))["currency"]).toBe("CHF");
    });
  });
  describe.skipIf(why !== null || !there || LAST === null)(`${engine}, a club with two`, () => {
    const co = clubOn(engine, "currency", { online: true, currency: "GBP", staff: ["board", "treasurer"], ...(LAST === null ? {} : { app: LAST }) });
    const bills: string[] = [];
    let paid = "";
    /** A bill of 24.00, announced and not paid. */
    const bill = async (who: { person: Row; member: Row }, n: number): Promise<string> => {
      const run = await co.make("fee_runs", { title: "Club shirts", term: `2027-${String(n)}`, due_on: "2027-02-15", file_from: "2027-02-15", file_until: "2027-02-15", payers_wanted: 1, wanted: "24.00" });
      const part = await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 });
      const row = await co.make("bills", { part_id: part["id"], payer_id: who.person["id"], way: "transfer", due_on: "2027-02-15" }, { dues: [{ member_id: who.member["id"], text: "Club shirt", amount: "24.00" }] });
      await co.set("fee_runs", run["id"], { state: "checked" });
      await announce(await co.portOf("board"), String(run["id"]));
      return String(row["id"]);
    };
    const token = async (id: string) => String((await co.row("bills", id))["link_token"]);
    /** The page behind a bill's link. */
    const opens = (id: string, run: (page: PublicPort) => Promise<void>, keep = 0) =>
      co.inBrowser(async (page) => {
        expect(await page.open("bill", await token(id))).toBe(true);
        await run(page);
      }, { rehearses: true, keep });
    const pays = async (id: string) => {
      ok(await (await co.checkout("bill", refOf("bill"), id, await token(id))).finish());
      await co.until(async () => (await co.rows("payments")).some((p) => String(p["bill_id"]) === id), "the payment to be written down", 60_000, 250);
    };
    /** Paid on the member's own page: the currency it showed. */
    const paysOnline = async (id: string): Promise<string> => {
      let shown = "";
      await opens(id, async (page) => {
        shown = page.currency();
        expect(await page.canPay()).toBe(true);
        expect(await page.pay("bill", id)).toContain("/pay/");
      });
      await pays(id);
      return shown;
    };
    beforeAll(async () => {
      const ada = await co.join("Ada", "Kern", "1980-02-03", { mail: "ada" });
      for (const n of [1, 2, 3, 4]) bills.push(await bill(ada, n));
      paid = bills[0]!;
    }, 300_000);

    it("was asked for euros where everything else says pounds, by the last release", async () => {
      expect([(await co.rows("settings"))[0]!["currency"], (await co.portOf("board")).currency()]).toEqual(["EUR", "GBP"]);
      await pays(paid);
      expect(await asked(co)).toEqual([{ amount: "24.00", currency: "EUR" }]);
    });
    it("is updated in place, and every row stays", async () => {
      const all = async () => Object.fromEntries(await Promise.all(["settings", "fee_rules", "fee_runs", "bills", "dues", "payments"].map(async (t) => [t, await co.rows(t)] as const)));
      const rows = await all();
      const app = appBundle(VERSION === LAST!.version ? { version: VERSION.replace(/\d+$/, (x) => String(Number(x) + 1)) } : {});
      expect([200, 201]).toContain((await co.root.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
      expect(ok(await co.root.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, {}))).toMatchObject({ from: LAST!.version, to: app.version });
      expect(await all()).toEqual(rows);
    });
    it("asks nobody for money until one is chosen", async () => {
      await opens(bills[1]!, async (page) => {
        expect([page.currency(), await page.canPay()]).toEqual(["GBP", false]);
        await expect(page.pay("bill", bills[1]!)).rejects.toMatchObject({ code: "OTHER_CURRENCY" });
      });
      expect(await asked(co)).toHaveLength(1);
    });
    it("is asked for what the page shows once the board has chosen, and by nobody else", async () => {
      await expect(chooseCurrency(await co.portOf("treasurer"), "GBP")).rejects.toThrow();
      await chooseCurrency(await co.portOf("board"), "GBP");
      expect(await paysOnline(bills[1]!)).toBe("GBP");
      expect((await asked(co))[0]).toEqual({ amount: "24.00", currency: "GBP" });
    });
    it("stops a page that was open while the settings changed", async () => {
      await opens(bills[2]!, async (page) => {
        expect([(await page.rows("settings"))[0]!["currency"], await page.canPay()]).toEqual(["GBP", true]);
        await saveClub(await co.portOf("board"), { currency: "EUR" });
        await expect(page.pay("bill", bills[2]!)).rejects.toMatchObject({ code: "OTHER_CURRENCY" });
      }, 60_000);
      expect(await asked(co)).toHaveLength(2);
    });
    it("may choose the other one too, where somebody looks after Adminium: both say it then", async () => {
      ok(await co.root.patch(`/api/v1/connections/${co.connection()}`, { currency: "EUR" }));
      expect(await paysOnline(bills[3]!)).toBe("EUR");
      expect((await asked(co))[0]).toEqual({ amount: "24.00", currency: "EUR" });
    });
    it("leaves what was paid as it was", async () => {
      const of = async (id: string) => (await co.rows("payments")).filter((p) => String(p["bill_id"]) === id).map((p) => [Number(p["amount"]), p["currency"]]);
      expect([await of(paid), await of(bills[1]!)]).toEqual([[[24, "EUR"]], [[24, "GBP"]]]);
    });
  });
}
