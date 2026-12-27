/**
 * Screens in a test: drawn into a page of `happy-dom`, pressed and typed into as a person would. A file that uses it says
 * `// @vitest-environment happy-dom` on its first line.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";

import { MemberApp } from "../app/MemberApp.tsx";
import { StaffApp } from "../app/StaffApp.tsx";
import { samplePublic, type SamplePublic } from "../data/public/sample.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../data/sample/index.ts";
import type { World } from "../data/world.ts";
import { addWords, I18nProvider } from "../i18n/index.tsx";
import { MESSAGES } from "../i18n/messages.ts";
import { enter } from "../staff/enter.ts";
import { sampleStaff } from "../staff/sample.ts";
import { staff } from "../staff/state.ts";
import { customer } from "../state/customer.ts";
import type { CustomerView, StaffView } from "../surface-nav.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

for (const [tag, words] of Object.entries(MESSAGES)) addWords(tag, words);

let root: Root | null = null;
let page: HTMLElement | null = null;
/** Let every read that is on its way land. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 4 || (i < 400 && document.querySelector(".spin") !== null); i += 1) await act(async () => { await new Promise((r) => setTimeout(r, i < 4 ? 0 : 10)); });
}
export async function clean(): Promise<void> {
  if (root !== null) await act(async () => root!.unmount());
  page?.remove();
  root = page = null;
}
export async function draw(node: ReactElement, locale = "en-US"): Promise<HTMLElement> {
  await clean();
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
  await act(async () => root!.render(<I18nProvider locale={locale}>{node}</I18nProvider>));
  await settle();
  return page;
}

export interface Opened {
  page: HTMLElement;
  world: World;
}
/** A staff screen on the made-up club, as somebody who works there (`petra` of the board, `murat` the treasurer, `lena` the secretary, `ines`, `tobias`, `goran`, `ruth`, `nils`). */
export async function openStaff(view: StaffView, options: { as?: string; rest?: string; now?: number; locale?: string; prepare?: (world: World) => void; addOns?: readonly string[]; /** What Adminium counts money in; null while nobody has said it. */ currency?: string | null; /** The administrator of the Adminium itself, who holds no role of the app. */ admin?: boolean } = {}): Promise<Opened> {
  await clean();
  const world = sampleWorld(options.now);
  options.prepare?.(world);
  const person = SAMPLE_PEOPLE.find((p) => p.id === (options.as ?? "petra"));
  if (person === undefined) throw new Error(`nobody of the sample is called "${String(options.as)}"`);
  const port = sampleStaff(world, options.admin === true ? { ...person, roles: [] } : person, { ...(options.currency === undefined ? {} : { currency: options.currency }), ...(options.addOns === undefined ? {} : { addOns: options.addOns }) });
  staff.set({ port, view, rest: options.rest ?? null, toast: null, menuOpen: false });
  await enter(port);
  return { page: await draw(<StaffApp />, options.locale), world };
}
/** A page of the members' side on the made-up club; `as` signs somebody in by their name. */
export async function openMember(view: CustomerView, options: Omit<SamplePublic, "signedIn"> & { as?: string; rest?: string; now?: number; locale?: string; prepare?: (world: World) => void } = {}): Promise<Opened> {
  await clean();
  const world = sampleWorld(options.now);
  options.prepare?.(world);
  const person = options.as === undefined ? null : world.rows.get("people")!.find((p) => `${String(p["first_name"])} ${String(p["last_name"])}` === options.as);
  if (person === undefined) throw new Error(`nobody of the sample is called "${String(options.as)}"`);
  customer.set({ port: samplePublic(world, { signedIn: person === null ? null : String(person["id"]), ...(options.off === undefined ? {} : { off: options.off }) }), view, rest: options.rest ?? null });
  return { page: await draw(<MemberApp />, options.locale), world };
}

const words = (el: Element): string => (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
export const textOf = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The control with these words, by what a reader hears. */
export function control(within: ParentNode, name: string | RegExp, tags = "button, a, summary"): HTMLElement {
  const all = [...within.querySelectorAll<HTMLElement>(tags)];
  const hit = all.find((el) => (typeof name === "string" ? words(el) === name : name.test(words(el))));
  if (hit === undefined) throw new Error(`no control "${String(name)}" among: ${all.map(words).join(" | ")}`);
  return hit;
}
export const has = (within: ParentNode, name: string | RegExp): boolean => [...within.querySelectorAll<HTMLElement>("button, a, summary")].some((el) => (typeof name === "string" ? words(el) === name : name.test(words(el))));
export async function press(el: HTMLElement): Promise<void> {
  await act(async () => el.click());
  await settle();
}
export async function type(el: Element | null, value: string): Promise<void> {
  if (el === null) throw new Error("nothing to type into");
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  await settle();
}
/** The field under a label. */
export function field(within: ParentNode, label: string | RegExp): HTMLInputElement {
  const all = [...within.querySelectorAll("label")];
  const hit = all.find((l) => (typeof label === "string" ? textOf(l) === label : label.test(textOf(l))));
  const el = hit?.htmlFor ? document.getElementById(hit.htmlFor) : hit?.querySelector("input");
  if (el == null) throw new Error(`no field "${String(label)}" among: ${all.map(textOf).join(" | ")}`);
  return el as HTMLInputElement;
}
export const dialog = (): HTMLElement => {
  const el = document.querySelector<HTMLElement>('[role="dialog"]');
  if (el === null) throw new Error("no sheet is open");
  return el;
};
