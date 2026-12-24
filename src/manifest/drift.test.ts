/** `manifest.json` is what the modules beside this file say: `npm run manifest` writes it. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { manifestText } from "./build.ts";
import { MAIL_WORDS } from "../manifest-words/words.ts";
import { OUTBOX } from "./outbox.ts";
import { PUBLIC_ACCESS } from "./public.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

const manifest = JSON.parse(manifestText()) as Record<string, unknown>;

describe("the manifest", () => {
  it("is up to date", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8")).toBe(manifestText());
  });
  it("keeps to what Adminium takes at once: 8 issues, 96 producers, 32 rules", () => {
    expect((manifest["issues"] as unknown[]).length).toBeLessThanOrEqual(8);
    expect(OUTBOX.producers.length).toBeLessThanOrEqual(96);
    expect((manifest["automations"] as unknown[]).length).toBeLessThanOrEqual(32);
  });
  it("says every mail and text in English", () => {
    expect(Object.entries(MAIL_WORDS["en-US"]).filter(([, words]) => (words ?? "").trim() === "")).toEqual([]);
  });
  it("shows a trainer no sum of money, no address and no account", () => {
    const role = ROLES.find((r) => r.key === "trainer")!;
    const limits = role.limits as unknown as Record<string, { readable?: string[] }>;
    for (const table of TABLES) {
      if (!role.permissions.includes(`table:@${table.ref}:read`)) continue;
      const readable = limits[table.ref]?.readable;
      for (const column of table.columns.filter((c) => c.type === "money" || /iban|street|zip|email|sign_in/.test(c.ref)))
        expect(readable !== undefined && !readable.includes(column.ref), `${table.ref}.${column.ref}`).toBe(true);
    }
  });
  it("asks for no personal column at a door a parent reads for a child: Adminium refuses the whole row then", () => {
    for (const door of PUBLIC_ACCESS.filter((d) => d["guardian"] !== undefined))
      for (const column of TABLES.find((t) => t.ref === door["table"])!.columns.filter((c) => (door["select"] as string[]).includes(c.ref))) {
        const says = column.rules?.["personal"];
        expect(says === false || (says === undefined && !/birth|phone|email|street|zip|town/.test(column.ref)), `${String(door["table"])}.${column.ref}`).toBe(true);
      }
  });
});
