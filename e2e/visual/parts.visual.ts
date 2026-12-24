/** Every shared part on one page, and each stub of a screen in its frame: swept in light and dark, English, German and Arabic, on a phone and a desk. */
import { expect, test } from "@playwright/test";

import { drawn, listen, sound, viewport, type Scheme, type Size } from "./look.ts";

const LOOKS = [["light", "en-US"], ["dark", "en-US"], ["light", "de-DE"], ["dark", "de-DE"], ["light", "ar-EG"], ["dark", "ar-EG"]] as const satisfies readonly (readonly [Scheme, string])[];
for (const [scheme, lang] of LOOKS)
  for (const size of ["desk", "phone"] as const satisfies readonly Size[])
    test(`the shared parts, ${scheme}, ${lang}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport(size));
      await page.goto(`/?parts&theme=${scheme}&lang=${lang}`);
      await drawn(page);
      await sound(page, said);
      await expect(page.locator("[dir]").first()).toHaveAttribute("dir", lang === "ar-EG" ? "rtl" : "ltr");
      await page.screenshot({ path: `test-results/parts/${scheme}-${lang}-${size}.png`, fullPage: true });
    });

const STAFF = {
  petra: ["/today", "/members", "/runs", "/meetings", "/figures", "/settings", "/year"],
  murat: ["/today", "/fees", "/bank", "/bank-file/1", "/returned/1", "/behind", "/gifts", "/book"],
  lena: ["/members", "/applications", "/minutes/1"],
  tobias: ["/training"],
  ines: ["/department", "/duties"],
  goran: ["/certificates"],
  ruth: ["/audit"],
  nils: ["/set-up", "/import"],
} as const;
for (const [who, paths] of Object.entries(STAFF))
  for (const size of ["desk", "phone"] as const)
    test(`the frame as ${who}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await page.setViewportSize(viewport(size));
      for (const path of paths) {
        await page.goto(`${path}?side=staff&as=${who}`);
        await drawn(page);
        await expect(page.locator("main h1")).toHaveCount(1);
        await sound(page, said);
      }
    });
test("the members' page, phone", async ({ page }) => {
  const said = listen(page);
  await page.setViewportSize(viewport("phone"));
  for (const path of ["/", "/join", "/owe", "/account", "/training", "/meeting", "/hours", "/legal/privacy"]) {
    await page.goto(path);
    await drawn(page);
    await sound(page, said);
  }
});
