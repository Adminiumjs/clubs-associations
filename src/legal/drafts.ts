/**
 * DRAFTS OF THE LEGAL TEXTS A CLUB HAS TO WRITE. NOT LEGAL ADVICE. The board copies one into
 * Admin, Legal texts, changes it to what the club really does, and has it read before it is published. The app never
 * publishes one, and no member sees one. `{hole}` is filled from the club's settings; a bracket `[…]` is for the board.
 */
export type DraftKind = "legal_notice" | "privacy" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
export const DRAFTS: readonly Draft[] = [];
