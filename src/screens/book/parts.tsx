/** What the pages of the book share: a sum in the club's own currency, what a line is called, a category in one press, the photo of a slip. */
import { useRef, useState, type CSSProperties, type ReactNode } from "react";

import "./book.css";

import { hrefOf } from "../../app/address.ts";
import { Btn, classes, Empty, Go, Icon, Pick, TextField, type IconName } from "../../components/ui.tsx";
import { idOf, yes, str, type Row } from "../../data/rows.ts";
import { useI18n, type I18n, type T } from "../../i18n/index.tsx";
import { plainSum, sumText } from "../../i18n/sums.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { accountsOf, type Book, type Entry } from "../../staff/ports/book.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import type { StaffView } from "../../surface-nav.ts";
import { MoneyPage } from "../money/parts.tsx";
import { useTyping } from "../../components/sums.ts";
import type { Hurdle } from "./logic/receipts.ts";
import type { MonthChecks } from "./logic/closing.ts";
import type { Missing } from "./logic/missing.ts";

export interface Sums { m: (cents: number) => string; typed: (cents: number) => string; read: (text: string) => number | null; /** What has to be asked about it, or null. */ asks: (text: string) => string | null; currency: string }
export function useSums(): Sums {
  const { locale } = useI18n();
  const currency = useStaff((s) => s.port)?.currency() ?? "EUR";
  const typing = useTyping();
  // Nought is no sum here: whoever may type it says so.
  const read = (text: string): number | null => { const sum = typing.read(text); return sum === null || sum === 0 ? null : sum; };
  // The minus stays with its sum at the end of a line: alone there, a debt would read as money.
  return { m: (c) => sumText(locale, currency, c).replace("−", "−\u2060"), typed: (c) => plainSum(locale, currency, c), read, asks: typing.asks, currency };
}
export function Amt({ of, className, sign = false }: { of: number; className?: string; sign?: boolean }) {
  const { m } = useSums();
  return <bdi dir="ltr" className={classes("s", className)}>{sign && of > 0 ? "+" : ""}{m(of)}</bdi>;
}
/** A sum that is typed: what is no sum says so once somebody has tried. */
export function SumField({ label, value, onValue, tried = false, hint, empty = false }: { label: ReactNode; value: string; onValue: (text: string) => void; tried?: boolean; hint?: ReactNode; /** Nought may stand here. */ empty?: boolean }) {
  const { t } = useI18n();
  const { read, asks } = useSums();
  const bad = tried && read(value) === null && !(empty && isNought(value));
  return <TextField label={label} hint={hint} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onValue(e.target.value)} error={bad ? (asks(value) ?? t(value.trim() === "" ? "bk.sum.none" : "bk.sum.bad")) : undefined} />;
}
/** A long sum in a smaller shirt number, so that the words beside it have room. */
export const sized = (text: string, largest: number): number => Math.min(largest, Math.round(970 / Math.max(text.length, 1)));
/** "0", "0,00": nothing in the account. */
export const isNought = (text: string): boolean => /^\D*0+([.,]0{1,2})?\D*$/.test(text.trim());
/** A sum that may be nought, or below it for an account that is overdrawn. */
export function sumOr0(text: string, read: Sums["read"]): number | null {
  if (isNought(text)) return 0;
  const minus = /^\s*[-−]/.test(text);
  const sum = read(text.replace(/^\s*[-−]/, ""));
  return sum === null ? null : minus ? -sum : sum;
}
export const To = ({ view, rest, icon, wide = false, quiet = false, children }: { view: StaffView; rest?: string | null; icon?: IconName; wide?: boolean; quiet?: boolean; children: ReactNode }) => (
  <Go href={hrefOf(view, rest ?? null)} onGo={() => goStaff(view, rest ?? null)} className={classes("btn", wide && "w", quiet && "q")}>{icon === undefined ? null : <Icon name={icon} />}<span>{children}</span></Go>
);

