/** What waits: lines without a place, money without a line, halves of a move, a line in the wrong year. Then the book, the newest first. */
import { useMemo, useState, type ReactNode } from "react";

import { Day, Next, NextTo } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, classes, Empty, Icon, Say, SelectField } from "../../components/ui.tsx";
import { hrefOf } from "../../app/address.ts";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { day as dayOf } from "../../staff/ports/money.ts";
import { addPhoto, beside, checksOf, moveToYear, place, providerAccount, putRight, sortBetween, sortPayout, waitingHalf, withPlaced, writeBankLine, writeCharge, writeMissing, type Book, type Entry } from "../../staff/ports/book.ts";
import type { StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { Head, MoneyPage, Sect } from "../money/parts.tsx";
import { cameLater } from "./logic/closing.ts";
import { firstBelow, halves, inOrder, monthOf, rootOf, takenBackBy, type Half } from "./logic/entries.ts";
import { chargesIn, guess, habits, offered, simple, type Guess } from "./logic/guess.ts";
import { payoutOf } from "./logic/missing.ts";
import { Amt, Categories, InAccounts, missingTitle, nameOfRow, SumField, sumOr0, titleOf, To, useSums } from "./parts.tsx";

/** What a line of the pay service is made of: by card, and kept by the service. */
function usePayout(book: Book) {
  const account = idOf(book.settings["online_account_id"]) ?? idOf(book.accounts.find((a) => a["kind"] === "provider")?.["id"]);
  const mine = book.entries.filter((e) => e.accountId === account && e.from === null && e.correctsId === null);
  const out = -mine.filter((e) => e.betweenKey?.startsWith("payout-") === true).reduce((n, e) => n + e.cents, 0);
  const fees = -mine.filter((e) => e.betweenKey === null && e.countDay === null).reduce((n, e) => n + e.cents, 0);
  return (e: Entry) => payoutOf(e.cents, book.sources.payments ?? [], out, fees);
}

export function ToSort({ port, book: read }: { port: StaffPort; book: Book }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const saving = useSaving();
  // One press a line, one question to Adminium: the whole book is read again when the last one has its place.
  const [placed, setPlaced] = useState<ReadonlyMap<string, string>>(new Map());
  const book = useMemo(() => withPlaced(read, placed), [read, placed]);
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState<Entry | null>(null);
  const [sorted, setSorted] = useState(false);
  const lines = useMemo(() => inOrder(book.entries), [book]);
  const unsorted = lines.filter((e) => !e.sorted && e.fits);
  const wrong = lines.filter((e) => !e.fits);
  const half = halves(book.entries, book.between);
  const known = { categories: book.categories, dues: idOf(book.settings["dues_category_id"]), gifts: idOf(book.settings["gifts_category_id"]), before: habits(book.entries, book.bank ?? new Map()) };
  const payout = usePayout(book);
  const names = { between: t("bk.cat.between"), payout: t("bk.payout.text"), fee: "" };
  const write = (work: () => Promise<void>) => void saving.run(async () => {
    await work();
    setOpen(null);
    setAsked(null);
    changed();
  });
  const put = (e: Entry, category: string) => void saving.run(async () => {
    await place(port, e, category);
    setOpen(null);
    setAsked(null);
    setPlaced((was) => new Map(was).set(e.id, category));
    if (unsorted.length <= 1) changed();
  });
  const feeText = (e: Entry) => t("bk.payout.feeText", { d: f.date(e.day) });
  const payOut = (e: Entry, fee: number, category: string) => write(async () => sortPayout(port, book, e, { account: await providerAccount(port, book, t("bk.acc.provider")), fee, feeCategory: category }, { ...names, fee: feeText(e) }));
  const press = (e: Entry, g: Guess) => {
    if (g === null) return setOpen(e.id);
    if (g.is === "category") return put(e, g.id);
    if (g.is === "payout") {
      const [found, charges] = [payout(e), chargesIn(book.categories)];
      return found === null || charges === null ? setAsked(e) : payOut(e, found.fee, charges);
    }
    const key = waitingHalf(e, half);
    const others = book.accounts.filter((a) => yes(a["active"] ?? true) && String(a["id"]) !== e.accountId && a["kind"] !== "provider");
    if (key !== null) return write(() => sortBetween(port, book, e, { key }, { between: names.between, text: t("bk.move.text") }));
    if (others.length === 1) return write(() => sortBetween(port, book, e, { account: String(others[0]!["id"]) }, { between: names.between, text: moveText(e, others[0]!) }));
    return setOpen(e.id);
  };
  const moveText = (e: Entry, other: Row) => {
    const [mine, theirs] = [nameOfRow(book.accounts, e.accountId), str(other["name"]) ?? ""];
    return t("bk.move.fromTo", { from: e.cents > 0 ? theirs : mine, to: e.cents > 0 ? mine : theirs });
  };
  const label = (e: Entry, g: Guess): string => {
    if (g === null) return t("bk.sort.choose");
    if (g.is === "payout") return (payout(e)?.fee ?? 1) === 0 ? t("bk.sort.two") : t("bk.sort.three");
    if (g.is === "between") return t("bk.cat.between");
    if (e.from?.link === "donation_back_id") return t("bk.is.giftBack");
    return nameOfRow(book.categories, g.id);
  };

  const list = beside(book);
  const until = dayOf(book.main?.["list_until"]);
  const row = (e: Entry, first: boolean) => {
    const g = guess(e, e.bankLineId === null ? null : (book.bank?.get(e.bankLineId) ?? null), known);
    const found = g?.is === "payout" ? payout(e) : null;
    return (
      <li key={e.id} className="bk-row">
        <span className="when"><Day>{f.day(e.day)}</Day></span>
        <span className="what"><b><bdi>{titleOf(t, book, e)}</bdi></b>{found === null ? null : <><br /><span className="mut">{rich("bk.payout.sub", { a: m(e.cents + found.fee), b: m(found.fee) })}</span></>}</span>
        <span className="sum"><Amt of={e.cents} /></span>
        <span className="go">{first ? <Next slim icon="check" busy={saving.busy} onPress={() => press(e, g)}>{label(e, g)}</Next> : <Btn wide icon={g === null ? "list" : "check"} disabled={saving.busy} onClick={() => press(e, g)}>{label(e, g)}</Btn>}</span>
        <span className="else">{g === null ? null : <Btn kind="quiet" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>{t("bk.sort.else")}</Btn>}</span>
        {open !== e.id ? null : <Else port={port} book={book} entry={e} busy={saving.busy} onCategory={(c) => put(e, c)} onAccount={(a) => write(() => sortBetween(port, book, e, { account: String(a["id"]) }, { between: names.between, text: moveText(e, a) }))} onPayout={() => setAsked(e)} />}
        {asked?.id !== e.id ? null : <Kept book={book} entry={e} busy={saving.busy} onKept={(fee, category) => payOut(e, fee, category)} onClose={() => setAsked(null)} />}
      </li>
    );
  };

  // One next step: the first of these that has something to do.
  const nextYear = [...book.years].sort((a, b) => String(a["from_on"]).localeCompare(String(b["from_on"])));
  const goes = (e: Entry): Row | null => nextYear.find((y) => dayOf(y["from_on"])! <= e.day && e.day <= dayOf(y["to_on"])! && y["state"] !== "closed") ?? null;
  const month = book.year["state"] === "open" && monthOf(book.today) > monthOf(String(book.year["from_on"])) ? [...new Set(lines.map((e) => monthOf(e.day)))].sort().find((x) => !book.closed.has(x)) : undefined;
  const checks = month === undefined ? null : checksOf(book, month);
  const ready = month !== undefined && (checks?.ok === true || checks?.quiet === true) ? month : null;
  const act = ((): ReactNode => {
    if (unsorted.length > 0) return undefined;
    const e = wrong[0];
    if (e !== undefined) {
      const to = goes(e);
      return to === null ? <NextTo href={hrefOf("year", String(book.year["id"]))} onGo={() => goStaff("year", String(book.year["id"]))} line={t("bk.wrong.holds", { n: wrong.length, year: str(book.year["name"]) ?? "" })}>{t("bk.wrong.openNext")}</NextTo>
        : <Next busy={saving.busy} line={t("bk.wrong.holds", { n: wrong.length, year: str(book.year["name"]) ?? "" })} onPress={() => write(async () => void (await moveToYear(port, e.id, String(to["id"]))))}>{t("bk.wrong.move", { year: str(to["name"]) ?? "" })}</Next>;
    }
    if (book.missing.length > 0) return <Next busy={saving.busy} icon="check" line={t("bk.missing.line", { n: book.missing.length })} onPress={() => write(async () => { for (const one of book.missing) await writeMissing(port, book, one); })}>{t("bk.missing.go")}</Next>;
    if (half.length > 0) return <NextTo href={hrefOf("bank")} onGo={() => goStaff("bank")} icon="file-up" {...(until === null ? {} : { line: t("bk.half.read", { d: f.day(until) }) })}>{t("bk.half.go")}</NextTo>;
    if (ready !== null) return <NextTo href={hrefOf("book", `month-${ready}`)} onGo={() => goStaff("book", `month-${ready}`)} icon="lock" line={t("bk.month.ready")}>{t("bk.month.close", { m: f.month(`${ready}-01`) })}</NextTo>;
    return undefined;
  })();
  const box = book.accounts.find((a) => a["kind"] === "cash_box" && yes(a["active"] ?? true));
  const tools = (
    <div className="col" style={{ gap: 10 }}>
      <To view="book" rest="write" icon="pencil" wide>{t("bk.write")}</To>
      {yes(book.settings["cash_box_on"]) && box !== undefined ? <To view="book" rest="count" icon="wallet" wide>{t("bk.count")}</To> : null}
      {book.accounts.filter((a) => yes(a["active"] ?? true) && a["kind"] !== "provider").length > 1 ? <To view="book" rest="move" icon="arrow-right-left" wide>{t("bk.move")}</To> : null}
      <To view="book" rest="months" icon="calendar-check" wide>{t("bk.months")}</To>
      <To view="year" rest={String(book.year["id"])} icon="scale" wide>{t("bk.toYear", { year: str(book.year["name"]) ?? "" })}</To>
      <To view="book" rest="places" icon="settings" wide>{t("bk.places")}</To>
    </div>
  );
  const [no, say, note]: [number, ReactNode, ReactNode] =
    unsorted.length > 0 ? [unsorted.length, t("bk.sort.say", { n: unsorted.length }), unsorted.some((e) => e.bankLineId !== null) ? <><Icon name="landmark" size={22} />{t("bk.sort.from")}</> : null]
      : wrong.length > 0 ? [wrong.length, t("bk.wrong.say", { n: wrong.length }), null]
        : half.length > 0 ? [half.length, t("bk.half.say", { n: half.length }), null]
          : [0, t("bk.sort.done"), list === null ? null : list.agrees ? <><Icon name="check" size={22} />{t("bk.bank.agrees", { d: f.day(list.to!) })}</> : null];
  const below = book.accounts.filter((a) => a["kind"] === "cash_box").map((a) => ({ a, at: firstBelow(book.entries, book.openings.get(String(a["id"])) ?? 0, String(a["id"])) })).find((x) => x.at !== null);
  return (
    <MoneyPage title={t("nav.book")} side={<><InAccounts book={book} />{tools}</>} {...(act === undefined ? {} : { act })}>
      <Head name={t("bk.sort.title")} no={no} size={190}>{say}{note === null ? null : <span className="bk-note">{note}</span>}</Head>
      <Failed saving={saving} />
      {book.openings.size === 0 ? <Say tone="info" icon="circle-help" title={t("bk.opening.none")} act={<To view="year" rest={String(book.year["id"])}>{t("bk.opening.go")}</To>}>{t("bk.opening.noneSub", { d: f.date(dayOf(book.year["from_on"])!) })}</Say> : null}
      {below === undefined ? null : <Say tone="danger" icon="circle-alert" title={t("bk.below.title", { m: m(below.at!.cents), d: f.day(below.at!.day) })}>{t("bk.below.sub")}</Say>}
      {unsorted.length === 0 ? null : <Sect><ul className="rule bk-rows">{unsorted.map((e, i) => row(e, i === 0))}</ul></Sect>}
      {wrong.length === 0 ? null : <WrongYear port={port} book={book} list={wrong} goes={goes} write={write} busy={saving.busy} slim={unsorted.length > 0} />}
      {half.length === 0 ? null : <Halves port={port} book={book} list={half} write={write} busy={saving.busy} />}
      {book.missing.length === 0 ? null : (
        <Sect title={t("bk.missing.title")}>
          <p style={{ marginBottom: 12 }}>{t("bk.missing.sub")}</p>
          <ul className="rule bk-plain">{book.missing.map((x) => <li key={`${x.link}/${x.id}`} className="row"><span className="when"><Day>{f.day(x.day)}</Day></span><b className="grow"><bdi>{missingTitle(t, book, x)}</bdi></b><Amt of={x.cents} /></li>)}</ul>
          {unsorted.length === 0 && wrong.length === 0 ? null : <div style={{ paddingTop: 12 }}><Btn busy={saving.busy} onClick={() => write(async () => { for (const one of book.missing) await writeMissing(port, book, one); })}>{t("bk.missing.go")}</Btn></div>}
        </Sect>
      )}
      {book.unlike.length === 0 ? null : <Say tone="danger" icon="circle-alert" title={t("bk.unlike.title", { n: book.unlike.length })}>{book.unlike.map(({ entry, cents }) => t("bk.unlike.one", { what: titleOf(t, book, entry), a: m(entry.cents), b: m(cents) })).join(" ")}</Say>}
      {list === null || list.agrees ? null : <BankBeside port={port} book={book} write={write} busy={saving.busy} />}
      {unsorted.length > 0 && !sorted ? <div><Btn kind="quiet" icon="chevron-down" onClick={() => setSorted(true)}>{t("bk.list.show")}</Btn></div> : <InTheBook port={port} book={book} />}
    </MoneyPage>
  );
}

/** Another place than the guess: a category, one of the club's own accounts, or the pay service. */
function Else({ book, entry, busy, onCategory, onAccount, onPayout }: { port: StaffPort; book: Book; entry: Entry; busy: boolean; onCategory: (id: string) => void; onAccount: (a: Row) => void; onPayout: () => void }) {
  const { t } = useI18n();
  const others = book.accounts.filter((a) => yes(a["active"] ?? true) && String(a["id"]) !== entry.accountId && a["kind"] !== "provider");
  return (
    <div className="more col" aria-busy={busy}>
      <Categories label={t("bk.sort.what")} list={offered(book.categories, entry.cents)} value={null} onPick={onCategory} />
      {entry.from !== null ? null : (
        <div className="row wrap" style={{ gap: 8 }}>
          {others.map((a) => <Btn key={String(a["id"])} icon="arrow-right-left" onClick={() => onAccount(a)}>{t(entry.cents > 0 ? "bk.sort.fromOwn" : "bk.sort.toOwn", { name: str(a["name"]) ?? "" })}</Btn>)}
          {entry.cents > 0 ? <Btn icon="credit-card" onClick={onPayout}>{t("bk.sort.payout")}</Btn> : null}
        </div>
      )}
    </div>
  );
}
/** What the pay service kept, where the payments don't say it. */
function Kept({ book, entry, busy, onKept, onClose }: { book: Book; entry: Entry; busy: boolean; onKept: (fee: number, category: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const { read, m } = useSums();
  const [sum, setSum] = useState("");
  const [tried, setTried] = useState(false);
  const costs = offered(book.categories, -1);
  const [category, setCategory] = useState(chargesIn(book.categories) ?? String(costs[0]?.["id"] ?? ""));
  const fee = sumOr0(sum, read);
  return (
    <div className="more col">
      <p>{t("bk.payout.ask", { m: m(entry.cents) })}</p>
      <div className="bk-two">
        <SumField label={t("bk.payout.kept")} value={sum} onValue={setSum} tried={tried} empty />
        <SelectField label={t("bk.payout.under")} value={category} onChange={(e) => setCategory(e.target.value)} options={costs.map((c) => ({ value: String(c["id"]), label: str(c["name"]) ?? "" }))} />
      </div>
      <div className="row wrap"><Btn kind="main" busy={busy} onClick={() => { setTried(true); if (fee !== null && fee >= 0 && category !== "") onKept(fee, category); }}>{t("bk.payout.go")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>
    </div>
  );
}
type Write = (work: () => Promise<void>) => void;
function WrongYear({ port, book, list, goes, write, busy, slim }: { port: StaffPort; book: Book; list: readonly Entry[]; goes: (e: Entry) => Row | null; write: Write; busy: boolean; slim: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const year = str(book.year["name"]) ?? "";
  return (
    <Sect {...(slim ? { title: t("bk.wrong.title") } : {})}>
      <ul className="rule bk-plain">
        {list.map((e, i) => {
          const to = goes(e);
          return (
            <li key={e.id} className="col">
              <div className="row bk-line"><span className="when"><Day>{f.dayYear(e.day)}</Day></span><span className="grow"><b className="big"><bdi>{titleOf(t, book, e)}</bdi></b><br /><span className="bad"><b>{t("bk.wrong.stands", { d: f.date(e.day), year })}</b></span></span><Amt of={e.cents} /></div>
              <p>{to === null ? t("bk.wrong.noYear") : t("bk.wrong.why", { year: str(to["name"]) ?? "" })}</p>
              <div className="row wrap">
                {to === null || (i === 0 && !slim) ? null : <Btn busy={busy} onClick={() => write(async () => void (await moveToYear(port, e.id, String(to["id"]))))}>{t("bk.wrong.move", { year: str(to["name"]) ?? "" })}</Btn>}
                <To view="book" rest={`fix-${e.id}`}>{t("bk.wrong.day")}</To>
              </div>
            </li>
          );
        })}
      </ul>
    </Sect>
  );
}
function Halves({ port, book, list, write, busy }: { port: StaffPort; book: Book; list: readonly Half[]; write: Write; busy: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  return (
    <Sect title={t("bk.half.title")}>
      <ul className="rule bk-plain">
        {list.map((h) => {
          const e = h.list.at(-1)!;
          const from = nameOfRow(book.accounts, e.accountId);
          return (
            <li key={h.key} className="col">
              <div className="row bk-line"><span className="when"><Day>{f.dayYear(e.day)}</Day></span><span className="grow"><b className="big"><bdi>{titleOf(t, book, e)}</bdi></b><br /><span className="bad"><b>{t(h.cents < 0 ? "bk.half.left" : "bk.half.reached", { from, m: m(Math.abs(h.cents)) })}</b></span></span><Amt of={h.cents} /></div>
              <p>{t(h.cents < 0 ? "bk.half.why" : "bk.half.whyIn")}</p>
              {e.from !== null || e.bankLineId !== null ? null : <div className="row wrap"><Btn busy={busy} onClick={() => write(() => putRight(port, book, e, null, t("bk.half.back")))}>{t("bk.half.never")}</Btn></div>}
            </li>
          );
        })}
      </ul>
    </Sect>
  );
}
/** The bank says one thing and the book another: what stands on one side only, each with a way to settle it. */
export function BankBeside({ port, book, write, busy, until }: { port: StaffPort; book: Book; write: Write; busy: boolean; until?: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m } = useSums();
  const list = beside(book, until);
  if (list === null || list.agrees) return null;
  return (
    <Sect title={list.difference === 0 ? t("bk.bank.offSame") : t("bk.bank.off", { m: m(Math.abs(list.difference)) })}>
      <p style={{ marginBottom: 12 }}>{t("bk.bank.offSub", { from: f.date(list.from!), to: f.date(list.to!) })}</p>
      <ul className="rule bk-plain">
        {list.charges.map((c) => <li key={`c${c.line.id}`} className="row wrap bk-line"><span className="when"><Day>{f.day(c.line.day)}</Day></span><span className="grow"><b><bdi>{c.line.name ?? c.line.text}</bdi></b><br /><span className="bad">{t("bk.bank.charge")}</span></span><Amt of={c.cents} /><Btn busy={busy} onClick={() => write(() => writeCharge(port, book, c, chargesIn(book.categories), t("bk.bank.chargeText")))}>{t("bk.bank.write")}</Btn></li>)}
        {list.onlyBank.map((l) => <li key={`l${l.id}`} className="row wrap bk-line"><span className="when"><Day>{f.day(l.day)}</Day></span><span className="grow"><b><bdi>{[l.name, l.text].filter((x) => x !== null).join(", ")}</bdi></b><br /><span className="bad">{t("bk.bank.onlyBank")}</span></span><Amt of={l.cents} /><Btn busy={busy} onClick={() => write(() => writeBankLine(port, book, l))}>{t("bk.bank.write")}</Btn></li>)}
        {list.onlyBook.map((e) => <li key={`e${e.id}`} className="row wrap bk-line"><span className="when"><Day>{f.day(e.day)}</Day></span><span className="grow"><b><bdi>{titleOf(t, book, e)}</bdi></b><br /><span className="bad">{t("bk.bank.onlyBook")}</span></span><Amt of={e.cents} /><To view="book" rest={`fix-${e.id}`}>{t("bk.fix")}</To></li>)}
      </ul>
    </Sect>
  );
}

const PAGE = 50;
/** The book, the newest first; looked through by words, a category or a sum. */
export function InTheBook({ port, book, month, fixed = true }: { port: StaffPort; book: Book; month?: string; fixed?: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const { typed, m } = useSums();
  const [find, setFind] = useState("");
  const [most, setMost] = useState(PAGE);
  const byId = useMemo(() => new Map(book.entries.map((e) => [e.id, e])), [book]);
  const all = useMemo(() => inOrder(book.entries).reverse().filter((e) => e.sorted && (month === undefined || monthOf(e.day) === month)), [book, month]);
  const words = simple(find).split(/\s+/).filter((w) => w !== "");
  const hits = all.filter((e) => {
    const text = simple([titleOf(t, book, e), nameOfRow(book.categories, e.categoryId), nameOfRow(book.accounts, e.accountId), f.dayYear(e.day), typed(Math.abs(e.cents)), m(e.cents), String(e.no)].join(" "));
    return words.every((w) => text.includes(w));
  });
  const later = new Set([...book.closed].flatMap(([x, line]) => cameLater(book.entries, x, line).map((e) => e.id)));
  return (
    <Sect title={t("bk.list")} right={<span className="mo-find"><Icon name="search" size={20} /><input type="search" value={find} aria-label={t("bk.list.find")} placeholder={t("bk.list.find")} onChange={(e) => { setFind(e.target.value); setMost(PAGE); }} /></span>}>
      {hits.length === 0 ? <Empty>{t(all.length === 0 ? "bk.list.none" : "bk.list.noHit")}</Empty> : (
        <table className="tbl mo-tbl bk-list">
          <thead><tr><th scope="col">{t("bk.h.day")}</th><th scope="col">{t("bk.h.what")}</th><th scope="col">{t("bk.h.category")}</th><th scope="col" className="end">{t("bk.h.sum")}</th><th scope="col"><span className="vh">{t("bk.h.do")}</span></th></tr></thead>
          <tbody>
            {hits.slice(0, most).map((e) => {
              const back = takenBackBy(book.entries, e.id);
              const root = rootOf(byId, e);
              const closing = e.countDay !== null && e.cents === 0 && book.closed.get(monthOf(e.countDay))?.id === e.id;
              return (
                <tr key={e.id} className={classes(back !== null && "gone")}>
                  <td><Day>{f.day(e.day)}</Day></td>
                  <td className="wide up2"><b><bdi>{titleOf(t, book, e)}</bdi></b>
                    {root === e ? null : <><br /><span className="mut">{t("bk.list.belongs", { d: f.day(root.day), no: root.no })}</span></>}
                    {back === null ? null : <><br /><span className="mut">{t("bk.list.back", { d: f.day(back.day), why: back.text ?? "" })}</span></>}
                    {later.has(e.id) ? <><br /><span className="bad">{t("bk.list.later", { m: f.month(e.day) })}</span></> : null}
                  </td>
                  <td>{closing ? <Icon name="lock" size={18} /> : <bdi>{nameOfRow(book.categories, e.categoryId)}</bdi>}</td>
                  <td className="end up"><Amt of={e.cents} /></td>
                  <td className="end wide">{closing ? null : <span className="row" style={{ justifyContent: "flex-end", gap: 2 }}><Slip port={port} entry={e} may={fixed} />{back !== null || !fixed ? null : <To view="book" rest={`fix-${e.id}`} quiet>{t("bk.fix")}</To>}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {hits.length > most ? <div style={{ paddingTop: 12 }}><Btn onClick={() => setMost(most + 4 * PAGE)}>{t("bk.list.more", { n: hits.length - most })}</Btn></div> : null}
    </Sect>
  );
}
/** The photo of its slip, or a place to put one. */
function Slip({ port, entry, may }: { port: StaffPort; entry: Entry; may: boolean }) {
  const { t } = useI18n();
  const saving = useSaving();
  const url = port.fileUrl(entry.photo);
  if (url !== null) return <a className="btn q sq" href={url} target="_blank" rel="noreferrer" aria-label={t("bk.photo.show")}><Icon name="image" size={20} /></a>;
  if (!may || entry.cents >= 0 || entry.correctsId !== null || entry.from !== null || entry.betweenKey !== null) return null;
  const add = (file: File | undefined) => file === undefined ? undefined : void saving.run(async () => {
    if (file.size > 5_000_000 || !["image/jpeg", "image/png", "application/pdf"].includes(file.type)) return tell(t("bk.photo.big"));
    await addPhoto(port, entry.id, file, file.name);
    changed();
  });
  return (
    <label className="btn q sq" aria-label={t("bk.photo.add")}>
      <input type="file" className="vh" accept="image/jpeg,image/png,application/pdf" aria-label={t("bk.photo.add")} onChange={(e) => { add(e.target.files?.[0]); e.target.value = ""; }} />
      <Icon name={saving.busy ? "hourglass" : "camera"} size={20} />
    </label>
  );
}
