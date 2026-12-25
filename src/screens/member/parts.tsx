/** What the members' screens share: a page, who it is for, rows that lead on, and the small print. */
import "./member.css";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { memberHref } from "../../app/address.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { NextTo, Shirt } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { classes, Go, Icon, type IconName } from "../../components/ui.tsx";
import { clubMail, readFamily, type Family } from "../../data/public/people.ts";
import { isSignedOut, type PublicPort } from "../../data/public/port.ts";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { customer, goCustomer } from "../../state/customer.ts";
import { createStore, useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import type { CustomerView } from "../../surface-nav.ts";
import { SignIn } from "./SignIn.tsx";

/** A page that reads out its heading and shows something else for it: a shirt with a sum, a day. */
export const Heading = ({ children }: { children: string }) => <span className="vh">{children}</span>;

const CONJUNCTION: Record<string, Intl.ListFormat> = {};
/** "Mila and Emil", in the reader's language. */
export function useNames(): (names: readonly string[]) => string {
  const { locale } = useI18n();
  const list = (CONJUNCTION[locale] ??= new Intl.ListFormat(locale, { type: "conjunction", style: "long" }));
  return (names) => list.format(names);
}

/** Set when a session ended under somebody's hands: the page asks for a new one and keeps what they typed. */
const session = createStore<{ over: boolean }>({ over: false });
/** Half an hour is over: the page asks to sign in, and the words at the bottom of it, which were for members, go. */
function isOver(): void {
  session.set({ over: true });
  customer.set({});
}
/** A press of a member: when it hears that half an hour is over, the page asks to sign in, and the press can be made again. */
export function useSigned(): ReturnType<typeof useSaving> {
  const saving = useSaving();
  return {
    ...saving,
    failed: saving.failed && !isSignedOut(saving.error),
    run: (work) =>
      saving.run(async () => {
        try {
          await work();
        } catch (error) {
          if (isSignedOut(error)) isOver();
          throw error;
        }
      }),
  };
}

/**
 * Around every page that is somebody's: a stranger signs in first, and whoever has been here for half an hour signs in once
 * more. The page stays behind it as it was, so nothing typed is lost; for another person it begins anew.
 */
export function Signed({ port, title, back, children }: { port: PublicPort; title: string; back?: () => void; children: (family: Family, reload: () => void) => ReactNode }) {
  const { over } = useStore(session, (s) => s);
  const [turn, setTurn] = useState(0);
  const held = port.holds("customer");
  const readThem = () =>
    readFamily(port).catch((error: unknown) => {
      if (isSignedOut(error)) isOver();
      throw error;
    });
  const read = useKept(useAsync(() => (held ? readThem() : Promise.resolve(null)), [port, held, turn]));
  const whose = useRef<string | null>(null);
  const done = () => {
    session.set({ over: false });
    // The words at the bottom of the page come with it.
    customer.set({});
    setTurn((n) => n + 1);
  };
  const family = read.status === "ready" ? read.value : null;
  if (family !== null) whose.current = String(family.me["id"]);
  const ended = over || (read.status === "error" && isSignedOut(read.error));
  if (!held && whose.current === null) return <SignIn port={port} over={ended} onDone={done} />;
  const asks = ended || !held;
  return (
    <>
      {asks ? <SignIn port={port} over onDone={done} /> : null}
      <div className="mb-signed" hidden={asks}>
        {family !== null ? (
          <div key={whose.current} className="mb-signed">{children(family, read.reload)}</div>
        ) : asks ? null : (
          <MemberPage title={title} onBack={back}>
            {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Lost port={port} />}
          </MemberPage>
        )}
      </div>
    </>
  );
}
/** Signed in, and Adminium knows nobody by it any more. */
function Lost({ port }: { port: PublicPort }) {
  const { t, gap } = useI18n();
  return <p>{t("mb.nobody")}{gap}<WriteTo port={port} /></p>;
}
/** What was read under a signed-in page; a session that ended while reading is asked for again. */
export function Read<V>({ of, children }: { of: ReturnType<typeof useAsync<V>>; children: (value: V) => ReactNode }) {
  const kept = useKept(of);
  const out = kept.status === "error" && isSignedOut(kept.error);
  useSessionEnd(out);
  if (kept.status === "ready") return <>{children(kept.value)}</>;
  if (kept.status === "loading" || out) return <Loading />;
  return <NotRead error={kept.error} onRetry={kept.reload} />;
}
function useSessionEnd(out: boolean): void {
  const told = useRef(false);
  if (out && !told.current) {
    told.current = true;
    queueMicrotask(isOver);
  }
  if (!out) told.current = false;
}

// ── small print, and rows that lead on ──
/** Under a text that binds somebody: it is a sample until the club has had it checked. */
export function Sample() {
  const { t } = useI18n();
  return <span className="mb-sample">{t("mb.sample")}</span>;
}
export const Why = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <p className="mb-why"><Icon name={icon} size={22} /><span>{children}</span></p>
);
/** The club's own mail address, to press. */
export function WriteTo({ port }: { port: PublicPort }) {
  const { t } = useI18n();
  const mail = clubMail(port);
  return mail === null ? <>{t("mb.askClub")}</> : <a href={`mailto:${mail}`}><bdi dir="ltr">{mail}</bdi></a>;
}
export const LinkTo = ({ icon, view, rest = null, children, right }: { icon: IconName; view: CustomerView; rest?: string | null; children: ReactNode; right?: ReactNode }) => (
  <Go href={memberHref(view, rest)} onGo={() => goCustomer(view, rest)} className="mb-link">
    <Icon name={icon} size={22} />
    <span className="grow">{children}</span>
    {right === undefined ? null : <span className="end">{right}</span>}
    <Icon name="chevron-right" size={22} />
  </Go>
);
/** The same, where it opens something on this page. */
export const Opens = ({ icon, onPress, children, right }: { icon: IconName; onPress: () => void; children: ReactNode; right?: ReactNode }) => (
  <button type="button" className="bare mb-link" onClick={onPress}>
    <Icon name={icon} size={22} />
    <span className="grow">{children}</span>
    {right === undefined ? null : <span className="end">{right}</span>}
    <Icon name="chevron-right" size={22} />
  </button>
);
export const Fold = ({ icon, title, children }: { icon: IconName; title: ReactNode; children: ReactNode }) => (
  <details className="mb-fold rule">
    <summary><Icon name={icon} size={22} /><span className="grow">{title}</span><Icon name="chevron-down" size={22} /></summary>
    <div style={{ paddingBottom: 14 }}>{children}</div>
  </details>
);
/** A heading, a strong line, and what stands under it. */
export const Sect = ({ title, right, children, plain = false }: { title: ReactNode; right?: ReactNode; children: ReactNode; plain?: boolean }) => (
  <section className="mb-sect">
    <div className="row wrap" style={{ alignItems: "baseline", paddingBottom: 9, gap: "0 12px" }}><h2 className="grow">{title}</h2>{right}</div>
    {plain ? children : <div className="rule">{children}</div>}
  </section>
);
/** One of a few, below each other. */
export function Radios<V extends string>({ label, list, value, onPick, error }: { label: string; list: readonly { value: V; label: ReactNode; sub?: ReactNode; under?: ReactNode }[]; value: V | null; onPick: (v: V) => void; error?: ReactNode }) {
  const name = useId();
  const bad = error !== undefined && error !== null;
  return (
    <div role="radiogroup" aria-label={label} {...(bad ? { "aria-describedby": `${name}-e` } : {})} className={classes(bad && "mb-bad")}>
      {list.map((one, i) => (
        <div key={one.value} className={i > 0 ? "li" : undefined}>
          <label className="tick mb-radio">
            <input type="radio" className="vh" name={name} checked={value === one.value} onChange={() => onPick(one.value)} />
            <span className={classes("box round", value === one.value && "on")} aria-hidden="true">{value === one.value ? <Icon name="check" size={20} /> : null}</span>
            <span><b>{one.label}</b>{one.sub === undefined ? null : <span className="sm mut">{one.sub}</span>}</span>
          </label>
          {value === one.value ? one.under : null}
        </div>
      ))}
      {bad ? <Wrong id={`${name}-e`}>{error}</Wrong> : null}
    </div>
  );
}
export const Wrong = ({ id, children }: { id?: string; children: ReactNode }) => <p className="err" role="alert" {...(id === undefined ? {} : { id })}><Icon name="circle-alert" /><span>{children}</span></p>;
/** After a press that found something missing: the first of it is looked at, and heard. */
export function lookAtFirstFault(): void {
  setTimeout(() => {
    const at = document.querySelector<HTMLElement>("#main :is([aria-invalid='true'], .mb-bad input, .mb-bad button)");
    at?.focus();
    at?.scrollIntoView?.({ block: "center" });
  }, 0);
}
/** "Step 2 of 3", above the heading. */
export function Steps({ now, of }: { now: number; of: number }) {
  const { t } = useI18n();
  return (
    <div className="mb-steps">
      <div className="way" aria-hidden="true">{Array.from({ length: of }, (_, i) => <span key={i} className={i + 1 < now ? "done" : i + 1 === now ? "now" : undefined}><span className="b" /></span>)}</div>
      <p><b>{t("mb.step", { a: now, b: of })}</b></p>
    </div>
  );
}
export const nameOf = (row: Record<string, unknown>): string => str(row["name"]) ?? "";
/** Something opened on the same address: its heading is read out, and what stood there before gets the reader back. */
export function SubPage({ title, onBack, children }: { title: ReactNode; onBack: () => void; children: ReactNode }) {
  useEffect(() => {
    const look = () => document.querySelector<HTMLElement>(".mb-signed:not([hidden]) #main h1, #main h1")?.focus({ preventScroll: true });
    look();
    window.scrollTo?.(0, 0);
    return () => void setTimeout(() => (document.activeElement === document.body ? look() : undefined), 0);
  }, []);
  return <MemberPage title={title} onBack={onBack}>{children}</MemberPage>;
}
/** The sum on a shirt, in the club's colour, and the whole field leads on. */
export const Needs = ({ name, sum, line, href, onGo, children }: { name: string; sum: string; line: ReactNode; href: string; onGo: () => void; children: ReactNode }) => (
  <div className="mb-needs"><NextTo href={href} onGo={onGo} line={<><Shirt name={name} no={sum} size={70} /><span className="mb-lead">{line}</span></>}>{children}</NextTo></div>
);
/** The sum in ink: nothing is to be done. */
export const Calm = ({ name, sum, hollow, line, act }: { name: ReactNode; sum: string; hollow?: boolean; line: ReactNode; act?: ReactNode }) => (
  <div className="mb-calm"><Shirt name={name} no={sum} size={70} {...(hollow === true ? { hollow } : {})} /><div className="col" style={{ alignItems: "flex-start" }}><p className="mb-lead">{line}</p>{act}</div></div>
);
/** A number the bank knows, in the figures' face; what else stands in a sentence keeps the sentence's own. */
export const Ref = ({ children }: { children: ReactNode }) => <bdi className="m mb-ref" dir="ltr">{children}</bdi>;
/** What takes the focus when it appears, because the button that opened it has gone. */
export const takesFocus = (el: HTMLElement | null): void => el?.focus({ preventScroll: true });
