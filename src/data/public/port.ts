/**
 * What the members' pages read and do, in one port over the public doors by name (`doors.ts`). `live.ts` asks Adminium with
 * the club's browser keys, `sample.ts` the made-up club in memory; a screen never knows which. What one page needs beyond a
 * door is a function over this port, in a file beside the screens that use it.
 */
import type { PartKey } from "../../manifest/parts.ts";
import type { Row } from "../rows.ts";
import type { Door, KeyName } from "./doors.ts";

export type { Door, KeyName, Row };
export const LEGAL_KINDS = ["legal_notice", "privacy", "accessibility"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];
export interface Legal {
  version: number | null;
  publishedAt: string | null;
  texts: Partial<Record<LegalKind, { body: string; language: string | null }>>;
}
/** The club's own looks for this page, picked in its settings (`page_look`). */
export const LOOKS = ["jersey", "soft", "poster"] as const;
export type Look = (typeof LOOKS)[number];

/** For a child whose parent is signed in: the child's key, as `family` gives it. Left out, it is about whoever signed in. */
export interface ForWhom {
  child?: string | null;
}
export interface DoorQuery extends ForWhom {
  /** Adminium takes these four from a page, and refuses "less than" and "more than". */
  where?: readonly { column: string; op: "eq" | "in" | "gte" | "lte"; value: unknown }[];
  order?: string;
  /** At most so many; every page of them when left out. */
  limit?: number;
}
export interface MakeOptions extends ForWhom {
  /** The rows below it, by their table's name: the people on an application. */
  children?: Record<string, readonly Row[]>;
  /** The press's own key, on the doors that take one: sent again after a lost answer, it finds the first one's row. */
  clientKey?: string;
}
/** A child of whoever is signed in, or a parent who acts for them. */
export interface FamilyLink {
  /** The link's own key, for `prove`, `accept` and `end`. */
  id: string;
  /** The other person's key, which stands as `child` in every call about them; empty until they have acted. */
  person: string;
  name: string;
  /** Reading and writing for the child works now. */
  reaches: boolean;
  ended: boolean;
  /** Whoever is signed in has proved their own mailbox; the office's check is the other half. */
  proved: boolean;
  checked: boolean;
  /** The child is of age: without their yes the link ends then. */
  endsUnlessAgreed: string | null;
}
export interface Family {
  children: readonly FamilyLink[];
  parents: readonly FamilyLink[];
}
export interface PublicPort {
  readonly source: "sample" | "live";
  now(): number;
  zone(): string;
  currency(): string;
  /** What the club says of itself: its name, its address, its rules in words. Read before the first screen. */
  company(): Row;
  /** Whether the club has this part switched on (`src/manifest/parts.ts`): the doors of one that is off are not there. */
  has(part: PartKey): boolean;
  rows(door: Door, query?: DoorQuery): Promise<Row[]>;
  row(door: Door, id: string, whom?: ForWhom): Promise<Row | null>;
  /** A row's picture as the page shows it, or null when there is none. */
  picture(door: Door, row: Row, column: string): string | null;
  make(door: Door, values: Row, options?: MakeOptions): Promise<Row>;
  change(door: Door, id: string, patch: Row, whom?: ForWhom): Promise<Row>;
  /** The parents and children of whoever is signed in. */
  family(): Promise<Family>;
  /** As the parent the office has named: this mailbox is mine. Refused with `PUBLIC_CODE_STEP_UP` when it was proved too long ago: `sendCode`, then again. */
  prove(link: string): Promise<void>;
  /** As a child who has come of age: my parent may go on. */
  accept(link: string): Promise<void>;
  end(link: string): Promise<void>;
  /** The sign-in mail once more, to the mailbox of whoever is signed in, and its six digits back: false when they are not right. */
  sendCode(): Promise<void>;
  proveMailbox(code: string): Promise<boolean>;
  /** Opens a private link; false when it opens nothing (never, no longer, or another one's). */
  open(key: Exclude<KeyName, "customer">, token: string): Promise<boolean>;
  /** Whether this tab holds a way in at a key: a link opened, or somebody signed in. */
  holds(key: KeyName): boolean;
  /** Signing in without a password: a mail with a link and six digits. */
  sendLink(email: string, language: string): Promise<void>;
  openSignIn(token: string): Promise<boolean>;
  enterCode(email: string, code: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** Paying online: whether it can be done, the address to pay at, and how a payment stands. */
  canPay(): Promise<boolean>;
  pay(door: Door, id: string): Promise<string>;
  payment(door: Door, id: string): Promise<"none" | "open" | "confirming" | "paid" | "failed" | "expired">;
  /** What Adminium holds about whoever is signed in, as a file; `my-data.ts` puts the pages' own rows into it. */
  myData(): Promise<Blob>;
  legal(): Promise<Legal>;
}

/** What Adminium refused, as every screen reads it: its code, and what it said beside it. */
export class Refused extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "Refused";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
/** The mailbox was proved too long ago for this: a code by mail first. */
export const asksForCode = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "PUBLIC_CODE_STEP_UP";
/** Whoever signed in by mail has been here for half an hour: they sign in once more. */
export const SIGNED_OUT = "PUBLIC_SIGNED_OUT";
const codeOf = (error: unknown): unknown => (error as { code?: unknown } | null)?.code;
export const isSignedOut = (error: unknown): boolean => codeOf(error) === SIGNED_OUT || codeOf(error) === "PUBLIC_CLAIM_REQUIRED";
/** Adminium answered, and said no: anything else is a line that broke. */
export const isRefusal = (error: unknown): error is Refused => typeof (error as { status?: unknown } | null)?.status === "number" && (error as Refused).status >= 400;
/** Too many tries from one address or one visitor. */
export const isTooOften = (error: unknown): boolean => isRefusal(error) && error.status === 429;
