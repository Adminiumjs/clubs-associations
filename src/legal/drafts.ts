/**
 * DRAFTS OF THE LEGAL TEXTS A CLUB HAS TO WRITE. NOT LEGAL ADVICE. The board copies one into
 * Admin, Legal texts, changes it to what the club really does, and has it read before it is published. The app never
 * publishes one, and no member sees one. `{hole}` is filled from the club's settings; a bracket `[…]` is for the board.
 */
import { ENGLISH } from "./drafts/en.ts";

export type DraftKind = "legal_notice" | "privacy" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
export { SAMPLE_LINE } from "./drafts/en.ts";
/** Written once in `drafts/en.ts`; the other languages follow it, one file each. */
export const DRAFTS: readonly Draft[] = [...ENGLISH];
/** A draft with the club's own details in it. What the settings do not hold yet stays a bracket for the board. */
export const fillDraft = (draft: Draft, settings: Record<string, unknown>): string =>
  draft.body.replace(/\{(\w+)\}/g, (_, column: string) => (typeof settings[column] === "string" && settings[column] !== "" ? settings[column] : `[${column.replaceAll("_", " ")}]`));
