/**
 * Who is looking, at what, and in which story: somebody who works for the club or one of its members, over the one club in
 * `company.ts`. Everything goes through the ports the real app uses.
 *
 * Demo build only.
 */
import type { PublicPort } from "../data/public/port.ts";
import { samplePublic } from "../data/public/sample.ts";
import { str, type Row } from "../data/rows.ts";
import { SAMPLE_PEOPLE, SAMPLE_ZONE } from "../data/sample/index.ts";
import type { StaffKey } from "../data/sample/team.ts";
import { formatFor } from "../i18n/format.ts";
import { languageStore } from "../i18n/locale.ts";
import type { StaffPort } from "../staff/port.ts";
import { staff } from "../staff/state.ts";
import { customer } from "../state/customer.ts";
import { createStore, useStore } from "../state/store.ts";
import type { CustomerView, StaffView } from "../surface-nav.ts";
import { DemoClub, type Season } from "./company.ts";
import { slipOf } from "./slips.ts";
import { marksOf, ownPerson, storyOf, type Eyes, type Marks, type Place, type Scene, type Step } from "./stories.ts";

export type Look = "jersey" | "soft" | "poster" | "pennant";
export interface Stage {
  eyes: Eyes;
  /** The story on show and its step; null when it was closed. */
  story: string | null;
  at: number;
  /** Steps of this story that were opened. */
  seen: readonly number[];
  /** The sheet on top of the page. */
  open: "who" | "stories" | "look" | null;
  look: Look;
  /** Moves on when a page is to be drawn afresh, and when a row was written. */
  turn: number;
  saved: number;
  /** How often a link led out of the page and was not followed; 0 when that has been said long enough. */
  out: number;
  /** A step is being opened that takes a moment. */
  busy: boolean;
}
const SITE: Eyes = { side: "member", as: "site" };
const FIRST: Stage = { eyes: SITE, story: "round", at: 0, seen: [], open: null, look: "jersey", turn: 0, saved: 0, out: 0, busy: false };
export const stage = createStore<Stage>(FIRST);
export const useStage = <T,>(pick: (s: Stage) => T): T => useStore(stage, pick);

let club: DemoClub | null = null;
let marks: Marks = new Map();
export const theClub = (): DemoClub => club!;
export const scene = (): Scene => ({ c: theClub(), marks });

// ── whose eyes ──
export const personOf = (id: StaffKey) => SAMPLE_PEOPLE.find((p) => p.id === id)!;
const rowOf = (ref: string, id: string): Row => theClub().seek(ref, (r) => String(r["id"]) === id, `${ref} ${id}`);
/** The name of whoever is looking; null for somebody who is no member yet. */
export function nameOf(eyes: Eyes): string | null {
  if (eyes.side === "staff") return personOf(eyes.id).name;
  if (eyes.as === "site") return null;
  return str(rowOf("people", eyes.id)["name"]);
}
/** Somebody the visitor signed up. */
export const isOwn = (eyes: Eyes): boolean => eyes.side === "member" && eyes.as === "person" && Number(eyes.id) > (marks.get("people") ?? 0);