// ── what a line is called ──
export const nameOfRow = (rows: readonly Row[], id: string | null): string => str(rows.find((r) => String(r["id"]) === id)?.["name"]) ?? "–";
export const nameOfPerson = (book: Pick<Book, "people">, id: unknown): string | null => str(book.people.get(String(id))?.["name"]);
/** Its own words, or who and what it is by the row it came from. A name comes from that row, for whoever may read it. */
export function titleOf(t: T, book: Book, e: Entry): string {
  const { sources: s } = book;
  const find = (rows: readonly Row[] | null) => (e.from === null ? undefined : rows?.find((r) => String(r["id"]) === e.from!.id));
  const who = (row: Row | undefined, named: "bk.of.payment" | "bk.of.voided" | "bk.of.back" | "bk.of.gift" | "bk.of.giftBack", plain: "bk.is.payment" | "bk.is.voided" | "bk.is.back" | "bk.is.gift" | "bk.is.giftBack") => {
    const name = nameOfPerson(book, row?.["payer_id"] ?? row?.["person_id"]);
    return name === null ? t(plain) : t(named, { who: name });
  };
  switch (e.from?.link) {
    case "payment_id": return who(find(s.payments), "bk.of.payment", "bk.is.payment");
    case "voided_id": return who(find(s.payments), "bk.of.voided", "bk.is.voided");
    case "file_id": return e.text === null ? t("bk.is.file") : t("bk.of.file", { name: e.text });
    case "line_id": return who(find(s.returned), "bk.of.back", "bk.is.back");
    case "refund_id": return e.text === null ? t("bk.is.refund") : t("bk.of.refund", { why: e.text });
    case "event_id": return t("bk.is.event");
    case "donation_id": return who(find(s.gifts), "bk.of.gift", "bk.is.gift");
    case "donation_back_id": return who(find(s.gifts), "bk.of.giftBack", "bk.is.giftBack");
    default: break;
  }
  if (e.bankLineId !== null && e.correctsId === null) {
    const [given, back] = [s.gifts?.find((g) => idOf(g["bank_line_id"]) === e.bankLineId), s.gifts?.find((g) => idOf(g["back_line_id"]) === e.bankLineId)];
    if (given !== undefined) return who(given, "bk.of.gift", "bk.is.gift");
    if (back !== undefined) return who(back, "bk.of.giftBack", "bk.is.giftBack");
  }
  if (e.text !== null) return e.text;
  const line = e.bankLineId === null ? undefined : book.bank?.get(e.bankLineId);
  return [line?.name, line?.text].filter((x) => x != null).join(", ") || t(e.cents > 0 ? "bk.is.in" : "bk.is.out");
}
/** The same for somebody who audits: only what the club typed itself is read out, no text of the bank's list that came in, and nobody's name. */
export function plainTitle(t: T, e: Entry): string {
  switch (e.from?.link) {
    case "payment_id": return t("bk.is.payment");
    case "voided_id": return t("bk.is.voided");
    case "file_id": return e.text === null ? t("bk.is.file") : t("bk.of.file", { name: e.text });
    case "line_id": return t("bk.is.back");
    case "refund_id": return t("bk.is.refund");
    case "event_id": return t("bk.is.event");
    case "donation_id": return t("bk.is.gift");
    case "donation_back_id": return t("bk.is.giftBack");
    default: return e.bankLineId !== null && e.cents > 0 ? t("bk.is.in") : (e.text ?? t(e.cents > 0 ? "bk.is.in" : "bk.is.out"));
  }
}
export const missingTitle = (t: T, book: Book, m: Missing): string => titleOf(t, book, { from: { link: m.link, id: m.id }, text: m.text, cents: m.cents, bankLineId: null } as Entry);

// ── a category ──
/** The usual ones first, six at a time; "Another one" shows the rest. */
export function Categories({ list, value, onPick, label, most = 6 }: { list: readonly Row[]; value: string | null; onPick: (id: string) => void; label: ReactNode; most?: number }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const chosen = list.findIndex((c) => String(c["id"]) === value);
  const shown = all || list.length <= most || chosen >= most ? list : list.slice(0, most - 1);
  return (
    <fieldset>
      <legend className="lbl">{label}</legend>
      <div className="choices bk-cats" style={{ "--cols": 3 } as CSSProperties}>
        {shown.map((c) => <Pick key={String(c["id"])} on={String(c["id"]) === value} onPick={() => onPick(String(c["id"]))}><bdi>{str(c["name"])}</bdi></Pick>)}
        {shown.length < list.length ? <Btn size="glove" onClick={() => setAll(true)}>{t("bk.cat.more")}</Btn> : null}
      </div>
    </fieldset>
  );
}

