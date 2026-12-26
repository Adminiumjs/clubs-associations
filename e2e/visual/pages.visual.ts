/**
 * The pages themselves, on the made-up club: what a member walks through, in each of the club's looks and in the example skin;
 * and the pages of the office, the money, the meeting, the book and the sport. Every picture is of the same minute of the same day.
 */
import { fileURLToPath } from "node:url";

import { expect, test, type Page } from "@playwright/test";

import { drawn, holdClock, listen, sound, viewport, type Scheme, type Size } from "./look.ts";

type Rows = Record<string, unknown>[];
interface World { rows: Map<string, Rows> }
type Fits = Record<string, string>;
/** What stands in a row of the made-up club: the club is asked for it, so no test knows a number. */
async function ask(page: Page, table: string, fits: Fits, column = "id"): Promise<string> {
  return page.evaluate(([ref, want, take]) => {
    const { world } = window as unknown as { world: World };
    const row = world.rows.get(ref)!.find((r) => Object.entries(want).every(([k, v]) => String(r[k]).startsWith(v)));
    if (row === undefined) throw new Error(`no ${ref} with ${JSON.stringify(want)}`);
    return String(row[take]);
  }, [table, fits, column] as const);
}
/** The club wears this look from the first moment, as if somebody had picked it in its settings. */
const wear = (page: Page, look: string) =>
  page.addInitScript((name) => {
    let kept: World | undefined;
    Object.defineProperty(window, "world", { get: () => kept, set: (world: World) => { kept = world; world.rows.get("settings")![0]!["page_look"] = name; } });
  }, look);
async function picture(page: Page, name: string, said: readonly string[]): Promise<void> {
  await drawn(page);
  await sound(page, said);
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
}
const main = (page: Page) => page.getByRole("main");
const press = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name }).first().click();

/** Who opens which page, and what it says there. */
const MEMBER: readonly (readonly [name: string, as: string, path: string, says: string | RegExp])[] = [
  ["home", "Selin Brandt", "", "Your family"],
  ["owe", "Irina Petrov", "owe", "€132.00"],
  ["account", "Dirk Naumann", "account", "Dirk"],
  ["training", "Selin Brandt", "training", "Dolphins"],
  ["meeting", "Dirk Naumann", "meeting", "General meeting"],
  ["hours", "Dirk Naumann", "hours", /[Hh]ours/],
  ["papers", "Selin Brandt", "papers", /[Pp]roof|[Pp]aper/],
  ["leave", "Selin Brandt", "leave", /notice/i],
];
/** Each page on a phone and on a desk, in light and in dark, and in each look: four pictures that hold every one of them. */
const LOOKS = [["jersey", "light", "phone"], ["soft", "dark", "phone"], ["poster", "light", "desk"], ["pennant", "light", "phone"]] as const satisfies readonly (readonly [string, Scheme, Size])[];
const open = (path: string, look: string, as?: string) => `/${path}?${new URLSearchParams({ ...(as === undefined ? {} : { as }), ...(look === "pennant" ? { wear: look } : {}) }).toString()}`;
for (const [look, colorScheme, size] of LOOKS)
  test.describe(() => {
    test.use({ locale: "en-US", colorScheme, viewport: viewport(size) });
    test.beforeEach(async ({ page }) => {
      await holdClock(page);
      if (look === "soft" || look === "poster") await wear(page, look);
      // A built app holds no skins: Adminium hands them out, and here the folder does.
      if (look === "pennant") await page.route("**/skins/pennant/**", (route) => route.fulfill({ path: fileURLToPath(new URL(`../..${new URL(route.request().url()).pathname}`, import.meta.url)) }));
    });
    for (const [name, as, path, says] of MEMBER)
      test(`member: ${name}, ${look}, ${colorScheme}, ${size}`, async ({ page }) => {
        const said = listen(page);
        await page.goto(open(path, look, as));
        await expect(main(page)).toContainText(says);
        await picture(page, `member-${name}-${look}`, said);
      });
    test(`member: joining, ${look}, ${colorScheme}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await page.goto(open("join", look));
      await drawn(page);
      await press(page, "Me");
      for (const [label, value] of [["First name", "Robin"], ["Last name", "Becker"], ["Birthday", "1989-08-02"], ["Street and number", "Ahornallee 8"], ["Postcode", "99999"], ["Town", "Ahornfeld"], ["Mail address", "robin.becker@example.com"]] as const)
        await main(page).getByLabel(label, { exact: true }).first().fill(value);
      await picture(page, `join-who-${look}`, said);
      await press(page, /Go on$/);
      await main(page).locator("label", { hasText: "Gymnastics" }).first().click();
      await picture(page, `join-departments-${look}`, said);
      await press(page, /Go on$/);
      await expect(main(page)).toContainText("How do you want to pay?");
      await picture(page, `join-pay-${look}`, said);
    });
  });

/** Whose page, under which address, and the row the address ends with. */
const STAFF: readonly (readonly [name: string, who: string, path: string, size: Size, row?: readonly [table: string, fits: Fits], before?: string])[] = [
  ["today", "petra", "today", "desk"],
  ["today", "murat", "today", "phone"],
  ["today", "lena", "today", "desk"],
  ["members", "lena", "members", "desk"],
  ["members", "lena", "members", "phone"],
  ["member", "lena", "member/", "desk", ["members", { number_seq: "1025" }]],
  ["household", "lena", "household/", "desk", ["households", { name: "Brandt" }]],
  ["application", "lena", "application/", "phone", ["applications", { state: "new" }]],
  ["certificates", "goran", "certificates", "desk"],
  ["settings", "petra", "settings", "desk"],
  ["settings-look", "petra", "settings/look", "phone"],
  ["set-up", "nils", "set-up", "desk"],
  ["fees", "murat", "fees", "desk"],
  ["runs", "murat", "runs", "phone"],
  ["run", "murat", "run/", "desk", ["fee_runs", {}]],
  ["bank", "murat", "bank", "desk"],
  ["bank-file", "murat", "bank-file/", "phone", ["debit_files", { state: "booked" }]],
  ["returned", "murat", "returned/", "desk", ["debit_lines", { state: "returned" }]],
  ["behind", "murat", "behind", "desk"],
  ["behind", "petra", "behind", "phone"],
  ["meetings", "lena", "meetings", "desk"],
  ["meeting", "lena", "meeting/", "desk", ["meetings", { state: "planned" }]],
  ["meeting-day", "lena", "meeting-day/", "phone", ["meetings", { state: "planned" }]],
  ["minutes", "lena", "minutes/", "desk", ["meetings", { state: "signed" }]],
  ["gifts", "murat", "gifts", "desk"],
  ["receipt", "murat", "gifts/", "desk", ["receipts", { state: "issued" }], "p-"],
  ["book", "murat", "book", "desk"],
  ["book", "murat", "book", "phone"],
  ["month", "murat", "book/month-2027-01", "desk"],
  ["year", "petra", "year", "desk"],
  ["audit", "ruth", "audit", "desk"],
  ["audit", "ruth", "audit", "phone"],
  ["department", "ines", "department", "desk"],
  ["training", "tobias", "training", "phone"],
  ["training-list", "tobias", "training/", "phone", ["trainings", { starts_at: "2027-03-02" }]],
  ["duties", "ines", "duties", "desk"],
  ["figures", "petra", "figures", "desk"],
];
STAFF.forEach(([name, who, path, size, row, before = ""], i) =>
  test.describe(() => {
    test.use({ locale: "en-US", colorScheme: i % 3 === 2 ? "dark" : "light", viewport: viewport(size) });
    test(`staff: ${name} as ${who}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await holdClock(page);
      let id = "";
      if (row !== undefined) {
        await page.goto(`/today?side=staff&as=${who}`);
        await drawn(page);
        id = `${before}${await ask(page, row[0], row[1])}`;
      }
      await page.goto(`/${path}${id}?side=staff&as=${who}`);
      await drawn(page);
      await expect(main(page).locator("h1")).toHaveCount(1);
      await expect(main(page)).not.toContainText(/not here any ?more/);
      await picture(page, `staff-${name}-${who}-${size}`, said);
    });
  }),
);

