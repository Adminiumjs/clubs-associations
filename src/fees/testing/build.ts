import type { Club, DepartmentMember, FeeInput, FeeRule, Household, HouseholdPerson, Kind, Member, Person, Proof, ProofOf, Run } from "../types.ts";

/** Somebody in a test club. The member and the person share the id. */
export interface Someone {
  id: string;
  born?: string;
  as?: "adult" | "child";
  kind?: string;
  joined?: string;
  leaves?: string;
  payer?: string;
  in?: readonly string[];
  /** Departments joined later than the club. */
  inFrom?: Readonly<Record<string, string>>;
  proofs?: Partial<Record<ProofOf, string>>;
}
export interface Home extends Partial<Omit<Household, "id">> { people: readonly Someone[] }

export const KINDS: readonly Kind[] = [{ id: "full", pays: true }, { id: "supporter", pays: true }, { id: "guest", pays: false }];

/** A club out of homes. A home of one person is no household unless it names a payer or a price. */
export function clubOf(sheet: readonly FeeRule[], homes: Readonly<Record<string, Home>>, club: Partial<Club> = {}): Omit<FeeInput, "run"> {
  const people: Person[] = [];
  const members: Member[] = [];
  const departments: DepartmentMember[] = [];
  const households: Household[] = [];
  const householdPeople: HouseholdPerson[] = [];
  const proofs: Proof[] = [];
  for (const [id, { people: mine, ...rest }] of Object.entries(homes)) {
    if (mine.length > 1 || Object.keys(rest).length > 0) households.push({ id, ...rest });
    for (const one of mine) {
      const joinedOn = one.joined ?? "2015-01-01";
      people.push({ id: one.id, bornOn: one.born ?? null });
      members.push({ id: one.id, personId: one.id, kindId: one.kind ?? "full", payerId: one.payer ?? null, joinedOn, leavesOn: one.leaves ?? null });
      if (households.at(-1)?.id === id) householdPeople.push({ householdId: id, personId: one.id, as: one.as ?? "adult" });
      for (const departmentId of one.in ?? []) departments.push({ memberId: one.id, departmentId, from: one.inFrom?.[departmentId] ?? joinedOn });
      for (const [what, validUntil] of Object.entries(one.proofs ?? {})) proofs.push({ memberId: one.id, what: what as ProofOf, validUntil });
    }
  }
  return { club: { yearStartsMonth: 1, ...club }, sheet, kinds: KINDS, people, members, departments, households, householdPeople, proofs };
}

export const rule = (code: string, amount: number, more: Partial<FeeRule> = {}): FeeRule => ({
  id: `${code}@${more.from ?? "2027-01-01"}`, code, name: code, for: "club", every: "year", amount, partYear: "full", from: "2027-01-01", ...more,
});

export const run = (term: string, more: Partial<Run> = {}): Run => ({ term, dueOn: "2027-02-15", ...more });
