/** One line of the bank's list that only a person can place: what the bank says, what it could be, and one press for each. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Sum } from "../../components/club.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Go, TextField } from "../../components/ui.tsx";
import type { Reason } from "../../bank-list/index.ts";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { finds, plainOf } from "../../lib/names.ts";
import { cents, day } from "../../staff/ports/money.ts";
import { goStaff } from "../../staff/state.ts";
import { chargeOn, type Answer, type Found, type Known, type Next } from "./logic/bank.ts";
import { Ask } from "./parts.tsx";

/** What the bank's word means, without anybody's fault in it. */
export const reasonKey = (reason: Reason): MessageKey => `mo.reason.${reason.meaning}`;
/** A code for a debit whose return came without a reason: the banks' own "not said". */
export const codeOf = (reason: Reason): string => (reason.code === "" ? "MS03" : reason.code);
/** What can follow, the likely one first. */
export const nextsFor = (reason: Reason): Next[] =>
  reason.next === "stop" ? ["stop", "later"] : reason.next === "again" ? ["again", "transfer"] : reason.next === "new-mandate" ? ["new-mandate", "transfer"] : ["again", "transfer", "later"];

interface One {
  one: Found;
  know: Known;
  club: Row;
  /** The day a debit can be tried again. */
  again: string;
  said: Answer | undefined;
  say: (answer: Answer | null) => void;
  /** "It is another one": the line is not the one read before. */
  onNew: () => void;
  bookOpen: boolean;
}
export function LineAsk(props: One) {
  const { one, know, club, again, said, say, onNew, bookOpen } = props;
  const { t, list, gap } = useI18n();
  const f = useFormat();
  const [search, setSearch] = useState(false);
  const { booking: b, proposal: p } = one;
  const m = (c: number) => f.money(c / 100);
  const name = (payer: unknown) => str(know.people.get(String(payer))?.["name"]) ?? "–";
  const bill = (id: string) => know.rows.get(id)!;
  const payerOf = (id: string) => name(bill(id)["payer_id"]);
  const text = b.text.trim();
  const quote = { t: text.length > 90 ? `${text.slice(0, 88)}…` : text, d: f.day(b.day) };
  const line = p.kind === "returned" || p.kind === "return-charge" || p.kind === "debit" ? know.lines.find((l) => String(l["id"]) === p.lineId) : undefined;
  const pay = (billId: string, extra?: { back: boolean }): Answer => {
    const over = b.cents - Math.max(0, cents(bill(billId)["balance"]));
    return { do: "pay", parts: [{ billId, cents: b.cents }], ...(extra?.back === true && over > 0 ? { back: { billId, cents: over } } : {}) };
  };
  const btn = (key: string, label: ReactNode, answer: Answer) => <Btn key={key} onClick={() => say(answer)}>{label}</Btn>;
  const open = btn("open", t("mo.line.leave"), { do: "later" });
  const other = <Btn key="find" onClick={() => setSearch(true)}>{t("mo.line.find")}</Btn>;
  const entry = btn("entry", t(bookOpen ? "mo.line.entry" : "mo.line.noFee"), { do: "entry" });

  let who: ReactNode = <bdi>{b.name === "" ? t("mo.line.noName") : b.name}</bdi>;
  let why: ReactNode = t(text === "" ? "mo.line.noText" : "mo.line.said", quote);
  let sum: ReactNode = <Sum of={b.cents / 100} />;
  let acts: ReactNode[];
  if (one.maybe) {
    why = <>{why}{gap}{t("mo.line.maybe")}</>;
    acts = [btn("same", t("mo.line.same"), { do: "ignore" }), <Btn key="new" onClick={onNew}>{t("mo.line.another")}</Btn>];
  } else if (p.kind === "returned" && line !== undefined) {
    const charge = chargeOn(club, p.chargeCents);
    who = <bdi>{name(line["payer_id"])}</bdi>;
    why = <>{t(reasonKey(p.reason))}{gap}{p.chargeCents === 0 ? null : t(charge === 0 ? "mo.back.clubPays" : "mo.back.charged", { a: m(p.chargeCents), b: m(charge) })}{p.state === "contradiction" ? <>{gap}{t("mo.back.contradiction")}</> : null}</>;
    sum = <><Sum of={(p.cents + charge) / 100} />{charge === 0 ? null : <><br /><span className="mut" style={{ fontSize: 16 }}>{m(p.cents)} + {m(charge)}</span></>}</>;
    acts = p.state === "contradiction" ? [<Go key="see" className="btn" href={hrefOf("returned", p.lineId)} onGo={() => goStaff("returned", p.lineId)}>{t("mo.back.see")}</Go>, open]
      : nextsFor(p.reason).map((next) => btn(next, t(`mo.next.${next}`, { d: f.day(again) }), { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: codeOf(p.reason), charge: p.chargeCents, next }));
  } else if (p.kind === "return-charge") {
    const charge = chargeOn(club, p.chargeCents);
    why = t("mo.line.returnCharge", { who: name(line?.["payer_id"]), m: m(p.chargeCents) });
    acts = [...(charge > 0 ? [btn("ask", t("mo.line.onBill", { m: m(charge) }), { do: "charge", lineId: p.lineId, cents: charge, ask: true })] : []), btn("club", t("mo.line.clubPays"), { do: "charge", lineId: p.lineId, cents: 0, ask: false })];
  } else if (p.kind === "bills") {
    const names = [...new Set(p.parts.map((x) => payerOf(x.billId)))];
    const first = p.parts[0]!;
    if (p.leftCents > 0) {
      const owed = p.parts.reduce((n, x) => n + x.cents, 0);
      why = <>{why}{gap}{t("mo.line.tooMuch", { who: list(names), a: m(owed), b: m(p.leftCents) })}</>;
      // What is too much goes on the first of the bills, and waits there as a credit.
      const parts = p.parts.map((x, i) => (i === 0 ? { ...x, cents: x.cents + p.leftCents } : x));
      acts = [btn("keep", t("mo.line.keep", { m: m(p.leftCents) }), { do: "pay", parts }), btn("back", t("mo.line.payBack", { m: m(p.leftCents) }), { do: "pay", parts, back: { billId: first.billId, cents: p.leftCents } }), other];
    } else if (p.parts.length > 1) {
      why = <>{why}{gap}{t("mo.line.fits", { n: p.parts.length, who: list(p.parts.map((x) => payerOf(x.billId))) })}</>;
      acts = [btn("split", t("mo.line.split", { parts: list(p.parts.map((x) => m(x.cents))) }), { do: "pay", parts: p.parts }), other, open];
    } else {
      const owes = cents(bill(first.billId)["balance"]);
      why = <>{why}{gap}{t(first.cents < owes ? "mo.line.part" : "mo.line.one", { who: payerOf(first.billId), m: m(owes) })}{p.alsoInFile ? <>{gap}{t("mo.line.inFile")}</> : null}</>;
      acts = [btn("yes", t("mo.line.isFor", { who: payerOf(first.billId) }), { do: "pay", parts: p.parts }), other, open];
    }
  } else if (p.kind === "choose") {
    why = <>{why}{gap}{t("mo.line.either", { n: p.billIds.length })}</>;
    acts = [...p.billIds.slice(0, 5).map((id) => btn(id, <bdi>{payerOf(id)}</bdi>, pay(id))), other, open];
  } else if (p.kind === "paid-already") {
    const id = p.billIds[0]!;
    why = <>{why}{gap}{t("mo.line.paidAlready", { who: payerOf(id), n: String(bill(id)["number_seq"]) })}</>;
    acts = [btn("noted", t("mo.line.noted"), { do: "noted" }), btn("keep", t("mo.line.keep", { m: m(b.cents) }), pay(id)), btn("back", t("mo.line.payBack", { m: m(b.cents) }), pay(id, { back: true })), other];
  } else if (p.kind === "file") {
    const file = know.files.find((x) => x.id === p.fileId)!;
    const waits = file.lines.filter((l) => l.state === "sent" && l.cents === p.missingCents);
    why = t(p.missingCents === 0 ? "mo.line.file" : "mo.line.fileLess", { d: f.day(file.dueOn), m: m(p.missingCents) });
    acts = p.missingCents === 0 ? [btn("yes", t("mo.odd.right"), { do: "file", fileId: p.fileId, refused: [] })]
      : [...waits.slice(0, 4).map((l) => btn(l.id, t("mo.line.missing", { who: l.holder }), { do: "file", fileId: p.fileId, refused: [l.id] })), <Go key="see" className="btn" href={hrefOf("bankfile", p.fileId)} onGo={() => goStaff("bankfile", p.fileId)}>{t("mo.line.seeFile")}</Go>];
    acts.push(open);
  } else if (p.kind === "debit") {
    why = t("mo.line.debit", { who: name(line?.["payer_id"]) });
    acts = [btn("yes", t("mo.odd.right"), { do: "debit", lineId: p.lineId }), open];
  } else acts = b.cents > 0 ? [other, entry, open] : [entry, open];

  const answered = said === undefined ? undefined : <Said {...props} said={said} name={name} />;
  return (
    <>
      <Ask lines who={who} why={why} right={sum} answered={answered} icon={said?.do === "later" ? "clock" : "check"} {...(said === undefined ? {} : { onChange: () => say(null) })}>{acts}</Ask>
      {search ? <FindBill know={know} sum={b.cents} onClose={() => setSearch(false)} onPick={(id) => { say(pay(id)); setSearch(false); }} name={name} /> : null}
    </>
  );
}
function Said({ said, know, again, name }: One & { said: Answer; name: (id: unknown) => string }) {
  const { t, list } = useI18n();
  const f = useFormat();
  if (said.do === "pay") {
    const who = list([...new Set(said.parts.map((p) => name(know.rows.get(p.billId)?.["payer_id"])))]);
    return <>{said.back !== undefined ? t("mo.said.payBack", { who, m: f.money(said.back.cents / 100) }) : said.parts.length > 1 ? t("mo.said.split", { n: said.parts.length, who }) : t("mo.said.pay", { who })}</>;
  }
  if (said.do === "returned") return <>{t(`mo.said.${said.next}`, { d: f.day(again) })}</>;
  if (said.do === "charge") return <>{t(said.ask ? "mo.said.onBill" : "mo.said.clubPays")}</>;
  if (said.do === "file") return <>{t(said.refused.length === 0 ? "mo.said.file" : "mo.said.fileLess")}</>;
  return <>{t(`mo.said.${said.do === "later" ? "open" : said.do}`)}</>;
}
/** Any open bill, by the name of its payer or of the bill itself. */
function FindBill({ know, sum, name, onPick, onClose }: { know: Known; sum: number; name: (id: unknown) => string; onPick: (bill: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [find, setFind] = useState("");
  const wanted = plainOf(find);
  const open = [...know.rows.values()].filter((b) => cents(b["balance"]) > 0);
  const list = open.filter((b) => (wanted === "" ? cents(b["balance"]) === sum : finds(find, name(b["payer_id"])) || String(b["number_seq"]) === wanted)).slice(0, 12);
  return (
    <Sheet title={t("mo.find.title", { m: f.money(sum / 100) })} onClose={onClose}>
      <TextField type="search" label={t("mo.find.name")} hint={t("mo.find.hint")} value={find} onChange={(e) => setFind(e.target.value)} />
      {list.length === 0 ? <p className="mut">{t(wanted === "" ? "mo.find.noSame" : "mo.find.none")}</p> : (
        <ul className="mo-rows">{list.map((b) => <li key={String(b["id"])}><span className="grow"><b><bdi>{name(b["payer_id"])}</bdi></b><br /><span className="mut">{t("mo.find.bill", { n: String(b["number_seq"]), d: f.dayYear(day(b["due_on"])!) })}</span></span><Sum of={b["balance"]} /><Btn onClick={() => onPick(String(b["id"]))}>{t("mo.find.this")}</Btn></li>)}</ul>
      )}
    </Sheet>
  );
}