test.describe("a narrow window", () => {
  /** All of an element inside the window, and nothing lying over its middle. */
  const free = (page: Page) =>
    page.evaluate(() => {
      const el = document.activeElement!;
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.bottom - 4);
      return { what: (el.textContent ?? "").trim().slice(0, 40), free: box.bottom <= window.innerHeight + 1 && (top === el || el.contains(top) || (top?.contains(el) ?? false)) };
    });
  for (const width of [1366, 1200, 1024, 920])
    test(`frame: the bar of whoever sets the club up holds their own name at ${String(width)}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await holdClock(page);
      await page.addInitScript(() => {
        let kept: World | undefined;
        Object.defineProperty(window, "world", { get: () => kept, set: (world: World) => { kept = world; Object.assign(world.rows.get("settings")![0]!, { short_name: null, club_name: "Turn- und Sportverein Ahornfeld von 1921 e.V." }); } });
      });
      await page.goto("/set-up?side=staff&as=nils,petra,murat,lena,ines,goran");
      await drawn(page);
      const me = await page.locator("header.top .me").boundingBox();
      expect(me!.x + me!.width).toBeLessThanOrEqual(width);
      await page.locator("header.top nav").getByRole("button", { name: "More" }).click();
      const menu = await page.locator("header.top .menu").boundingBox();
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(width);
      expect(await page.locator("header.top .menu a").count()).toBeGreaterThan(1);
    });
  test("frame: what the keyboard goes to on a phone is never behind the bar", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await holdClock(page);
    for (const path of ["", "training", "account"]) {
      await page.goto(`/${path}?as=Selin+Brandt`);
      await drawn(page);
      for (let i = 0; i < 30; i += 1) {
        await page.keyboard.press("Tab");
        const at = await free(page);
        // Past the last one the keyboard is with the browser.
        if (await page.evaluate(() => document.activeElement === document.body)) break;
        expect.soft(at.free, `${path}: ${at.what}`).toBe(true);
      }
    }
  });
});
