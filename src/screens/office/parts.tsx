/** What the office's screens share: their page with a column beside it, the club's register, writing to people, and why a save did not go through. */
import { useState, type ReactNode } from "react";

import "./office.css";

import { hrefOf } from "../../app/address.ts";
import { Dep, Shirt } from "../../components/club.tsx";
import { Failed, type useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, classes, Go, Icon, TextField, type IconName } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { mailOf, nameOf, plainOf, register, type Register } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import type { StaffView } from "../../surface-nav.ts";

// ── the page ──
export interface OfficeProps {
  title: ReactNode;
  /** The number beside the name, as on a shirt. Without one the title stands alone. */
  no?: string;
  size?: number;
  /** The sentence beside it, and a line under that. */
  say?: ReactNode;
  note?: ReactNode;
  side?: ReactNode;
  /** The red next step and what else is done from here: beside the page, on a phone right under its head. */
  act?: ReactNode;
  /** A form: its button stays in sight beside it, and stands under it on a phone. */
  form?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}
export const Office = ({ title, no, size = 150, say, note, side, act, form = false, onBack, actions, className, children }: OfficeProps) => (
  <Page
    title={no === undefined ? title : <Shirt name={title} no={no} size={size} />}
    onBack={onBack}
    actions={actions}
    sub={say === undefined && note === undefined ? undefined : <span className="o-say"><span className="o-lead">{say}</span>{note === undefined ? null : <span className="row wrap">{note}</span>}</span>}
    className={classes("o", no !== undefined && "shirted", (side !== undefined || act !== undefined) && "beside", form && "form", className)}
  >
    {side === undefined && act === undefined ? null : (
      <aside className="o-aside">
        {side === undefined ? null : <div className="o-side">{side}</div>}
        {act === undefined ? null : <div className="o-act">{act}</div>}
      </aside>
    )}
    <div className="o-main">{children}</div>
  </Page>
);
/** A part of a page under its own heading, with a thick line. */
export const Part = ({ title, right, children, small = false, id }: { title: ReactNode; right?: ReactNode; children: ReactNode; small?: boolean; id?: string }) => (
  <section id={id}>
    <div className="row wrap o-head">
      <h2 className="grow" style={small ? { fontSize: 19 } : undefined}>{title}</h2>
      {right}
    </div>
    <div className="rule">{children}</div>
  </section>
);
/** A line with its icon: something that was found out, or answered. */
export const Line = ({ icon, children }: { icon: IconName; children: ReactNode }) => <p className="row" style={{ gap: 10, alignItems: "flex-start" }}><Icon name={icon} size={22} style={{ marginTop: 1 }} /><span>{children}</span></p>;
export const Deps = ({ list }: { list: readonly Row[] }) => {
  const { t } = useI18n();
  return list.length === 0 ? <span className="mut">{t("office.noDepartment")}</span> : <span className="row wrap" style={{ gap: "2px 18px" }}>{list.map((d) => <Dep key={String(d["id"])} department={d} />)}</span>;
};
export const To = ({ view, rest, children, ...more }: { view: StaffView; rest?: string | null; children: ReactNode; className?: string }) => <Go href={hrefOf(view, rest ?? null)} onGo={() => goStaff(view, rest ?? null)} {...more}>{children}</Go>;
export const ToBtn = ({ view, rest, icon, wide = false, children }: { view: StaffView; rest?: string | null; icon?: IconName; wide?: boolean; children: ReactNode }) => (
  <To view={view} rest={rest} className={classes("btn", wide && "w")}>{icon === undefined ? null : <Icon name={icon} />}<span>{children}</span></To>
);

