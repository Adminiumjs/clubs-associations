/**
 * One receipt: for a gift, for all gifts of a year, one that is there already, or a letter where the tax office has no form.
 * It is written once. Its number is taken as it is issued, its copy stays, and a wrong one is withdrawn, never changed.
 */
import { useState, type ReactNode } from "react";

import { Facts, Next, Paper, PrintBtn, StateChip } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Choose, Empty, Say, TextArea, TextField } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { cents as centsOf, day as dayOf } from "../../staff/ports/money.ts";
import { issue, signerOf, withdraw, type Gifts } from "../../staff/ports/book.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { LetterPage } from "../money/Letters.tsx";
import { MoneyPage, NotYet, Sect, useRows } from "../money/parts.tsx";
import { dateOf, sumOf, toGifts } from "./GiftNew.tsx";
import { nameOfGiver, receiptsOf } from "./Gifts.tsx";
import { eurosInWords } from "./logic/inWords.ts";
import { sumText } from "./logic/amount.ts";
import { addressOf, certifiable, hurdles, isStatutes, isThing, nextNumber, NOTICE, numberOf, thingOf, waitsForReceipt, yearOf, type Detail, type Hurdle } from "./logic/receipts.ts";
import { GERMAN, germanDay, NOTES, sentences } from "./logic/wording.ts";
import { Amt, hurdleText, useSums } from "./parts.tsx";

export function ReceiptPage({ port, all, what, id }: { port: StaffPort; all: Gifts; what: "r" | "l" | "p" | "y"; id: string }) {
  const { t } = useI18n();
  const signer = useRows(() => signerOf(port), [port]);
  if (signer.status !== "ready") return <NotYet title={t("gf.receipt")} read={signer} />;
  if (what === "p") {
    const receipt = all.receipts.find((r) => String(r["id"]) === id);
    if (receipt === undefined) return <Gone />;
    return receipt["state"] === "making" ? <Begun port={port} all={all} receipt={receipt} signer={signer.value} /> : <Issued port={port} all={all} receipt={receipt} />;
  }
  const [, year = "", person = ""] = /^(\d{4})-(.+)$/.exec(id) ?? [];
  const gifts = what === "y" ? certifiable(all.gifts, person, year) : all.gifts.filter((g) => String(g["id"]) === id);
  if (gifts.length === 0) return <Gone />;
  const live = receiptsOf(all, String(gifts[0]!["id"])).find((r) => r["state"] !== "withdrawn");
  if (live !== undefined && what !== "l") return live["state"] === "making" ? <Begun port={port} all={all} receipt={live} signer={signer.value} /> : <Issued port={port} all={all} receipt={live} />;
  if (what === "l" || all.settings["country"] !== "DE") return <Thanks port={port} all={all} gift={gifts[0]!} />;
  return <Write port={port} all={all} gifts={gifts} yearly={what === "y"} signer={signer.value} />;
}
const Gone = () => { const { t } = useI18n(); return <MoneyPage title={t("gf.receipt")} shown onBack={toGifts}><Empty act={<Btn onClick={toGifts}>{t("gf.all")}</Btn>}>{t("gf.gone")}</Empty></MoneyPage>; };

