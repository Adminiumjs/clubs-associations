/** A trainer in a hall where the phone has no line: what is ticked there waits on the phone and is sent once it is back. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a training with a cut line", () => {
  const { co, staff } = peopleOf("sport", { staff: ["trainer", "head"] });
  let tobias: Somebody;
  let training: string;
  const marks = async () => (await co.rows("attendance")).filter((a) => String(a["training_id"]) === training);

  it("the list is on the phone before the hall", async () => {
    for (const [first, last] of [["Mia", "Berg"], ["Ada", "Roth"], ["Leo", "Kern"]] as const) {
      const { member } = await co.join(first, last, "2017-05-06");
      const place = await co.make("department_members", { member_id: member["id"], department_id: co.at.swimming["id"] });
      await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: place["id"] });
    }
    const starts = co.now() + 5 * 60_000;
    training = String((await co.make("trainings", { group_id: co.at.dolphins["id"], starts_at: co.iso(starts), ends_at: co.iso(starts + 3_600_000), place: "Pool" }))["id"]);
    tobias = await staff("trainer", true);
    await tobias.goes(`training/${training}`);
    await tobias.reads("Mia Berg");
    await tobias.reads("Leo Kern");
  });

  it("the line is cut: one is not there, the list is finished and waits on the phone", async () => {
    await tobias.page.context().setOffline(true);
    await tobias.main.locator("label", { hasText: "Ada Roth" }).click();
    await tobias.press("Keep on this phone");
    await tobias.reads("Kept on this phone");
    expect(await marks()).toEqual([]);
  });

  it("the line is back: all of it is sent, once", async () => {
    await tobias.page.context().setOffline(false);
    await expect.poll(async () => (await marks()).map((a) => a["mark"]).sort(), { timeout: 60_000 }).toEqual(["away", "here", "here"]);
    await expect.poll(async () => (await co.row("trainings", training))["state"], { timeout: 30_000 }).toBe("held");
    await tobias.reads(/2\s*of 3 are here/);
  });

  it("the head of the department has the same list", async () => {
    const ines = await staff("head");
    await ines.goes(`training/${training}`);
    await ines.reads("Ada Roth");
    await ines.reads("not here");
  });
});
