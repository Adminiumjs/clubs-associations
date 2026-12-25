/** The general meeting: invited in time, counted at the door, voted on, and its minutes locked. */
import { describe, expect, it } from "vitest";

import { call } from "../../src/staff/ports/meetings.ts";
import { DAY, peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("the general meeting", () => {
  const { co, staff, later } = peopleOf("meetings", { staff: ["secretary", "board"] });
  let lena: Somebody;
  let meeting: string;
  const result = async () => (await co.rows("results")).map((r) => [Number(r["yes"]), Number(r["no"]), Number(r["abstained"])]);

  it("everybody who belongs there is invited with one press, by mail or by letter", async () => {
    for (const [first, last, mail] of [["Anna", "Berg", "anna"], ["Ben", "Roth", "ben"], ["Dirk", "Holt", "dirk"], ["Otto", "Kern", undefined]] as const)
      await co.join(first, last, "1980-05-06", { ...(mail === undefined ? {} : { mail }), person: { street: "Lindenweg 1", zip: "99999", town: "Exampletown" } });
    // What their statutes say about the vote; nobody is invited before that is known.
    await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false });
    const port = await co.portOf("secretary");
    const made = await call(port, { title: "General meeting 2027", starts_at: new Date(co.now() + 30 * DAY).toISOString(), place: "School hall" }, [{ title: "Report of the board" }, { title: "Discharge of the board", kind: "decision", text: "Shall the board be discharged?" }]);
    meeting = String(made["id"]);
    lena = await staff("secretary");
    await lena.goes(`meeting/${meeting}`);
    await lena.reads("Discharge of the board");
    await lena.press(/Invite 4 people$/);
    await lena.reads("people were invited on");
    await co.until(async () => (await co.mails(co.mailbox("anna"))).some((m) => m.text.includes("Discharge of the board")) || null, "the invitation with its agenda", 90_000, 500);
  });

  it("at the door whoever comes is marked once, and the hall can vote", async () => {
    await later(30 * 24 - 0.2, "secretary");
    await lena.goes(`meeting-day/${meeting}`);
    for (const name of ["Berg", "Roth", "Holt"]) {
      await lena.main.getByLabel("Name or number").fill(name);
      await lena.main.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Here", exact: true }).click();
      await expect.poll(async () => (await co.rows("meeting_people")).filter((r) => r["here"] === "hall").length, { timeout: 20_000 }).toBe(["Berg", "Roth", "Holt"].indexOf(name) + 1);
    }
    await lena.press(/Begin with item 1$/);
  });

  it("the hands are counted and written down, and the page says what was decided", async () => {
    await lena.goes(`meeting-day/${meeting}_2`);
    for (const [what, n] of [["Yes", "2"], ["No", "0"], ["Abstained", "1"]] as const) await lena.main.getByLabel(what, { exact: true }).fill(n);
    await lena.press(/Write it down$/);
    await lena.reads("of 2 said yes");
    await expect.poll(result, { timeout: 20_000 }).toEqual([[2, 0, 1]]);
  });

  it("the minutes have written themselves; signed and locked, nobody changes them", async () => {
    await lena.press("Close the meeting");
    await lena.page.getByRole("dialog").getByRole("button", { name: "Close the meeting" }).click();
    await lena.reads("Minutes");
    await lena.reads(/Discharge of the board/);
    // Who was in the chair and who wrote is the club's to say, before anybody signs.
    await lena.press(/Say who signs$/);
    for (const [label, name] of [["In the chair", "Anna Berg"], ["Wrote the minutes", "Ben Roth"]] as const) {
      await lena.main.getByLabel(label).fill(name.slice(0, 4));
      await lena.press(new RegExp(name));
    }
    await lena.press("Save");
    await lena.press("Both have signed: lock it");
    await lena.press("Lock it");
    await expect.poll(async () => (await co.rows("minutes")).map((m) => m["state"]), { timeout: 20_000 }).toEqual(["signed"]);
    const [sheet] = await co.rows("minutes");
    expect((await co.change(co.staff.secretary.caller, "minutes", sheet!["id"], { state: "draft" })).status).toBeGreaterThanOrEqual(400);
    await lena.page.reload();
    await lena.reads("Signed and locked");
  });
});
