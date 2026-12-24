/** The members' side: the club's name and a language on top, the screen on show, the few words for whoever is signed in, the legal links. It carries no staff screen and no sample. */
import { Suspense } from "react";

import { Loading } from "../components/States.tsx";
import { Go, Icon, type IconName } from "../components/ui.tsx";
import { LEGAL_KINDS, LOOKS } from "../data/public/port.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { clubStyle } from "../lib/clubColour.ts";
import type { PartKey } from "../manifest/parts.ts";
import { CustomerSkin, Slot } from "../skin/kit.tsx";
import { footerOf, headerOf } from "../skin/props.ts";
import { goCustomer, useCustomer } from "../state/customer.ts";
import type { CustomerView } from "../surface-nav.ts";
import { memberHref } from "./address.ts";
import { Caught } from "./Caught.tsx";
import { MEMBER_SCREENS } from "./memberScreens.ts";

interface Tab { view: CustomerView; label: MessageKey; icon: IconName; part?: PartKey; under: readonly CustomerView[] }
/** What a signed-in member goes to, at the bottom of a phone; `under`: the pages reached from it. */
const TABS: readonly Tab[] = [
  { view: "home", label: "member.home", icon: "house", under: ["join"] },
  { view: "owe", label: "member.owe", icon: "receipt-text", under: ["bill"] },
  { view: "training", label: "member.training", icon: "calendar-days", part: "sport", under: [] },
  { view: "account", label: "member.me", icon: "user-round", under: ["leave", "hours", "papers", "meeting"] },
];
/** Opened by a private link in a mail: about one thing, and no way to anything else. */
const ALONE: readonly CustomerView[] = ["bill", "stop", "decision"];

export function MemberApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, rest, theme } = useCustomer((s) => s);
  if (port === null) return null;
  const Screen = MEMBER_SCREENS[view];
  const club = port.company();
  const tabs = port.holds("customer") && !ALONE.includes(view) ? TABS.filter((tab) => tab.part === undefined || port.has(tab.part)) : [];
  return (
    <FormatProvider zone={port.zone()} currency={port.currency()}>
      <div className="jy customer" data-side="customer" data-theme={theme} data-look={LOOKS.find((l) => l === club["page_look"]) ?? LOOKS[0]} dir={dir} lang={locale} style={clubStyle(club["color"])}>
        <CustomerSkin view={view}>
          <header className="m-top">
            <Slot id="header" props={headerOf(club)} />
          </header>
          <Caught side="customer" at={`${view}/${rest ?? ""}`} page={(said) => <main className="m-main">{said}</main>}>
            <Suspense fallback={<main className="m-main"><Loading /></main>}>
              <Screen key={`${view}/${rest ?? ""}`} port={port} rest={rest} />
            </Suspense>
          </Caught>
          <footer>
            <Slot id="footer" props={footerOf(club)} />
            {/* The club's legal pages stand under every screen, whatever dresses the rest. */}
            <nav className="m-legal" aria-label={t("member.legal")}>
              {LEGAL_KINDS.map((kind) => (
                <Go key={kind} href={memberHref("legal", kind)} onGo={() => goCustomer("legal", kind)}>{t(`legal.${kind}`)}</Go>
              ))}
            </nav>
          </footer>
          {tabs.length === 0 ? null : (
            <nav className="m-tabs" aria-label={t("common.menu")}>
              {tabs.map((tab) => (
                <Go key={tab.view} href={memberHref(tab.view)} onGo={() => goCustomer(tab.view)} aria-current={tab.view === view || tab.under.includes(view) ? "page" : undefined}>
                  <Icon name={tab.icon} size={23} />
                  <span>{t(tab.label)}</span>
                </Go>
              ))}
            </nav>
          )}
        </CustomerSkin>
      </div>
    </FormatProvider>
  );
}
