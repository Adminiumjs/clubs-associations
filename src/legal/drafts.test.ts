import { parse } from "@adminiumjs/legal-kit";
import { describe, expect, it } from "vitest";

import { LANGUAGES } from "../i18n/languages.ts";
import { TABLES } from "../manifest/tables.ts";
import { DRAFTS, fillDraft } from "./drafts.ts";

const columns = TABLES.find((t) => t.ref === "settings")!.columns.map((c) => c.ref);
describe("the drafts of the legal texts", () => {
  it.each(LANGUAGES)("%s: one of each kind, and each says first that nobody has checked it", (language) => {
    const own = DRAFTS.filter((d) => d.language === language);
    expect(own.map((d) => d.kind)).toEqual(["legal_notice", "privacy", "accessibility"]);
    const first = own.map((d) => d.body.split("\n")[0]);
    expect(new Set(first).size).toBe(1);
    expect(first[0]).toMatch(/^(SAMPLE|MUSTER|EXEMPLE|EKSEMPEL|VZOR|نموذج|样本|範本)/);
  });
  it("is there in no language the app does not speak", () => expect(DRAFTS).toHaveLength(LANGUAGES.length * 3));
  it("every hole is a column of the settings, and one that is empty is left for the board", () => {
    for (const d of DRAFTS) {
      for (const [, column] of d.body.matchAll(/\{(\w+)\}/g)) expect(columns).toContain(column);
      expect(fillDraft(d, {})).not.toMatch(/[{}]/);
      expect(fillDraft(d, {})).toContain("[…]");
      expect(fillDraft(d, { club_name: "SV Example" })).toContain("SV Example");
    }
  });
  it("reads as headings, paragraphs and lists", () => {
    for (const d of DRAFTS) expect(new Set(parse(d.body).map((b) => b.kind)), d.language).toEqual(new Set(d.kind === "privacy" ? ["heading", "para", "list"] : ["heading", "para"]));
  });
});
