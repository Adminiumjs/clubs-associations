/** What an import saves, worked out before anything is saved. Whoever is new is named by their place in `people`; whoever is here already by their id. */
import { sha256 } from "../../../sepa/index.ts";
import type { Gender, ProofWhat } from "./read.ts";

export type Ref = number | string;
export interface NewPerson {
  first: string | null;
  last: string;
  born: string | null;
  birthYear: number | null;
  gender: Gender | null;
  email: string | null;
  signIn: string | null;
  phone: string | null;
  street: string | null;
  zip: string | null;
  town: string | null;
  country: string | null;
  note: string | null;
}
export interface NewMember {
  person: number;
  number: number;
  /** By their plain names (`bareWords`), as kinds and departments may only be made with the list. */
  kind: string;
  departments: string[];
  joined: string;
  /** The last day, still to come. */
  leaves: string | null;
  /** Only where it is another one than the household's payer. */
  payer: Ref | null;
  proof: { what: ProofWhat; until: string; remind: string } | null;
  /** The old list says that they pay nothing. */
  free: boolean;
}
export interface NewHome {
  name: string;
  /** A household that is here already: the new ones join it. */
  there: string | null;
  payer: Ref | null;
  people: { person: Ref; as: "adult" | "child" }[];
}
export interface NewMandate { payer: Ref; holder: string; iban: string; last4: string; reference: string | null; signed: string; used: string | null }
/** What was open before, by who pays it: `lines` names members by their place in `members`. */
export interface Open { payer: Ref; lines: { member: number; cents: number }[] }

export interface Plan {
  kinds: string[];
  departments: string[];
  people: NewPerson[];
  members: NewMember[];
  homes: NewHome[];
  mandates: NewMandate[];
  open: Open[];
}
/** The same list with the same answers has the same one, before and after a part of it is in. */
export const planPrint = (plan: Plan): string => sha256(JSON.stringify(plan));
