/** A gift put down by hand, or a gift on the bank's list that gets its giver; and somebody new, of whom no more is kept than that needs. */
import { useEffect, useRef, useState } from "react";

import { Facts, Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, Choose, Empty, Say, SelectField, TextField } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { askFor, enough, inTwo, wholeName } from "../../lib/names.ts";
import type { StaffPort } from "../../staff/port.ts";
import { accountOfGift, inHand } from "../../staff/ports/accounts.ts";
import { cents as centsOf, day as dayOf } from "../../staff/ports/money.ts";
import { lastGift, nameGiver, noteGift, saveGiver, type Gift, type Gifts } from "../../staff/ports/book.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { MoneyPage, NotYet, useRows } from "../money/parts.tsx";
import { addressOf } from "./logic/receipts.ts";
import { Amt, SumField, useSums } from "./parts.tsx";
import { nameOfGiver } from "./Gifts.tsx";

export const toGifts = (): void => goStaff("gifts");
/** Somebody the club knows, member or not, found by a few letters of the name. */
export function FindGiver({ port, label, onPick }: { port: StaffPort; label?: string; onPick: (p: Row) => void }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<Row[] | null>(null);
  useEffect(() => {
    if (!enough(typed)) return setFound(null);
    const words = askFor(typed.replace(/[%_\\]/g, " "));
    let here = true;
    const wait = setTimeout(() => void port.rows("people", { where: words.map((w) => ({ column: "name", op: "ilike", value: `%${w}%` })), order: "last_name.asc", limit: 7 }).then((list) => (here ? setFound(list) : undefined), () => (here ? setFound([]) : undefined)), 250);
    return () => {
      here = false;
      clearTimeout(wait);
    };
  }, [port, typed]);
  return (
    <div className="col" style={{ gap: 8 }}>
      <TextField label={label ?? t("gf.who")} type="search" autoComplete="off" hint={t("gf.who.hint")} value={typed} onChange={(e) => setTyped(e.target.value)} />
      {found === null ? null : found.length === 0 ? <p className="mut" role="status">{t("gf.who.none")}</p> : (
        <ul className="rows" aria-label={t("gf.who.list")}>{found.slice(0, 6).map((p) => <li key={String(p["id"])} className="row"><span className="grow"><b><bdi>{str(p["name"])}</bdi></b> <span className="mut">{addressOf(p)}</span></span><Btn aria-label={t("gf.who.takeWho", { who: str(p["name"]) ?? "" })} onClick={() => { setTyped(""); onPick(p); }}>{t("gf.who.take")}</Btn></li>)}{found.length > 6 ? <li className="mut">{t("gf.who.more")}</li> : null}</ul>
      )}
    </div>
  );
}
type Kind = "bank" | "cash_counted" | "online" | "thing" | "waived_expense";
export function GiftNew({ port, all, person, entry }: { port: StaffPort; all: Gifts; person: string | null; entry: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const { read, m } = useSums();
  const saving = useSaving();
  const known = useRows(() => (person === null ? Promise.resolve(null) : port.row("people", person)), [port, person]);
  const line = entry === null ? undefined : all.entries.find((e) => e.id === entry);
  const from = line?.bankLineId == null ? undefined : all.bank.get(line.bankLineId);
  const [who, setWho] = useState<Row | null>(null);
  const [kind, setKind] = useState<Kind>("bank");
  const [sum, setSum] = useState("");
  const [on, setOn] = useState(all.today);
  const [purpose, setPurpose] = useState("");
  const [source, setSource] = useState("");
  const [where, setWhere] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const above = useRef<number | null>(null);
  const picked = who ?? (known.status === "ready" ? known.value : null);
  if (known.status !== "ready") return <NotYet title={t("gf.new")} read={known} />;
  if (entry !== null && line === undefined) return <MoneyPage title={t("gf.unnamed.go")} shown onBack={toGifts}><Empty>{t("gf.unnamed.gone")}</Empty></MoneyPage>;
  const cents = line?.cents ?? read(sum);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(on) && on <= all.today;
  const thing = kind === "thing";
  // Cash may have been paid in at the bank already, and what came online may still lie with the service: then somebody says so.
  const lies = line !== undefined || thing || kind === "waived_expense" ? [] : [...inHand(all.accounts), ...(kind === "online" ? all.accounts.filter((a) => a["kind"] === "provider") : [])];
  const account = lies.some((a) => String(a["id"]) === where) ? where : accountOfGift(all.accounts, all.settings, kind);
  const save = () => {
    setTried(true);
    if (picked === null || cents === null || !dayOk || (thing && (purpose.trim() === "" || source.trim() === "")) || (kind === "waived_expense" && purpose.trim() === "")) return;
    void saving.run(async () => {
      const one: Gift = { person: String(picked["id"]), day: line?.day ?? on, cents, way: line !== undefined ? "bank" : kind, purpose: purpose.trim() || null, ...(thing ? { source: source.trim() } : {}), ...(lies.length > 0 && account !== null ? { account } : {}) };
      if (line === undefined) {
        above.current ??= await lastGift(port);
        await noteGift(port, one, above.current);
      } else await nameGiver(port, line, one);
      tell(t("gf.saved"));
      changed();
      toGifts();
    });
  };
  return (
    <MoneyPage title={t(line === undefined ? "gf.new" : "gf.unnamed.go")} shown onBack={toGifts}
      {...(line === undefined ? {} : { side: <Facts rows={[[t("bk.h.sum"), <Amt key="s" of={line.cents} />], [t("bk.h.day"), f.day(line.day)], [t("gf.onList"), <bdi key="w">{[from?.name, from?.text].filter((x) => x != null).join(", ") || "–"}</bdi>]]} /> })}
      act={<Next icon="check" busy={saving.busy} line={t(thing || kind === "waived_expense" ? "gf.new.noMoney" : line !== undefined ? "gf.new.once" : "gf.new.byItself")} onPress={save}>{t("gf.new.go")}</Next>}>
      <Failed saving={saving} onRetry={save} />
      <div className="col bk-form">
        {picked === null ? (
          <>
            <FindGiver port={port} onPick={setWho} />
            <div><Btn icon="user-plus" onClick={() => goStaff("gifts", entry === null ? "giver" : `giver-${entry}`)}>{t("gf.giver")}</Btn></div>
            {tried ? <p className="err" role="alert">{t("gf.who.need")}</p> : null}
          </>
        ) : (
          <div className="row wrap"><p className="grow"><span className="mut">{t("bk.h.from")}</span><br /><b style={{ fontSize: 19 }}><bdi>{str(picked["name"])}</bdi></b><br /><span className="mut">{addressOf(picked)}</span></p><Btn onClick={() => { setWho(null); if (person !== null) goStaff("gifts", entry === null ? "new" : `bank-${entry}`); }}>{t("gf.who.other")}</Btn></div>
        )}
        {line !== undefined ? null : (
          <>
            <Choose label={t("gf.what")} cols={2} value={kind} onPick={setKind} list={(["bank", "cash_counted", "online", "thing", "waived_expense"] as const).map((k) => ({ value: k, label: t(`gf.way.${k}`) }))} />
            <div className="bk-two"><SumField label={t(thing ? "gf.value" : "bk.h.sum")} value={sum} onValue={setSum} tried={tried} /><TextField label={t("bk.h.day")} type="date" max={all.today} value={on} onChange={(e) => setOn(e.target.value)} error={dayOk ? undefined : t("bk.day.ahead")} /></div>
          </>
        )}
        {lies.length > 1 || (kind === "cash_counted" && lies.length > 0) ? <SelectField label={t("gf.where")} value={account ?? ""} options={lies.map((a) => ({ value: String(a["id"]), label: String(a["name"]) }))} onChange={(e) => setWhere(e.target.value)} /> : null}
        <TextField label={t(thing ? "gf.thing.what" : kind === "waived_expense" && line === undefined ? "gf.waived.what" : "gf.purpose")} value={purpose} maxLength={160} onChange={(e) => setPurpose(e.target.value)} error={tried && (thing || kind === "waived_expense") && line === undefined && purpose.trim() === "" ? t("bk.write.whatNone") : undefined} />
        {!thing ? null : <TextField label={t("gf.thing.source")} hint={t("gf.thing.sourceHint")} value={source} maxLength={80} onChange={(e) => setSource(e.target.value)} error={tried && source.trim() === "" ? t("gf.thing.sourceNone") : undefined} />}
        {thing || (kind === "waived_expense" && line === undefined) ? <Say tone="info" icon="circle-help" title={t(thing ? "gf.thing.noReceipt" : "gf.waived.noReceipt")}>{t("gf.thing.noReceiptSub")}</Say> : null}
        {kind === "bank" && line === undefined ? <Say tone="info" icon="landmark" title={t("gf.bankTwice")}>{t("gf.bankTwiceSub")}</Say> : null}
        {cents === null || cents < 1 ? null : <p className="sm mut">{t("gf.new.sum", { m: m(cents) })}</p>}
      </div>
    </MoneyPage>
  );
}
export function GiverNew({ port, entry }: { port: StaffPort; entry: string | null }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [one, setOne] = useState({ name: "", street: "", zip: "", town: "", email: "" });
  const [tried, setTried] = useState(false);
  const [same, setSame] = useState<Row | null>(null);
  const saved = useRef<string | null>(null);
  const field = (key: keyof typeof one) => ({ value: one[key], onChange: (e: { target: { value: string } }) => { setOne({ ...one, [key]: e.target.value }); setSame(null); } });
  const badMail = one.email.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(one.email.trim());
  const go = (id: string) => (entry === null ? goStaff("gifts", `new-${id}`) : goStaff("gifts", `bank-${entry}`));
  const save = (sure = false) => {
    setTried(true);
    if (one.name.trim() === "" || badMail) return;
    void saving.run(async () => {
      if (saved.current === null && !sure) {
        const [there] = await port.rows("people", { where: [{ column: "name", op: "ilike", value: wholeName(inTwo(one.name).first, inTwo(one.name).last).replace(/[%_\\]/g, " ") }], limit: 1 });
        if (there !== undefined) return setSame(there);
      }
      const [club] = await port.rows("settings");
      saved.current ??= String((await saveGiver(port, { ...one, country: str(club?.["country"]), language: str(club?.["language"]) }))["id"]);
      tell(t("gf.giver.saved"));
      changed();
      go(saved.current);
    });
  };
  return (
    <MoneyPage title={t("gf.giver")} shown onBack={toGifts} act={<Next icon="check" busy={saving.busy} line={t("gf.giver.line")} onPress={() => save(false)}>{t("gf.giver.go")}</Next>}>
      <Failed saving={saving} onRetry={() => save(true)} />
      <div className="col bk-form" style={{ maxWidth: 560 }}>
        <TextField label={t("gf.giver.name")} maxLength={160} autoComplete="off" {...field("name")} error={tried && one.name.trim() === "" ? t("bk.name.none") : undefined} />
        <TextField label={t("gf.giver.street")} maxLength={120} autoComplete="off" {...field("street")} />
        <div className="bk-zip"><TextField label={t("gf.giver.zip")} maxLength={12} autoComplete="off" {...field("zip")} /><TextField label={t("gf.giver.town")} maxLength={80} autoComplete="off" {...field("town")} /></div>
        <TextField label={t("gf.giver.mail")} type="email" maxLength={200} autoComplete="off" hint={t("gf.giver.mailHint")} {...field("email")} error={tried && badMail ? t("gf.giver.mailBad") : undefined} />
        {same === null ? null : <Say tone="warn" icon="triangle-alert" title={t("gf.giver.same", { who: str(same["name"]) ?? "" })} act={<div className="row wrap"><Btn onClick={() => go(String(same["id"]))}>{t("gf.giver.sameYes")}</Btn><Btn onClick={() => save(true)}>{t("gf.giver.sameNo")}</Btn></div>}>{addressOf(same)}</Say>}
        <p className="sm mut">{t("gf.giver.long")}</p>
      </div>
    </MoneyPage>
  );
}
export const giverOf = (all: Gifts, gift: Row): string => nameOfGiver(all, idOf(gift["person_id"]));
export const sumOf = (gift: Row): number => centsOf(gift["amount"]);
export const dateOf = (gift: Row): string => dayOf(gift["day"]) ?? "";
