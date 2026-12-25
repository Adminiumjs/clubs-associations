/**
 * Whoever joins in the demo: a family that exists nowhere. Their names and their account are on the form already, so there is
 * little to type on a phone; every yes on it is left to the visitor.
 *
 * Demo build only.
 */
import { joinForm, reset } from "../screens/member/joinState.ts";
import { apply, emptyDraft, nobody } from "../data/public/join.ts";
import { readFamily } from "../data/public/people.ts";
import { samplePublic } from "../data/public/sample.ts";
import { readTrainings, sayCantCome } from "../data/public/training.ts";
import { madeUpIban } from "../sepa/made-up.ts";
import type { DemoClub } from "./company.ts";

export const VISITOR = { first: "Robin", last: "Becker" };
export const CHILD = "Kim";
export const forgetForm = (): void => reset();
/** Only on an empty form: what somebody typed stays. */
export function fillIn(c: DemoClub): void {
  const { draft, sent } = joinForm.get();
  if (sent !== null || draft.who !== null) return;
  const year = Number(c.day.slice(0, 4));
  const kim = { ...nobody("kim", VISITOR.last), first: CHILD, born: `14.5.${String(year - 10)}` };
  const robin = { ...nobody("robin", VISITOR.last), born: `2.11.${String(year - 38)}` };
  joinForm.set({
    draft: {
      ...emptyDraft(), who: "several", people: [kim], meToo: robin, way: "debit", iban: madeUpIban(4711), holder: `${VISITOR.first} ${VISITOR.last}`,
      me: { ...VISITOR, street: "Lindenweg 12", zip: "99999", town: "Ahornfeld", email: "robin.becker@example.com", phone: "" },
    },
  });
}
/** Who skips the form finds it sent: the same family, with a department each and the yeses it takes. */
export async function applyFor(c: DemoClub): Promise<void> {
  forgetForm();
  fillIn(c);
  const { draft, key } = joinForm.get();
  const department = (position: number): string => String(c.seek("departments", (d) => Number(d["position"]) === position, "department")["id"]);
  const now = new Date(c.now()).toISOString();
  await apply(samplePublic(c), { ...draft, people: draft.people.map((p) => ({ ...p, departments: [department(3)] })), meToo: { ...draft.meToo!, departments: [department(2)] }, promisedAt: now, mandateAt: now }, "en-US", key);
  forgetForm();
}
/** And whoever skips a parent's press finds the trainer told all the same. */
export async function cantComeFor(c: DemoClub, person: string, training: string): Promise<void> {
  const port = samplePublic(c, { signedIn: person });
  const family = (await readFamily(port))!;
  const one = (await readTrainings(port, family.people)).find((t) => t.id === training && t.who.child !== null);
  if (one !== undefined) await sayCantCome(port, one);
}
export const saysYes = (c: DemoClub, person: string, link: string): Promise<void> => samplePublic(c, { signedIn: person }).prove(link);
export const payFor = async (c: DemoClub, person: string, bill: string): Promise<void> => void (await samplePublic(c, { signedIn: person }).pay("bills", bill));
