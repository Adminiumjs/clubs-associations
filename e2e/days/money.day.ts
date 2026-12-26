/** The money of a club at its edges: every page of it while there is nothing yet, and a transfer whose words hold a figure. */
import { describe, expect, it } from "vitest";

import { IBANS } from "../../src/testing/club.ts";
import { peopleOf, why } from "./people.ts";

const PAGES = ["", "setup", "fees", "runs", "runs/new", "behind", "bank", "bank-file", "returned", "book", "year", "gifts", "import", "settings"];
const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];

describe.skipIf(why !== null)("a new club, with no sample, no add-on and no payment service", () => {
  const { co, staff, refused } = peopleOf("emptied", { staff: ["treasurer", "board"], bare: true });
  it("every page of the money opens and says something, to the treasurer and to the board", async () => {
    for (const role of ["treasurer", "board"] as const) {
      const one = await staff(role);
      for (const at of PAGES) {
        await co.later(co.now() + 61_000);
        await one.goes(at);
        await one.page.waitForLoadState("networkidle");
        const text = await one.text();
        expect(text, `${role}, ${at}`).not.toMatch(/could not be loaded|One moment…|NaN|undefined/);
        expect(text.length, `${role}, ${at}: ${text}`).toBeGreaterThan(20);
      }
    }
    // The members' side of a new club is not open yet: Adminium says so with a 503, and the page takes it.
    expect(refused.splice(0).filter((r) => !r.includes("/api/v1/users?") && !/: 503 GET \/api\/v1\/public\//.test(r))).toEqual([]);
  });
  it("the treasurer reads what is missing, and makes the cash book in the settings the page leads to", async () => {
    const murat = await staff("treasurer");
    await murat.reads("The club is not set up yet.");
    await co.make("settings", { club_name: "TSV Neu", country: "DE", currency: "EUR", email: "club@example.com" });
    await murat.goes("");
    for (const words of ["The club’s bank account is missing.", "There is no cash book yet.", "The club has no fees yet."]) await murat.reads(words);
    await murat.goes("book");
    await murat.press("Make the cash book");
    await murat.reads("One press makes a first book.");
    await murat.press("Make the book");
    await co.until(async () => (await co.rows("settings"))[0]?.["open_year_id"] ?? null, "the book", 60_000, 500);
    await murat.goes("");
    await murat.reads("The club has no fees yet.");
    expect(await murat.text()).not.toContain("There is no cash book yet.");
  });
});

describe.skipIf(why !== null)("a transfer whose words hold a figure", () => {
  const { co, staff, later } = peopleOf("transfers", { staff: ["treasurer", "board"] });
  it("is asked about, and never paid by itself on the bill of that number", async () => {
    for (const [first, last] of [["Ada", "Berg"], ["Bo", "Falk"], ["Cem", "Gul"]] as const) await co.join(first, last, "1984-03-01", { mail: first.toLowerCase() });
    const murat = await staff("treasurer");
    await murat.goes("runs");
    await murat.press(/Prepare 2027-H1$/);
    await murat.reads("Ada Berg");
    await murat.press(/Save 3 bills$/);
    await murat.press(/Give it to a second person$/);
    await co.until(async () => (await co.rows("fee_runs"))[0]?.["state"] === "checked" || null, "the run", 60_000, 500);
    const petra = await staff("board");
    await petra.goes(`run/${String((await co.rows("fee_runs"))[0]!["id"])}`);
    await petra.press(/Announce to 3 payers$/);
    await petra.press("Yes, announce");
    await co.until(async () => (await co.rows("bills")).every((b) => b["state"] === "announced") || null, "announced", 60_000, 500);
    await later(24 * 33, "treasurer", "board");
    const first = (await co.rows("bills")).find((b) => String(b["number_seq"]) === "1")!;
    const people = await co.rows("people");
    const other = people.find((p) => p["last_name"] === "Gul" && String(p["id"]) !== String(first["payer_id"])) ?? people.find((p) => p["last_name"] === "Falk")!;
    const line = [IBANS[0], "12.02.27", "12.02.27", "GUTSCHR. UEBERWEISUNG", "Beitrag 1. Halbjahr 2027", "", "", "", "", "", "", String(other["name"]), IBANS[2], "", "60,00", "EUR", "Umsatz gebucht"];
    await murat.goes("bank");
    await murat.page.locator("input[type=file]").first().setInputFiles({ name: "list.csv", mimeType: "text/csv", buffer: Buffer.from([HEAD, line].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n")) });
    await murat.reads(String(other["name"]));
    // One press says whose it is; nothing was decided for the treasurer.
    expect(await murat.text()).toMatch(/One to look at.*1 answer left/);
    expect((await co.rows("payments")).length).toBe(0);
  });
});
