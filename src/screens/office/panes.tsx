/** The club's own details, part by part: the settings page shows each by itself, the first steps lead through them. */
import { useState, type ReactNode } from "react";

import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon, Say, SelectField, TextArea, TextField, Tick, YesNo } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { ALL_KINDS, CLUB_MAILS, MEMBER_MAILS, MONEY_MAILS, OFFICE_MAILS, switchOf, TEXT_KINDS, type Kind } from "../../manifest/message-kinds.ts";
import { BOOK, GIFTS, type PartKey } from "../../manifest/parts.ts";
import { checkCreditorId, checkIban, DEBITED_COUNTRIES } from "../../sepa/index.ts";
import type { CustomerPage, Money, OwnText, StaffPort } from "../../staff/port.ts";
import { change, club as clubOf, isSampleBook, makeBook, mayHaveBook, saveClub } from "../../staff/ports/office.ts";
import { refresh } from "../../staff/enter.ts";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { saved, Trouble } from "./parts.tsx";

// ── what the panes read ──
const TABLES = ["departments", "department_staff", "groups", "group_staff", "training_slots", "member_kinds", "offices", "office_terms", "closures", "fee_rules", "accounts", "categories", "book_years"] as const;
export type ClubTable = (typeof TABLES)[number];
export interface Club {
  row: Row | null;
  /** Rows of each table; null where this person does not read it. */
  tables: Record<ClubTable, Row[] | null>;
  signIns: { id: string; name: string }[];
  /** Fees were announced once: the club's year stays as it is from then on. */
  announced: boolean;
  mails: boolean | null;
  /** What Adminium counts money in; null where it could not be asked. */
  money: Money | null;
  page: CustomerPage | null;
  published: readonly OwnText[];
  /** Whether there is anybody in the register yet; null where this person does not see it. */
  members: boolean | null;
}
const PART: Partial<Record<ClubTable, PartKey>> = { groups: "sport", group_staff: "sport", training_slots: "sport", accounts: BOOK, categories: BOOK, book_years: BOOK };
export async function readClub(port: StaffPort): Promise<Club> {
  const { can } = port.me();
  const table = async (ref: ClubTable) => (can(ref, "read") && (PART[ref] === undefined || port.has(PART[ref]!)) ? port.rows(ref) : null);
  const [row, runs, signIns, mails, money, page, published, some, ...rows] = await Promise.all([
    clubOf(port), can("fee_runs", "read") ? port.rows("fee_runs", { where: [{ column: "state", op: "in", value: ["announced", "closed"] }], limit: 1 }) : [], port.signIns().catch(() => null), port.mails().catch(() => null), port.money().catch(() => null), port.customerPage().catch(() => null), port.published().catch(() => []),
    can("members", "read") ? port.rows("members", { limit: 1 }) : null, ...TABLES.map(table),
  ]);
  return { row, tables: Object.fromEntries(TABLES.map((ref, i) => [ref, rows[i] ?? null])) as Club["tables"], signIns: [...(signIns ?? [])], announced: runs.length > 0, mails, money, page, published, members: some === null ? null : some.length > 0 };
}
/** What is typed and not saved, column by column; a column set to undefined is let go of. */
export function useDrafts(): [Row, (patch: Row) => void] {
  const [drafts, setDrafts] = useState<Row>({});
  return [drafts, (patch) => setDrafts((was) => Object.fromEntries(Object.entries({ ...was, ...patch }).filter(([, v]) => v !== undefined)))];
}
export function useClub(port: StaffPort) {
  const version = useStaff((s) => s.version);
  return useKept(useAsync(() => readClub(port), [port, version]));
}
export const Reading = ({ read }: { read: ReturnType<typeof useClub> }) => (read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Loading />);

export interface PaneProps {
  port: StaffPort;
  club: Club;
  /** What was typed and not saved yet, kept while somebody looks at another part. */
  drafts: Row;
  onDraft: (patch: Row) => void;
  /** The word on the button; and where to go once it is saved. */
  go?: ReactNode;
  onSaved?: () => void;
}
/** Adminium names no currency yet, and this person may set it: until then its mails name a sum without one. */
export const needsCurrency = (club: Club): boolean => club.money !== null && club.money.mayChange && club.money.currency === null;

