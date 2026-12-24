import { parse } from "@adminiumjs/legal-kit";
import { describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables.ts";
import { DRAFTS, fillDraft, SAMPLE_LINE } from "./drafts.ts";

const columns = TABLES.find((t) => t.ref === "settings")!.columns.map((c) => c.ref);
describe("the drafts of the legal texts", () => {
  it("there is one of each kind, and each says first that nobody has checked it", () => {
    expect(DRAFTS.map((d) => d.kind)).toEqual(["legal_notice", "privacy", "accessibility"]);
    for (const d of DRAFTS) expect(d.body.startsWith(SAMPLE_LINE)).toBe(true);
  });
  it("every hole is a column of the settings, and one that is empty is left for the board", () => {
    for (const d of DRAFTS) {
      for (const [, column] of d.body.matchAll(/\{(\w+)\}/g)) expect(columns).toContain(column);
      expect(fillDraft(d, {})).not.toMatch(/[{}]/);
    }
    expect(fillDraft(DRAFTS[0]!, { club_name: "SV Example" })).toMatch(/^SV Example$/m);
    expect(fillDraft(DRAFTS[0]!, { club_name: "SV Example" })).toContain("[street]");
  });
  it("reads as headings, paragraphs and lists", () => {
    const kinds = DRAFTS.flatMap((d) => parse(d.body)).map((b) => b.kind);
    expect(new Set(kinds)).toEqual(new Set(["heading", "para", "list"]));
  });
});