interface Form { port: StaffPort; all: Gifts; gifts: readonly Row[]; yearly: boolean; signer: Row | null }
function Write({ port, all, gifts, yearly, signer }: Form) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [checking, setChecking] = useState(false);
  const person = all.people.get(String(gifts[0]!["person_id"]));
  const name = str(person?.["name"]) ?? "";
  const address = person === undefined ? "" : addressOf(person);
  const form = yearly ? "de_yearly" as const : "de_single" as const;
  const stops = hurdles(all.settings, gifts, form, all.today);
  const notice = stops.find((h): h is Extract<Hurdle, { why: "notice" }> => h.why === "notice");
  const wording = stops.length === 1 && stops[0]!.why === "wording";
  const year = yearOf(gifts[0]!);
  // For a year that is over, one receipt holds all its gifts.
  const others = !yearly && year < all.today.slice(0, 4) ? certifiable(all.gifts, String(gifts[0]!["person_id"]), year).length : 1;
  const title = yearly ? t("gf.yearly", { year }) : t("gf.for", { who: name });
  const total = gifts.reduce((n, g) => n + sumOf(g), 0);
  const number = stops.length > 0 ? null : nextNumber(all.receipts, all.today);
  if (notice !== undefined && port.me().can("settings", "update")) return <Notice port={port} all={all} missing={notice.missing} title={title} />;
  const save = () => void saving.run(async () => {
    if (stops.length > 0 || address === "") return;
    const made = await issue(port, { person_id: gifts[0]!["person_id"], name, address, form, signer_id: signer?.["id"] ?? null, settings_id: all.settings["id"] }, gifts.map((g) => String(g["id"])));
    tell(t("gf.issue.done"));
    changed();
    goStaff("gifts", `p-${String(made["id"])}`);
  });
  const hurdle = stops.find((h) => h.why !== "wording" || wording);
  const act = ((): ReactNode => {
    if (wording) return <><Next icon="printer" line={t("gf.wording.line")} onPress={() => window.print()}>{t("gf.wording.print")}</Next>{port.me().can("settings", "update") ? <Btn wide onClick={() => setChecking(true)}>{t("gf.wording.checked")}</Btn> : null}</>;
    if (stops.length > 0) return undefined;
    if (address === "") return undefined;
    return <><Next icon="file-check" busy={saving.busy} line={t(yearly ? "gf.issue.yearly" : "gf.issue.line", { n: gifts.length })} onPress={save}>{t("gf.issue")}</Next><p className="sm">{t("gf.issue.then")}</p><Btn wide onClick={toGifts}>{t("gf.notNow")}</Btn></>;
  })();
  return (
    <MoneyPage title={title} shown onBack={toGifts} {...(act === undefined ? {} : { act })}
      side={<Facts rows={yearly ? [[t("gf.inYear", { year }), String(gifts.length)], [t("yr.together"), <b key="s"><Amt of={total} /></b>], [t("gf.h.number"), <b key="n">{number ?? t("gf.noNumber")}</b>]] : [[t("gf.h.gift"), <b key="s"><Amt of={total} /></b>], [t("bk.h.day"), f.day(dateOf(gifts[0]!))], [t("gf.h.number"), <b key="n">{number ?? t("gf.noNumber")}</b>]]} />}>
      <Failed saving={saving} onRetry={save} />
      {hurdle === undefined ? null : <Say tone="danger" icon="circle-alert" title={t("gf.no")}>{hurdleText(t, f.date, (c) => t(`gf.d.${c as Detail}`), hurdle)}</Say>}
      {address !== "" ? null : <Address port={port} person={person} />}
      {others < 2 || stops.length > 0 ? null : <Say tone="info" icon="circle-help" title={t("gf.together", { n: others, year })} act={<Btn onClick={() => goStaff("gifts", `y-${year}-${String(gifts[0]!["person_id"])}`)}>{t("gf.together.go")}</Btn>} />}
      <div className="bk-print"><GermanPaper settings={all.settings} name={name} address={address} rows={gifts.map((g) => ({ day: dateOf(g), cents: sumOf(g) }))} yearly={yearly} number={number} on={all.today} by={str(signer?.["name"]) ?? port.me().name} role={roleOf(port)} {...(stops.length > 0 ? { mark: GERMAN.draft } : {})} sample={stops.some((h) => h.why === "wording")} /></div>
      {checking ? <Checked port={port} settings={all.settings} onClose={() => setChecking(false)} /> : null}
    </MoneyPage>
  );
}
const roleOf = (port: StaffPort): string => (port.me().roles.includes("treasurer") ? GERMAN.office : GERMAN.board);
/** The name and address stand on the receipt, so somebody without one gets it here. */
function Address({ port, person }: { port: StaffPort; person: Row | undefined }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [one, setOne] = useState({ street: "", zip: "", town: "" });
  const [tried, setTried] = useState(false);
  const field = (key: keyof typeof one) => ({ value: one[key], onChange: (e: { target: { value: string } }) => setOne({ ...one, [key]: e.target.value }), error: tried && one[key].trim() === "" ? t("gf.address.none") : undefined });
  const save = () => {
    setTried(true);
    if (person === undefined || Object.values(one).some((x) => x.trim() === "")) return;
    void saving.run(async () => {
      await port.update("people", String(person["id"]), { street: one.street.trim(), zip: one.zip.trim(), town: one.town.trim() });
      changed();
    });
  };
  return (
    <section className="col bk-form">
      <Say tone="warn" icon="triangle-alert" title={t("gf.address")} />
      <TextField label={t("gf.giver.street")} maxLength={120} {...field("street")} />
      <div className="bk-zip"><TextField label={t("gf.giver.zip")} maxLength={12} {...field("zip")} /><TextField label={t("gf.giver.town")} maxLength={80} {...field("town")} /></div>
      <Failed saving={saving} />
      <div><Btn busy={saving.busy} onClick={save}>{t("common.save")}</Btn></div>
    </section>
  );
}
/** What the tax office's notice says, typed once for every receipt. */
function Notice({ port, all, missing, title }: { port: StaffPort; all: Gifts; missing: readonly Detail[]; title: string }) {
  const { t } = useI18n();
  const saving = useSaving();
  const s = all.settings;
  const [one, setOne] = useState<Record<Detail, string>>(() => Object.fromEntries(NOTICE.map((c) => [c, c === "tax_notice_on" ? (dayOf(s[c]) ?? "") : (str(s[c]) ?? "")])) as Record<Detail, string>);
  const [until, setUntil] = useState(dayOf(s["tax_notice_until"]) ?? "");
  const [tried, setTried] = useState(false);
  const left = NOTICE.filter((c) => one[c].trim() === "");
  const set = (c: Detail) => (e: { target: { value: string } }) => setOne({ ...one, [c]: e.target.value });
  const bad = (c: Detail) => (tried && one[c].trim() === "" ? t(`gf.d.${c}.none`) : undefined);
  const save = () => {
    setTried(true);
    if (left.length > 0) return document.querySelector<HTMLElement>(".bk-form [aria-invalid=true]")?.focus();
    void saving.run(async () => {
      await port.update("settings", String(s["id"]), { ...Object.fromEntries(NOTICE.map((c) => [c, one[c].trim()])), tax_notice_until: until === "" ? null : until });
      tell(t("gf.notice.saved"));
      changed();
    });
  };
  const exempt = GERMAN_KINDS[0]!;
  const statutes = GERMAN_KINDS[1]!;
  return (
    <MoneyPage title={title} shown onBack={toGifts} act={<Next icon={left.length === 0 ? "check" : "arrow-down"} busy={saving.busy} line={t("gf.notice.line")} onPress={save}>{left.length === 0 ? t("common.save") : t("gf.notice.left", { n: left.length })}</Next>}>
      <Failed saving={saving} onRetry={save} />
      <Say tone="danger" icon="circle-alert" title={t("gf.no")}>{t("gf.no.missing", { n: missing.length, of: NOTICE.length })}</Say>
      <div className="col bk-form" style={{ maxWidth: 620 }}>
        <TextField label={t("gf.d.tax_office")} value={one.tax_office} maxLength={120} onChange={set("tax_office")} error={bad("tax_office")} />
        <TextField label={t("gf.d.tax_number")} value={one.tax_number} maxLength={30} mono onChange={set("tax_number")} error={bad("tax_number")} />
        <TextField label={t("gf.d.tax_notice_on")} type="date" max={all.today} value={one.tax_notice_on} onChange={set("tax_notice_on")} error={bad("tax_notice_on")} />
        <Choose label={t("gf.d.tax_notice_kind")} cols={2} value={one.tax_notice_kind === "" ? null : isStatutes(one.tax_notice_kind) ? statutes : exempt} onPick={(kind) => setOne({ ...one, tax_notice_kind: kind })} list={[{ value: exempt, label: t("gf.kind.exempt") }, { value: statutes, label: t("gf.kind.statutes") }]} />
        {bad("tax_notice_kind") === undefined ? null : <p className="err" role="alert">{bad("tax_notice_kind")}</p>}
        <TextArea label={t("gf.d.purposes_text")} hint={t("gf.d.purposes_text.hint")} value={one.purposes_text} maxLength={400} onChange={set("purposes_text")} error={bad("purposes_text")} />
        <TextField label={t("gf.d.until")} hint={t("gf.d.until.hint")} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
      </div>
    </MoneyPage>
  );
}
/** As the two papers are headed. They stand on the receipt, so they are German. */
const GERMAN_KINDS = ["Freistellungsbescheid zur Körperschaftsteuer", "Feststellung nach § 60a AO"] as const;
/** Somebody has laid the draft beside the tax office's form: who, and when, is kept. */
function Checked({ port, settings, onClose }: { port: StaffPort; settings: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [who, setWho] = useState("");
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (who.trim() === "") return;
    void saving.run(async () => {
      await port.update("settings", String(settings["id"]), { receipt_wording_checked_by: who.trim(), receipt_wording_checked_on: new Date(port.now()).toLocaleDateString("sv-SE", { timeZone: port.zone() }) });
      tell(t("gf.checked.done"));
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("gf.wording.checked")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("gf.checked.go")}</Btn><Btn onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <div className="col"><p>{t("gf.checked.sub")}</p><TextField label={t("gf.checked.who")} hint={t("gf.checked.whoHint")} value={who} maxLength={120} onChange={(e) => setWho(e.target.value)} error={tried && who.trim() === "" ? t("bk.name.none") : undefined} /><Failed saving={saving} /></div>
    </Sheet>
  );
}

// ── the paper ──
interface OnPaper { settings: Row; name: string; address: string; rows: readonly { day: string; cents: number }[]; yearly: boolean; number: string | null; on: string; by: string; role: string; mark?: string; sample?: boolean }
export function GermanPaper({ settings, name, address, rows, yearly, number, on, by, role, mark, sample = false }: OnPaper) {
  const de = (n: number) => sumText("de-DE", "EUR", n);
  const total = rows.reduce((n, r) => n + r.cents, 0);
  const town = str(settings["town"]) ?? "";
  const box = (label: string, value: ReactNode) => <div className="bk-box"><p>{label}</p><p><b>{value}</b></p></div>;
  const form = yearly ? "de_yearly" as const : "de_single" as const;
  return (
    <Paper label={yearly ? GERMAN.yearly : GERMAN.single} lang="de" {...(mark === undefined ? {} : { mark })}>
      <div className="bk-receipt">
        <div className="bk-letterhead"><p><b>{str(settings["club_name"])}</b><br />{str(settings["street"])}<br />{[str(settings["zip"]), str(settings["town"])].filter((x) => x !== null).join(" ")}</p><p style={{ textAlign: "end" }}>{GERMAN.number}<br /><b>{number ?? GERMAN.noNumber}</b></p></div>
        <div><h2>{yearly ? GERMAN.yearly : GERMAN.single}</h2><p className="bk-fine">{GERMAN.under}</p></div>
        {box(GERMAN.who, `${name}, ${address === "" ? GERMAN.missing : address}`)}
        <div className="bk-sumboxes">{box(yearly ? GERMAN.all : GERMAN.figures, de(total))}{box(yearly ? GERMAN.allWords : GERMAN.words, total > 0 ? eurosInWords(total) : "–")}</div>
        {yearly ? <>
          {box(GERMAN.span, `${germanDay(`${rows[0]!.day.slice(0, 4)}-01-01`)} bis ${germanDay(`${rows[0]!.day.slice(0, 4)}-12-31`)}`)}
          <div className="bk-wide"><table className="tbl bk-tight"><thead><tr><th>{GERMAN.day}</th><th>{GERMAN.kind}</th><th style={{ width: "36%" }}>{GERMAN.waiver}</th><th className="end">{GERMAN.sum}</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td className="d">{germanDay(r.day)}</td><td className="d">{GERMAN.gift}</td><td>{GERMAN.no}</td><td className="end">{de(r.cents)}</td></tr>)}</tbody></table></div>
        </> : box(GERMAN.on, germanDay(rows[0]!.day))}
        {yearly ? null : <p>{GERMAN.noWaiver}</p>}
        <div className={sample ? "bk-sample" : "bk-said"}>{sample ? <p><b>{GERMAN.sample}</b> {GERMAN.sampleText}</p> : null}{sentences(settings, form).map((s, i) => <p key={i}>{s}</p>)}</div>
        <div className="bk-sign bk-by"><p>{town}, {germanDay(on)}</p><div><b>{by}</b><br />{role}</div></div>
        <div className="bk-notes">{NOTES.map((n) => <p key={n}>{n}</p>)}</div>
      </div>
    </Paper>
  );
}

