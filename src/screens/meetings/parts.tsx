/** What the pages of a meeting share: an item with its kind, somebody found by name, a paper that prints, the word of a rule. */
import { useEffect, useState, type ReactNode } from "react";

import "./meetings.css";

import { Paper } from "../../components/club.tsx";
import { Failed, type useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, classes, Icon, TextField } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { MoneyPage, useWide } from "../money/parts.tsx";
import { refusalOf } from "../../staff/port.ts";
import { changed } from "../../staff/state.ts";

export const KINDS = ["report", "decision", "election", "statutes"] as const;
export type ItemKind = (typeof KINDS)[number];
export const isVote = (item: Row): boolean => item["kind"] !== "report";
/** A change of the statutes needs three quarters by law, until the statutes themselves say something else. */
export const needsOf = (item: Row): "simple" | "two_thirds" | "three_quarters" => {
  const n = item["needs"];
  if (item["kind"] === "statutes" && (n === undefined || n === null)) return "three_quarters";
  return n === "two_thirds" || n === "three_quarters" ? n : "simple";
};
export const kindText = (t: T, item: Row): string => (isVote(item) ? t(`gm.kind.${String(item["kind"]) as ItemKind}`, { needs: t(`gm.needs.${needsOf(item)}`) }) : t("gm.kind.report"));
/** "Seven items": small numbers as words, as a person writes them. */
export const wordFor = (t: T, n: number): string => (n >= 1 && n <= 12 ? t(`gm.n.${String(n)}` as MessageKey) : String(n));
export const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss").replaceAll("ł", "l").replaceAll("Ł", "L").replaceAll("ø", "o").toLowerCase();

/** Where the app says what a rule means: from the club's settings, and never a lawyer's word. */
export const Rule = ({ children }: { children?: ReactNode }) => {
  const { t } = useI18n();
  return <p className="sm mut">{children}{children === undefined ? null : " "}{t("gm.noAdvice")}</p>;
};

/** A sheet with one thing to do, and why it did not go through. */
export function Ask({ title, go, saving, off = false, onGo, onClose, children, more }: { title: ReactNode; go: ReactNode; saving: ReturnType<typeof useSaving>; off?: boolean; onGo: () => void; onClose: () => void; children: ReactNode; more?: ReactNode }) {
  const { t } = useI18n();
  return (
    <Sheet title={title} onClose={() => (saving.busy ? undefined : onClose())} foot={<div className="row wrap" style={{ gap: 10 }}><Btn kind="main" size="big" busy={saving.busy} disabled={off} onClick={onGo}>{go}</Btn><Btn size="big" onClick={onClose} disabled={saving.busy}>{t("common.cancel")}</Btn>{more}</div>}>
      <div className="col" style={{ gap: 18 }}>
        <Trouble saving={saving} />
        {children}
      </div>
    </Sheet>
  );
}
/** Two people at one meeting: said as it is, and the page shows what the other one did. */
export function Trouble({ saving, children }: { saving: ReturnType<typeof useSaving>; children?: ReactNode }) {
  const { t } = useI18n();
  if (refusalOf(saving.error)?.code === "ROW_CHANGED") return <Failed saving={saving}>{t("gm.changed")} <Btn kind="quiet" onClick={() => { saving.clear(); changed(); }}>{t("gm.changedShow")}</Btn></Failed>;
  return <Failed saving={saving}>{children}</Failed>;
}

