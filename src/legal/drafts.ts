/**
 * DRAFTS OF THE LEGAL TEXTS A CLUB HAS TO WRITE. NOT LEGAL ADVICE. The board copies one into
 * Admin, Legal texts, changes it to what the club really does, and has it read before it is published. The app never
 * publishes one, and no member sees one. `{hole}` is filled from the club's settings; a bracket `[…]` is for the board.
 */
import { ARABIC } from "./drafts/ar.ts";
import { CZECH } from "./drafts/cs.ts";
import { DANISH } from "./drafts/da.ts";
import { GERMAN } from "./drafts/de.ts";
import { ENGLISH } from "./drafts/en.ts";
import { FRENCH } from "./drafts/fr.ts";
import { SIMPLIFIED_CHINESE } from "./drafts/zh-cn.ts";
import { TRADITIONAL_CHINESE } from "./drafts/zh-tw.ts";

export type DraftKind = "legal_notice" | "privacy" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
/** Written once in `drafts/en.ts`; the other languages follow it, one file each. */
export const DRAFTS: readonly Draft[] = [...ENGLISH, ...GERMAN, ...FRENCH, ...DANISH, ...CZECH, ...ARABIC, ...SIMPLIFIED_CHINESE, ...TRADITIONAL_CHINESE];
/** A draft with the club's own details in it. What the settings do not hold yet stays an empty bracket for the board, in any language. */
export const fillDraft = (draft: Draft, settings: Record<string, unknown>): string =>
  draft.body.replace(/\{(\w+)\}/g, (_, column: string) => (typeof settings[column] === "string" && settings[column] !== "" ? settings[column] : "[…]"));