// ── the photo of a slip ──
export const PHOTO_MOST = 5_000_000;
export function PhotoField({ photo, onPhoto, required = false }: { photo: File | null; onPhoto: (file: File | null) => void; required?: boolean }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState<"big" | "kind" | null>(null);
  const take = (file: File | undefined) => {
    if (file === undefined) return;
    const wrong = !["image/jpeg", "image/png", "application/pdf"].includes(file.type) ? "kind" : file.size > PHOTO_MOST ? "big" : null;
    setBad(wrong);
    if (wrong === null) onPhoto(file);
  };
  return (
    <div className="col" style={{ gap: 10, alignItems: "flex-start" }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,application/pdf" className="vh" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      {photo === null ? null : <p className="row" style={{ gap: 8 }}><Icon name="check" size={20} /><span>{t("bk.photo.there")} <span className="mut"><bdi>{photo.name}</bdi></span></span></p>}
      <Btn icon="camera" onClick={() => input.current?.click()}>{t(photo === null ? "bk.photo.take" : "bk.photo.other")}</Btn>
      {bad === null ? (required || photo !== null ? null : <p className="hint">{t("bk.photo.hint")}</p>) : <p className="err" role="alert"><Icon name="circle-alert" /><span>{t(bad === "big" ? "bk.photo.big" : "bk.photo.kind")}</span></p>}
    </div>
  );
}

// ── the accounts beside a page ──
export function InAccounts({ book }: { book: Book }) {
  const { t } = useI18n();
  return (
    <section>
      <h2 className="sm-h" style={{ fontSize: 19, marginBottom: 10 }}>{t("bk.accounts")}</h2>
      <dl className="facts rule">
        {accountsOf(book).filter((a) => yes(a.account["active"] ?? true)).map((a) => <div key={a.id}><dt className="mut"><bdi>{str(a.account["name"])}</bdi></dt><dd><b className={a.should < 0 ? "bad" : undefined}><Amt of={a.should} /></b></dd></div>)}
      </dl>
    </section>
  );
}
/** Where there is no book yet: whoever may, makes it in the settings. */
export function NoBook({ title }: { title: string }) {
  const { t } = useI18n();
  const treasurer = useStaff((s) => s.port)?.me().can("entries", "create") === true;
  return <MoneyPage title={title} shown><Empty act={treasurer ? <To view="settings" rest="book" icon="settings">{t("bk.none.go")}</To> : undefined}>{t(treasurer ? "bk.none" : "bk.none.other")}</Empty></MoneyPage>;
}
/** "Ahornfeld-book-2027.csv": letters and figures only, so that every computer takes it. */
export const fileName = (club: string, what: string, year: string): string => `${[club, what, year].map((x) => x.normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")).filter((x) => x !== "").join("-")}.csv`;
/** Hands a text over as a file. */
export function handOver(name: string, text: string, type = "text/csv;charset=utf-8"): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

// ── ticks before something is closed ──
export function Check({ ok, title, children }: { ok: boolean; title: ReactNode; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <li className="row bk-check">
      <span className={classes("box", ok && "on")} role="img" aria-label={t(ok ? "bk.check.yes" : "bk.check.no")}>{ok ? <Icon name="check" size={20} /> : null}</span>
      <span className="grow"><b>{title}</b>{children === undefined || children === null ? null : <><br /><span className={ok ? "mut" : "bad"}>{children}</span></>}</span>
    </li>
  );
}
export function MonthTicks({ checks, book }: { checks: MonthChecks; book: Book }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const { bank } = checks;
  const below = checks.below[0];
  return (
    <ul className="rule">
      <Check ok={checks.over} title={t("bk.month.over")}>{checks.over ? null : t("bk.month.notOver")}</Check>
      {checks.before === null ? null : <Check ok={false} title={t("bk.month.before")}>{t("bk.month.beforeSub", { m: f.month(`${checks.before}-01`) })}</Check>}
      <Check ok={checks.unsorted.length === 0} title={t("bk.month.sorted")}>{checks.unsorted.length === 0 ? null : t("bk.month.unsorted", { n: checks.unsorted.length })}</Check>
      <Check ok={checks.missing.length === 0} title={t("bk.month.nothingMissing")}>{checks.missing.length === 0 ? null : t("bk.month.missing", { n: checks.missing.length })}</Check>
      {checks.listRead === null ? null : <Check ok={checks.listRead && (bank === null || bank.agrees)} title={t("bk.month.bank")}>{!checks.listRead ? t("bk.month.listOld", { d: f.dayYear(String(book.main?.["list_until"]).slice(0, 10)) }) : bank === null || bank.agrees ? null : bank.difference === 0 ? t("bk.bank.offSame") : t("bk.month.bankOff", { m: m(Math.abs(bank.difference)) })}</Check>}
      {checks.halves.length === 0 ? null : <Check ok={false} title={t("bk.month.halves")}>{t("bk.month.halvesSub", { n: checks.halves.length })}</Check>}
      {below === undefined ? null : <Check ok={false} title={t("bk.month.below")}>{t("bk.month.belowSub", { m: m(below.cents), d: f.day(below.day) })}</Check>}
    </ul>
  );
}
/** Why the tax office's form can't be used, in the words of whoever has to mend it. */
export function hurdleText({ t, comma }: Pick<I18n, "t" | "comma">, date: (day: string) => string, detail: (column: string) => string, h: Hurdle): string {
  switch (h.why) {
    case "notice": return t("gf.no.notice", { n: h.missing.length, what: h.missing.map(detail).join(comma) });
    case "ended": return t("gf.no.ended", { d: date(h.until) });
    case "old": return t("gf.no.old", { d: date(h.since) });
    case "early": return t("gf.no.early", { year: h.year });
    default: return t(`gf.no.${h.why}`);
  }
}
