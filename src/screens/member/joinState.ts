/**
 * What is typed on the form, kept in this tab until it is sent: a page loaded anew has it back. The account number is not
 * kept anywhere: it is typed again, and its tick is set again.
 */
import { emptyDraft, nobody, type Draft, type JoiningPerson, type WhoJoins } from "../../data/public/join.ts";
import { readPrices, type Prices } from "../../data/public/prices.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { newKey } from "../../staff/port.ts";
import { createStore } from "../../state/store.ts";

export interface Sent {
  /** The number the club gives it, where Adminium tells it. */
  no: string | null;
  names: string[];
  from: string;
  debit: string | null;
  mail: string;
  parent: string | null;
}
interface Joining {
  draft: Draft;
  /** Of this press: the same text sent again is the same application. */
  key: string;
  sent: Sent | null;
}
const KEPT = "clubs-join";
const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};
function kept(): Joining {
  try {
    const was = JSON.parse(store()?.getItem(KEPT) ?? "null") as Joining | null;
    if (was !== null) return { ...was, draft: { ...emptyDraft(), ...was.draft } };
  } catch {
    // What can't be read was never typed.
  }
  return { draft: emptyDraft(), key: newKey(), sent: null };
}
export const joinForm = createStore<Joining>(kept());
function keep(next: Joining): void {
  joinForm.set(next);
  try {
    store()?.setItem(KEPT, JSON.stringify({ ...next, draft: { ...next.draft, iban: "", mandateAt: null } }));
  } catch {
    // A browser that keeps nothing still has it on this page.
  }
}
/** Another word is another application: only the very same text may be sent twice as one. */
export const change = (patch: Partial<Draft>): void => keep({ ...joinForm.get(), draft: { ...joinForm.get().draft, ...patch }, key: newKey() });
export const finish = (sent: Sent): void => keep({ draft: emptyDraft(), key: newKey(), sent });
export const reset = (): void => keep({ draft: emptyDraft(), key: newKey(), sent: null });

let made = 0;
const fresh = (last = ""): JoiningPerson => nobody(`p${String(Date.now())}${String((made += 1))}`, last);
export function pickWho(who: WhoJoins): void {
  const { people } = joinForm.get().draft;
  const want = who === "several" ? 2 : 1;
  change({ who, promisedAt: null, people: [...people, ...Array.from({ length: Math.max(0, want - people.length) }, () => fresh())] });
}
/** A yes was given for these names and these birthdays: another name asks again. */
const RENAMES = ["first", "last", "born"] as const;
export function changePerson(key: string, patch: Partial<JoiningPerson>): void {
  const { draft } = joinForm.get();
  change({
    people: draft.people.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    ...(draft.meToo?.key === key ? { meToo: { ...draft.meToo, ...patch } } : {}),
    ...(draft.meToo?.key !== key && RENAMES.some((c) => c in patch) ? { promisedAt: null } : {}),
  });
}
export const addPerson = (): void => {
  const { draft } = joinForm.get();
  change({ promisedAt: null, people: [...draft.people, fresh(draft.people.at(-1)?.last ?? "")] });
};
export const removePerson = (key: string): void => change({ promisedAt: null, people: joinForm.get().draft.people.filter((p) => p.key !== key) });
export const joinToo = (on: boolean): void => change({ meToo: on ? fresh() : null });

/** The fee sheet is read once for the whole form. */
let asked: { port: PublicPort; prices: Promise<Prices> } | null = null;
export function pricesOf(port: PublicPort): Promise<Prices> {
  if (asked?.port !== port) asked = { port, prices: readPrices(port) };
  const now = asked;
  now.prices.catch(() => {
    if (asked === now) asked = null;
  });
  return now.prices;
}
