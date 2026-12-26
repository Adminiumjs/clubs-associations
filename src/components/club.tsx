/**
 * The parts every screen of the club is drawn from, one for each in the designs (`?parts` shows them all). A screen builds
 * no second kind of any of them. Their classes are in `styles/jersey.css`.
 */
import type { CSSProperties, ReactNode } from "react";

import type { MessageKey } from "../i18n/en.ts";
import { inTheirs, useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { isShown, num, str, yes, type Row } from "../data/rows.ts";
import { Btn, Chip, classes, Go, Icon, type IconName, type Tone } from "./ui.tsx";

// ── what is written the same way everywhere ──
export const Day = ({ children }: { children: ReactNode }) => <bdi className="d">{children}</bdi>;
/** A sum, from the row as it stands. Below zero it keeps its minus. */
export function Sum({ of, className }: { of: unknown; className?: string }) {
  const f = useFormat();
  return <bdi dir="ltr" className={classes("s", className)}>{f.money(num(of) ?? 0)}</bdi>;
}

// ── A · the number, as on the back of a shirt ──
/** How wide a number is in this face, in its own size: a figure four fifths, a dot or a gap a third. */
const wide = (no: string): number => [...no].reduce((all, c) => all + (/[\u2066-\u2069]/.test(c) ? 0 : /[.,\s']/.test(c) ? 0.32 : 0.82), 0);
/**
 * `hollow`: it is still with us, nobody was told, and it can be thrown away. `fill` (0 to 1): so much of it has gone out.
 * Neither: it has gone out, and nothing on it is changed any more. A long sum is drawn smaller, so that a phone shows it whole.
 */
export function Shirt({ name, no, size = 150, hollow = false, fill }: { name: ReactNode; no: string; size?: number; hollow?: boolean; fill?: number }) {
  const told = hollow ? 0 : fill;
  return (
    <div className="shirt" style={{ "--want": `${String(size)}px`, "--wide": wide(no) } as CSSProperties}>
      <span className="nm">{name}</span>
      <bdi dir="ltr" className={classes("no", /\p{Sc}/u.test(no) && "mo")}>
        <span className={told === undefined ? "out" : "hol"}>{no}</span>
        {told === undefined || told <= 0 ? null : <span className="ful" aria-hidden="true" style={{ clipPath: `inset(-10% ${((1 - Math.min(1, told)) * 100).toFixed(1)}% -10% -5%)` }}>{no}</span>}
      </bdi>
    </div>
  );
}
/** A member's number on a small patch, beside their name. */
export function Patch({ no, small = false }: { no: unknown; small?: boolean }) {
  const { t } = useI18n();
  const text = str(no) ?? "–";
  return <span className={classes("patch", small && "small")} role="img" aria-label={t("number.label", { n: text })}>{text}</span>;
}

// ── B · a department: its stripes, always with its name ──
const STRIPS = ["bars", "diagonal", "steps", "hoops"];
export function Strip({ kind, height = 24 }: { kind: unknown; height?: number }) {
  const known = STRIPS.includes(String(kind)) ? String(kind) : "solid";
  return <span className={`strip ${known}`} aria-hidden="true" style={{ height }} />;
}
export const Dep = ({ department, children }: { department: Row; children?: ReactNode }) => (
  <span className="dep">
    <Strip kind={department["strip"]} />
    <span><bdi>{str(department["name"]) ?? ""}</bdi>{children}</span>
  </span>
);

// ── C · a state: an icon and a word, never a colour alone ──
type Look = readonly [tone: Tone, icon: IconName];
export const STATE_CHIPS = {
  members: { active: ["pos", "check"], leaving: ["warn", "calendar-x"], left: ["n", "log-out"], struck: ["danger", "ban"], excluded: ["danger", "ban"], died: ["n", "minus"] },
  applications: { new: ["info", "inbox"], accepted: ["pos", "check"], refused: ["n", "x"] },
  notices: { new: ["warn", "inbox"], confirmed: ["pos", "check"], withdrawn: ["n", "undo-2"] },
  guardians: { waiting: ["warn", "eye"], active: ["pos", "check"], ended: ["n", "x"] },
  runs: { writing: ["info", "hourglass"], checked: ["warn", "eye"], announced: ["pos", "mail-check"], closed: ["n", "lock"] },
  bills: { draft: ["n", "pencil"], announced: ["info", "send"], cancelled: ["n", "x"], paid: ["pos", "check"], late: ["danger", "clock-alert"], in_file: ["info", "landmark"], credit: ["warn", "undo-2"] },
  files: { made: ["n", "file-check"], sent: ["info", "upload"], booked: ["pos", "check"], withdrawn: ["n", "x"] },
  debits: { sent: ["info", "landmark"], booked: ["pos", "check"], refused: ["danger", "circle-minus"], returned: ["danger", "undo-2"], withdrawn: ["n", "x"] },
  mandates: { active: ["pos", "check"], ended: ["n", "x"], lapsed: ["warn", "hourglass"], none: ["n", "minus"] },
  meetings: { planned: ["n", "pencil"], invited: ["info", "mail-check"], held: ["pos", "check"], signed: ["pos", "file-check"], called_off: ["danger", "ban"] },
  minutes: { draft: ["n", "pencil"], signed: ["pos", "file-check"] },
  trainings: { planned: ["info", "calendar-days"], held: ["pos", "check"], cancelled: ["danger", "ban"] },
  marks: { here: ["pos", "check"], away: ["n", "minus"], excused: ["info", "message-square"] },
  helpers: { asked: ["warn", "message-square"], coming: ["pos", "thumbs-up"], done: ["pos", "check"], not_come: ["n", "minus"] },
  hours: { noted: ["warn", "hourglass"], confirmed: ["pos", "check"], refused: ["danger", "x"] },
  gifts: { received: ["pos", "gift"], returned: ["n", "undo-2"] },
  receipts: { making: ["info", "hourglass"], issued: ["pos", "file-check"], withdrawn: ["n", "x"] },
  years: { open: ["info", "book-open"], checking: ["warn", "eye"], closed: ["n", "lock"] },
  refunds: { noted: ["warn", "hourglass"], paid: ["pos", "check"], dropped: ["n", "x"] },
} as const satisfies Record<string, Record<string, Look>>;
export type StateOf = keyof typeof STATE_CHIPS;
export function StateChip({ of, state }: { of: StateOf; state: unknown }) {
  const { t } = useI18n();
  const look = (STATE_CHIPS[of] as Record<string, Look>)[String(state)];
  return look === undefined ? null : <Chip tone={look[0]} icon={look[1]}>{t(`${of}.${String(state)}` as MessageKey)}</Chip>;
}
/** What a payer reads of a bill: paid, in the bank file, late, before what its row calls it. */
export function billState(bill: Row, today: string): string {
  if (bill["state"] === "draft" || bill["state"] === "cancelled") return String(bill["state"]);
  if ((num(bill["balance"]) ?? 0) < 0) return "credit";
  if (yes(bill["is_paid"])) return "paid";
  if (yes(bill["in_file"])) return "in_file";
  return (str(bill["due_on"]) ?? "9999").slice(0, 10) < today ? "late" : "announced";
}

// ── D · the next step: one on a page, the only thing in the club's colour, always pressable ──
interface NextProps { children: ReactNode; line?: ReactNode; slim?: boolean; busy?: boolean; icon?: IconName }
const Inside = ({ children, line, slim = false, busy = false, icon = "arrow-right" }: NextProps) => (
  <>
    {line === undefined ? null : <span>{line}</span>}
    <span className="go"><span>{children}</span><Icon name={busy ? "hourglass" : icon} size={slim ? 24 : 28} /></span>
  </>
);
export const Next = ({ onPress, busy = false, slim = false, ...rest }: NextProps & { onPress: () => void }) => (
  <button type="button" className={classes("next", slim && "slim")} {...(busy ? { "aria-busy": true } : {})} onClick={() => (busy ? undefined : onPress())}>
    <Inside slim={slim} busy={busy} {...rest} />
  </button>
);
/** The same, where it leads to a page. */
export const NextTo = ({ href, onGo, slim = false, ...rest }: NextProps & { href: string; onGo: () => void }) => (
  <Go href={href} onGo={onGo} className={classes("next", slim && "slim")}><Inside slim={slim} {...rest} /></Go>
);

// ── E · the way of a run, or of a form ──
export interface Step { name: ReactNode; under?: ReactNode }
export const Way = ({ steps, now, label }: { steps: readonly Step[]; now: number; label: string }) => (
  <ol className="way" aria-label={label} style={{ "--steps": steps.length } as CSSProperties}>
    {steps.map((step, i) => (
      <li key={i} className={i < now ? "done" : i === now ? "now" : undefined} aria-current={i === now ? "step" : undefined}>
        <span className="b" />
        <span>
          {i === now ? <b>{step.name}</b> : step.name}
          {step.under === undefined ? null : <><br /><span className="sm mut">{step.under}</span></>}
        </span>
      </li>
    ))}
  </ol>
);

// ── F · a bill with its lines ──
export interface BillLine { key: string; who?: ReactNode; text: ReactNode; amount: unknown }
export function BillLines({ lines, total, open }: { lines: readonly BillLine[]; total: unknown; open?: unknown }) {
  const { t } = useI18n();
  return (
    <table className="tbl">
      <tbody>
        {lines.map((l) => (
          <tr key={l.key}>
            {l.who === undefined ? null : <td className="who"><b><bdi>{l.who}</bdi></b></td>}
            <td {...(l.who === undefined && lines.some((x) => x.who !== undefined) ? { colSpan: 2 } : {})}>{l.text}</td>
            <td className="end"><Sum of={l.amount} /></td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><td colSpan={lines.some((l) => l.who !== undefined) ? 2 : 1}><b>{t("bill.total")}</b></td><td className="end"><Sum of={total} /></td></tr>
        {open === undefined ? null : <tr><td colSpan={lines.some((l) => l.who !== undefined) ? 2 : 1}>{t("bill.open")}</td><td className="end"><Sum of={open} /></td></tr>}
      </tfoot>
    </table>
  );
}

// ── G · something to look at before going on: who, why, and the ways to settle it ──
export const Odd = ({ who, children, answers, answered }: { who: ReactNode; children: ReactNode; answers?: ReactNode; answered?: ReactNode }) => (
  <li className="col" style={{ paddingBlock: 13 }}>
    <h3>{who}</h3>
    {answered === undefined ? <p>{children}</p> : <p className="row"><Icon name="check" size={20} /><span>{answered}</span></p>}
    {answers === undefined ? null : <div className="row wrap" style={{ gap: 8 }}>{answers}</div>}
  </li>
);

// ── H · somebody in a list: number, name, year of birth, departments ──
export function PersonRow({ no, name, year, departments = [], right, href, onGo }: { no: unknown; name: string; year?: unknown; departments?: readonly Row[]; right?: ReactNode; href?: string; onGo?: () => void }) {
  const called = <b style={{ fontSize: 19 }}><bdi>{name}</bdi></b>;
  return (
    <div className="row" style={{ gap: 14, alignItems: "flex-start" }}>
      <Patch no={no} />
      <div className="grow">
        <p>{href === undefined || onGo === undefined ? called : <Go href={href} onGo={onGo}>{called}</Go>} {str(year) === null ? null : <span className="mut">{str(year)}</span>}</p>
        <div className="row wrap" style={{ gap: "4px 18px" }}>{departments.map((d) => <Dep key={String(d["id"])} department={d} />)}</div>
      </div>
      {right}
    </div>
  );
}

// ── I · a save in parts ──
export function Saving({ done, parts, size, saved, of }: { done: number; parts: number; size: (part: number) => number; saved: number; of: number }) {
  const { t, gap } = useI18n();
  return (
    <div className="col">
      <div className="saving" role="progressbar" aria-valuemin={0} aria-valuemax={parts} aria-valuenow={done} aria-label={t("saving.of", { n: saved, of })}>
        {Array.from({ length: parts }, (_, i) => <span key={i} className={i < done ? "in" : undefined}>{size(i)}</span>)}
      </div>
      <p><b>{t("saving.of", { n: saved, of })}</b>{gap}{t(done === parts ? "saving.done" : "saving.stays")}</p>
    </div>
  );
}

// ── K · an account: its last four figures, never the whole number ──
export function Account({ last, children }: { last: unknown; children?: ReactNode }) {
  const { t } = useI18n();
  const four = str(last);
  return (
    <span className="row" style={{ alignItems: "flex-start" }}>
      <Icon name="landmark" size={21} style={{ marginTop: 2 }} />
      <span>
        <b>{four === null ? t("account.none") : t("account.ends", { last: four })}</b>
        {children === undefined ? null : <><br /><span className="mut">{children}</span></>}
      </span>
    </span>
  );
}

// ── L · where somebody may be shown ──
export const PHOTO_ANSWERS = { photo_website: "photos.website", photo_press: "photos.press", photo_social: "photos.social" } as const satisfies Record<string, MessageKey>;
/** The answers as the member's row holds them; nothing said is a no. */
export function PhotoAnswers({ member }: { member: Row }) {
  const { t } = useI18n();
  return (
    <ul className="rows">
      {Object.entries(PHOTO_ANSWERS).map(([column, word]) => (
        <li key={column} className="row">
          <span className="grow">{t(word)}</span>
          {isShown(member, column) ? <Chip tone="pos" icon="check">{t("common.yes")}</Chip> : <Chip icon="camera-off">{t("common.no")}</Chip>}
        </li>
      ))}
    </ul>
  );
}

// ── M · what has happened ──
export interface Happened { key: string; at: string; what: ReactNode; who?: string | null }
export function Past({ events }: { events: readonly Happened[] }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  if (events.length === 0) return <p className="mut">{t("past.none")}</p>;
  return (
    <ol className="rows">
      {events.map((e) => (
        <li key={e.key} className="row wrap" style={{ gap: "2px 14px" }}>
          <span className="mut" style={{ minWidth: 130 }}><Day>{f.dayYear(e.at)}</Day></span>
          <span className="grow">{e.what}{e.who == null ? null : <span className="mut">{comma}<bdi>{e.who}</bdi></span>}</span>
        </li>
      ))}
    </ol>
  );
}

// ── O · nobody can write a mail here: a letter ──
export function ByPost() {
  const { t, colon } = useI18n();
  return <p className="row" style={{ gap: 9 }}><Icon name="mail-x" size={21} /><span>{t("person.noMail")}{colon}{t("person.byPost")}</span></p>;
}
/** What is known of one thing: a word and its answer. */
export const Facts = ({ rows }: { rows: readonly (readonly [ReactNode, ReactNode])[] }) => (
  <dl className="facts rule">{rows.map(([word, answer], i) => <div key={i}><dt className="mut">{word}</dt><dd>{answer}</dd></div>)}</dl>
);
/** A letter, on white paper whatever the page wears, and laid out the way its own language runs. `mark`: a word across a draft. */
export function Paper({ label, mark, lang, children }: { label: string; mark?: string; lang?: string; children: ReactNode }) {
  return (
    <article className="paper" aria-label={label} {...(lang === undefined ? {} : inTheirs(lang))}>
      {mark === undefined ? null : <span className="mark" aria-hidden="true">{mark}</span>}
      {children}
    </article>
  );
}
/** Prints the letters on the page: the browser makes the paper or the PDF. */
export function PrintBtn({ children, kind = "plain" }: { children: ReactNode; kind?: "plain" | "main" }) {
  return <Btn kind={kind} icon="printer" className="no-print" onClick={() => window.print()}>{children}</Btn>;
}
/** While a page loads: the room its rows will take. */
export const Waiting = ({ rows = 3 }: { rows?: number }) => <div className="col" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <span key={i} className="sk" style={{ height: 40, width: i % 2 === 0 ? "100%" : "70%" }} />)}</div>;