// ── the register ──
const FRESH = 60_000;
let kept: { port: StaffPort; version: number; at: number; read: Promise<Register> } | null = null;
/** Everybody, read once for a round through the office's pages: two thousand members are sixty questions, and a person has three hundred a minute. Every save asks again. */
export function registerOf(port: StaffPort, version: number): Promise<Register> {
  if (kept !== null && kept.port === port && kept.version === version && Date.now() - kept.at < FRESH) return kept.read;
  const mine = { port, version, at: Date.now(), read: register(port) };
  kept = mine;
  mine.read.catch(() => {
    if (kept === mine) kept = null;
  });
  return mine.read;
}
export function useRegister(port: StaffPort) {
  const version = useStaff((s) => s.version);
  const read = useAsync(() => registerOf(port, version), [port, version]);
  return { ...read, reload: () => { kept = null; read.reload(); } };
}

// ── a save that did not go through ──
/** Two people at one row: said as it is, and the page shows what the other one wrote. */
export function Trouble({ saving, taken, onRetry }: { saving: ReturnType<typeof useSaving>; taken?: ReactNode; onRetry?: () => void }) {
  const { t } = useI18n();
  const r = refusalOf(saving.error);
  if (r?.code === "ROW_CHANGED")
    return (
      <Failed saving={saving}>
        {t("office.changed")} <Btn kind="quiet" onClick={() => { saving.clear(); changed(); }}>{t("office.changedShow")}</Btn>
      </Failed>
    );
  return <Failed saving={saving} onRetry={onRetry}>{(r?.reason === "taken" || r?.code === "UNIQUE_VIOLATION") && taken !== undefined ? taken : undefined}</Failed>;
}

