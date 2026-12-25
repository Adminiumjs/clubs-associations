/** A line by hand: money no list brings. And a move between the club's own accounts, which is neither earned nor spent. */
import { useRef, useState } from "react";

import { Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Choose, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { newKey, type StaffPort } from "../../staff/port.ts";
import { day as dayOf } from "../../staff/ports/money.ts";
import { addPhoto, heldOn, lastNumber, moveOver, writeDown, type Book } from "../../staff/ports/book.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { MoneyPage } from "../money/parts.tsx";
import { isShut } from "./logic/closing.ts";
import { offered } from "./logic/guess.ts";
import { Categories, PhotoField, SumField, useSums } from "./parts.tsx";

export const back = (): void => goStaff("book");
/** Why nothing can be written on a day, or null. */
export function dayFault(t: T, book: Book, on: string, date: (d: string) => string, month: (d: string) => string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return t("bk.day.none");
  if (on > book.today) return t("bk.day.ahead");
  if (isShut(on, book.shut)) return t("bk.day.shut", { m: month(on), d: date(book.shut!) });
  const year = book.years.find((y) => dayOf(y["from_on"])! <= on && on <= dayOf(y["to_on"])!);
  if (year === undefined) return t("bk.day.noYear");
  if (year["state"] === "closed") return t("bk.day.closed", { year: str(year["name"]) ?? "" });
  return null;
}
/** The days the form offers: from the first that is not shut to today. */
export const limits = (book: Book): { min: string; max: string } => ({ min: book.shut !== null && book.shut >= dayOf(book.year["from_on"])! ? nextDay(book.shut) : dayOf(book.year["from_on"])!, max: book.today < dayOf(book.year["to_on"])! ? book.today : dayOf(book.year["to_on"])! });
const nextDay = (d: string): string => new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const inUse = (book: Book): Row[] => book.accounts.filter((a) => yes(a["active"] ?? true));

export function WriteDown({ port, book }: { port: StaffPort; book: Book }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m, read } = useSums();
  const saving = useSaving();
  const accounts = inUse(book).filter((a) => a["kind"] !== "provider");
  const [way, setWay] = useState<"in" | "out">("out");
  const [sum, setSum] = useState("");
  const [on, setOn] = useState(limits(book).max);
  const [text, setText] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [account, setAccount] = useState(idOf(book.main?.["id"]) ?? String(accounts[0]?.["id"] ?? ""));
  const [photo, setPhoto] = useState<File | null>(null);
  const [sure, setSure] = useState(false);
  const [tried, setTried] = useState(false);
  const above = useRef<number | null>(null);
  const wrote = useRef<string | null>(null);
  const cents = read(sum);
  const fault = dayFault(t, book, on, f.date, f.month);
  const picked = book.accounts.find((a) => String(a["id"]) === account);
  const listed = dayOf(picked?.["list_until"]) !== null;
  // The box after this line, on its day and on every day since: it can't hold less than nothing.
  const after = cents === null || way === "in" || picked?.["kind"] !== "cash_box" ? null : Math.min(...[on, ...book.entries.filter((e) => e.day > on).map((e) => e.day)].map((d) => heldOn(book, d).get(account) ?? 0)) - cents;
  const below = after !== null && after < 0;
  const year = book.years.find((y) => dayOf(y["from_on"])! <= on && on <= dayOf(y["to_on"])!);
  const save = () => {
    setTried(true);
    if (cents === null || fault !== null || text.trim() === "" || category === null || account === "" || (below && !sure)) return;
    void saving.run(async () => {
      above.current ??= await lastNumber(port);
      wrote.current ??= String((await writeDown(port, book, { day: on, cents: way === "in" ? cents : -cents, accountId: account, categoryId: category, text: text.trim() }, above.current))["id"]);
      if (photo !== null) await addPhoto(port, wrote.current, photo, photo.name);
      tell(t("bk.write.done"));
      changed();
      back();
    });
  };
  return (
    <MoneyPage title={t("bk.write")} shown onBack={back} side={<PhotoField photo={photo} onPhoto={setPhoto} />} act={<Next icon="check" busy={saving.busy} line={t("bk.write.into", { year: str(year?.["name"]) ?? "–" })} onPress={save}>{t("bk.write.go")}</Next>}>
      <Failed saving={saving} onRetry={save} />
      <div className="col bk-form">
        <Choose label={t("bk.write.way")} value={way} onPick={(w) => { setWay(w); setCategory(null); }} list={[{ value: "in", label: t("bk.write.in") }, { value: "out", label: t("bk.write.out") }]} />
        <div className="bk-two">
          <SumField label={t("bk.h.sum")} value={sum} onValue={setSum} tried={tried} />
          <TextField label={t("bk.h.day")} type="date" value={on} {...limits(book)} onChange={(e) => setOn(e.target.value)} error={fault ?? undefined} />
        </div>
        <TextField label={t("bk.write.what")} value={text} maxLength={200} hint={t("bk.write.whatHint")} onChange={(e) => setText(e.target.value)} error={tried && text.trim() === "" ? t("bk.write.whatNone") : undefined} />
        <Categories label={t("bk.h.category")} list={offered(book.categories, way === "in" ? 1 : -1)} value={category} onPick={setCategory} />
        {tried && category === null ? <p className="err" role="alert">{t("bk.write.noCategory")}</p> : null}
        {accounts.length < 2 ? null : accounts.length <= 3 ? <Choose label={t(way === "in" ? "bk.write.to" : "bk.write.from")} value={account} onPick={setAccount} list={accounts.map((a) => ({ value: String(a["id"]), label: str(a["name"]) ?? "" }))} />
          : <SelectField label={t(way === "in" ? "bk.write.to" : "bk.write.from")} value={account} onChange={(e) => setAccount(e.target.value)} options={accounts.map((a) => ({ value: String(a["id"]), label: str(a["name"]) ?? "" }))} />}
        {listed ? <Say tone="warn" icon="landmark" title={t("bk.write.listed")}>{t("bk.write.listedSub")}</Say> : null}
        {below ? <Say tone="danger" icon="circle-alert" title={t("bk.below.would", { m: m(after) })}><Tick on={sure} onChange={setSure} label={t("bk.below.sure")} /></Say> : null}
      </div>
    </MoneyPage>
  );
}

