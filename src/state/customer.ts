/** The state of the members' page: its port, the page on show, and the look. */
import type { PublicPort } from "../data/public/port.ts";
import type { CustomerView } from "../surface-nav.ts";
import { createStore, useStore } from "./store.ts";

export interface CustomerState {
  port: PublicPort | null;
  view: CustomerView;
  /** The screen's own part of the address (a step of the form, a bill's id, a legal page), or null. */
  rest: string | null;
  theme: "light" | "dark";
}
export const customer = createStore<CustomerState>({ port: null, view: "home", rest: null, theme: "light" });
export const useCustomer = <T,>(pick: (s: CustomerState) => T): T => useStore(customer, pick);
export const goCustomer = (view: CustomerView, rest: string | null = null): void => {
  customer.set({ view, rest });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
