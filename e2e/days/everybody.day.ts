/** Everybody who works for a club of 240 opens each page they have: nothing on it is refused to them, and nothing is missing. */
import { describe, expect, it } from "vitest";

import { OPENS } from "../../src/staff/nav.ts";
import type { StaffRole } from "../../src/staff/port.ts";
import { ok, type StaffKey } from "../../src/testing/club.ts";
import { SURFACE_NAV, SURFACE_PARAMS, type StaffView } from "../../src/surface-nav.ts";
import { peopleOf, why, type Somebody } from "./people.ts";

const WHO: readonly (readonly [StaffKey, StaffRole])[] = [["board", "board"], ["treasurer", "treasurer"], ["secretary", "secretary"], ["head", "head"], ["trainer", "trainer"], ["child", "child-protection"], ["auditor", "auditor"], ["setup", "set-up"]];
/** The table whose row an address ends with, and which row: one with something on it. */
const ROW: Partial<Record<StaffView, readonly [table: string, state?: string]>> = {
  member: ["members"], household: ["households"], application: ["applications"], run: ["fee_runs"], returned: ["debit_lines", "returned"], bankfile: ["debit_files", "booked"],
  meeting: ["meetings", "planned"], meetingday: ["meetings", "planned"], minutes: ["meetings", "signed"],
};
const pathOf = (view: StaffView): string => (SURFACE_NAV.find((e) => e.view === view && e.side === "staff") ?? SURFACE_PARAMS.find((e) => e.view === view && e.side === "staff"))!.path;

describe.skipIf(why !== null)("a club of 240, and each of those who work for it", () => {
  const { co, staff, refused } = peopleOf("office", { bare: true, page: true });
  const row = new Map<StaffView, string>();

  it("the made-up club is there, with everybody's group, department and year", async () => {
    ok(await co.root.post("/api/v1/apps/clubs/sample-data"));
    await co.until(async () => ((ok(await co.root.get<{ loaded: boolean }>("/api/v1/apps/clubs/sample-data")).loaded && (await co.rows("entries")).length > 80) || null), "the made-up club", 280_000, 2_000);
    for (const [view, [table, state]] of Object.entries(ROW) as [StaffView, readonly [string, string?]][]) {
      const all = await co.rows(table);
      row.set(view, String((all.find((r) => state === undefined || r["state"] === state) ?? all[0]!)["id"]));
    }
    for (const g of await co.rows("groups")) await co.make("group_staff", { group_id: g["id"], user_id: co.staff.trainer.id });
    for (const d of await co.rows("departments")) await co.make("department_staff", { department_id: d["id"], user_id: co.staff.head.id });
    for (const y of await co.rows("book_years")) await co.make("auditors", { year_id: y["id"], user_id: co.staff.auditor.id });
  });

  for (const [who, role] of WHO)
    it(`${who}: every page opens`, async () => {
      const somebody: Somebody = await staff(who);
      for (const view of (Object.keys(OPENS) as StaffView[]).filter((v) => OPENS[v].includes(role))) {
        const id = row.get(view);
        // Nobody opens fifteen pages in as many seconds, and Adminium counts questions by the minute.
        await co.later(co.now() + 61_000);
        await somebody.goes(`${pathOf(view)}${id === undefined ? "" : `/${id}`}`);
        await somebody.page.waitForLoadState("networkidle");
        await somebody.reads(/^(?!.*One moment…)/);
        const text = await somebody.text();
        expect(text, `${who}, ${view}`).not.toMatch(/could not be loaded|may not do this|not here any ?more/);
        expect(text.length, `${who}, ${view}: ${text}`).toBeGreaterThan(20);
      }
      // Who may sign in with which address is told to nobody but Adminium's own administrators, and the page does without it.
      expect(refused.splice(0).filter((r) => !r.includes("/api/v1/users?"))).toEqual([]);
    });
});