/** What a member's sign-in opens; before it, the club's page as everybody sees it. */
function memberPort(eyes: Extract<Eyes, { side: "member" }>): PublicPort {
  const port = samplePublic(theClub(), { signedIn: eyes.as === "person" ? eyes.id : null });
  // The legal texts stand in no row, so they do not move with the days: published in the winter before, whatever today is.
  return { ...port, legal: async () => ({ ...(await port.legal()), publishedAt: new Date(port.now() - 56 * 86_400_000).toISOString() }) };
}
const files = new Map<string, string>();
/** The sample's port, with what several people at one club need: a photo one of them put in is seen by the others. */
export async function staffPort(id: StaffKey): Promise<StaffPort> {
  const { sampleStaff } = await import("../staff/sample.ts");
  const c = theClub();
  const port = sampleStaff(c, personOf(id));
  /** As a phone without a signal: the page has what it read, and nothing it writes leaves. */
  const sent = <A extends unknown[], T>(call: (...args: A) => Promise<T>) => (...args: A): Promise<T> => {
    if (!c.noSignal) return call(...args);
    c.onSaved();
    return Promise.reject(new TypeError("Failed to fetch"));
  };
  return {
    ...port,
    save: sent(port.save), update: sent(port.update),
    upload: async (table: string, column: string, file: File, name: string) => {
      const ref = await port.upload(table, column, file, name);
      const own = `${ref}#${String(files.size + 1)}`;
      files.set(own, port.fileUrl(ref) ?? "");
      return own;
    },
    fileUrl: (ref: unknown) => files.get(String(ref)) ?? slipOf(ref, c.rows.get("entries")!, languageStore.get().language, SAMPLE_ZONE) ?? port.fileUrl(ref),
    // Nobody signs in here: whoever leaves picks whose eyes come next.
    signOut: async () => stage.set({ open: "who" }),
  };
}
const onTop = (): void => {
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
/** Opens a page as somebody. What is pressed meanwhile wins over what is still being opened. */
let opening = 0;
export async function go({ eyes, view, rest = null, signal = true }: Place): Promise<void> {
  const mine = (opening += 1);
  const wasLost = theClub().noSignal;
  theClub().noSignal = !signal;
  if (eyes.side === "staff") {
    const [port, { enter }] = await Promise.all([staffPort(eyes.id), import("../staff/enter.ts")]);
    if (mine !== opening) return;
    staff.set({ port, toast: null, menuOpen: false, view: view as StaffView, rest });
    await enter(port);
  } else {
    const port = memberPort(eyes);
    if (mine !== opening) return;
    if (eyes.as === "site") await (await import("./visitor.ts")).fillIn(theClub());
    if (mine !== opening) return;
    customer.set({ port, view: view as CustomerView, rest });
  }
  stage.set((s) => ({ eyes, open: null, busy: false, turn: s.turn + 1 }));
  onTop();
  if (wasLost && signal && typeof window !== "undefined") window.dispatchEvent(new Event("online"));
}
/** Somebody's own first page. */
export async function lookAs(eyes: Eyes): Promise<void> {
  if (eyes.side === "staff") {
    const [{ firstOf }, port] = await Promise.all([import("../staff/nav.ts"), staffPort(eyes.id)]);
    return go({ eyes, view: firstOf(port.me().roles, port)! });
  }
  return go({ eyes, view: eyes.as === "site" ? "join" : "home" });
}
/** Whom the visitor signed up, once the club took them in. */
export const ownEyes = (): Eyes | null => {
  const own = ownPerson(scene());
  return own === null ? null : { side: "member", as: "person", id: String(own["id"]) };
};

// ── stories ──
export function stepNow(): { step: Step; n: number; of: number; done: boolean; opened: boolean; /** Through the eyes the step is seen with, on whichever page. */ there: boolean } | null {
  const { story, at, seen, eyes } = stage.get();
  const steps = storyOf(story)?.steps;
  const step = steps?.[at];
  if (steps === undefined || step === undefined) return null;
  const opened = seen.includes(at);
  return { step, n: at, of: steps.length, done: isDone(at), opened, there: opened && JSON.stringify(step.at(scene()).eyes) === JSON.stringify(eyes) };
}
export function isDone(n: number): boolean {
  const { story, seen } = stage.get();
  const step = storyOf(story)?.steps[n];
  return step !== undefined && (step.done === undefined ? seen.includes(n) : step.done(scene()));
}
export async function takeStep(n: number): Promise<void> {
  const step = storyOf(stage.get().story)?.steps[n];
  if (step === undefined) return;
  const c = theClub();
  // Whoever skipped a step finds it done by the person whose step it was.
  if (step.before !== undefined || step.ready !== undefined) stage.set({ busy: true });
  c.noSignal = false;
  await step.before?.({ ...scene(), as: staffPort });
  if (c !== club) return;
  if (step.when !== undefined) c.goOn(typeof step.when === "function" ? step.when(scene()) : step.when);
  await step.ready?.({ ...scene(), as: staffPort });
  if (c !== club) return;
  stage.set((s) => ({ at: n, seen: s.seen.includes(n) ? s.seen : [...s.seen, n], open: null, busy: false }));
  await go(step.at(scene()));
}
/** A story begins with the club as it was, and with its first page open. */
export async function tellStory(id: string): Promise<void> {
  const story = storyOf(id);
  if (story === null) return;
  await fresh(story.season ?? "march");
  stage.set({ story: id, at: 0, seen: [] });
  await takeStep(0);
}

// ── the look, the light, the clock, a new start ──
export const themeNow = (): "light" | "dark" => staff.get().theme;
export function setTheme(theme: "light" | "dark"): void {
  staff.set({ theme });
  customer.set({ theme });
}
/** What stands in the club's settings: the example skin lies over the first look. */
const ownLook = (look: Look): string => (look === "pennant" ? "jersey" : look);
/** One of the club's own looks for its members' page, or the example skin over them. */
export async function setLook(look: Look): Promise<void> {
  const { wear } = await import("./wear.ts");
  await wear(look === "pennant");
  theClub().rows.get("settings")![0]!["page_look"] = ownLook(look);
  stage.set({ look });
  const { eyes, turn } = stage.get();
  // The page reads the look from the club's row: asked again, where it stands.
  if (eyes.side === "member") {
    customer.set({ port: memberPort(eyes) });
    stage.set({ turn: turn + 1 });
  }
}
/** The day and the hour the club has now. */
export const clockLabel = (): string => formatFor(languageStore.get().language, SAMPLE_ZONE, "EUR").when(new Date(theClub().now()).toISOString());

/** What a visitor typed goes with the club they typed it into: nothing of it stays on the device but the language. */
async function forget(): Promise<void> {
  (await import("./visitor.ts")).forgetForm();
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("clubs-") || key === "app-luggage") sessionStorage.removeItem(key);
    for (const key of Object.keys(localStorage)) if (key.startsWith("clubs-") && key !== "clubs-language") localStorage.removeItem(key);
  } catch {
    // No storage: nothing was kept.
  }
  for (const url of files.values()) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  files.clear();
}
/** The day the page was asked to play; none for today. */
let asked: string | undefined;
async function fresh(season: Season): Promise<void> {
  await forget();
  const next = new DemoClub(languageStore.get().language, { today: asked, season });
  next.rows.get("settings")![0]!["page_look"] = ownLook(stage.get().look);
  let told = false;
  const heard = () => { if (club === next) stage.set((s) => ({ saved: s.saved + 1 })); };
  next.onSaved = () => {
    if (told || club !== next) return;
    told = true;
    queueMicrotask(() => {
      told = false;
      heard();
      // A trainer's phone forgets its list only after the last save went through: look once more when it has.
      setTimeout(heard, 300);
    });
  };
  club = next;
  marks = marksOf(next);
  (window as unknown as { world?: DemoClub }).world = next;
}
/** The first state again. The language and the light stay. */
export async function startOver(today = asked): Promise<void> {
  asked = today;
  if (stage.get().look !== "jersey" && club !== null) await setLook("jersey");
  await tellStory("round");
}
/** The club's own words follow the page's language. */
export async function speak(): Promise<void> {
  if (club === null) return;
  club.speak(languageStore.get().language);
  const { port } = staff.get();
  if (stage.get().eyes.side === "staff" && port !== null) await (await import("../staff/enter.ts")).enter(port);
  stage.set((s) => ({ turn: s.turn + 1 }));
}
