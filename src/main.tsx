/**
 * The start: one side a build (`surface.ts`), each behind its own import inside a branch that folds when the app is built,
 * so a page carries its side alone and the sample club is in the sample build only.
 */
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { attachUrlSync } from "@adminiumjs/app-kit/url";
import { connectToHost } from "@adminiumjs/app-kit/embed";
import { readFrame } from "@adminiumjs/public-client/frame";

import "./styles/jersey.css";

import { CUSTOMER_NAV, CUSTOMER_PARAMS, setBase, STAFF_NAV, STAFF_PARAMS } from "./app/address.ts";
import type { PublicPort } from "./data/public/port.ts";
import { LanguageRoot } from "./i18n/index.tsx";
import { browserLanguages, keptLanguage, pickLanguage, setLanguage } from "./i18n/locale.ts";
import { showStartupFailure } from "./startupFailure.ts";
import { CONNECTED, DEMO, HOSTED, SAMPLE, SURFACE_SIDE } from "./surface.ts";
import { APP_KEY, type CustomerView, type StaffView } from "./surface-nav.ts";

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root: check index.html");
const mount: HTMLElement = container;
const render = (node: ReactElement) =>
  createRoot(mount).render(
    <StrictMode>
      <LanguageRoot>{node}</LanguageRoot>
    </StrictMode>,
  );
const dark = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
const themeNow = (): "light" | "dark" => (dark() ? "dark" : "light");

/** The visitor's language, also where the page stops before it chose one. In a frame on the club's website, that site says it. */
const chooseLanguage = () => setLanguage(pickLanguage(readFrame()?.lang, keptLanguage(), ...browserLanguages()));

/** Adminium's address and key, asked at this page's own mount; null after saying why there is none. */
async function livePort(): Promise<PublicPort | null> {
  const { customerConfig, listedSites } = await import("./publicConfig.ts");
  const config = await customerConfig();
  if (config === null || config === "closed") {
    await chooseLanguage();
    showStartupFailure(mount, config === null ? "startup.noConfig" : "startup.closed");
    return null;
  }
  const [{ livePublic }, { wearSkin }] = await Promise.all([import("./data/public/live.ts"), import("./skin/wear.ts")]);
  await wearSkin(config, async () => {
    const again = await customerConfig();
    return again === null || again === "closed" ? null : again;
  });
  const port = await livePublic(config, { framed: readFrame() !== null, keep: 60_000 });
  if (port === null) {
    await chooseLanguage();
    showStartupFailure(mount, "startup.noConfig");
  } else (await import("./data/public/frame.ts")).joinSite(listedSites());
  return port;
}

/** A private link carries its key behind the `#`, which no server sees: opened, and taken off the address. */
async function openLink(port: PublicPort, view: CustomerView): Promise<void> {
  const { linkFromFragment } = await import("@adminiumjs/public-client");
  const link = linkFromFragment(location.hash);
  if (link === null) return;
  if (view === "bill") await port.open("bill", link.token);
  else if (view === "stop") await port.open("mandate", link.token);
  else if (view === "decision") await port.open("decision", link.token);
  else await port.openSignIn(link.token);
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
}

