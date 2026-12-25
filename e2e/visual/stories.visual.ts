/**
 * Every story of the demo, played to its end with a mouse as a visitor would, on a phone and a desk, on three different days
 * of a year: Christmas in Berlin, a day in summer in Auckland, and a leap day in Los Angeles. The club keeps its own time.
 */
import { expect, test, type Page } from "@playwright/test";

import { demo, drawn, listen, sound, viewport } from "./look.ts";

const DAYS = [["2026-12-25", "Europe/Berlin"], ["2027-07-14", "Pacific/Auckland"], ["2028-02-29", "America/Los_Angeles"]] as const;
const main = (page: Page) => page.getByRole("main");
const sheet = (page: Page) => page.getByRole("dialog");
const strip = (page: Page) => page.locator(".dm-strip");
const press = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name }).first().click();
const says = async (page: Page, ...texts: (string | RegExp)[]) => { for (const text of texts) await expect(main(page)).toContainText(text); };
const isDone = (page: Page) => expect(strip(page).locator(".dm-text .icon, .dm-text > svg").first()).toBeVisible({ timeout: 15_000 });
/** The step on show is done, and the button for the next one is there. */
async function next(page: Page): Promise<void> {
  await isDone(page);
  await strip(page).getByRole("button", { name: "Next step" }).click();
  await drawn(page);
}

async function milaStaysHome(page: Page): Promise<void> {
  await press(page, /^Mila can't come on Tue/);
  await press(page, "Tell the trainer");
}
/** One child is not there, and the others are ticked already. */
async function tickAndFinish(page: Page): Promise<void> {
  await says(page, "can't come");
  await main(page).locator("label", { hasText: "Juna Busch" }).click();
  await press(page, /^Done: 12 are here/);
}
const tryAgain = async (page: Page) => {
  await press(page, /^Try again on/);
  await says(page, "We try again on");
};
const inviteAll = async (page: Page) => {
  await press(page, /Invite \d+ people/);
  await says(page, "people were invited on");
};
const PLAY: Record<string, ((page: Page) => Promise<void>)[]> = {
  round: [milaStaysHome, tickAndFinish, async (page) => { await press(page, /Take in$/); await says(page, "are members"); }, tryAgain, inviteAll],
  run: [
    async (page) => {
      await press(page, "That is right");
      await press(page, /Save 150 bills$/);
      await press(page, /Give it to a second person$/);
    },
    async (page) => {
      await press(page, /Announce to 150 payers$/);
      await sheet(page).getByRole("button", { name: "Yes, announce" }).click();
    },
    async (page) => says(page, "Brandt", "€"),
    async (page) => { await press(page, /Make the file$/); await says(page, "Nothing goes to the bank by itself."); },
  ],
  back: [tryAgain, async (page) => { await press(page, /Pay now$/); await says(page, "Paid on"); }, async (page) => says(page, "Irina Petrov", "Sven Lüders")],
  join: [
    async (page) => {
      await main(page).getByText(/^I am the parent of Kim/).click();
      await press(page, /Go on$/);
      await main(page).locator("label", { hasText: "Swimming" }).last().click();
      await press(page, "Go on");
      await main(page).getByText(/^The club may debit/).click();
      for (const no of await main(page).getByRole("button", { name: "No", exact: true }).all()) await no.click();
      await press(page, /Send the application$/);
    },
    async (page) => { await press(page, /Take in$/); await says(page, "Robin, Kim are members"); },
    (page) => press(page, "Yes, I am"),
    (page) => press(page, "Yes, I have checked it"),
    async (page) => says(page, "Kim", "Dolphins"),
  ],
  meeting: [
    inviteAll,
    async (page) => says(page, "Discharge of the board"),
    async (page) => {
      await main(page).getByLabel("Name or number").fill("Naumann");
      await main(page).getByRole("listitem").filter({ hasText: "Dirk Naumann" }).getByRole("button", { name: "Here", exact: true }).click();
      await says(page, "45");
    },
    async (page) => {
      for (const [what, n] of [["Yes", "40"], ["No", "1"], ["Abstained", "4"]] as const) await main(page).getByLabel(what, { exact: true }).fill(n);
      await press(page, /Write it down$/);
      await says(page, "of 41 said yes");
    },
    async (page) => {
      await press(page, "Both have signed: lock it");
      await sheet(page).getByRole("button", { name: "Lock it" }).click();
    },
  ],
  marks: [milaStaysHome, tickAndFinish, async (page) => says(page, "Juna Busch"), async (page) => says(page, "Juna Busch", "not here")],
  month: [
    async (page) => {
      for (let left = 9; left > 0; left -= 1) {
        const number = main(page).locator(".shirt .no").first();
        await expect(number).toHaveText(String(left));
        await main(page).locator(".next").first().click();
      }
      await says(page, "Everything has its place.");
    },
    async (page) => {
      await main(page).getByLabel("What came into the box?").fill("86.50");
      await main(page).getByLabel("What was it?").fill("Home game");
      await press(page, "Entry to games");
      await press(page, /Write it down$/);
      await says(page, "€300.80");
    },
    (page) => press(page, /Close January \d{4}$/),
  ],
  gift: [async (page) => { await press(page, /Issue it$/); await says(page, "-0003"); }, async (page) => says(page, "Dora Lang", "-0003")],
  audit: [async (page) => says(page, "One of 4 photos is missing"), async (page) => says(page, "In and out"), async (page) => says(page, "Ruth Seidel")],
  late: [
    async (page) => {
      await press(page, "Write down the decision");
      await sheet(page).getByRole("button", { name: "Save the decision" }).click();
      await expect(sheet(page)).toHaveCount(0);
    },
    async (page) => says(page, "What the board decided", "Kurt Behrens"),
  ],
};

for (const [id, steps] of Object.entries(PLAY))
  for (const [i, [day, timezoneId]] of DAYS.entries())
    for (const size of i === 0 ? (["desk", "phone"] as const) : i === 1 ? (["phone"] as const) : (["desk"] as const))
      test.describe(() => {
        test.use({ timezoneId });
        test(`${id}, played on ${day}, ${size}`, async ({ page }) => {
          test.setTimeout(120_000);
          const said = listen(page);
          await page.setViewportSize(viewport(size));
          await page.goto(demo(`?day=${day}&story=${id}`));
          await drawn(page);
          for (const [n, play] of steps.entries()) {
            await drawn(page);
            await play(page);
            if (n < steps.length - 1) await next(page);
          }
          await isDone(page);
          await sound(page, said);
          // And once more from the start: nothing of the first time is left.
          await strip(page).getByRole("button", { name: "Another story" }).click();
          await sheet(page).locator(`.dm-stories button[aria-current="true"]`).click();
          await drawn(page);
          await expect(strip(page).locator(".dm-dots .on")).toHaveCount(id === "audit" ? 1 : 0);
        });
      });