// ── fields of the one settings row ──
/** What a new row starts with, so that a club without one sees what it gets. */
export const STARTS: Readonly<Row> = { kind: "sport", year_starts_month: 1, notice_months: 3, only_at_year_end: true, invite_days: 14, invite_way: "mail", invite_whole_days: true, invite_counts: "arrived", post_days: 3, proxies_most: 0, abstentions_count: false, parent_check_days: 3, notice_days: 21, upload_days: 3, second_look: 1, first_after_days: 14, charge_1: 0, second_after_days: 28, charge_2: 0, return_charge: "none", return_charge_amount: 0, mails_on: true, fees_deductible: false, cash_box_on: false };
type Is = "hidden" | "text" | "email" | "tel" | "long" | "number" | "sum" | "date" | "choice" | "tick" | "yesno";
export interface F {
  c: string;
  is?: Is;
  options?: readonly { value: string; label: string }[];
  hint?: MessageKey;
  min?: number;
  max?: number;
  need?: boolean;
  /** What the row holds is only its start, nobody's answer: the choice begins empty. */
  unsaid?: boolean;
  /** Two of them share a line. */
  half?: boolean;
  locked?: ReactNode;
  /** The value as it is saved, or why it cannot be. */
  check?: (typed: string) => { ok: true; value: string } | { ok: false; why: MessageKey };
  /** Yes and no are kept as 1 and 0. */
  asNumber?: boolean;
}
const label = (c: string) => `office.set.f.${c}` as MessageKey;
export function ClubForm({ port, club, drafts, onDraft, go, onSaved, fields, first, children }: PaneProps & { fields: readonly F[]; /** What has to be set in Adminium itself before the club's own row. */ first?: (patch: Row) => Promise<void>; children?: ReactNode }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [bad, setBad] = useState<Record<string, MessageKey>>({});
  const shown = (f: F): unknown => (f.c in drafts ? drafts[f.c] : f.unsaid === true ? null : (club.row === null ? (STARTS[f.c] ?? null) : (club.row[f.c] ?? null)));
  const text = (f: F): string => { const v = shown(f); return v === null || v === undefined ? "" : f.is === "date" ? String(v).slice(0, 10) : String(v); };
  const put = (f: F, v: unknown) => { onDraft({ [f.c]: v }); if (bad[f.c] !== undefined) setBad(({ [f.c]: _, ...rest }) => rest); };
  const save = () => {
    const [wrong, patch]: [Record<string, MessageKey>, Row] = [{}, {}];
    for (const f of fields) {
      if (f.locked !== undefined) continue;
      const v = shown(f);
      if (f.is === "tick" || f.is === "yesno" || f.is === "hidden") {
        if (f.c in drafts) patch[f.c] = v;
        continue;
      }
      const typed = text(f).trim();
      if (typed === "") {
        if (f.need === true) wrong[f.c] = "office.set.need";
        else if (f.c in drafts) patch[f.c] = null;
        continue;
      }
      if (f.is === "number" || f.is === "sum") {
        const n = Number(typed.replace(",", "."));
        if (!Number.isFinite(n) || (f.is === "number" && !Number.isInteger(n)) || n < (f.min ?? 0) || n > (f.max ?? 1e9)) wrong[f.c] = "office.set.range";
        else if (f.c in drafts) patch[f.c] = f.is === "sum" ? n.toFixed(2) : n;
        continue;
      }
      if (f.is === "email" && !/^\S+@\S+\.\S+$/.test(typed)) { wrong[f.c] = "office.set.mailWrong"; continue; }
      const checked = f.check?.(typed) ?? { ok: true as const, value: typed };
      if (!checked.ok) wrong[f.c] = checked.why;
      else if (f.c in drafts) patch[f.c] = checked.value;
    }
    setBad(wrong);
    if (Object.keys(wrong).length > 0) return;
    void saving.run(async () => {
      await first?.(patch);
      if (club.row === null) await saveClub(port, patch);
      else await change(port, "settings", club.row, patch);
      onDraft(Object.fromEntries(fields.map((f) => [f.c, undefined])));
      await refresh(port);
      saved(t("office.set.saved"));
      onSaved?.();
    });
  };
  const field = (f: F) => {
    if (f.is === "hidden") return null;
    const mine = { label: t(label(f.c)), hint: f.locked ?? (f.hint === undefined ? undefined : t(f.hint)), error: bad[f.c] === undefined ? undefined : t(bad[f.c]!, { min: f.min ?? 0, max: f.max ?? 0 }), disabled: f.locked !== undefined };
    if (f.is === "tick") return <Tick key={f.c} on={yes(shown(f))} onChange={(on) => put(f, f.asNumber === true ? Number(on) : on)} label={mine.label} sub={mine.hint} />;
    if (f.is === "yesno") return <YesNo key={f.c} question={t(label(f.c))} value={shown(f) === null ? null : yes(shown(f))} onAnswer={(v) => put(f, v)} />;
    if (f.is === "choice") return <SelectField key={f.c} {...mine} options={[...(text(f) === "" ? [{ value: "", label: t("office.set.pick") }] : []), ...f.options!]} value={text(f)} onChange={(e) => put(f, e.target.value)} />;
    if (f.is === "long") return <TextArea key={f.c} {...mine} rows={3} maxLength={400} value={text(f)} onChange={(e) => put(f, e.target.value)} />;
    return <TextField key={f.c} {...mine} type={f.is === "number" || f.is === "sum" || f.is === undefined ? "text" : f.is} inputMode={f.is === "number" ? "numeric" : f.is === "sum" ? "decimal" : undefined} value={text(f)} onChange={(e) => put(f, e.target.value)} />;
  };
  const rows: ReactNode[] = [];
  for (let i = 0; i < fields.length; i += 1) {
    const [f, next] = [fields[i]!, fields[i + 1]];
    if (f.half === true && next?.half === true) { rows.push(<div key={f.c} className="o-cols">{field(f)}{field(next)}</div>); i += 1; } else rows.push(field(f));
  }
  return (
    <form className="o-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      {rows}
      {children}
      <Trouble saving={saving} onRetry={save} />
      <div><Btn kind="main" type="submit" busy={saving.busy}>{go ?? t("common.save")}</Btn></div>
    </form>
  );
}

