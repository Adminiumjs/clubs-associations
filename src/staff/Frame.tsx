/**
 * The staff side's frame, and `Page`: each screen's title, a line under it, what is done from it, and its main act at the
 * bottom. On a phone the bar on top is the page's own, and the menu is behind the face.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import "./staff.css";

import { Sheet } from "../components/Sheet.tsx";
import { Choose, classes, Go, Icon, IconBtn, Initials, SelectField } from "../components/ui.tsx";
import { str } from "../data/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../i18n/locale.ts";
import { hrefOf } from "../app/address.ts";
import { menuOf, underOf, type StaffItem } from "./nav.ts";
import type { StaffMe } from "./port.ts";
import { clubStyle } from "../lib/clubColour.ts";
import { asksSecondFactor } from "./roles.ts";
import { goStaff, staff, useStaff } from "./state.ts";
import { TwoCurrencies } from "./TwoCurrencies.tsx";

/** Before there is a port: no part of the app is offered. */
const NO_PARTS = { has: () => false };
function Brand() {
  const { t } = useI18n();
  const club = useStaff((s) => s.club);
  return <bdi className="brand club hd" title={str(club["club_name"]) ?? undefined}>{str(club["short_name"]) ?? str(club["club_name"]) ?? t("app.name")}</bdi>;
}
const Entry = ({ item, here, icon = false }: { item: StaffItem; here: boolean; icon?: boolean }) => {
  const { t } = useI18n();
  return (
    <Go href={hrefOf(item.view)} onGo={() => goStaff(item.view)} aria-current={here ? "page" : undefined}>
      {icon ? <Icon name={item.icon} size={20} /> : null}
      {t(item.label)}
    </Go>
  );
};
/** Menu words behind a word of the bar. */
function More({ label, items, at }: { label: string; items: readonly StaffItem[]; at: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(ref.current?.contains(e.target as Node) ?? false)) setOpen(false);
    };
    document.addEventListener("keydown", away);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", away);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);
  useEffect(() => setOpen(false), [at]);
  return (
    <div className="office" ref={ref}>
      <button type="button" aria-expanded={open} aria-current={items.some((i) => i.view === at) ? "true" : undefined} onClick={() => setOpen(!open)}>
        {label}
        <Icon name="chevron-down" />
      </button>
      {open ? (
        <div className="card menu">
          {items.map((i) => (
            <Entry key={i.view} item={i} here={i.view === at} icon />
          ))}
        </div>
      ) : null}
    </div>
  );
}
function Menu({ me, onClose }: { me: StaffMe; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { port, view, theme, embedded } = useStaff((s) => s);
  const menu = menuOf(embedded || port === null ? [] : me.roles, port ?? NO_PARTS);
  const at = underOf(me.roles, port ?? NO_PARTS, view);
  return (
    <Sheet title={me.name === "" ? t("common.menu") : me.name} onClose={onClose}>
      {me.roles.length > 0 ? <p className="mut">{me.roles.map((r) => t(`role.${r}`)).join(" · ")}</p> : null}
      <nav className="menu" aria-label={t("common.menu")}>
        {[...menu.bar, ...menu.more].map((i) => (
          <Entry key={i.view} item={i} here={i.view === at} icon />
        ))}
      </nav>
      <SelectField label={t("staff.language")} value={locale} options={LANGUAGES.map((l) => ({ value: l, label: NATIVE[l] }))} onChange={(e) => void setLanguage(e.target.value as Language, true)} />
      <Choose label={t("staff.look")} value={theme} onPick={(next) => staff.set({ theme: next })} list={[{ value: "light", label: t("staff.light"), icon: "sun" }, { value: "dark", label: t("staff.dark"), icon: "moon" }]} />
      <div className="menu">
        <button type="button" onClick={() => void port?.signOut()}>
          <Icon name="log-out" size={20} />
          {t("staff.signOut")}
        </button>
      </div>
    </Sheet>
  );
}

/** How many of the pages stand in the bar: where the window is too narrow for all, the last of them go behind "More", never the name. */
function useFitting(count: number, locale: string): { ref: RefObject<HTMLElement | null>; fits: number } {
  const ref = useRef<HTMLElement>(null);
  const [fits, setFits] = useState(count);
  useEffect(() => {
    const anew = () => setFits(count);
    anew();
    window.addEventListener("resize", anew);
    return () => window.removeEventListener("resize", anew);
  }, [count, locale]);
  // Looked at after each change, and once more when the letters have arrived or a name has come in.
  const less = () => {
    const bar = ref.current;
    if (bar === null) return;
    const [all, last, pad] = [bar.getBoundingClientRect(), bar.lastElementChild!.getBoundingClientRect(), Number.parseFloat(getComputedStyle(bar).paddingInlineEnd) || 0];
    if (all.width > 0 && Math.max(last.right - (all.right - pad), all.left + pad - last.left) > 1) setFits((n) => Math.max(Math.min(n, fits) - 1, 2));
  };
  useLayoutEffect(less);
  useEffect(() => {
    const bar = ref.current;
    if (bar === null || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(less);
    for (const part of bar.children) watch.observe(part);
    return () => watch.disconnect();
  });
  return { ref, fits };
}

export function Frame({ me, children }: { me: StaffMe; children: ReactNode }) {
  const { t, locale, dir } = useI18n();
  const { port, view, embedded, theme, menuOpen, club } = useStaff((s) => s);
  const menu = menuOf(me.roles, port ?? NO_PARTS);
  const at = underOf(me.roles, port ?? NO_PARTS, view);
  const { ref, fits } = useFitting(menu.bar.length, locale);
  const [bar, more] = [menu.bar.slice(0, fits), [...menu.bar.slice(fits), ...menu.more]];
  return (
    <div className="jy of staff" data-side="staff" data-role={me.roles[0]} data-theme={theme} data-embedded={embedded} dir={dir} lang={locale} style={clubStyle(club["color"])}>
      {embedded ? null : (
        <header className="top" ref={ref}>
          <Brand />
          {menu.bar.length > 0 ? (
            <nav aria-label={t("common.menu")}>
              {bar.map((i) => (
                <Entry key={i.view} item={i} here={i.view === at} />
              ))}
              {more.length > 0 ? <More label={t("nav.more")} items={more} at={at} /> : null}
            </nav>
          ) : null}
          <span className="grow" />
          <button type="button" className="me" aria-label={`${t("common.menu")}: ${me.name}`} aria-expanded={menuOpen} onClick={() => staff.set({ menuOpen: true })}>
            <Icon name="user-round" size={21} />
            <span>{me.name}</span>
          </button>
        </header>
      )}
      {asksSecondFactor(me) ? (
        <div className="say warn" role="alert">
          <Icon name="shield-check" size={20} />
          <div>
            {t("staff.secondFactor")}{" "}
            <a href="/account/security" target="_top">
              {t("staff.secondFactorDo")}
            </a>
          </div>
        </div>
      ) : null}
      <TwoCurrencies />
      {children}
      {embedded || menu.bar.length === 0 ? null : (
        <nav className="tabs" aria-label={t("staff.often")}>
          {menu.bar.slice(0, 4).map((i) => (
            <Entry key={i.view} item={i} here={i.view === at} icon />
          ))}
        </nav>
      )}
      {menuOpen ? <Menu me={me} onClose={() => staff.set({ menuOpen: false })} /> : null}
    </div>
  );
}

/** The page somebody lands on takes no focus; the ones they go on to do, where the button they pressed is gone. */
let landed: string | null = null;
/** Where the heading was given the focus: a page that puts its loaded self in place of "Loading" gives it again. */
let placed: string | null = null;
export interface PageProps {
  title: ReactNode;
  sub?: ReactNode;
  /** What is done from the head of the page. */
  actions?: ReactNode;
  /** Where the arrow leads; on a page of the menu there is none. */
  onBack?: () => void;
  /** The main act, always at hand at the bottom. */
  act?: ReactNode;
  className?: string;
  children: ReactNode;
}
export function Page({ title, sub, actions, onBack, act, className, children }: PageProps) {
  const { t } = useI18n();
  const { port, view, rest } = useStaff((s) => s);
  const head = useRef<HTMLHeadingElement>(null);
  const name = port?.me().name ?? "";
  useEffect(() => {
    const here = `${view}/${rest ?? ""}`;
    if (landed !== null && (landed !== here || placed === here) && document.activeElement === document.body) {
      head.current?.focus();
      placed = here;
    }
    landed = here;
  }, [view, rest]);
  return (
    <main id="main" className={classes("page", className)} tabIndex={-1}>
      <header className="p-head">
        {onBack !== undefined ? <IconBtn icon="arrow-left" size={24} quiet label={t("common.back")} onClick={onBack} /> : null}
        <h1 ref={head} tabIndex={-1}>
          {title}
        </h1>
        {sub !== undefined ? <span className="sub-line">{sub}</span> : null}
        <span className="grow" style={{ flexBasis: 0 }} />
        {actions}
        <button type="button" className="me narrow" aria-label={`${t("common.menu")}: ${name}`} onClick={() => staff.set({ menuOpen: true })}>
          <Initials name={name} size={34} />
        </button>
      </header>
      <div className="p-body">{children}</div>
      {act !== undefined ? <footer className="p-foot">{act}</footer> : null}
    </main>
  );
}
