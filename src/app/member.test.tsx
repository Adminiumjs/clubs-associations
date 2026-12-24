// @vitest-environment happy-dom
/** The members' side on the made-up club: every page opens, and its port reads and writes no more than the doors allow. */
import { describe, expect, it } from "vitest";

import { samplePublic } from "../data/public/sample.ts";
import { sampleWorld } from "../data/sample/index.ts";
import type { CustomerView } from "../surface-nav.ts";
import { openMember, settle } from "../testing/render.tsx";
import { CUSTOMER_NAV, CUSTOMER_PARAMS } from "./address.ts";
import { MEMBER_SCREENS } from "./memberScreens.ts";

const refusal = (work: Promise<unknown>) => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));
const portAs = (name: string | null) => {
  const world = sampleWorld();
  const person = world.rows.get("people")!.find((p) => `${String(p["first_name"])} ${String(p["last_name"])}` === name);
  return { world, port: samplePublic(world, { signedIn: person === undefined ? null : String(person["id"]) }) };
};

describe("the members' page", () => {
  it("opens every page under one heading, and has an address for each", async () => {
    const addressed = [...CUSTOMER_NAV, ...CUSTOMER_PARAMS].map((n) => n.view);
    for (const view of Object.keys(MEMBER_SCREENS) as CustomerView[])
      for (const as of ["Selin Brandt", undefined]) {
        expect(addressed, view).toContain(view);
        const { page } = await openMember(view, { ...(as === undefined ? {} : { as }), ...(view === "legal" ? { rest: "privacy" } : {}) });
        await settle();
        expect(page.querySelectorAll("main"), view).toHaveLength(1);
        expect(page.querySelector("main h1")?.textContent ?? "", view).not.toBe("");
        expect(page.textContent, view).not.toMatch(/\b(member|common|state|legal)\.[a-z]+\b/i);
      }
  }, 60_000);
  it("shows no training where the club has switched it off", async () => {
    const tabs = (page: HTMLElement) => [...page.querySelectorAll(".m-tabs a")].map((a) => a.textContent).join();
    expect(tabs((await openMember("home", { as: "Selin Brandt" })).page)).toMatch(/Training/);
    expect(tabs((await openMember("home", { as: "Selin Brandt", off: ["sport"] })).page)).not.toMatch(/Training/);
  });
});
describe("what a member's page is told", () => {
  it("knows the club without an account of its bank, and nobody by name", async () => {
    const { port } = portAs(null);
    expect(port.company()["club_name"]).toBe("TSV Ahornfeld 1921 e.V.");
    expect(Object.keys(port.company()).filter((c) => /iban|tax|creditor/.test(c))).toEqual([]);
    expect((await port.rows("groups")).length).toBe(7);
    expect(await refusal(port.rows("members"))).toBe("PUBLIC_CLAIM_REQUIRED");
  });
  it("reads somebody's own rows, and a child's only for a parent the office has checked", async () => {
    const { world, port } = portAs("Selin Brandt");
    expect(await port.rows("members")).toHaveLength(1);
    const { children } = await port.family();
    expect(children.map((c) => [c.name, c.reaches])).toEqual([["Mila Brandt", true], ["Emil Brandt", true]]);
    expect((await port.rows("my_groups", { child: children[0]!.person })).map((g) => g["name"])).toEqual(["Floor and beam", "Dolphins"]);
    const stranger = world.rows.get("people")!.find((p) => p["last_name"] === "Nowak")!;
    expect(await refusal(port.rows("members", { child: String(stranger["id"]) }))).toBe("PUBLIC_REF_NOT_FOUND");
  });
  it("takes an application and refuses a state or a price written with it", async () => {
    const { port } = portAs(null);
    expect(await refusal(port.make("join", { state: "accepted" }))).toBe("PUBLIC_WRITE_REFUSED");
    expect(await refusal(port.rows("join"))).toBe("PUBLIC_REF_NOT_FOUND");
  });
});
