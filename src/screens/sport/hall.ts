/**
 * The list of one training on a trainer's phone. What was ticked is kept in this browser until Adminium has it: through a lost
 * connection, a closed page, an empty battery. Sending goes over the whole list and writes what is missing, so it can break off
 * anywhere and be done again, and each child is marked once.
 *
 * The browser keeps ids and ticks. The one name it ever holds is that of a child who is on no list, until it has arrived.
 */
import { str, type Row } from "../../data/rows.ts";
import { newKey, refusalOf, type StaffPort } from "../../staff/port.ts";
import { guest, hallOf, held, mark, type Hall, type Mark } from "../../staff/ports/sport.ts";
import { createStore, type Store } from "../../state/store.ts";

export interface Draft {
  /** Ticked or unticked by hand, by place in the group. Everybody else is as the list says. */
  marks: Record<string, "here" | "away">;
  /** When "Done" was pressed; from then on the list is on its way. */
  done: string | null;
  guests: readonly { key: string; name: string }[];
}
const EMPTY: Draft = { marks: {}, done: null, guests: [] };
export interface HallState {
  hall: Hall | null;
  /** Read, and there is no such training for whoever asks. */
  gone: boolean;
  error: unknown;
  /** Nobody could be reached the last time. */
  offline: boolean;
  draft: Draft;
  sending: boolean;
  /** When the list went out from this phone. */
  sentAt: string | null;
  /** Ticks that Adminium did not take, by place in the group; `list`: the whole list. */
  lost: readonly string[];
}
export interface Desk {
  store: Store<HallState>;
  tick: (place: string, here: boolean) => void;
  guest: (name: string) => void;
  done: () => void;
  /** Reads the list again, and sends what waits. */
  refresh: () => Promise<void>;
  /** True once nothing waits any more. */
  settled: () => Promise<boolean>;
  seen: () => void;
}
const START = "clubs-hall-";
const keyOf = (who: string | null, training: string): string => `${START}${who ?? ""}-${training}`;
const kept = (key: string): Draft => {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null") as Draft | null;
    return d !== null && typeof d.marks === "object" && Array.isArray(d.guests) ? d : EMPTY;
  } catch {
    return EMPTY;
  }
};
const bare = (d: Draft): boolean => d.done === null && d.guests.length === 0 && Object.keys(d.marks).length === 0;
const keep = (key: string, d: Draft): void => {
  try {
    if (bare(d)) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(d));
  } catch {
    // A browser that keeps nothing still sends what is on the page.
  }
};
/** Trainings whose list is still on this phone, finished or begun, of whoever is signed in. */
export function waitingHere(port: StaffPort): string[] {
  const start = keyOf(port.me().id, "");
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(start) && kept(k).done !== null).map((k) => k.slice(start.length));
  } catch {
    return [];
  }
}

/** Who counts as here: what was ticked by hand, then what is written down, and everybody else is here. */
export function markOf(state: Pick<HallState, "hall" | "draft">, place: string): Mark {
  const [mine, there] = [state.draft.marks[place], state.hall?.marks.get(place)?.["mark"] as Mark | undefined];
  if (mine === "away" && there === "excused") return "excused";
  return mine ?? there ?? "here";
}
export const comeCount = (s: Pick<HallState, "hall" | "draft">): number => (s.hall?.list ?? []).filter((m) => markOf(s, String(m["id"])) === "here").length;

/** So many marks are on their way at once: a list of twenty over a bad line. */
const AT_ONCE = 4;
const WAITS = [2_000, 5_000, 15_000, 30_000];
/** A line that broke, or an Adminium that asks to wait: tried again. Everything else is an answer. */
const later = (error: unknown): boolean => {
  const no = refusalOf(error);
  return no === null || no.status === 429 || no.status === 401 || no.status >= 500;
};

