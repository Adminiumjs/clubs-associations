/**
 * What lies on the desk while a list is brought in: the list as it was read, what was chosen for it, and how far it is. It stands
 * beside the page, so walking through the app does not stop it. The list is kept in this tab alone: a reload has it back, closing the tab
 * throws it away, and so does being done with it.
 */
import { createStore, useStore } from "../../state/store.ts";
import type { StaffPort } from "../../staff/port.ts";
import { bringIn, Stopped, takeBack, type BringIn, type Import, type Progress } from "../../staff/ports/import.ts";
import { changed } from "../../staff/state.ts";
import type { Choices, SumOut } from "./logic/check.ts";
import type { Asks } from "./logic/fields.ts";
import type { Plan } from "./logic/plan.ts";
import type { Sheet } from "./logic/sheet.ts";

export interface List extends Choices {
  /** Whose desk it is on: nobody else finds it there. */
  of: string | null;
  name: string;
  sheet: Sheet;
  print: string;
  /** Columns that can be two things, until somebody says which. */
  asks: Asks;
}
export type Work =
  | { is: "none" }
  | { is: "in"; at: Progress | null; people: number; stopping: boolean; import_: string | null }
  | { is: "out"; done: number; of: number; import_: string }
  /** The line broke, or something was refused: what is saved stays, and going on makes nothing twice. */
  | { is: "cut"; error: unknown; way: "in"; import_: string | null; at: Progress | null; again: { list: List; plan: Plan; after: After } }
  | { is: "cut"; error: unknown; way: "out"; import_: string; people: number }
  | { is: "done"; import_: Import; after: After }
  | { is: "gone"; people: number };
/** What there is to say once the list is in and off the desk. */
export interface After { payers: number; homes: number; mandates: number; open: number; openSum: number; credits: number; alone: number; sumsOut: readonly SumOut[] }
interface Desk { list: List | null; /** The browser would not keep it. */ loose: boolean; work: Work }

const PLACE = "clubs-list-on-the-desk";
export const desk = createStore<Desk>({ list: null, loose: false, work: { is: "none" } });
export const useDesk = <T>(pick: (d: Desk) => T): T => useStore(desk, pick);
const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};
/** False when it is too long for this browser: then it stays as long as the page does, and the page says so. */
function keep(list: List | null): boolean {
  try {
    if (list === null) store()?.removeItem(PLACE);
    else store()?.setItem(PLACE, JSON.stringify(list));
    return list === null || store() !== null;
  } catch {
    store()?.removeItem(PLACE);
    return false;
  }
}
export function put(list: List | null): void {
  desk.set({ list, loose: !keep(list) });
}
/** What this person left lying here before the page was loaded anew; what somebody else left is thrown away. */
export function find(me: string | null): void {
  const { list } = desk.get();
  if (list !== null) return list.of === me ? undefined : clear();
  try {
    const kept = JSON.parse(store()?.getItem(PLACE) ?? "null") as List | null;
    if (kept === null) return;
    if (kept.of === me) desk.set({ list: kept, loose: false });
    else store()?.removeItem(PLACE);
  } catch {
    store()?.removeItem(PLACE);
  }
}
export function clear(): void {
  put(null);
  if (!["in", "out"].includes(desk.get().work.is)) desk.set({ work: { is: "none" } });
}
export const change = (patch: Partial<Choices & Pick<List, "asks">>): void => {
  const { list } = desk.get();
  if (list !== null) put({ ...list, ...patch });
};

/** While rows are on their way: the window asks before it closes, wherever in the app somebody is, and the computer doesn't fall asleep by itself. */
function awake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const ask = (e: BeforeUnloadEvent) => e.preventDefault();
  const hold = () => {
    if (over || document.visibilityState !== "visible") return;
    // Not every browser has it, and one low on battery says no: then the computer sleeps, and the list goes on at a press.
    void navigator.wakeLock?.request("screen").then((got) => { if (over) void got.release(); else lock = got; }, () => undefined);
  };
  window.addEventListener("beforeunload", ask);
  document.addEventListener("visibilitychange", hold);
  hold();
  return () => {
    over = true;
    window.removeEventListener("beforeunload", ask);
    document.removeEventListener("visibilitychange", hold);
    void lock?.release();
  };
}
const running = (): boolean => ["in", "out"].includes(desk.get().work.is);
/** Brings the list in, or goes on with it. "Stop" takes back what is in by then, so nothing half is left. */
export async function start(port: StaffPort, list: List, plan: Plan, after: After, words: BringIn["words"]): Promise<void> {
  if (running()) return;
  let import_: string | null = null;
  let at: Progress | null = null;
  const now = (): Extract<Work, { is: "in" }> | null => { const { work } = desk.get(); return work.is === "in" ? work : null; };
  desk.set({ work: { is: "in", at, people: plan.members.length, stopping: false, import_ } });
  const rest = awake();
  try {
    const done = await bringIn(port, plan, {
      sheet: list.print, words,
      onStart: (x) => { import_ = x; const w = now(); if (w !== null) desk.set({ work: { ...w, import_ } }); },
      onStep: (step) => { at = step; const w = now(); if (w !== null) desk.set({ work: { ...w, at } }); },
      stopped: () => now()?.stopping === true,
    });
    put(null);
    desk.set({ work: { is: "done", import_: done, after } });
    changed();
  } catch (error) {
    desk.set({ work: { is: "cut", error, way: "in", import_, at, again: { list, plan, after } } });
    if (error instanceof Stopped && import_ !== null) await undo(port, import_, plan.members.length);
  } finally {
    rest();
  }
}
export function stop(): void {
  const { work } = desk.get();
  if (work.is === "in") desk.set({ work: { ...work, stopping: true } });
}
export async function undo(port: StaffPort, import_: string, people: number): Promise<void> {
  if (running()) return;
  desk.set({ work: { is: "out", done: 0, of: 0, import_ } });
  const rest = awake();
  try {
    await takeBack(port, import_, (done, of) => desk.set({ work: { is: "out", done, of, import_ } }));
    desk.set({ work: { is: "gone", people } });
    changed();
  } catch (error) {
    desk.set({ work: { is: "cut", error, way: "out", import_, people } });
  } finally {
    rest();
  }
}
