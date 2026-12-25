/**
 * The demo as the website shows it: the build for the demo's own address, with no server behind it. How it opens, on a desk
 * and a phone, light and dark, in many languages and in each look; its sheets; and in a frame beside the website's card.
 * The stories are played in `stories.visual.ts`.
 */
import { expect, test, type Page } from "@playwright/test";

import { demo, drawn, holdClock, listen, sound, viewport, type Scheme, type Size } from "./look.ts";

const start = async (page: Page, more = ""): Promise<string[]> => {
  const said = listen(page);
  await holdClock(page);
  await page.goto(demo(`?day=2027-02-20${more}`));
  await page.locator(".dm-bar").waitFor();
  await drawn(page);
  return said;
};
const OPENS = [
  ["start", "desk", "light", "en-US"], ["start", "phone", "light", "en-US"], ["start-dark", "phone", "dark", "de-DE"], ["start-arabic", "phone", "light", "ar-EG"], ["start-french", "phone", "dark", "fr-FR"],
  ["start-danish", "desk", "dark", "da-DK"], ["start-czech", "phone", "light", "cs-CZ"], ["start-chinese", "phone", "light", "zh-CN"], ["start-taiwan", "tablet", "light", "zh-TW"],
] as const satisfies readonly (readonly [string, Size, Scheme, string])[];
for (const [name, size, colorScheme, locale] of OPENS)
  test.describe(() => {
    test.use({ locale, colorScheme, viewport: viewport(size) });
    test(`demo: ${name}, ${size}`, async ({ page }) => {
      const said = await start(page);
      await expect(page.locator(".dm-strip")).toBeVisible();
      await sound(page, said);
      await expect.soft(page).toHaveScreenshot(`demo-${name}-${size}.png`);
      for (const [n, sheet] of ["who", "stories", "look"].entries()) {
        await page.locator(".dm-bar button").nth(n).click();
        await page.getByRole("dialog").waitFor();
        await sound(page, said);
        if (locale === "en-US") await expect.soft(page).toHaveScreenshot(`demo-${sheet}-${size}.png`);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });
  });

/** Each story whose first page is worth a picture: the office on a desk, the members and the trainer on their phone. */
const SEEN = [["run", "desk", "light"], ["back", "desk", "dark"], ["meeting", "desk", "light"], ["month", "desk", "light"], ["audit", "desk", "dark"], ["gift", "phone", "light"], ["join", "phone", "dark"], ["marks", "phone", "light"], ["late", "phone", "dark"]] as const satisfies readonly (readonly [string, Size, Scheme])[];
for (const [story, size, colorScheme] of SEEN)
  test.describe(() => {
    test.use({ locale: "en-US", colorScheme, viewport: viewport(size) });
    test(`demo: the first page of ${story}, ${size}`, async ({ page }) => {
      const said = await start(page, `&story=${story}`);
      await sound(page, said);
      await expect.soft(page).toHaveScreenshot(`demo-story-${story}-${size}.png`);
    });
  });

for (const colorScheme of ["light", "dark"] as const)
  test.describe(() => {
    test.use({ locale: "en-US", colorScheme, viewport: viewport("phone") });
    test(`demo: the looks of the members' page, ${colorScheme}`, async ({ page }) => {
      const said = await start(page);
      for (const look of ["Soft", "Poster", "Pennant", "Jersey"]) {
        await page.locator(".dm-bar").getByRole("button", { name: "Look" }).click();
        await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${look}`) }).click();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await drawn(page);
        await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
        await sound(page, said);
        await expect.soft(page).toHaveScreenshot(`demo-look-${look.toLowerCase()}-${colorScheme}.png`);
      }
    });
  });
test.describe(() => {
  test.use({ locale: "en-US", viewport: viewport("desk") });
  test("demo: says so when a link would lead out of it", async ({ page }) => {
    const said = await start(page, "&story=back");
    await page.getByRole("main").getByRole("link", { name: "sven.lueders@example.com" }).click();
    await expect(page.getByText(/The demo stays here/)).toBeVisible();
    expect(page.url()).toContain("/demo/clubs/app/");
    await sound(page, said);
  });
  test("demo: answers the website's card from inside a frame", async ({ page }) => {
    const said = listen(page);
    await page.route("**/demo/clubs/", (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>card</title><body><iframe title="demo" src="/demo/clubs/app/?day=2027-02-20" style="width:390px;height:700px"></iframe><script>window.heard=[];addEventListener("message",e=>heard.push(e.data))</script>` }));
    await page.goto(demo().replace("app/", ""));
    const heard = (what: string) => page.evaluate((type) => (window as unknown as { heard: Record<string, unknown>[] }).heard.filter((m) => m["type"] === type).at(-1) ?? null, `adminium:demo:${what}`);
    const say = (message: Record<string, unknown>) => page.evaluate((m) => document.querySelector("iframe")!.contentWindow!.postMessage(m, location.origin), { dv: 1, ...message });
    await expect.poll(() => heard("hello")).toMatchObject({ appKey: "clubs" });
    await say({ type: "adminium:demo:init", locale: "de-DE", theme: "dark" });
    await expect.poll(() => heard("state")).toMatchObject({ screen: "home", persona: "member", locale: "de-DE", theme: "dark" });
    await say({ type: "adminium:demo:go", screen: "book" });
    await expect.poll(() => heard("state")).toMatchObject({ screen: "book", persona: "treasurer" });
    await say({ type: "adminium:demo:do", shortcut: "meeting" });
    await expect.poll(() => heard("state")).toMatchObject({ persona: "secretary" });
    await say({ type: "adminium:demo:reset" });
    await expect.poll(() => heard("state")).toMatchObject({ screen: "home", persona: "member" });
    expect(said).toEqual([]);
  });
});
