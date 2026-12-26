/** The made-up club: rows Adminium would take, a file that is up to date, and nothing real in it. */
import { parseManifest, sampleBundleIssues, sampleBundleSchema } from "@adminiumjs/manifest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { num, type Row } from "../rows.ts";
import { buildSample, fileWorld, memoryRows, SAMPLE_FILE, sampleWorld } from "./index.ts";

const root = join(import.meta.dirname, "..", "..", "..");
const world = sampleWorld();
const rows = (ref: string): Row[] => world.rows.get(ref)!;

describe("the made-up club", () => {
  it("holds no row Adminium would refuse", () => expect(world.refused()).toEqual([]));
  it("has 240 members, each with a number of their own, and everybody's fee has a payer", () => {
    expect(rows("members")).toHaveLength(240);
    expect(new Set(rows("members").map((m) => m["number_seq"])).size).toBe(240);
    expect(rows("departments").map((d) => rows("department_members").filter((m) => m["department_id"] === d["id"]).length)).toEqual([58, 64, 52, 26]);
    const pays = new Map(rows("household_people").map((h) => [h["person_id"], rows("households").find((x) => x["id"] === h["household_id"])!["payer_id"]]));
    const payers = new Set(rows("members").map((m) => m["payer_id"] ?? pays.get(m["person_id"]) ?? m["person_id"]));
    // A hundred and fifty households, and a grandmother who pays for one child.
    expect(payers.size).toBe(151);
  });
  it("makes the trainings of the weeks ahead by itself", () => {
    const first = rows("trainings").filter((t) => t["state"] === "planned");
    expect(first.length).toBeGreaterThanOrEqual(7 * 5);
  });
});
describe("the file an operator adds", () => {
  const text = `${JSON.stringify(buildSample())}\n`;
  it("is up to date (npm run sample)", () => expect(readFileSync(join(root, SAMPLE_FILE), "utf8") === text).toBe(true));
  it("passes the checks Adminium runs before it adds it", () => expect(sampleBundleIssues(sampleBundleSchema.parse(JSON.parse(text)), parseManifest(JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"))))).toEqual([]));
  it("is small, and has no address outside example.com", () => {
    expect([...memoryRows().values()].reduce((n, list) => n + list.length, 0)).toBeLessThanOrEqual(2_500);
    for (const [mail] of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) expect(mail.endsWith("example.com"), mail).toBe(true);
    expect(num(memoryRows().get("settings")!.length)).toBe(1);
  });
  it("has no item of an old meeting that came in at the meeting", () => {
    expect([...new Set(sampleWorld().rows.get("agenda_items")!.map((i) => Number(i["late"])))]).toEqual([0]);
    // And it says so in the file: left out, Adminium would fill it in from the meeting.
    const items = (JSON.parse(text) as { tables: { ref: string; rows: Record<string, unknown>[] }[] }).tables.find((t) => t.ref === "agenda_items")!;
    expect(items.rows.every((i) => i["late"] === 0)).toBe(true);
  });
  it("says nothing about the club itself: no name, no account, no tax office, and nothing that would be kept with them", () => {
    expect(buildSample().tables.map((t) => t.ref)).not.toContain("settings");
    expect(text).not.toMatch(/"(settings_id|tax_\w+|iban_last4)"|Finanzamt|Kanzlei/);
    expect(fileWorld().rows.get("settings")).toEqual([]);
    expect(fileWorld().refused()).toEqual([]);
  });
});
