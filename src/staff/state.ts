/** The staff side's state: the port, the screen on show, the club, whether Adminium frames the page, a toast. */
import type { ReactNode } from "react";

import type { Row } from "../data/rows.ts";
import { createStore, useStore } from "../state/store.ts";
import type { StaffView } from "../surface-nav.ts";
import type { StaffPort } from "./port.ts";

export interface StaffState {
  port: StaffPort | null;
  view: StaffView;
  /** The screen's own part of the address (a member's id, a season), or null. */
  rest: string | null;
  /** The club's settings row; empty until somebody set it up, and for a role that may not read it. */
  club: Row;
  /** Adminium's sidebar holds the menu, so the app draws none. */
  embedded: boolean;
  theme: "light" | "dark";
  toast: ReactNode | null;
  menuOpen: boolean;
  /** Moves on after each write, so every read on the page is asked again. */
  version: number;
}
export const staff = createStore<StaffState>({ port: null, view: "today", rest: null, club: {}, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
export const useStaff = <T,>(pick: (s: StaffState) => T): T => useStore(staff, pick);

export const goStaff = (view: StaffView, rest: string | null = null): void => {
  staff.set({ view, rest, menuOpen: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const tell = (toast: ReactNode): void => staff.set({ toast });
/** Something was written: every read on the page is asked again. */
export const changed = (): void => staff.set((s) => ({ version: s.version + 1 }));
