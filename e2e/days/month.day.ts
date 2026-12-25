/** The book: money that came in, the box counted, January closed for good, and the auditor who reads all of it and changes nothing. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a month closed, and the auditor", () => {
  const { co, staff, later } = peopleOf("book", { staff: ["treasurer", "auditor"] });
  let murat: Somebody;

  it("the box is counted and stands in the book", async () => {
    await co.set("settings", co.at.settings["id"], { cash_box_on: true });
    await co.make("accounts", { name: "Cash box", kind: "cash_box" });
    await co.make("categories", { name: "Entry to games", area: "purpose", way: "in" });
    murat = await staff("treasurer");
    await murat.goes("book/count");
    await murat.main.getByLabel("What came into the box?").fill("86.50");
    await murat.main.getByLabel("What was it?").fill("Home game");
    await murat.press("Entry to games");
    await murat.press(/Write it down$/);
    await expect.poll(async () => (await co.rows("entries")).map((e) => [e["text"], Number(e["amount"])]), { timeout: 20_000 }).toEqual([["Home game", 86.5]]);
  });

  it("January is closed in February, and nothing in it changes any more", async () => {
    await later(24 * 24, "treasurer", "auditor");
    await murat.goes("book/month-2027-01");
    await murat.reads("Home game");
    await murat.press(/Close January 2027$/);
    await expect.poll(async () => (await co.rows("book_months")).filter((m) => m["state"] === "closed").map((m) => m["name"]), { timeout: 20_000 }).toEqual(["2027-01"]);
    const [entry] = await co.rows("entries");
    expect((await co.change(co.staff.treasurer.caller, "entries", entry!["id"], { text: "Something else" })).status).toBeGreaterThanOrEqual(400);
  });

  it("the auditor reads every line, misses the slip, and has no button that changes anything", async () => {
    const ruth = await staff("auditor");
    await ruth.goes("audit");
    await ruth.reads("Home game");
    await ruth.reads("The photo is missing.");
    await ruth.press("Year sheet");
    await ruth.reads("In and out");
    expect(await ruth.main.getByRole("button", { name: /Correct|Close|Write it down/ }).count()).toBe(0);
  });
});
