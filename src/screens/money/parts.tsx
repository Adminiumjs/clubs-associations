/** What the money pages share: the letter's head with its number, the narrow column with the one next step, rows to answer, letters to print. */
import { useEffect, useState, type ReactNode } from "react";

import "./money.css";

import { Saving, Shirt } from "../../components/club.tsx";
import { useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Icon, type IconName } from "../../components/ui.tsx";
import { byId, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";

const WIDE = "(min-width: 1200px)";
/** Room for the narrow column beside the page; without it, what stood there goes to the bar at the bottom. */
export function useWide(): boolean {
  const ask = () => (typeof matchMedia === "function" ? matchMedia(WIDE).matches : true);
  const [wide, setWide] = useState(ask);
  useEffect(() => {
    if (typeof matchMedia !== "function") return undefined;
    const media = matchMedia(WIDE);
    const on = () => setWide(media.matches);
    media.addEventListener("change", on);
    return () => media.removeEventListener("change", on);
  }, []);
  return wide;
}
/** Nobody closes the window by mistake while something is being saved; the browser asks in its own words. */
export function useStay(busy: boolean): void {
  useEffect(() => {
    if (!busy) return undefined;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [busy]);
}
/** A read that is asked again after every write on this page, and keeps what it showed until the new answer is there. */
export function useRows<V>(read: () => Promise<V>, deps: readonly unknown[]) {
  const version = useStaff((s) => s.version);
  return useKept(useAsync(read, [...deps, version]));
}
export type Rows<V> = ReturnType<typeof useRows<V>>;
/** The page while it is read, or why it could not be. */
export const NotYet = ({ title, read, children }: { title: string; read: Rows<unknown>; children?: ReactNode }) => (
  <Page title={title}>{read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : (children ?? <Loading />)}</Page>
);

/** Who works here, by the ids a row keeps; Adminium may not say, and then it is "somebody else". */
export async function namesOf(port: StaffPort): Promise<Map<string, string>> {
  const list = await port.signIns().catch(() => null);
  const me = port.me();
  return new Map([...(list ?? []).map((p) => [p.id, p.name] as const), ...(me.id === null ? [] : [[me.id, me.name] as const])]);
}
export const nameOf = (people: ReadonlyMap<string, Row>, id: unknown): string => str(people.get(String(id))?.["name"]) ?? "–";
export const firstOf = (people: ReadonlyMap<string, Row>, id: unknown): string => str(people.get(String(id))?.["first_name"]) ?? nameOf(people, id);
export async function peopleOf(port: StaffPort, ids: readonly unknown[]): Promise<Map<string, Row>> {
  const some = [...new Set(ids.filter((x) => x !== null && x !== undefined).map(String))];
  return some.length === 0 ? new Map() : byId(await port.rows("people", { where: [{ column: "id", op: "in", value: some }] }));
}

/** The number, and beside it what a person would write. */
export function Head({ name, no, size = 200, hollow, fill, note, icon = "pencil", children }: { name: ReactNode; no: ReactNode; size?: number; hollow?: boolean; fill?: number; note?: ReactNode; icon?: IconName; children: ReactNode }) {
  return (
    <div className="mo-head">
      <Shirt name={name} no={String(no)} size={size} {...(hollow === undefined ? {} : { hollow })} {...(fill === undefined ? {} : { fill })} />
      <div className="beside">
        <p className="say-it">{children}</p>
        {note === undefined ? null : <Note icon={icon}>{note}</Note>}
      </div>
    </div>
  );
}
export const Note = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <p className="row" style={{ gap: 9, alignItems: "flex-start" }}><Icon name={icon} size={22} style={{ marginTop: 1 }} /><span>{children}</span></p>
);
export const Sect = ({ title, small = false, right, id, children }: { title?: ReactNode; small?: boolean; right?: ReactNode; id?: string; children: ReactNode }) => (
  <section className="mo-sect" id={id}>
    {title === undefined ? null : right === undefined ? <h2 className={classes(small && "sm-h")}>{title}</h2> : <div className="mo-tools" style={{ marginBottom: 14 }}><h2 className="grow">{title}</h2>{right}</div>}
    {children}
  </section>
);
/**
 * A money page. Its name is only read out where the number says it already; `shown` puts it on the page. `side` stands beside it where there is room, below it where there is none; `act` is the one next step: at the
 * end of the narrow column, or in the bar at the bottom with `brief` before it.
 */
export function MoneyPage({ title, onBack, actions, side, act, brief, top, shown = false, children }: { title: string; shown?: boolean; onBack?: () => void; actions?: ReactNode; side?: ReactNode; act?: ReactNode; brief?: ReactNode; top?: ReactNode; children: ReactNode }) {
  const wide = useWide();
  const beside = side !== undefined || act !== undefined;
  return (
    <Page title={shown ? title : <span className="mo-t">{title}</span>} onBack={onBack} actions={actions} {...(wide || act === undefined ? {} : { act: <div className="mo-bar">{brief}<div className="mo-act">{act}</div></div> })}>
      {top}
      <div className={classes("mo-two", wide && beside && "with")}>
        <div className="mo-main">{children}</div>
        {wide && beside ? <aside className="mo-side">{side}{act}</aside> : side === undefined ? null : <aside className="mo-side">{side}</aside>}
      </div>
    </Page>
  );
}
/** "To be paid on", and the day in large. */
export const BigDay = ({ label, at, children }: { label: ReactNode; at: string; children?: ReactNode }) => {
  const f = useFormat();
  return (
    <div className="rule" style={{ paddingTop: 14 }}>
      <p>{label}</p>
      <p className="mo-when"><bdi>{f.day(at)}</bdi></p>
      {children === undefined ? null : <p className="mut">{children}</p>}
    </div>
  );
};
/** An account inside a sentence, by its last four figures. */
export const Ends = ({ last }: { last: unknown }) => <bdi className="m">…{String(last ?? "–")}</bdi>;
/** Something to settle: who, why, and the ways to do it; once answered, one line and a way back. */
export function Ask({ who, why, right, answered, icon = "check", onChange, children, lines = false }: { who: ReactNode; why: ReactNode; right?: ReactNode; answered?: ReactNode; icon?: IconName; onChange?: () => void; children?: ReactNode; lines?: boolean }) {
  const { t } = useI18n();
  if (answered !== undefined)
    return (
      <li className="done">
        {lines ? <div><h3>{who}</h3><p className="row" style={{ gap: 9, marginTop: 3 }}><Icon name={icon} size={21} /><span>{answered}</span></p></div> : <><h3>{who}</h3><span className="row" style={{ gap: 9 }}><Icon name={icon} size={21} /><span>{answered}</span></span></>}
        {onChange === undefined ? right === undefined ? null : <div className="sum">{right}</div> : <div className="sum">{right}{right === undefined ? null : <br />}<Btn kind="quiet" onClick={onChange}>{t("mo.change")}</Btn></div>}
      </li>
    );
  if (lines) return <li><div><h3>{who}</h3><div style={{ marginTop: 3 }}>{why}</div></div><div className="sum">{right}</div><div className="answers">{children}</div></li>;
  return <li><h3>{who}</h3><p>{why}</p><div className="answers">{children}</div></li>;
}
/** How far a long change has come, drawn in its calls: twenty rows each, or line by line. */
export const Going = ({ done, of, by = 20 }: { done: number; of: number; by?: number }) => {
  const parts = Math.max(1, Math.ceil(of / by));
  return <Saving parts={parts} size={(i) => Math.min(by, of - i * by)} done={done >= of ? parts : Math.floor(done / by)} saved={done} of={of} />;
};
/** Copies a link to this page of the app, to be sent by whoever wants to send it. */
export function CopyLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(new URL(href, location.href).href).then(() => setDone(true), () => undefined);
  return <Btn icon={done ? "check" : "copy"} onClick={copy}>{done ? t("mo.copied") : children}</Btn>;
}
export const joined = (parts: readonly ReactNode[], comma: string): ReactNode => parts.map((p, i) => <span key={i}>{i === 0 ? null : comma}{p}</span>);
/** What a payer's answers were, kept on this device only: the sums are worked out anew each time, but nobody is asked twice. */
export function kept<V>(key: string, empty: V): V {
  try {
    return { ...empty, ...(JSON.parse(localStorage.getItem(`clubs-${key}`) ?? "{}") as Partial<V>) };
  } catch {
    return empty;
  }
}
export function keepHere(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(`clubs-${key}`);
    else localStorage.setItem(`clubs-${key}`, JSON.stringify(value));
  } catch {
    // A browser that keeps nothing asks again.
  }
}
