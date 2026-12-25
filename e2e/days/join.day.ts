/** A family joins: a mother fills the form in on her phone, the office takes them in, and she sees each child's page once she is checked. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a family joins", () => {
  const { co, staff, visitor } = peopleOf("member", { staff: ["secretary"] });
  let anna: Somebody;
  let lena: Somebody;
  const mail = () => co.mailbox("anna");
  const mailWith = (what: RegExp) => co.until(async () => (await co.mails(mail())).filter((m) => what.test(`${m.subject} ${m.text}`)).at(-1), `a mail with ${String(what)}`, 60_000, 300);

  it("she fills in one form for all of them, on a phone", async () => {
    anna = await visitor("anna");
    await anna.goes("join");
    await anna.press("Several of us");
    const { main } = anna;
    for (const [n, first, born] of [[0, "Mia", "4.5.2017"], [1, "Tom", "9.9.2018"], [2, "Anna", "3.2.1986"]] as const) {
      // Who fills it in stands below the children, and may join as well.
      if (n === 2) await main.getByText("I join too").click();
      await main.getByLabel("First name").nth(n).fill(first);
      await main.getByLabel("Last name").nth(n).fill("Berg");
      await main.getByLabel("Birthday").nth(n).fill(born);
    }
    for (const [label, value] of [["Street and number", "Bachweg 2"], ["Postcode", "99999"], ["Town", "Exampletown"], ["Mail address", mail()]] as const) await anna.fill(label, value);
    await main.getByText(/I am the parent of/).click();
    await anna.press(/Go on$/);
    await anna.reads("Which departments?");
    // Each of the three has a list of their own.
    for (const label of await main.locator("label", { hasText: "Swimming" }).filter({ visible: true }).all()) await label.click();
    await anna.press(/Go on$/);
    await anna.reads("How do you want to pay?");
    await main.getByText("By transfer").first().click();
    for (const no of await main.getByRole("button", { name: "No", exact: true }).all()) await no.click();
    await anna.press(/Send the application$/);
    await anna.reads("It has arrived");
    await mailWith(/./);
  });

  it("the office finds it on its desk, and types nothing again", async () => {
    lena = await staff("secretary");
    await lena.goes("applications");
    await lena.reads("Anna Berg");
    await lena.press(/Anna Berg/);
    await lena.reads("Mia");
    await lena.press(/Take in$/);
    await lena.reads("are members");
    const members = await co.rows("members");
    expect(members).toHaveLength(3);
    expect(await co.rows("department_members")).toHaveLength(3);
  });

  it("she signs in by a link and says that the two are her children, which is not enough yet", async () => {
    await anna.goes("");
    await anna.fill("Mail address", mail());
    await anna.press("Send me the link");
    await anna.reads("Look into your mail");
    const link = /https?:\/\/\S+#[A-Za-z0-9_-]{20,}/.exec((await mailWith(/#[A-Za-z0-9_-]{20,}/)).text)![0];
    await anna.page.goto(link);
    await anna.press("Yes, I am");
    await anna.reads("We are still checking that you are a parent of Mia Berg and Tom Berg.");
    await expect.poll(async () => (await co.rows("guardian_links")).map((l) => [l["state"], l["proved_at"] !== null]), { timeout: 20_000 }).toEqual([["waiting", true], ["waiting", true]]);
  });

  it("the office knows them both, and from then on the child stands on her page", async () => {
    const mia = await co.find("people", (p) => p["first_name"] === "Mia");
    const member = await co.find("members", (m) => String(m["person_id"]) === String(mia["id"]));
    await lena.goes(`member/${String(member["id"])}`);
    await lena.press("Yes, I have checked it");
    await expect.poll(async () => (await co.rows("guardian_links")).map((l) => l["state"]).sort(), { timeout: 20_000 }).toEqual(["active", "waiting"]);
    await anna.page.reload();
    await anna.reads("Your family");
    await anna.reads(/Mia[^A-Z]*Swimming/);
  });
});
