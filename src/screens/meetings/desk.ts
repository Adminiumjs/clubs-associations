/**
 * The desk of one evening: what the door and the count work on. It holds the list as Adminium last gave it, and the presses that
 * have not arrived yet, which stay in this browser through a lost connection and a closed page. Several phones may work on one
 * meeting; each reads the others' presses every so often.
 */
import { str, type Row } from "../../data/rows.ts";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { evening, sendPress, type Evening } from "../../staff/ports/meetings.ts";
import { createStore, type Store } from "../../state/store.ts";
import { yearsOn } from "./logic/rights.ts";
import { after, seatOf, type Press, type Seat } from "./logic/door.ts";

export interface DeskState {
  evening: Evening | null;
  error: unknown;
  /** Nobody could be reached the last time. */
  offline: boolean;
  waiting: readonly Press[];
  /** Presses that did not count: somebody else's came later, or it was not allowed. */
  lost: readonly { row: string; why: "theirs" | "taken" | "refused" }[];
}
export interface Desk {
  store: Store<DeskState>;
  seats: (state: DeskState) => Seat[];
  press: (list: readonly Press[]) => void;
  /** Reads everything again, once nothing is on its way. */
  refresh: () => Promise<void>;
  /** Every press has arrived; false while some still wait. */
  settled: () => Promise<boolean>;
  seen: () => void;
}
const WAITS = [1_000, 3_000, 8_000, 15_000];
const keyOf = (meeting: string, who: string | null): string => `clubs-door-${meeting}-${who ?? ""}`;
const kept = (key: string): Press[] => {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]") as Press[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const keep = (key: string, list: readonly Press[]): void => {
  try {
    if (list.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // A browser that keeps nothing still sends what is on the page.
  }
};

const desks = new WeakMap<StaffPort, Map<string, Desk>>();
export function deskOf(port: StaffPort, meeting: string): Desk {
  const mine = desks.get(port) ?? new Map<string, Desk>();
  desks.set(port, mine);
  const found = mine.get(meeting);
  if (found !== undefined) return found;
  const made = makeDesk(port, meeting);
  mine.set(meeting, made);
  return made;
}
function makeDesk(port: StaffPort, meeting: string): Desk {
  const key = keyOf(meeting, port.me().id);
  const store = createStore<DeskState>({ evening: null, error: null, offline: false, waiting: kept(key), lost: [] });
  let sending: Promise<void> | null = null;
  let writes = 0;
  let again: ReturnType<typeof setTimeout> | null = null;
  let tries = 0;
  const put = (waiting: readonly Press[]): void => {
    keep(key, waiting);
    store.set({ waiting });
  };

  const refresh = async (): Promise<void> => {
    const before = writes;
    try {
      const next = await evening(port, meeting);
      // A press that arrived while this was read is not in it: the next reading has it.
      if (writes !== before || (sending !== null && store.get().evening !== null)) return;
      store.set({ evening: next, error: next === null ? new Error("gone") : null, offline: false });
    } catch (error) {
      store.set((s) => ({ error: s.evening === null || refusalOf(error) !== null ? error : null, offline: refusalOf(error) === null }));
    }
    void send();
  };
  const change = (row: string, patch: Row): void =>
    store.set((s) => (s.evening === null ? {} : { evening: { ...s.evening, list: s.evening.list.map((r) => (String(r["id"]) === row ? { ...r, ...patch } : r)) } }));

  const run = async (): Promise<void> => {
    for (let next = store.get().waiting[0]; next !== undefined; next = store.get().waiting[0]) {
      const press = next;
      const now = store.get().evening;
      if (now === null) return;
      try {
        const how = await sendPress(port, now.rules.full, press, now.list.find((r) => String(r["id"]) === press.row));
        writes += 1;
        tries = 0;
        if (how !== "theirs") change(press.row, press.patch);
        put(store.get().waiting.slice(1));
        store.set((s) => ({ offline: false, ...(how === "theirs" ? { lost: [...s.lost, { row: press.row, why: "theirs" as const }] } : {}) }));
        if (how !== "sent") void Promise.resolve().then(refresh);
      } catch (error) {
        const no = refusalOf(error);
        if (no === null || no.status === 429 || no.status === 401) {
          store.set({ offline: true });
          again = setTimeout(() => { again = null; void send(); }, WAITS[Math.min(tries, WAITS.length - 1)]);
          tries += 1;
          return;
        }
        // Refused for good: it would be refused each time, and must not hold up the ones behind it.
        writes += 1;
        put(store.get().waiting.slice(1));
        store.set((s) => ({ lost: [...s.lost, { row: press.row, why: no.reason === "taken" || no.code === "UNIQUE_VIOLATION" ? "taken" as const : "refused" as const }] }));
        void Promise.resolve().then(refresh);
      }
    }
  };
  const send = (): Promise<void> => {
    if (sending !== null) return sending;
    if (again !== null) {
      clearTimeout(again);
      again = null;
    }
    if (store.get().waiting.length === 0) return Promise.resolve();
    sending = run().finally(() => {
      sending = null;
    });
    return sending;
  };
  return {
    store,
    seats: (s) => (s.evening === null ? [] : after(seatsOf(s.evening, port.zone()), s.waiting)),
    press: (list) => {
      put([...store.get().waiting, ...list]);
      void send();
    },
    refresh,
    settled: async () => {
      await send();
      return store.get().waiting.length === 0;
    },
    seen: () => store.set({ lost: [] }),
  };
}

let last: { evening: Evening; list: Seat[] } | null = null;
/** The rows of the list as seats, with the names and the parents of whoever is too young. */
function seatsOf(e: Evening, zone: string): Seat[] {
  if (last !== null && last.evening === e) return last.list;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(String(e.meeting["starts_at"])));
  const from = e.rules.vote.fromAge ?? 18;
  const list = e.list.map((row) => {
    const id = String(row["person_id"]);
    const person = e.people.get(id);
    const years = yearsOn(person, day);
    return seatOf(row, { name: str(person?.["name"]) ?? "–", young: years !== null && years < from && !(str(person?.["born_on"]) === null && years === from - 1), parents: e.parents.get(id) ?? [] });
  });
  last = { evening: e, list };
  return list;
}
