/**
 * The people of a club, each in a browser of their own on a real Adminium: those who work for it signed in with
 * their own role, the members as strangers with a mail address. A member and a trainer hold a phone. What a page complains
 * about fails the test.
 */
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, expect } from "vitest";

import { clubOn, DAY, HOUR, MINUTE, why, type Club, type ClubOptions, type StaffKey } from "../../src/testing/club.ts";
import type { Caller } from "../../src/testing/contract-harness.ts";
import type { FileName } from "../../src/testing/files.ts";

export { DAY, HOUR, MINUTE, why };
const SHOTS = new URL("../../test-results/days/", import.meta.url).pathname;
/**
 * What the browser itself writes when a server refuses what the page then explains, is too busy for a moment (the page asks
 * again), or when the line was cut: no fault of the page.
 */
const EXPECTED = /status of (4(01|03|04|09|22|29)|503)|ERR_INTERNET_DISCONNECTED/;

export interface Somebody {
  page: Page;
  /** The page's own part, without the frame around it. */
  main: Locator;
  press: (name: string | RegExp) => Promise<void>;
  fill: (label: string | RegExp, value: string) => Promise<void>;
  /** Waits until the page says this. */
  reads: (words: string | RegExp, timeout?: number) => Promise<void>;
  text: () => Promise<string>;
  /** To a page of their side, by its address. */
  goes: (path: string) => Promise<void>;
}
export function peopleOf(file: FileName, options: ClubOptions = {}) {
  const co: Club = clubOn("sqlite", file, options);
  let browser: Browser | null = null;
  const said: string[] = [];
  /** What the server said no to: told where a test fails, for whoever looks for the reason. */
  const refused: string[] = [];
  const open = new Map<string, { context: BrowserContext; somebody: Somebody }>();
  const enter = async (name: string, home: string, phone: boolean, caller?: Caller): Promise<Somebody> => {
    browser ??= await chromium.launch();
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 900 }, timezoneId: "Europe/Berlin", locale: "en-US", acceptDownloads: true, reducedMotion: "reduce" });
    if (caller !== undefined) await context.addCookies(cookiesOf(caller, co.base));
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("console", (m) => m.type() === "error" && !EXPECTED.test(m.text()) && said.push(`${name}: ${m.text()}`));
    page.on("pageerror", (e) => said.push(`${name}: ${e.message}`));
    page.on("response", (r) => { if (r.status() >= 400) refused.push(`${name}: ${String(r.status())} ${r.request().method()} ${decodeURIComponent(r.url().replace(co.base, ""))}`); });
    // A sheet stands inside the page's own part, or over it.
    const main = page.locator("body");
    const button = (label: string | RegExp) => main.getByRole("button", { name: label }).or(main.getByRole("link", { name: label })).filter({ visible: true }).first();
    const somebody: Somebody = {
      page, main,
      press: (label) => button(label).click(),
      fill: (label, value) => main.getByRole("textbox", { name: label }).filter({ visible: true }).first().fill(value),
      text: async () => (await page.locator("main").innerText()).replace(/\s+/g, " "),
      reads: async (words, timeout = 90_000) => {
        const fits = async () => { const now = await somebody.text().catch(() => ""); return typeof words === "string" ? now.includes(words) : words.test(now); };
        const until = Date.now() + timeout;
        while (!(await fits())) {
          if (Date.now() > until) throw new Error(`${name} never read ${String(words)} on ${page.url().replace(/#.*/, "")}, but: ${(await somebody.text().catch(() => "nothing")).slice(0, 1200)}`);
          await page.waitForTimeout(150);
        }
      },
      goes: async (path) => {
        await page.goto(`${co.base}${home}${path}`);
        await page.locator("main").waitFor();
      },
    };
    open.set(name, { context, somebody });
    await somebody.goes("");
    return somebody;
  };
  afterEach(async ({ task }) => {
    if (task.result?.state === "fail") {
      console.log(refused.join("\n"));
      mkdirSync(SHOTS, { recursive: true });
      for (const [name, { somebody }] of open) await somebody.page.screenshot({ path: `${SHOTS}${file}-${name}.png`, fullPage: true }).catch(() => undefined);
    }
    expect(said.splice(0), "said in a console").toEqual([]);
  });
  afterAll(async () => browser?.close());
  return {
    co, refused,
    /** Somebody who works there, on the staff side. */
    staff: (who: StaffKey, phone = false) => enter(who, "/apps/clubs/staff/", phone, co.staff[who].caller),
    /** A stranger on the club's page; `rehearses`: with the session that may try paying where no money moves. */
    visitor: (name: string, rehearses = false) => enter(name, "/apps/clubs/customer/", true, rehearses ? co.root : undefined),
    /** Time goes by; whoever was signed in for a day signs in again. */
    later: async (hours: number, ...again: StaffKey[]) => {
      await co.later(co.now() + hours * HOUR);
      for (const who of again) {
        await co.again(who);
        await open.get(who)?.context.addCookies(cookiesOf(co.staff[who].caller, co.base));
      }
    },
  };
}
function cookiesOf(caller: Caller, base: string) {
  const { cookie = "" } = caller.sessionHeaders("GET");
  return cookie.split("; ").map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), url: base }));
}