export function MoveOver({ port, book }: { port: StaffPort; book: Book }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m, read } = useSums();
  const saving = useSaving();
  const accounts = inUse(book).filter((a) => a["kind"] !== "provider");
  const box = accounts.find((a) => a["kind"] === "cash_box");
  const [from, setFrom] = useState(String((box ?? accounts[0])?.["id"] ?? ""));
  const [to, setTo] = useState(String(accounts.find((a) => a !== (box ?? accounts[0]))?.["id"] ?? ""));
  const [sum, setSum] = useState("");
  const [on, setOn] = useState(limits(book).max);
  const [tried, setTried] = useState(false);
  const key = useRef(newKey());
  const cents = read(sum);
  const fault = dayFault(t, book, on, f.date, f.month);
  const of = (id: string) => accounts.find((a) => String(a["id"]) === id);
  const listed = (id: string) => dayOf(of(id)?.["list_until"]) !== null;
  const both = listed(from) && listed(to);
  const name = (id: string) => str(of(id)?.["name"]) ?? "";
  const holds = heldOn(book, on).get(from) ?? 0;
  const below = cents !== null && of(from)?.["kind"] === "cash_box" && holds < cents;
  const save = () => {
    setTried(true);
    if (cents === null || fault !== null || from === to || both || below) return;
    void saving.run(async () => {
      await moveOver(port, book, { from, to, day: on, cents, text: t("bk.move.fromTo", { from: name(from), to: name(to) }), key: key.current }, { between: t("bk.cat.between") });
      tell(t("bk.move.done"));
      changed();
      back();
    });
  };
  const options = accounts.map((a) => ({ value: String(a["id"]), label: str(a["name"]) ?? "" }));
  return (
    <MoneyPage title={t("bk.move")} shown onBack={back} act={<Next icon="check" busy={saving.busy} line={t("bk.move.line")} onPress={save}>{t("bk.write.go")}</Next>}>
      <Failed saving={saving} onRetry={save} />
      <div className="col bk-form">
        <div className="bk-two"><SelectField label={t("bk.write.from")} value={from} options={options} onChange={(e) => setFrom(e.target.value)} /><SelectField label={t("bk.write.to")} value={to} options={options} onChange={(e) => setTo(e.target.value)} error={from === to ? t("bk.move.same") : undefined} /></div>
        <div className="bk-two"><SumField label={t("bk.h.sum")} value={sum} onValue={setSum} tried={tried} /><TextField label={t("bk.h.day")} type="date" value={on} {...limits(book)} onChange={(e) => setOn(e.target.value)} error={fault ?? undefined} /></div>
        {below ? <Say tone="danger" icon="circle-alert" title={t("bk.move.tooMuch", { m: m(holds) })} /> : null}
        {both ? <Say tone="info" icon="landmark" title={t("bk.move.both")}>{t("bk.move.bothSub")}</Say> : listed(to) || listed(from) ? <Say tone="info" icon="landmark" title={t("bk.move.half")}>{t("bk.move.halfSub", { name: name(listed(to) ? to : from) })}</Say> : null}
      </div>
    </MoneyPage>
  );
}