const desks = new WeakMap<StaffPort, Map<string, Desk>>();
export function hallDesk(port: StaffPort, training: string): Desk {
  const mine = desks.get(port) ?? new Map<string, Desk>();
  desks.set(port, mine);
  const found = mine.get(training);
  if (found !== undefined) return found;
  const made = makeDesk(port, training);
  mine.set(training, made);
  return made;
}
function makeDesk(port: StaffPort, training: string): Desk {
  const key = keyOf(port.me().id, training);
  const store = createStore<HallState>({ hall: null, gone: false, error: null, offline: false, draft: kept(key), sending: false, sentAt: null, lost: [] });
  let sending: Promise<void> | null = null;
  let again: ReturnType<typeof setTimeout> | null = null;
  let tries = 0;
  /** Counts the presses: what was pressed while the list was on its way goes out after it. */
  let presses = 0;
  const put = (draft: Draft): void => {
    keep(key, draft);
    store.set({ draft });
  };
  const wrote = (row: Row, place: string): void => store.set((s) => (s.hall === null ? {} : { hall: { ...s.hall, marks: new Map(s.hall.marks).set(place, row) } }));

  /** Writes the list as it stands now. Returns the places that were refused. */
  const sendList = async (): Promise<string[]> => {
    // The list as Adminium has it this minute: a parent may have written while there was no line.
    const hall = await hallOf(port, training);
    if (hall === null) return ["list"];
    store.set({ hall });
    if (hall.training["state"] === "cancelled") return ["list"];
    const { draft } = store.get();
    const lost: string[] = [];
    const wanted = hall.list.flatMap((m) => {
      const place = String(m["id"]);
      const how = markOf({ hall, draft }, place);
      return hall.marks.get(place)?.["mark"] === how ? [] : [{ m, place, how }];
    });
    let stop: unknown = null;
    const work = async (): Promise<void> => {
      for (let next = wanted.shift(); next !== undefined && stop === null; next = wanted.shift()) {
        const { m, place, how } = next;
        try {
          wrote(await mark(port, training, m, how), place);
        } catch (error) {
          if (later(error)) stop = error;
          else lost.push(place);
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (stop !== null) throw stop;
    const row = await held(port, training);
    if (row !== null) store.set((s) => (s.hall === null ? {} : { hall: { ...s.hall, training: row } }));
    return lost;
  };
  const run = async (): Promise<void> => {
    try {
      for (let g = store.get().draft.guests[0]; g !== undefined; g = store.get().draft.guests[0]) {
        const one = g;
        let row: Row | null = null;
        try {
          row = await guest(port, training, one.name, one.key);
        } catch (error) {
          if (later(error)) throw error;
          store.set((s) => ({ lost: [...s.lost, one.name] }));
        }
        const { draft, hall } = store.get();
        put({ ...draft, guests: draft.guests.filter((x) => x.key !== one.key) });
        if (row !== null && hall !== null && !hall.guests.some((x) => x["id"] === row["id"])) store.set({ hall: { ...hall, guests: [...hall.guests, row] } });
      }
      while (store.get().draft.done !== null) {
        const before = presses;
        const { done } = store.get().draft;
        const lost = await sendList();
        store.set((s) => ({ lost: [...s.lost, ...lost] }));
        // Ticked while it was on its way: the list goes out once more.
        if (presses !== before) continue;
        put({ ...EMPTY, guests: store.get().draft.guests });
        if (!lost.includes("list")) store.set({ sentAt: done });
      }
      tries = 0;
      store.set({ offline: false });
    } catch (error) {
      store.set({ offline: refusalOf(error) === null, ...(refusalOf(error)?.status === 401 ? { error } : {}) });
      again = setTimeout(() => { again = null; void send(); }, WAITS[Math.min(tries, WAITS.length - 1)]);
      tries += 1;
    }
  };
  const send = (): Promise<void> => {
    if (sending !== null) return sending;
    if (again !== null) clearTimeout(again);
    again = null;
    const { draft } = store.get();
    if (draft.done === null && draft.guests.length === 0) return Promise.resolve();
    store.set({ sending: true });
    sending = run().finally(() => {
      sending = null;
      store.set({ sending: false });
    });
    return sending;
  };
  const refresh = async (): Promise<void> => {
    if (sending === null) {
      try {
        const hall = await hallOf(port, training);
        if (sending === null) store.set({ hall, gone: hall === null, error: null, offline: false });
      } catch (error) {
        const no = refusalOf(error);
        // Refused is not a broken line: what somebody may not see any more goes from the page.
        store.set((s) => (no === null ? { offline: true, error: s.hall === null ? error : null } : { error, ...(no.status === 403 || no.status === 404 ? { hall: null } : {}) }));
        if (no === null) return;
      }
    }
    await send();
  };
  return {
    store,
    tick: (place, here) => {
      const { draft, hall } = store.get();
      presses += 1;
      const marks = { ...draft.marks, [place]: here ? "here" as const : "away" as const };
      // Back to what the list says anyway: then nothing was changed by hand.
      const without = Object.fromEntries(Object.entries(marks).filter(([k]) => k !== place));
      const listed = markOf({ hall, draft: { ...draft, marks: without } }, place) === "here";
      put({ ...draft, marks: listed === here && hall?.marks.has(place) === true ? without : marks });
    },
    guest: (name) => {
      const { draft } = store.get();
      put({ ...draft, guests: [...draft.guests, { key: newKey(), name: name.trim() }] });
      void send();
    },
    done: () => {
      presses += 1;
      put({ ...store.get().draft, done: new Date(port.now()).toISOString() });
      store.set({ lost: [], sentAt: null });
      void send();
    },
    refresh,
    settled: async () => {
      await send();
      const { draft } = store.get();
      return draft.done === null && draft.guests.length === 0;
    },
    seen: () => store.set({ lost: [] }),
  };
}
/** When the list of a day was written: this phone knows, or its marks do. */
export function doneAt(s: HallState): string | null {
  if (s.draft.done !== null) return s.draft.done;
  if (s.hall?.training["state"] !== "held") return null;
  if (s.sentAt !== null) return s.sentAt;
  return [...s.hall.marks.values()].filter((m) => m["said_by"] !== "member").flatMap((m) => str(m["created_at"]) ?? []).sort().at(-1) ?? "";
}