// ── the parts ──
const CURRENCIES = ["EUR", "GBP", "CHF", "DKK", "SEK", "NOK", "ISK", "PLN", "CZK", "HUF", "RON", "TRY", "USD", "CAD", "MXN", "BRL", "AUD", "NZD", "JPY", "KRW", "CNY", "TWD", "HKD", "SGD", "THB", "IDR", "VND", "INR", "AED", "SAR", "EGP", "MAD", "TND", "ZAR", "KES"] as const;
export const monthName = (locale: string, month: number): string => new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, month - 1, 15)));
export function useOptions() {
  const { t, locale } = useI18n();
  const names = new Intl.DisplayNames([locale], { type: "region" });
  const coins = new Intl.DisplayNames([locale], { type: "currency" });
  const pick = (column: string, values: readonly string[]) => values.map((value) => ({ value, label: t(`office.set.o.${column}.${value}` as MessageKey) }));
  return {
    pick,
    countries: DEBITED_COUNTRIES.map((value) => ({ value, label: names.of(value) ?? value })).sort((a, b) => a.label.localeCompare(b.label, locale)),
    currencies: CURRENCIES.map((value) => ({ value, label: `${coins.of(value) ?? value} (${value})` })),
    months: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(locale, i + 1) })),
  };
}
export function WhoPane(props: PaneProps) {
  const { t } = useI18n();
  const { pick, countries, currencies } = useOptions();
  const { port, club } = props;
  const asks = needsCurrency(club);
  return (
    <ClubForm {...props} first={async (patch) => { const code = str(patch["currency"]); if (asks && code !== null) await port.setCurrency(code); }} fields={[
      { c: "club_name", need: true }, { c: "short_name", hint: "office.set.h.short_name" }, { c: "kind", is: "choice", options: pick("kind", ["sport", "music", "support", "other"]) },
      { c: "street" }, { c: "zip", half: true }, { c: "town", half: true }, { c: "country", is: "choice", options: countries, need: true, hint: "office.set.h.country" },
      ...(asks ? [{ c: "currency", is: "choice", options: currencies, need: true, unsaid: true, hint: "office.set.h.currency" } as const] : []),
      { c: "email", is: "email", need: true, half: true, hint: "office.set.h.email" }, { c: "phone", is: "tel", half: true },
    ]}>
      <p className="mut">{t("office.set.whoSay")}</p>
      {club.money !== null && club.money.currency === null && !asks ? <p className="mut">{t("office.set.noCurrency")}</p> : null}
    </ClubForm>
  );
}
export function YearPane(props: PaneProps) {
  const { t } = useI18n();
  const { pick, months } = useOptions();
  return (
    <ClubForm {...props} fields={[
      { c: "year_starts_month", is: "choice", options: months, ...(props.club.announced ? { locked: t("office.set.yearLocked") } : { hint: "office.set.h.year_starts_month" as const }) },
      { c: "notice_months", is: "number", min: 0, max: 24, hint: "office.set.h.notice_months" }, { c: "only_at_year_end", is: "tick", hint: "office.set.h.only_at_year_end" },
      { c: "vote_from_age", is: "number", min: 6, max: 30, hint: "office.set.h.vote_from_age" }, { c: "guardian_votes", is: "yesno" },
      { c: "invite_days", is: "number", min: 0, max: 120, half: true }, { c: "invite_way", is: "choice", options: pick("invite_way", ["mail", "post", "both"]), half: true },
      { c: "invite_whole_days", is: "tick", hint: "office.set.h.invite_whole_days" },
      { c: "invite_counts", is: "choice", options: pick("invite_counts", ["arrived", "sent"]), half: true }, { c: "post_days", is: "number", min: 1, max: 10, need: true, half: true },
      { c: "motion_days", is: "number", min: 0, max: 120, hint: "office.set.h.motion_days" },
      { c: "proxies_most", is: "number", min: 0, max: 20, need: true, hint: "office.set.h.proxies_most" }, { c: "vote_lost_after", is: "number", min: 0, max: 730, hint: "office.set.h.vote_lost_after" },
      { c: "quorum", is: "number", min: 1, max: 100, hint: "office.set.h.quorum" }, { c: "abstentions_count", is: "tick", hint: "office.set.h.abstentions_count" },
      { c: "appeal_to_board", is: "tick", hint: "office.set.h.appeal_to_board" },
      { c: "parent_check_days", is: "number", min: 1, max: 60, hint: "office.set.h.parent_check_days" },
    ]}>
      {yes(props.club.row?.["voting_said"]) ? null : <Say tone="info" icon="circle-help" title={t("office.set.voting")}>{t("office.set.votingSub")}</Say>}
    </ClubForm>
  );
}
export function BankPane(props: PaneProps) {
  const { t } = useI18n();
  const f = useFormat();
  const board = props.port.me().roles.some((r) => r === "board" || r === "set-up");
  const by = props.club.signIns.find((s) => s.id === props.club.row?.["account_changed_by"])?.name;
  const at = str(props.club.row?.["account_changed_at"]);
  return (
    <ClubForm {...props} fields={[
      { c: "creditor_name", need: true, hint: "office.set.h.creditor_name" },
      { c: "creditor_id", hint: "office.set.h.creditor_id", check: (typed) => { const is = checkCreditorId(typed); return is.ok ? { ok: true, value: is.id } : { ok: false, why: "office.set.creditorWrong" }; } },
      { c: "creditor_iban", check: (typed) => { const is = checkIban(typed); return is.ok ? { ok: true, value: is.iban } : { ok: false, why: is.fault === "country" ? "office.set.ibanWrong" : "office.set.ibanTypo" }; } },
      { c: "creditor_bic", half: true, check: (typed) => { const bic = typed.replace(/\s/g, "").toUpperCase(); return /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic) ? { ok: true, value: bic } : { ok: false, why: "office.set.bicWrong" }; } }, { c: "bank_name", half: true },
      { c: "notice_days", is: "number", min: 14, max: 60, hint: "office.set.h.notice_days" }, { c: "upload_days", is: "number", min: 1, max: 14, hint: "office.set.h.upload_days" },
      ...(board ? [{ c: "second_look", is: "tick" as const, asNumber: true, hint: "office.set.h.second_look" as const }] : []),
    ]}>
      {at === null || str(props.club.row?.["creditor_iban"]) === null ? null : <p className="mut">{by === undefined ? t("office.set.ibanAt", { day: f.date(at) }) : t("office.set.ibanBy", { name: by, day: f.date(at) })}</p>}
    </ClubForm>
  );
}
export function LatePane(props: PaneProps) {
  const { pick } = useOptions();
  const charge = props.drafts["return_charge"] ?? props.club.row?.["return_charge"];
  return (
    <ClubForm {...props} fields={[
      { c: "joining_from", is: "date", hint: "office.set.h.joining_from" },
      { c: "first_after_days", is: "number", min: 1, max: 365, half: true }, { c: "charge_1", is: "sum", half: true },
      { c: "second_after_days", is: "number", min: 1, max: 365, half: true }, { c: "charge_2", is: "sum", half: true },
      { c: "return_charge", is: "choice", options: pick("return_charge", ["none", "bank", "fixed"]) }, ...(charge === "fixed" ? [{ c: "return_charge_amount", is: "sum" as const }] : []),
    ]} />
  );
}
export function GiftsPane(props: PaneProps) {
  const { t } = useI18n();
  const { pick } = useOptions();
  const german = props.club.row?.["country"] === "DE";
  return (
    <ClubForm {...props} fields={[
      { c: "tax_office", half: true }, { c: "tax_number", half: true }, { c: "tax_notice_kind", is: "choice", options: pick("tax_notice_kind", ["exempt", "annex", "statutes"]), hint: "office.set.h.tax_notice_kind" }, { c: "tax_notice_on", is: "date", half: true }, { c: "tax_notice_until", is: "date", half: true },
      { c: "purposes_text", is: "long", hint: "office.set.h.purposes_text" }, { c: "fees_deductible", is: "tick", hint: "office.set.h.fees_deductible" }, { c: "machine_receipts_told_on", is: "date", hint: "office.set.h.machine_receipts_told_on" },
      { c: "receipt_wording_checked_on", is: "date", half: true }, { c: "receipt_wording_checked_by", half: true },
    ]}>
      {yes(props.club.row?.["receipts_ok"]) ? <p className="row"><Icon name="check" /><span>{t("office.set.receiptsOk")}</span></p> : <Say tone="info" icon="circle-help" title={t("office.set.receiptsNot")}>{t(german ? "office.set.receiptsNotSub" : "office.set.receiptsDe")}</Say>}
    </ClubForm>
  );
}
export function BookPane(props: PaneProps) {
  const { t } = useI18n();
  const saving = useSaving();
  const { tables, row } = props.club;
  const [years, accounts, categories] = [tables.book_years ?? [], tables.accounts ?? [], (tables.categories ?? []).filter((c) => yes(c["active"]) && c["way"] !== "out")];
  const list = (rows: readonly Row[]) => rows.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "" }));
  const make = () => void saving.run(async () => {
    await makeBook(props.port, { bank: t("office.set.book.bank"), fees: t("office.set.book.fees"), gifts: t("office.set.book.gifts"), costs: t("office.set.book.costs") });
    saved(t("office.set.saved"));
    props.onSaved?.();
  });
  if (row?.["open_year_id"] == null && isSampleBook(years)) return <Say tone="info" icon="info" title={t("office.set.bookSample")}>{t("office.set.bookSampleSub")}</Say>;
  if (!mayHaveBook(props.port, row)) return <Say tone="info" icon="info">{t("office.set.bookFirst")}</Say>;
  if (row?.["open_year_id"] == null || row["dues_category_id"] == null || row["main_account_id"] == null)
    return (
      <div className="col">
        <p>{t("office.set.bookSay")}</p>
        <ul className="rows">{(["year", "bank", "fees", "gifts", "costs"] as const).filter((k) => k !== "gifts" || props.port.has(GIFTS)).map((k) => <li key={k}>{t(`office.set.book.${k}`)}</li>)}</ul>
        <Trouble saving={saving} onRetry={make} />
        <div><Btn kind="main" busy={saving.busy} onClick={make}>{t("office.set.bookGo")}</Btn></div>
      </div>
    );
  return (
    <ClubForm {...props} fields={[
      { c: "open_year_id", is: "choice", options: list(years.filter((y) => y["state"] === "open")) }, { c: "main_account_id", is: "choice", options: list(accounts.filter((a) => a["kind"] === "bank")) },
      { c: "dues_category_id", is: "choice", options: list(categories) }, ...(props.port.has(GIFTS) ? [{ c: "gifts_category_id", is: "choice" as const, options: list(categories) }] : []),
      ...(accounts.some((a) => a["kind"] === "provider") ? [{ c: "online_account_id", is: "choice" as const, options: list(accounts.filter((a) => a["kind"] === "provider")) }] : []),
      { c: "cash_box_on", is: "tick", hint: "office.set.h.cash_box_on" },
    ]} />
  );
}

