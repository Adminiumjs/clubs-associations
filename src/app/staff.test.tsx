// @vitest-environment happy-dom
/** Each person's first screen, what is said to somebody who opens one that is not theirs, and a menu that agrees with the roles. */
import { describe, expect, it } from "vitest";

import { TEAM } from "../data/sample/team.ts";
import { BOOK, GIFTS } from "../manifest/parts.ts";
import { ROLES } from "../manifest/roles.ts";
import { menuOf, OPENS } from "../staff/nav.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import type { StaffRole } from "../staff/port.ts";
import { openStaff } from "../testing/render.tsx";
import { STAFF_SCREENS } from "./staffScreens.ts";

const heading = (page: HTMLElement) => page.querySelector("main h1")?.textContent ?? "";
const VIEWS = Object.keys(STAFF_SCREENS) as StaffView[];

describe("the staff side on the made-up club", () => {
  it("opens every screen for whoever may open it, each under a heading", async () => {
    const holds = new Map(TEAM.map((p) => [p.role as string, p.key]));
    for (const view of VIEWS)
      for (const role of OPENS[view]) {
        const { page } = await openStaff(view, { as: holds.get(role)!, rest: "1" });
        expect(heading(page), `${view} ${role}`).not.toBe("");
        expect(page.querySelectorAll("main"), view).toHaveLength(1);
        expect(page.textContent, view).not.toMatch(/\b(nav|common|role)\.[a-z]/);
      }
  }, 240_000);
  it("shows a trainer training and nothing of the office", async () => {
    const { page } = await openStaff("training", { as: "tobias" });
    const menu = [...page.querySelectorAll("header nav a, header nav button")].map((a) => a.textContent);
    expect(menu.join()).not.toMatch(/Members|Money|Bank|Settings/);
  });
  it("speaks German where the words are written, and never shows a key", async () => {
    const { page } = await openStaff("today", { as: "lena", locale: "de-DE" });
    expect(page.textContent).not.toMatch(/\b(nav|common|role)\.[a-z]/);
  });
});
describe("the menu", () => {
  const roles = ROLES as unknown as { key: StaffRole; permissions: string[] }[];
  const staffNav = SURFACE_NAV.filter((n) => n.side === "staff") as readonly { view: StaffView; requires?: string }[];
  const every = { has: () => true };
  it("has a screen for every entry of Adminium's sidebar and of the app's own menu", () => {
    for (const { view } of staffNav) expect(VIEWS).toContain(view);
    for (const { key } of roles) {
      const { bar, more } = menuOf([key], every);
      expect(bar.length, key).toBeGreaterThan(0);
      for (const { view } of [...bar, ...more]) expect(OPENS[view], `${key} ${view}`).toContain(key);
    }
  });
  it("speaks to the board in its own few words, and leaves out a part that is switched off", () => {
    expect(menuOf(["board"], every).bar.map((i) => i.label)).toEqual(["nav.today", "nav.members", "nav.money", "nav.meetings", "nav.figures"]);
    expect(menuOf(["treasurer"], { has: (part) => part !== BOOK && part !== GIFTS }).bar.map((i) => i.view)).toEqual(["today", "fees", "bank", "behind"]);
  });
  it("offers the settings to nobody who can't open them, but for whoever sets the club up", () => {
    const { requires } = staffNav.find((n) => n.view === "settings")!;
    expect(roles.filter((r) => r.permissions.includes(requires!)).map((r) => r.key).sort()).toEqual([...OPENS.settings, "set-up"].sort());
  });
  it("asks in Adminium's sidebar for what whoever opens it may read", () => {
    for (const { view, requires } of staffNav)
      if (requires !== undefined && !requires.startsWith("app:")) expect(roles.some((r) => OPENS[view].includes(r.key) && r.permissions.includes(requires)), view).toBe(true);
  });
});
