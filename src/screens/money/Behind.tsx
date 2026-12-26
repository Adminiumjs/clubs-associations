/**
 * Who is behind. The bank's list comes first: whoever has paid since is off this page before anybody is reminded. Two
 * reminders, then it is the board's to decide; the app strikes nobody.
 */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, NextTo, PrintBtn, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Go, Icon, Say, SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { byId, num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addDays } from "../../sepa/index.ts";
import { accountOfRefund, clubAccounts, inHand } from "../../staff/ports/accounts.ts";
import { cents, day, keyOf, noteRefund, refundPaid, setAgainst } from "../../staff/ports/money.ts";
import { refusalOf, today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { LetterPage, PayTo } from "./Letters.tsx";
import { bankAccount, readTo } from "./logic/bank.ts";
import { hasDied } from "../../staff/ports/office.ts";
import { byPost, chargeOf, decide, isFresh, stands, type Decided, remind, roundOf, whoIsBehind, type Behind as Who, type Late } from "./logic/behind.ts";
import { Going, Head, MoneyPage, namesOf, NotYet, Sect, useRows, useStay } from "./parts.tsx";

interface Sent { reminder: Row; bill: Row; payer: Row }
interface Read { who: Who; until: string | null; titles: Map<string, string>; by: Map<string, string>; sent: Sent[]; runs: number }
async function readBehind(port: StaffPort, club: Row): Promise<Read> {
  const now = today(port);
  const [who, account, runs, rounds, by] = await Promise.all([whoIsBehind(port, club), bankAccount(port, club), port.rows("fee_runs"), port.rows("reminder_rounds", { where: [{ column: "day", op: "eq", value: now }] }), namesOf(port)]);
  const reminders = rounds.length === 0 ? [] : await port.rows("reminders", { where: [{ column: "round_id", op: "in", value: rounds.map((r) => r["id"]) }] });
  const ids = reminders.map((r) => r["bill_id"]);
  const bills = byId(ids.length === 0 ? [] : await port.rows("bills", { where: [{ column: "id", op: "in", value: ids }] }));
  const people = byId(ids.length === 0 ? [] : await port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set([...bills.values()].map((b) => b["payer_id"]))] }] }));
  const sent = reminders.flatMap((reminder): Sent[] => { const bill = bills.get(String(reminder["bill_id"])); const payer = people.get(String(bill?.["payer_id"])); return bill === undefined || payer === undefined ? [] : [{ reminder, bill, payer }]; });
  return { who, until: readTo(account), titles: new Map(runs.map((r) => [String(r["id"]), String(r["title"])])), by, sent, runs: runs.length };
}
export default function Behind({ port }: ScreenProps) {
  const { t, rich, list, comma } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const read = useRows(() => readBehind(port, club), [port, club]);
  const saving = useSaving();
  const [view, setView] = useState<"list" | "text" | "letters">("list");
  const [free, setFree] = useState(false);
  const [part, setPart] = useState<{ done: number; of: number } | null>(null);
  const [wait, setWait] = useState<Late | null>(null);
  const [quicker, setQuicker] = useState(false);
  useStay(saving.busy);
  const title = t("nav.behind");
  if (read.status !== "ready") return <NotYet title={title} read={read} />;
  const { who, until, titles, sent } = read.value;
  const now = today(port);
  const mine = port.me().can("reminders", "create");
  const decides = port.me().can("arrears", "create");
  const fresh = isFresh(until, now);
  const what = (l: Late): ReactNode => l.bills.map((b, i) => <span key={String(b.bill["id"])}>{i === 0 ? null : comma}<bdi>{titles.get(String(b.bill["run_id"])) ?? t("mo.find.bill", { n: String(b.bill["number_seq"]), d: f.dayYear(day(b.bill["due_on"])!) })}</bdi>{b.back ? <span className="mut">{comma}{t("mo.late.back")}</span> : null}</span>);
  const post = sent.filter((x) => byPost(x.payer) && !hasDied(x.payer));
  const round = roundOf(who.remind, now);
  const mails = new Set(round.filter((r) => !byPost(r.payer)).map((r) => String(r.payer["id"]))).size;
  const papers = who.remind.length - mails;
  const send = () =>
    void saving.run(async () => {
      setQuicker(false);
      try {
        await remind(port, club, who.remind, { charge: !free, until, words: (level) => t(level === 1 ? "mo.late.charge1" : "mo.late.charge2"), onPart: (done, of) => setPart({ done, of }) });
      } catch (error) {
        // Each bill is reminded once a step. Refused means that somebody else was a moment quicker.
        if (refusalOf(error) === null) throw error;
        setQuicker(true);
      }
      setPart(null); setView("list");
      changed();
    });

  if (view === "letters") return <MoneyPage title={title} onBack={() => setView("list")}><Letters sent={post} on={now} onClose={() => setView("list")} /></MoneyPage>;
  const payers = <Table rows={who.remind} what={what} />;
  if (view === "text" && who.remind.length > 0) {
    const levels = ([1, 2] as const).flatMap((level) => round.find((r) => r.level === level) ?? []);
    const charges = levels.map((r) => chargeOf(club, r.level)).filter((c) => c > 0);
    const kept = who.remind.flatMap((l) => l.bills.filter((b) => b.again !== null).map((b) => ({ l, b })));
    return (
      <MoneyPage title={title} onBack={() => setView("list")} act={<><Next line={papers === 0 ? t("mo.late.mailEach") : [...(mails === 0 ? [] : [t("mo.n.mails", { n: mails })]), t("mo.n.letters", { n: papers })].join(comma)} busy={saving.busy} icon="send" onPress={send}>{t("mo.late.send", { n: round.length })}</Next><Btn kind="quiet" onClick={() => setView("list")}>{t("common.back")}</Btn></>}>
        <Head name={title} no={who.remind.length} icon="mail" note={t(fresh ? "mo.late.listFresh" : "mo.late.listOld", { d: until === null ? "–" : f.day(until) })}>{t("mo.late.getReminder", { n: who.remind.length })}</Head>
        {part === null ? null : <Going done={part.done} of={part.of} by={40} />}
        <Failed saving={saving} onRetry={send} />
        <Sect title={t("mo.late.text")}>
          <div className="col">
            {levels.map((r) => { const costs = free ? 0 : chargeOf(club, r.level); const m = f.money((r.open + costs) / 100); return <blockquote key={r.level} className="mo-quote" style={{ margin: 0 }}><p><b>{t(r.level === 1 ? "mo.late.mail1" : "mo.late.mail2", { m })}</b></p><p>{t(r.level === 1 ? "mo.late.mail1Text" : "mo.late.mail2Text", { n: String(r.bill["number_seq"]), d: f.dayYear(day(r.bill["due_on"])!) })}</p><p className="mut">{t("mo.late.example", { who: str(r.payer["name"]) ?? "" })}</p></blockquote>; })}
            {charges.length === 0 ? <p>{t("mo.late.noCharge")}</p> : <><p>{free ? t("mo.late.freeNow") : t("mo.late.pays", { m: list([...new Set(charges)].map((c) => f.money(c / 100))) })}</p><div><Btn aria-pressed={free} {...(free ? { icon: "check" as const } : {})} onClick={() => setFree(!free)}>{t("mo.late.free")}</Btn></div></>}
            {kept.map(({ l, b }) => <p key={String(b.bill["id"])}>{t("mo.late.stays", { who: str(l.payer["name"]) ?? "", d: f.day(b.again!) })}</p>)}
          </div>
        </Sect>
        <Sect small title={t("mo.late.who")}>{payers}</Sect>
      </MoneyPage>
    );
  }
  const old = <><NextTo href={hrefOf("bank")} onGo={() => goStaff("bank")} line={until === null ? t("mo.late.noList") : t("mo.late.listOld", { d: f.day(until) })}>{t("mo.late.readNew")}</NextTo><p className="sm">{t("mo.late.readFirst")}</p></>;
  const act = !mine ? undefined
    : who.remind.length > 0 ? (fresh ? <Next line={t(until === now ? "mo.late.listToday" : "mo.late.listFresh", { d: f.day(until!) })} onPress={() => setView("text")}>{t("mo.late.remind", { n: who.remind.length })}</Next> : <>{old}<Btn wide onClick={() => setView("text")}>{t("mo.late.remind", { n: who.remind.length })}</Btn></>)
      : post.length > 0 ? <Next icon="printer" line={t("mo.after.inTime")} onPress={() => setView("letters")}>{t("mo.after.print", { n: post.length })}</Next>
        : who.payers > 0 && !fresh ? old : undefined;
  const nobody = who.payers === 0;
  const theirs = who.board.length === 0 ? null : <Sect title={t("mo.late.board")}><ul className="mo-lines">{who.board.map((l) => <BoardOne key={String(l.payer["id"])} late={l} now={now} by={read.value.by} titles={titles} {...(decides ? { onWait: () => setWait(l) } : {})} />)}</ul>{!decides ? null : <p className="mut" style={{ paddingTop: 12 }}>{t("mo.late.strikes")}</p>}</Sect>;
  return (
    <MoneyPage title={title} act={act}>
      <Head name={title} no={who.payers} {...(nobody ? { icon: "check" as const } : { icon: "landmark" as const })} note={until === null ? t("mo.late.noList") : t(until === now ? "mo.late.listToday" : "mo.late.listOld", { d: f.day(until) })}>{nobody ? t("mo.late.nobody") : rich("mo.late.sum", { n: who.payers, m: <b>{f.money(who.open / 100)}</b>, k: t("mo.total.bills", { n: who.bills }) })}</Head>
      <Failed saving={saving} onRetry={changed} />
      {quicker ? <Say tone="n" icon="users" title={t("mo.late.quicker")}>{t("mo.late.quickerSub")}</Say> : null}
      {sent.length === 0 ? null : <Say tone="pos" icon="check" title={t("mo.late.today", { n: new Set(sent.map((x) => String(x.payer["id"]))).size })} {...(mine && post.length > 0 && who.remind.length > 0 ? { act: <Btn icon="printer" onClick={() => setView("letters")}>{t("mo.after.print", { n: post.length })}</Btn> } : {})}>{who.next === null ? null : t("mo.late.nextFrom", { d: f.day(who.next) })}</Say>}
      {nobody ? <p>{t(read.value.runs === 0 ? "mo.late.noRun" : "mo.late.nothing")}</p> : null}
      {mine ? null : theirs}
      {who.remind.length === 0 ? null : <Sect title={t(mine ? "mo.late.toRemind" : "mo.late.treasurerReminds", { n: who.remind.length })}>{payers}</Sect>}
      {mine ? theirs : null}
      {who.waiting.length === 0 ? null : <Sect title={t("mo.late.decided")}><ul className="mo-lines">{who.waiting.map((l) => <BoardOne key={String(l.payer["id"])} late={l} now={now} by={read.value.by} titles={titles} {...(decides ? { onWait: () => setWait(l) } : {})} />)}</ul></Sect>}
      {who.dead.length === 0 ? null : (
        <Sect title={t("mo.late.dead")}>
          <p>{t("mo.late.deadSay")}</p>
          <ul className="mo-rows">{who.dead.map((l) => { const run = l.bills.map((b) => str(b.bill["run_id"])).find((r) => r !== null); return <li key={String(l.payer["id"])}><span className="grow"><b><bdi>{str(l.payer["name"])}</bdi></b><br /><span className="mut">{what(l)}</span></span><Sum of={l.open / 100} />{run === undefined || run === null ? null : <Go className="btn" href={hrefOf("run", run)} onGo={() => goStaff("run", run)}>{t("mo.late.deadBill")}</Go>}</li>; })}</ul>
        </Sect>
      )}
      {who.soon.length + who.again.length === 0 ? null : (
        <Sect title={t("mo.late.notYet")}><ul className="mo-rows">{[...who.soon, ...who.again].map((l) => { const b = l.bills.find((x) => x.again !== null) ?? l.bills[0]!; return <li key={String(l.payer["id"])}><span className="grow"><b><bdi>{str(l.payer["name"])}</bdi></b><br /><span className="mut">{what(l)}. {b.again === null ? t(b.level === 0 ? "mo.late.from" : "mo.late.lastFrom", { d: f.day(b.level >= 2 ? addDays(b.told ?? now, num(club["first_after_days"]) ?? 14) : b.from) }) : t("mo.late.debitOn", { d: f.day(b.again) })}</span></span><Sum of={l.open / 100} /></li>; })}</ul></Sect>
      )}
      {who.credits.length === 0 ? null : <Sect title={t("mo.late.credits")}><ul className="mo-lines">{who.credits.map((c) => <Credit key={String(c.bill["id"])} port={port} one={c} mine={mine} />)}</ul></Sect>}
      {wait === null ? null : <DecideSheet port={port} late={wait} onClose={() => setWait(null)} />}
    </MoneyPage>
  );
}
function Table({ rows, what }: { rows: readonly Late[]; what: (l: Late) => ReactNode }) {
  const { t, colon } = useI18n();
  const f = useFormat();
  return (
    <table className="tbl rule mo-tbl">
      <thead><tr><th scope="col">{t("mo.payer")}</th><th scope="col">{t("mo.whatFor")}</th><th scope="col">{t("mo.late.since")}</th><th scope="col">{t("mo.late.reminders")}</th><th scope="col" className="end">{t("mo.late.open")}</th></tr></thead>
      <tbody>
        {rows.map((l) => {
          const level = Math.max(...l.bills.map((b) => b.level));
          return (
            <tr key={String(l.payer["id"])}>
              <td><b><bdi>{str(l.payer["name"])}</bdi></b>{byPost(l.payer) ? <span className="row" style={{ display: "inline-flex", gap: 5, marginInlineStart: 8, verticalAlign: -4 }}><Icon name="mail-x" size={18} />{t("mo.byPost")}</span> : null}</td>
              <td className="wide">{what(l)}</td>
              <td className="wide"><span className="mo-l mut">{t("mo.late.since")}{colon}</span>{f.dayYear(l.since)}</td>
              <td className="wide"><span className="mo-l mut">{t("mo.late.reminders")}{colon}</span>{level === 0 ? <span className="mut">{t("mo.late.none")}</span> : t("mo.late.count", { n: level })}</td>
              <td className="end up"><Sum of={l.open / 100} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
/** Two reminders are the end of what the app does by itself; what the board decided stands here, with its day. */
function BoardOne({ late, now, by, titles, onWait }: { late: Late; now: string; by: ReadonlyMap<string, string>; titles: ReadonlyMap<string, string>; onWait?: () => void }) {
  const { t, list, gap } = useI18n();
  const f = useFormat();
  const done = late.bills.filter((b) => b.level >= 2);
  const also = late.bills.filter((b) => b.level < 2);
  const name = (b: Late["bills"][number]) => titles.get(String(b.bill["run_id"])) ?? t("mo.late.billOf", { d: f.dayYear(day(b.bill["due_on"])!) });
  const word = late.decided;
  const note = str(word?.["note"]);
  const counts = stands(word, now);
  return (
    <li>
      <div>
        <h3><bdi>{str(late.payer["name"])}</bdi></h3>
        {counts ? null : <p style={{ marginTop: 3 }}>{done.length === 0 ? null : t("mo.late.two", { a: list(done.map(name)) })}{gap}{also.length === 0 ? null : t("mo.late.also", { b: list(also.map(name)) })}{gap}{t("mo.late.third")}</p>}
        {word === null ? null : <p style={{ marginTop: 3 }}><b>{t(`mo.late.is_${String(word["what"]) as Decided}`, { d: f.day(day(word["until_on"])!) })}</b>{note === null ? null : <>{gap}<bdi>{note}</bdi></>}<br /><span className="mut">{t(counts ? "mo.late.decidedOn" : "mo.late.decidedOver", { who: by.get(String(word["decided_by"])) ?? t("mo.run.somebody"), d: f.day(String(word["created_at"])) })}</span></p>}
      </div>
      <div className="sum"><Sum of={late.open / 100} />{late.bills.length < 2 ? null : <><br /><span className="mut" style={{ fontSize: 16 }}>{late.bills.map((b) => f.money(b.open / 100)).join(" + ")}</span></>}</div>
      <div className="answers">{onWait === undefined ? counts ? null : <span className="mut" style={{ alignSelf: "center" }}>{t("mo.late.boardSees")}</span> : <Btn onClick={onWait}>{t(counts ? "mo.late.decideAnew" : "mo.late.decide")}</Btn>}</div>
    </li>
  );
}
/** Until the day it names nobody reminds them; from the day after they are the board's again, if they still owe. */
function DecideSheet({ port, late, onClose }: { port: StaffPort; late: Late; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [what, setWhat] = useState<Decided>("wait");
  const [until, setUntil] = useState(addDays(today(port), 30));
  const [note, setNote] = useState("");
  const who = str(late.payer["name"]) ?? "";
  const wrong = until === "" ? t("mo.day.none") : until <= today(port) ? t("mo.late.waitPast") : null;
  const save = () => {
    if (wrong !== null) return;
    void saving.run(async () => {
      await decide(port, late, what, until, note);
      changed();
      tell(t("mo.late.waits", { who, d: f.day(until) }));
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.late.waitTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.late.waitSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.late.waitSub")}</p>
      <SelectField label={t("mo.late.what")} value={what} options={(["wait", "parts", "meeting"] as const).map((value) => ({ value, label: t(`mo.late.${value}`) }))} onChange={(e) => setWhat(e.target.value as Decided)} />
      <TextField type="date" label={t(`mo.late.day_${what}`)} value={until} onChange={(e) => setUntil(e.target.value)} error={wrong} />
      <TextArea label={t("mo.late.note")} hint={t("mo.late.noteHint")} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
/** Money the club holds for somebody: paid back by hand at the bank, set against another bill, or simply kept. */
function Credit({ port, one, mine }: { port: StaffPort; one: Who["credits"][number]; mine: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const id = String(one.bill["id"]);
  const note = () => void saving.run(async () => { await noteRefund(port, id, one.sum, t("mo.back.tooMuch"), keyOf("credit", id, one.bill["owed"], one.sum)); changed(); });
  const [paying, setPaying] = useState(false);
  const against = () => void saving.run(async () => {
    const [a, b] = [String(one.bill["number_seq"]), String(one.other!["number_seq"])];
    await setAgainst(port, one.bill, one.other!, { out: t("mo.late.setOut", { a, b }), in: t("mo.late.setIn", { a, b }) });
    changed();
  });
  return (
    <li>
      <div><h3><bdi>{str(one.payer["name"])}</bdi></h3><p style={{ marginTop: 3 }}>{one.refund === null ? t("mo.late.creditSub", { n: String(one.bill["number_seq"]) }) : t("mo.late.toPayBack", { m: f.money(num(one.refund["amount"]) ?? 0) })}</p></div>
      <div className="sum"><Sum of={one.sum / 100} /></div>
      {!mine ? null : <div className="answers">
        {one.refund === null ? <Btn busy={saving.busy} onClick={note}>{t("mo.late.payBack")}</Btn> : <Btn busy={saving.busy} icon="check" onClick={() => setPaying(true)}>{t("mo.late.isPaid")}</Btn>}
        {one.other !== null && one.refund === null ? <Btn busy={saving.busy} onClick={against}>{t("mo.late.against", { n: String(one.other["number_seq"]) })}</Btn> : null}
        {one.refund === null ? <span className="mut" style={{ alignSelf: "center" }}>{t("mo.late.orKeep")}</span> : null}
      </div>}
      <div style={{ gridColumn: "1 / -1" }}><Failed saving={saving} onRetry={changed} /></div>
      {paying && one.refund !== null ? <PaidBack port={port} bill={id} refund={one.refund} who={str(one.payer["name"]) ?? ""} onClose={() => setPaying(false)} /> : null}
    </li>
  );
}
/** Out of which account it went, and on which day: the account the payment came into, unless somebody says another. */
function PaidBack({ port, bill, refund, who, onClose }: { port: StaffPort; bill: string; refund: Row; who: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [on, setOn] = useState(today(port));
  const [account, setAccount] = useState<string | null>(null);
  const read = useRows(async () => {
    const [{ accounts, club }, payments] = await Promise.all([clubAccounts(port), port.rows("payments", { where: [{ column: "bill_id", op: "eq", value: bill }] })]);
    return { list: inHand(accounts), from: accountOfRefund(accounts, club, payments) };
  }, [port, bill]);
  const m = f.money(num(refund["amount"]) ?? 0);
  const list = read.status === "ready" ? read.value.list : [];
  const from = account ?? (read.status === "ready" ? read.value.from : null);
  const wrong = !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today(port);
  const save = () => {
    if (wrong || read.status !== "ready") return;
    void saving.run(async () => {
      await refundPaid(port, String(refund["id"]), on, from ?? undefined);
      changed();
      tell(t("mo.late.paidBack", { m, who }));
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.late.paidTitle", { m, who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.late.paidSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <TextField type="date" label={t("gf.back.on")} max={today(port)} value={on} onChange={(e) => setOn(e.target.value)} error={wrong ? t("bk.day.ahead") : null} />
      {list.length === 0 ? null : <SelectField label={t("gf.back.from")} value={from ?? ""} options={list.map((a) => ({ value: String(a["id"]), label: String(a["name"]) }))} onChange={(e) => setAccount(e.target.value)} />}
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
/** The reminders of today for whoever has no mail address. */
function Letters({ sent, on, onClose }: { sent: readonly Sent[]; on: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  return (
    <div className="mo-print col" style={{ gap: 24 }}>
      <div className="row wrap no-print"><PrintBtn kind="main">{t("mo.letter.print", { n: sent.length })}</PrintBtn><Btn onClick={onClose}>{t("common.back")}</Btn></div>
      {sent.map(({ reminder, bill, payer }) => {
        const last = num(reminder["level"]) === 2;
        const m = f.money(num(reminder["open_then"]) ?? cents(bill["balance"]) / 100);
        return (
          <LetterPage key={String(reminder["id"])} to={payer} on={on} label={t("mo.letter.of", { who: str(payer["name"]) ?? "" })} title={t(last ? "mo.late.mail2" : "mo.late.mail1", { m })}>
            <p>{t("mo.letter.dear", { who: str(payer["name"]) ?? "" })}</p>
            <p>{t(last ? "mo.late.mail2Text" : "mo.late.mail1Text", { n: String(bill["number_seq"]), d: f.dayYear(day(bill["due_on"])!) })}</p>
            <PayTo bill={bill} />
            <p>{t("mo.letter.bye", { club: str(club["club_name"]) ?? "" })}</p>
          </LetterPage>
        );
      })}
    </div>
  );
}