const NONE: readonly string[] = [];
/** Somebody the club knows, found by a few letters. */
export function FindSomebody({ people, label, hint, not = NONE, first = NONE, onPick }: { people: ReadonlyMap<string, Row>; label: ReactNode; hint?: ReactNode; not?: readonly string[]; /** Shown before anything is typed. */ first?: readonly string[]; onPick: (person: Row) => void }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const words = plain(typed).split(/\s+/).filter((w) => w !== "");
  const ready = typed.trim().length >= 2;
  const found: Row[] = ready ? [...people.values()].filter((p) => !not.includes(String(p["id"])) && words.every((w) => plain(str(p["name"]) ?? "").includes(w))) : first.flatMap((id): Row[] => { const p = people.get(id); return p === undefined ? [] : [p]; }).filter((p) => !not.includes(String(p["id"])));
  return (
    <div className="col" style={{ gap: 8 }}>
      <TextField label={label} hint={hint} type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      {!ready && found.length === 0 ? null : found.length === 0 ? <p className="mut" role="status">{t("gm.find.none")}</p> : (
        <ul className="rows" aria-label={t("gm.find.list")}>
          {found.slice(0, 6).map((p) => (
            <li key={String(p["id"])} className="row" style={{ paddingBlock: 4 }}>
              <span className="grow"><b><bdi>{str(p["name"])}</bdi></b> <span className="mut">{str(p["birth_year"])}</span></span>
              <Btn aria-label={t("gm.find.takeWho", { name: str(p["name"]) ?? "" })} onClick={() => { setTyped(""); onPick(p); }}>{t("gm.find.take")}</Btn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Papers that are only on paper: drawn, printed, and gone again. `after` hears that the printer's window was closed. */
export function Printing({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    let live = true;
    const done = () => {
      if (live) onDone();
      live = false;
    };
    window.addEventListener("afterprint", done);
    const start = setTimeout(() => {
      void (document.fonts?.ready ?? Promise.resolve()).then(() => {
        if (!live) return;
        window.print?.();
        // A browser without the event (some phones) has come back from its own window by now.
        setTimeout(done, 1_000);
      });
    }, 50);
    return () => {
      live = false;
      clearTimeout(start);
      window.removeEventListener("afterprint", done);
    };
  }, []);
  return <div className="gm-print">{children}</div>;
}
export const inParts = <V,>(list: readonly V[], size: number): V[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
export const PageOf = ({ page, of }: { page: number; of: number }) => {
  const { t } = useI18n();
  return of < 2 ? null : <p className="gm-page mut">{t("gm.pageOf", { a: page, b: of })}</p>;
};
/** A long list on paper: so many rows on a sheet, its heads and its number on each. */
export function ListPaper({ label, club, title, say, heads, rows, size = 30, sign = false }: { label: string; club: string; title: string; say?: ReactNode; heads: readonly string[]; rows: readonly { key: string; cells: readonly ReactNode[] }[]; size?: number; /** The last column is for a signature. */ sign?: boolean }) {
  const parts = inParts(rows, size);
  return parts.map((part, i) => (
    <Paper key={i} label={label}>
      <p><b>{club}</b></p>
      <h2 className="gm-list-h">{title}</h2>
      {i === 0 && say !== undefined ? <p style={{ paddingBottom: 10 }}>{say}</p> : null}
      <table className={classes("gm-list", sign && "sign")}><thead><tr>{heads.map((h, k) => <th key={k} scope="col">{h}</th>)}</tr></thead><tbody>{part.map((r) => <tr key={r.key}>{r.cells.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table>
      <PageOf page={i + 1} of={parts.length} />
    </Paper>
  ));
}
export const Told = ({ icon, children }: { icon: Parameters<typeof Icon>[0]["name"]; children: ReactNode }) => <p className="row" style={{ gap: 9, alignItems: "flex-start" }}><Icon name={icon} size={22} style={{ marginTop: 1 }} /><span>{children}</span></p>;
/** The last day of the month, so many years on: an office runs until its successor is elected, and spring meetings wander. */
export const addYears = (day: string, years: number): string => new Date(Date.UTC(Number(day.slice(0, 4)) + years, Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * A page of a meeting: its one next step, and what else can be done. Beside the page both stand together; on a phone only the next
 * step stays at the bottom of the screen, and the rest follows the page, so that a name or a number is never hidden behind buttons.
 */
export function MeetingPage({ next, more, side, children, ...rest }: Omit<Parameters<typeof MoneyPage>[0], "act" | "brief"> & { next?: ReactNode; more?: ReactNode }) {
  const wide = useWide();
  const has = (x: ReactNode) => x !== undefined && x !== null && x !== false;
  if (wide) return <MoneyPage {...rest} side={side} {...(has(next) || has(more) ? { act: <>{next}{more}</> } : {})}>{children}</MoneyPage>;
  return <MoneyPage {...rest} {...(has(side) || has(more) ? { side: <>{side}{has(more) ? <div className="gm-more">{more}</div> : null}</> } : {})} {...(has(next) ? { act: next } : {})}>{children}</MoneyPage>;
}