// ── one that is there ──
function linesOf(all: Gifts, receipt: Row): { day: string; cents: number; gift: string | null }[] {
  return all.lines.filter((l) => idOf(l["receipt_id"]) === String(receipt["id"])).map((l) => ({ day: dayOf(l["day"]) ?? "", cents: centsOf(l["amount"]), gift: idOf(l["donation_id"]) })).sort((a, b) => a.day.localeCompare(b.day));
}
function PaperOf({ all, receipt, mark }: { all: Gifts; receipt: Row; mark?: string }) {
  const rows = linesOf(all, receipt);
  const signer = all.people.get(String(receipt["signer_id"]));
  return rows.length === 0 || rows.some((r) => r.day === "") ? null : <div className={receipt["state"] === "withdrawn" ? "bk-print bk-back" : "bk-print"}><GermanPaper settings={all.settings} name={str(receipt["name"]) ?? ""} address={str(receipt["address"]) ?? ""} rows={rows} yearly={receipt["form"] === "de_yearly"} number={receipt["state"] === "making" ? null : numberOf(receipt, all.today)} on={dayOf(receipt["issued_on"]) ?? all.today} by={str(signer?.["name"]) ?? ""} role={GERMAN.office} {...(mark === undefined ? {} : { mark })} /></div>;
}
function Issued({ port, all, receipt }: { port: StaffPort; all: Gifts; receipt: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  const [asking, setAsking] = useState(false);
  const gone = receipt["state"] === "withdrawn";
  const number = numberOf(receipt, all.today);
  const on = dayOf(receipt["issued_on"]);
  const rows = linesOf(all, receipt);
  const total = rows.reduce((n, r) => n + r.cents, 0);
  const notice = dayOf(all.settings["tax_notice_on"]);
  const freed = rows.filter((r) => r.gift === null);
  const again = !gone || freed.length === 0 ? undefined : all.gifts.find((g) => idOf(g["person_id"]) === idOf(receipt["person_id"]) && waitsForReceipt(g) && dateOf(g) === freed[0]!.day && sumOf(g) === freed[0]!.cents);
  return (
    <MoneyPage title={number} shown onBack={toGifts} actions={<StateChip of="receipts" state={receipt["state"]} />}
      side={<><Facts rows={[[t("bk.h.from"), <bdi key="w">{str(receipt["name"])}</bdi>], [t("bk.h.sum"), <b key="s"><Amt of={total} /></b>], [t("gf.h.issued"), on === null ? "–" : f.date(on)]]} />{gone ? null : <Btn wide icon="x" onClick={() => setAsking(true)}>{t("gf.withdraw")}</Btn>}</>}
      act={gone ? (again === undefined ? undefined : <Next line={t("gf.again.line")} onPress={() => goStaff("gifts", `r-${String(again["id"])}`)}>{t("gf.again")}</Next>) : <><Next icon="printer" line={t("gf.print.line")} onPress={() => window.print()}>{t("gf.print")}</Next><p className="sm">{t("gf.print.sub")}</p></>}>
      {gone ? <Say tone="warn" icon="x" title={t("gf.withdrawn")}>{t("gf.withdrawn.sub", { why: str(receipt["reason"]) ?? "–" })}</Say> : null}
      {on !== null && notice !== null && notice > on ? <Say tone="warn" icon="triangle-alert" title={t("gf.newNotice")}>{t("gf.newNotice.sub")}</Say> : null}
      <PaperOf all={all} receipt={receipt} {...(gone ? { mark: GERMAN.withdrawn } : {})} />
      {gone ? <div><PrintBtn>{t("gf.printCopy")}</PrintBtn></div> : null}
      {asking ? <Withdraw port={port} receipt={receipt} number={number} onClose={() => setAsking(false)} /> : null}
    </MoneyPage>
  );
}
function Withdraw({ port, receipt, number, onClose }: { port: StaffPort; receipt: Row; number: string; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (why.trim() === "") return;
    void saving.run(async () => {
      await withdraw(port, String(receipt["id"]), why.trim());
      tell(t("gf.withdraw.done"));
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("gf.withdraw.of", { n: number })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("gf.withdraw")}</Btn><Btn onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <div className="col"><p>{t("gf.withdraw.sub")}</p><TextField label={t("bk.fix.why")} value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("bk.fix.whyNone") : undefined} /><Failed saving={saving} /></div>
    </Sheet>
  );
}
/** Its number is taken and it was never issued: the line broke in between. It is finished, or withdrawn; a number never disappears. */
function Begun({ port, all, receipt, signer }: { port: StaffPort; all: Gifts; receipt: Row; signer: Row | null }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [asking, setAsking] = useState(false);
  const number = numberOf(receipt, all.today);
  const gifts = linesOf(all, receipt).map((l) => all.gifts.find((g) => String(g["id"]) === l.gift)).filter((g): g is Row => g !== undefined);
  // Its own gifts count as receipted already.
  const stops = hurdles(all.settings, gifts, String(receipt["form"]) as "de_single", all.today).filter((h) => h.why !== "receipted");
  const f = useFormat();
  const save = () => void saving.run(async () => {
    const made = await issue(port, { person_id: receipt["person_id"], signer_id: signer?.["id"] ?? null }, gifts.map((g) => String(g["id"])));
    tell(t("gf.issue.done"));
    changed();
    goStaff("gifts", `p-${String(made["id"])}`);
  });
  return (
    <MoneyPage title={number} shown onBack={toGifts} actions={<StateChip of="receipts" state="making" />} side={<Btn wide icon="x" onClick={() => setAsking(true)}>{t("gf.withdraw")}</Btn>}
      {...(stops.length > 0 || gifts.length === 0 ? {} : { act: <Next icon="file-check" busy={saving.busy} line={t("gf.begun.line")} onPress={save}>{t("gf.issue")}</Next> })}>
      <Failed saving={saving} onRetry={save} />
      <Say tone="warn" icon="hourglass" title={t("gf.begun")}>{t("gf.begun.sub")}</Say>
      {stops[0] === undefined ? null : <Say tone="danger" icon="circle-alert" title={t("gf.no")}>{hurdleText(t, f.date, (c) => t(`gf.d.${c as Detail}`), stops[0])}</Say>}
      <PaperOf all={all} receipt={receipt} mark={GERMAN.draft} />
      {asking ? <Withdraw port={port} receipt={receipt} number={number} onClose={() => setAsking(false)} /> : null}
    </MoneyPage>
  );
}
/** Thanks on paper: no number, no tax office, for a gift of money or of a thing. */
function Thanks({ port, all, gift }: { port: StaffPort; all: Gifts; gift: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const german = all.settings["country"] === "DE";
  const person = all.people.get(String(gift["person_id"]));
  const name = nameOfGiver(all, gift["person_id"]);
  const thing = isThing(gift) ? thingOf(gift) : null;
  const what = { d: f.date(dateOf(gift)), m: m(sumOf(gift)) };
  return (
    <MoneyPage title={t("gf.letter.for", { who: name })} shown onBack={toGifts} side={<Facts rows={[[t(thing === null ? "gf.h.gift" : "gf.value"), <b key="s"><Amt of={sumOf(gift)} /></b>], ...(german ? [] : [[t("gf.country"), t("gf.country.other")] as const])]} />}
      act={<><Next icon="printer" onPress={() => window.print()}>{t("gf.letter.print")}</Next><p className="sm">{t(german ? "gf.letter.subDe" : "gf.letter.sub")}</p></>}>
      <div className="bk-print"><LetterPage to={person} on={all.today} label={t("gf.letter.for", { who: name })} title={t("gf.letter.title")}>
        <p>{t("mo.letter.dear", { who: name })}</p>
        <p>{thing !== null ? t("gf.letter.thing", { ...what, what: thing.what, source: thing.source }) : gift["way"] === "waived_expense" ? t("gf.letter.waived", { ...what, what: str(gift["purpose"]) ?? "" }) : t("gf.letter.money", what)}</p>
        <p>{t("gf.letter.regards")}</p>
        <div className="bk-sign" style={{ marginTop: 72, width: 320 }}><b><bdi>{port.me().name}</bdi></b></div>
      </LetterPage></div>
      <Sect><p className="mut">{t("gf.letter.notKept")}</p></Sect>
    </MoneyPage>
  );
}