// ── writing to people ──
/** Addresses a mail program takes from a link; more of them are copied instead. */
const MOST = 40;
export const mailto = (addresses: readonly string[]): string => (addresses.length === 1 ? `mailto:${encodeURIComponent(addresses[0]!).replaceAll("%40", "@")}` : `mailto:?bcc=${addresses.map((a) => encodeURIComponent(a).replaceAll("%40", "@")).join(",")}`);
/** Opens the reader's own mail program: the app sends no letters of the office's own. */
export const WriteTo = ({ to, wide = false, children }: { to: Row; wide?: boolean; children: ReactNode }) => <a className={classes("btn", wide && "w")} href={mailto([str(to["email"])!])}><Icon name="mail" /><span>{children}</span></a>;
/** Several at once: each in the blind copy, so that nobody reads another one's address; who has no address is named. */
export function WriteSheet({ all, members, on, onClose }: { all: Register; members: readonly Row[]; on: string; onClose: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const found = members.map((m) => [m, mailOf(all, m, on)] as const);
  const addresses = [...new Set(found.flatMap(([, p]) => (p === null ? [] : [str(p["email"])!.toLowerCase()])))];
  const without = found.filter(([, p]) => p === null).map(([m]) => nameOf(all.people.get(String(m["person_id"]))));
  const copy = () => void navigator.clipboard?.writeText(addresses.join(", ")).then(() => setCopied(true), () => setCopied(false));
  return (
    <Sheet
      title={t("office.write.title", { n: members.length })}
      onClose={onClose}
      foot={
        <div className="row wrap">
          {addresses.length > 0 && addresses.length <= MOST ? <a className="btn p" href={mailto(addresses)} onClick={onClose}><Icon name="mail" /><span>{t("office.write.open")}</span></a> : null}
          {addresses.length > 0 ? <Btn kind={addresses.length > MOST ? "main" : "plain"} icon="copy" onClick={copy}>{t("office.write.copy", { n: addresses.length })}</Btn> : null}
        </div>
      }
    >
      <p>{addresses.length === 0 ? t("office.write.none") : t("office.write.say", { n: addresses.length })}</p>
      {addresses.length > MOST ? <p>{t("office.write.many")}</p> : null}
      {addresses.length > 0 ? <textarea readOnly rows={4} aria-label={t("office.write.list")} value={addresses.join(", ")} onFocus={(e) => e.currentTarget.select()} /> : null}
      {copied ? <Line icon="check">{t("office.write.copied")}</Line> : null}
      {without.length > 0 ? <Line icon="mail-x">{t("office.write.without", { n: without.length })} <bdi>{without.slice(0, 12).join(", ")}{without.length > 12 ? " …" : ""}</bdi></Line> : null}
    </Sheet>
  );
}

// ── small things ──
/** After a save: say it, and ask every open read again. */
export const saved = (said?: ReactNode): void => {
  if (said !== undefined) tell(said);
  changed();
};
export const activeOf = (rows: Iterable<Row>): Row[] => [...rows].filter((r) => r["active"] !== false && r["active"] !== 0);
/** Where somebody's place in a list stands: "ends 31 Dec". */
export const idSet = (rows: readonly Row[], column: string): Set<string> => new Set(rows.flatMap((r) => idOf(r[column]) ?? []));
/** Labels for letters: three across, eight down, as the sheets in the shops have them. */
export function Labels({ people, onClose }: { people: readonly Row[]; onClose: () => void }) {
  const { t } = useI18n();
  const homes = new Map<string, Row[]>();
  for (const p of people) {
    if (str(p["street"]) === null) continue;
    const at = [str(p["street"]), str(p["zip"]), str(p["town"]), str(p["last_name"])].join("|").toLowerCase();
    homes.set(at, [...(homes.get(at) ?? []), p]);
  }
  const without = people.filter((p) => str(p["street"]) === null);
  const sheets = Array.from({ length: Math.ceil(homes.size / 24) }, (_, i) => [...homes.values()].slice(i * 24, i * 24 + 24));
  return (
    <div className="o-labels">
      <div className="row wrap no-print o-labels-bar">
        <p className="grow">{t("office.labels.say", { n: homes.size })}{without.length > 0 ? <span className="bad"> {t("office.labels.without", { n: without.length })} <bdi>{without.map(nameOf).join(", ")}</bdi></span> : null}</p>
        <Btn icon="printer" kind="main" onClick={() => window.print()}>{t("office.labels.print")}</Btn>
        <Btn onClick={onClose}>{t("common.back")}</Btn>
      </div>
      {sheets.map((sheet, i) => (
        <article key={i} className="paper o-label-sheet" aria-label={t("office.labels.sheet", { n: i + 1 })}>
          {sheet.map((home) => (
            <address key={String(home[0]!["id"])}>
              <b><bdi>{home.map((p) => str(p["first_name"])).filter((x) => x !== null).join(", ")} {str(home[0]!["last_name"])}</bdi></b>
              <bdi>{str(home[0]!["street"])}</bdi>
              <bdi>{[str(home[0]!["zip"]), str(home[0]!["town"])].filter((x) => x !== null).join(" ")}</bdi>
            </address>
          ))}
        </article>
      ))}
    </div>
  );
}
/** Somebody the club knows already, member or not, found by a few letters. */
export function FindPerson({ all, label, hint, not = [], onPick }: { all: Register; label: ReactNode; hint?: ReactNode; not?: readonly string[]; onPick: (person: Row) => void }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const words = plainOf(typed).split(/\s+/).filter((w) => w !== "");
  const found = words.length === 0 || typed.trim().length < 2 ? null : [...all.people.values()].filter((p) => !not.includes(String(p["id"])) && words.every((w) => plainOf(nameOf(p)).includes(w)));
  return (
    <div className="col" style={{ gap: 8 }}>
      <TextField label={label} hint={hint} type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      {found === null ? null : found.length === 0 ? <p className="mut" role="status">{t("office.find.none")}</p> : (
        <ul className="rows" aria-label={t("office.find.list")}>
          {found.slice(0, 6).map((p) => (
            <li key={String(p["id"])} className="row" style={{ paddingBlock: 4 }}>
              <span className="grow"><b><bdi>{nameOf(p)}</bdi></b> <span className="mut">{[str(p["birth_year"]), str(p["street"])].filter((x) => x !== null).join(", ")}</span></span>
              <Btn aria-label={t("office.find.takeWho", { name: nameOf(p) })} onClick={() => { setTyped(""); onPick(p); }}>{t("office.find.take")}</Btn>
            </li>
          ))}
          {found.length > 6 ? <li className="mut">{t("office.find.more", { n: found.length - 6 })}</li> : null}
        </ul>
      )}
    </div>
  );
}