async function bootCustomer(): Promise<void> {
  await import("./styles/member.css");
  let port: PublicPort | null;
  if (SAMPLE) {
    const [{ memberAt, openWorld }, { samplePublic }] = await Promise.all([import("./dev/open-world.ts"), import("./data/public/sample.ts")]);
    const ask = new URLSearchParams(location.search);
    const world = openWorld(ask);
    port = samplePublic(world, { signedIn: memberAt(world, ask.get("as")) });
  } else port = await livePort();
  if (port === null) return;
  const [{ customer, goCustomer }, { MemberApp }] = await Promise.all([import("./state/customer.ts"), import("./app/MemberApp.tsx")]);
  // In a frame on the club's website, that site says how the page looks and which language it speaks.
  const frame = readFrame();
  customer.set({ port, theme: frame?.theme ?? themeNow() });
  let bridge: { navigated: (path: string) => void } | null = null;
  const sync = attachUrlSync<CustomerView>({
    nav: CUSTOMER_NAV, params: CUSTOMER_PARAMS, side: "customer", bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => goCustomer(view, rest ?? null), current: () => customer.get().view, currentRest: () => customer.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  setBase(sync.base);
  await openLink(port, customer.get().view);
  bridge = await connectToHost(APP_KEY, "customer", sync.path(), { onTheme: (theme) => customer.set({ theme }), onPath: (path) => sync.applyPath(path) });
  customer.subscribe(sync.reflect);
  await chooseLanguage();
  render(<MemberApp />);
}

async function bootStaff(): Promise<void> {
  const [{ staff, goStaff }, { StaffApp }] = await Promise.all([import("./staff/state.ts"), import("./app/StaffApp.tsx")]);
  let theme = themeNow();
  if (SAMPLE) {
    await (await import("./dev/open-staff.ts")).openStaffSample(new URLSearchParams(location.search));
    await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  } else {
    const [{ loadStaffConfig }, { liveStaff }, { enter }] = await Promise.all([import("@adminiumjs/app-kit/staff"), import("./staff/live.ts"), import("./staff/enter.ts")]);
    const load = () => loadStaffConfig({ hosted: HOSTED, base: import.meta.env.BASE_URL, pathname: location.pathname });
    const config = await load();
    if (config === null) {
      showStartupFailure(mount, "startup.noConfig");
      return;
    }
    if (config.theme === "dark" || config.theme === "light") theme = config.theme;
    const port = liveStaff(config, async () => (await load())?.csrfToken ?? null);
    staff.set({ port });
    await Promise.all([enter(port), setLanguage(pickLanguage(keptLanguage(), config.locale, ...browserLanguages()))]);
  }
  staff.set({ theme });
  let bridge: { navigated: (path: string) => void; embedded: boolean } | null = null;
  const sync = attachUrlSync<StaffView>({
    nav: STAFF_NAV, params: STAFF_PARAMS, side: "staff", bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => goStaff(view, rest ?? null), current: () => staff.get().view, currentRest: () => staff.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  setBase(sync.base);
  bridge = await connectToHost(APP_KEY, "staff", sync.path(), { onTheme: (next) => staff.set({ theme: next }), onPath: (path) => sync.applyPath(path) });
  staff.set({ embedded: bridge.embedded });
  staff.subscribe(sync.reflect);
  render(<StaffApp />);
}

/** `?parts`: every shared part on one page, for looking at them. In the sample build only. */
async function bootParts(): Promise<void> {
  const { Parts } = await import("./dev/Parts.tsx");
  await Promise.all([import("./styles/member.css"), setLanguage(pickLanguage(new URLSearchParams(location.search).get("lang"), keptLanguage(), ...browserLanguages()))]);
  render(<Parts theme={new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light"} />);
}

/** The website's demo: both sides over one club, with a bar of its own. */
async function bootDemo(): Promise<void> {
  const [{ DemoRoot, startDemo }] = await Promise.all([import("./demo/boot.tsx"), setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()))]);
  await startDemo(themeNow());
  render(<DemoRoot />);
}

const failed = async (error: unknown) => {
  console.error(error);
  const code = typeof (error as { code?: unknown } | null)?.code === "string" ? (error as { code: string }).code : null;
  await chooseLanguage();
  // Public pages switched off in Adminium are no fault of this page: it is not open yet.
  if (code === "PUBLIC_API_DISABLED") showStartupFailure(mount, "startup.closed");
  else showStartupFailure(mount, "startup.title", code);
};
// The sample build holds both sides: `?side=staff` opens the staff side.
if (DEMO) void bootDemo().catch(failed);
else if (SURFACE_SIDE === "staff") void bootStaff().catch(failed);
else if (SAMPLE && new URLSearchParams(location.search).has("parts")) void bootParts().catch(failed);
else if (SAMPLE && new URLSearchParams(location.search).get("side") === "staff") void bootStaff().catch(failed);
else if (HOSTED || CONNECTED || SAMPLE) void bootCustomer().catch(failed);