// ── which mails go out ──
export function MailsPane(props: PaneProps) {
  const { t } = useI18n();
  const { port, club, drafts } = props;
  const here = (kind: Kind) => kind.module === undefined || port.has(kind.module as PartKey);
  const on = yes("mails_on" in drafts ? drafts["mails_on"] : (club.row?.["mails_on"] ?? true));
  const group = (title: MessageKey, kinds: readonly Kind[]) => {
    const mine = kinds.filter(here);
    return mine.length === 0 ? null : (
      <fieldset key={title} className="o-mails">
        <legend><h2 style={{ fontSize: 19 }}>{t(title)}</h2></legend>
        <div className="rule rows">
          {mine.map((k) => {
            const c = switchOf(k.kind);
            return k.always === true ? <p key={k.kind} className="row" style={{ minHeight: 48 }}><Icon name="check" size={22} /><span className="grow">{t(`office.mail.${k.kind}` as MessageKey)}</span><span className="mut">{t("office.set.always")}</span></p>
              : <Tick key={k.kind} on={yes(c in drafts ? drafts[c] : (club.row?.[c] ?? k.starts))} onChange={(v) => props.onDraft({ [c]: v })} label={t(`office.mail.${k.kind}` as MessageKey)} />;
          })}
        </div>
      </fieldset>
    );
  };
  return (
    <div className="col" style={{ gap: 22 }}>
      {club.mails === false ? <Say tone="warn" icon="mail-x" title={t("office.set.noServer")}>{t("office.set.noServerSub")}</Say> : null}
      {on ? null : <Say tone="warn" icon="mail-x" title={t("office.set.mailsOff")}>{t("office.set.mailsOffSub")}</Say>}
      {group("office.set.mailsMember", MEMBER_MAILS)}{group("office.set.mailsMoney", MONEY_MAILS)}{group("office.set.mailsClub", CLUB_MAILS)}{group("office.set.mailsTexts", TEXT_KINDS)}{group("office.set.mailsOffice", OFFICE_MAILS)}
      <MailForm {...props} />
    </div>
  );
}
/** The switches are saved with the three addresses the office's own mails go to. */
function MailForm(props: PaneProps) {
  const switches = ALL_KINDS.filter((k) => k.always !== true && switchOf(k.kind) in props.drafts).map((k) => switchOf(k.kind));
  return (
    <SwitchForm {...props} switches={switches} fields={[
      { c: "office_email", is: "email", hint: "office.set.h.office_email" }, { c: "treasurer_email", is: "email" }, { c: "board_email", is: "email" }, { c: "mails_on", is: "tick", hint: "office.set.h.mails_on" },
    ]} />
  );
}
/** Like the form of any part; what the ticks above it changed goes with it. */
const SwitchForm = ({ switches, fields, ...props }: PaneProps & { switches: readonly string[]; fields: readonly F[] }) => <ClubForm {...props} fields={[...fields, ...switches.map((c): F => ({ c, is: "hidden" }))]} />;
