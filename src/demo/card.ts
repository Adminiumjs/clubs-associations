/**
 * What the website's demo card offers for Clubs & Associations, and its words. `vite.config.ts` writes `demo.json` from it in the demo
 * build. A shortcut is a story, from the side of whoever is looking.
 *
 * The config reads this file, so nothing here may touch the page.
 */
import { DEMO_WORDS } from "./words.ts";

export const DEMO_DIR = "clubs";
export const CARD_MESSAGES: Record<string, Record<string, string>> = DEMO_WORDS;

export const PERSONAS = { member: null, trainer: "tobias", secretary: "lena", treasurer: "murat" } as const;
export type Persona = keyof typeof PERSONAS;
const story = (id: string, icon: string) => ({ id, icon, labelKey: `demo.${id}.title` });
const screen = (persona: Persona, id: string, icon: string, shortcuts: ReturnType<typeof story>[] = []) => ({
  id, view: id, icon, persona, side: persona === "member" ? ("customer" as const) : ("staff" as const), labelKey: `demo.screen.${id}`, ...(shortcuts.length === 0 ? {} : { shortcuts }),
});
const who = (id: Persona, icon: string) => ({ id, icon, labelKey: `demo.persona.${id}`, who: { labelKey: `demo.persona.${id}.who` } });
export const DEMO_CARD = {
  appKey: "clubs",
  dir: DEMO_DIR,
  frames: ["phone", "tablet", "desktop"] as ("desktop" | "tablet" | "phone")[],
  note: { labelKey: "demo.note" },
  personas: [who("member", "user-round"), who("trainer", "calendar-days"), who("secretary", "users"), who("treasurer", "landmark")],
  screens: [
    screen("member", "home", "house", [story("join", "file-pen")]),
    screen("trainer", "training", "calendar-days", [story("marks", "circle-check")]),
    screen("secretary", "today", "house"),
    screen("secretary", "meetings", "gavel", [story("meeting", "gavel")]),
    screen("treasurer", "runs", "repeat", [story("run", "send"), story("back", "undo-2"), story("late", "clock-alert")]),
    screen("treasurer", "book", "book-open", [story("month", "calendar-check"), story("gift", "gift"), story("audit", "eye")]),
  ],
  clock: { advance: [], reset: { labelKey: "demo.again" } },
};
