/** The fees of a half-year: worked out, looked at by a second person, told, the file for the bank, and a debit that comes back. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("the fees, from the first look to a debit that came back", () => {
  const { co, staff, visitor, later } = peopleOf("money", { staff: ["treasurer", "board"], online: true });
  let murat: Somebody;
  let petra: Somebody;
  const bills = () => co.rows("bills");

  it("the treasurer looks through what each payer owes, and saves it; nobody is told", async () => {
    for (const [first, last, mail] of [["Anna", "Berg", "anna"], ["Ben", "Roth", "ben"], ["Otto", "Kern", "otto"]] as const) {
      const { person } = await co.join(first, last, "1980-05-06", { mail, person: { street: "Lindenweg 1", zip: "99999", town: "Exampletown" } });
      if (first !== "Otto") await co.mandate(person);
    }
    murat = await staff("treasurer");
    await murat.goes("runs");
    await murat.press(/Prepare 2027-H1$/);
    await murat.reads("Anna Berg");
    await murat.press(/Save 3 bills$/);
    await murat.press(/Give it to a second person$/);
    await expect.poll(async () => (await co.rows("fee_runs")).map((r) => r["state"]), { timeout: 20_000 }).toEqual(["checked"]);
    expect((await bills()).map((b) => b["total"])).toHaveLength(3);
    expect(await co.told("bill")).toEqual([]);
  });

  it("a second person announces them, and everybody has their mail", async () => {
    petra = await staff("board");
    await petra.goes(`run/${String((await co.rows("fee_runs"))[0]!["id"])}`);
    await petra.press(/Announce to 3 payers$/);
    await petra.press("Yes, announce");
    await co.until(async () => (await Promise.all(["anna", "ben", "otto"].map((who) => co.mails(co.mailbox(who))))).every((list) => list.length > 0) || null, "a mail to each of them", 90_000, 500);
  });

  it("the file for the bank holds the two who pay by debit, and is made once", async () => {
    const [run] = await co.rows("fee_runs");
    const due = String(run!["due_on"]).slice(0, 10);
    await later((Date.parse(`${due}T08:00:00Z`) - co.now()) / 3_600_000 - 24 * 6, "treasurer", "board");
    await murat.goes(`bank-file/due-${due}`);
    await murat.press(/Make the file$/);
    const [download] = await Promise.all([murat.page.waitForEvent("download"), murat.press(/Download the bank file$/)]);
    const xml = readFileSync(await download.path(), "utf8");
    expect(xml.match(/<DrctDbtTxInf>/g)).toHaveLength(2);
    expect(xml).toContain("Anna Berg");
    await murat.press("I have uploaded it");
    await murat.reads("It is with the bank now.");
    expect((await co.rows("debit_files")).map((f) => f["state"])).toEqual(["sent"]);
  });

  it("the bank has booked it, and one of the two comes back: the payer sees why, and what happens next", async () => {
    const [run] = await co.rows("fee_runs");
    await later((Date.parse(`${String(run!["due_on"]).slice(0, 10)}T10:00:00Z`) - co.now()) / 3_600_000 + 24, "treasurer");
    const [file] = await co.rows("debit_files");
    await murat.goes(`bank-file/${String(file!["id"])}`);
    await murat.press("Yes, it is there");
    await murat.reads("The bills are paid.");
    const ben = await co.find("people", (p) => p["first_name"] === "Ben");
    await murat.goes("returned/all");
    await murat.press("Enter one by hand");
    await murat.main.getByLabel("Whose debit came back?").fill("Roth");
    await murat.press("This one");
    await murat.press("Save it");
    await expect.poll(async () => (await co.rows("debit_lines")).filter((l) => l["state"] === "returned").map((l) => String(l["payer_id"])), { timeout: 20_000 }).toEqual([String(ben["id"])]);
    await co.until(async () => (await co.mails(co.mailbox("ben"))).length > 1 || null, "a mail that it came back", 90_000, 500);
  });

  it("Ben sees on his own page why, and what he can do", async () => {
    const ben = await visitor("ben");
    await ben.fill("Mail address", co.mailbox("ben"));
    await ben.press("Send me the link");
    const key = /https?:\/\/\S+#[A-Za-z0-9_-]{20,}/;
    const link = await co.until(async () => (await co.mails(co.mailbox("ben"))).reverse().find((m) => /sign/i.test(m.subject) && key.test(m.text)), "the mail to sign in", 60_000, 300);
    await ben.page.goto(key.exec(link.text)![0]);
    await ben.reads("Your debit came back.");
  });
});
