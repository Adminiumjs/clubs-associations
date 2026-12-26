/** Debits that came back: what the bank said, what it cost, and what comes next. Nobody has done anything wrong until somebody has looked. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { reasonOf } from "../../bank-list/index.ts";
import { Facts, Next as NextStep, NextTo, StateChip, Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { useTyping } from "../../components/sums.ts";
import { Btn, Empty, Go, SelectField, TextField } from "../../components/ui.tsx";
import { byId, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { enough, finds } from "../../lib/names.ts";
import { addDays, canComeBackUntil, checkIban, inFours } from "../../sepa/index.ts";
import { cents, day } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { againOn, chargeOn, comesNext, giveBack, newAccount, type Next } from "./logic/bank.ts";
import { nextsFor, reasonKey } from "./LineAsk.tsx";
import { Ends, Head, MoneyPage, nameOf, Note, NotYet, Sect, useRows } from "./parts.tsx";

export default function Returned({ port, rest }: ScreenProps) {
  if (rest === null || rest === "all") return <All port={port} />;
  if (rest.startsWith("payer-")) return <Payer key={rest} port={port} payer={rest.slice(6)} />;
  return <One key={rest} port={port} id={rest} />;
}
interface Shown { line: Row; bill: Row | null; payer: Row | undefined; mandate: Row | null }
/** A debit of this bill is still to come, or somebody has decided to wait for a transfer. */
const settled = ({ bill, line }: Shown, now: string): "paid" | "again" | "transfer" | "cancelled" | "open" =>
  bill === null || bill["state"] === "cancelled" ? "cancelled" : yes(bill["is_paid"]) ? "paid" : bill["way"] === "transfer" ? "transfer" : (num(bill["in_file"]) ?? 0) > 0 || (day(bill["due_on"])! > day(line["due_on"])! && day(bill["due_on"])! >= now) ? "again" : "open";

function All({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const f = useFormat();
  const [byHand, setByHand] = useState(false);
  const read = useRows(async (): Promise<Shown[]> => {
    const lines = await port.rows("debit_lines", { where: [{ column: "state", op: "in", value: ["returned", "refused"] }], order: "returned_on.desc", limit: 200 });
    if (lines.length === 0) return [];
    const [bills, people] = await Promise.all([port.rows("bills", { where: [{ column: "id", op: "in", value: lines.map((l) => l["bill_id"]) }] }), port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set(lines.map((l) => l["payer_id"]))] }] })]);
    const [bill, person] = [byId(bills), byId(people)];
    return lines.map((line) => ({ line, bill: bill.get(String(line["bill_id"])) ?? null, payer: person.get(String(line["payer_id"])), mandate: null }));
  }, [port]);
  if (read.status !== "ready") return <NotYet title={t("nav.returned")} read={read} />;
  const now = today(port);
  const open = read.value.filter((x) => settled(x, now) === "open");
  const row = (x: Shown) => {
    const how = settled(x, now);
    return <li key={String(x.line["id"])}><span className="when">{f.day(day(x.line["returned_on"])!)}</span><span className="grow"><Go href={hrefOf("returned", String(x.line["id"]))} onGo={() => goStaff("returned", String(x.line["id"]))}><b><bdi>{str(x.payer?.["name"])}</bdi></b></Go><br /><span className="mut">{how === "again" ? t("mo.said.again", { d: f.day(day(x.bill!["due_on"])!) }) : t(`mo.back.${how}`)}</span></span><Sum of={x.line["amount"]} /></li>;
  };
  const first = open[0];
  return (
    <MoneyPage title={t("nav.returned")} onBack={() => goStaff("bank")} act={first === undefined ? undefined : <NextTo href={hrefOf("returned", String(first.line["id"]))} onGo={() => goStaff("returned", String(first.line["id"]))} line={<bdi>{str(first.payer?.["name"])}</bdi>}>{t("mo.back.decide")}</NextTo>}>
      <Head name={t("nav.returned")} no={open.length} icon="info" note={t("mo.back.fromList")}>{t(read.value.length === 0 ? "mo.back.none" : open.length === 0 ? "mo.back.allDecided" : "mo.back.toDecide", { n: open.length })}</Head>
      {open.length === 0 ? null : <Sect title={t("mo.back.openTitle")}><ul className="mo-rows">{open.map(row)}</ul></Sect>}
      {read.value.length === open.length ? null : <Sect title={t("mo.back.others")}><ul className="mo-rows">{read.value.filter((x) => !open.includes(x)).slice(0, 50).map(row)}</ul></Sect>}
      <div className="row wrap"><Btn onClick={() => setByHand(true)}>{t("mo.back.byHand")}</Btn></div>
      {byHand ? <ByHand port={port} onClose={() => setByHand(false)} /> : null}
    </MoneyPage>
  );
}
function One({ port, id }: { port: StaffPort; id: string }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const saving = useSaving();
  const [account, setAccount] = useState(false);
  const read = useRows(async (): Promise<Shown | null> => {
    const line = await port.row("debit_lines", id);
    if (line === null) return null;
    const [bill, payer, mandate] = await Promise.all([port.row("bills", String(line["bill_id"])), port.row("people", String(line["payer_id"])), line["mandate_id"] === null ? null : port.row("mandates", String(line["mandate_id"]))]);
    return { line, bill, payer: payer ?? undefined, mandate };
  }, [port, id]);
  if (read.status !== "ready") return <NotYet title={t("nav.returned")} read={read} />;
  if (read.value === null) return <MoneyPage title={t("nav.returned")} onBack={() => goStaff("returned", "all")}><Empty>{t("mo.back.gone")}</Empty></MoneyPage>;
  const { line, bill, payer, mandate } = read.value;
  const now = today(port);
  const name = str(payer?.["name"]) ?? str(line["holder"]) ?? "–";
  const back = ["returned", "refused"].includes(String(line["state"]));
  const reason = reasonOf(str(line["reason"]));
  const how = settled(read.value, now);
  const took = cents(line["bank_charge"]);
  const again = againOn(port, club);
  const go = (next: Next) => void saving.run(async () => { await comesNext(port, club, line, next, day(line["returned_on"]) ?? now); changed(); tell(t(`mo.said.${next}`, { d: f.day(again) })); });
  return (
    <MoneyPage title={t("nav.returned")} onBack={() => goStaff("returned", "all")} side={<Facts rows={[
      [t("mo.file.debitedOn"), f.day(day(line["due_on"])!)],
      ...(back && day(line["returned_on"]) !== null ? [[t("mo.back.on"), f.day(day(line["returned_on"])!)] as const] : []),
      [t("mo.sum"), <Sum key="s" of={line["amount"]} />],
      ...(took > 0 ? [[t("mo.back.bankTook"), <Sum key="b" of={took / 100} />] as const] : []),
      [t("mo.back.account"), <Ends key="a" last={str(line["iban"])?.slice(-4)} />],
      ...(mandate === null ? [] : [[t("mo.back.mandate"), <StateChip key="m" of="mandates" state={mandate["state"]} />] as const]),
    ]} />}>
      <Head name={name} no={f.money(num(line["amount"]) ?? 0).replace(/[.,]00(?=\D*$)/, "")} size={130} icon="info" note={back ? t("mo.back.untilWhen", { d: f.dayYear(canComeBackUntil(day(line["due_on"])!).withoutReason) }) : t("mo.back.notBack")}>{back ? <>{t(line["state"] === "refused" ? "mo.back.refusedSay" : "mo.back.say", { who: name, m: f.money(num(line["amount"]) ?? 0) })}{gap}{line["state"] === "refused" ? null : t(reasonKey(reason))}</> : t("mo.back.isFine", { who: name })}</Head>
      <Failed saving={saving} onRetry={changed} />
      {!back || bill === null ? null : how !== "open" ? (
        <Sect title={t("mo.after.next")}><p>{how === "again" ? t("mo.said.again", { d: f.day(day(bill["due_on"])!) }) : t(`mo.back.${how}`)}</p></Sect>
      ) : (
        <Sect title={t("mo.back.what")}>
          <p>{t("mo.back.owes", { m: f.money(num(bill["balance"]) ?? 0) })}</p>
          <div className="row wrap" style={{ paddingTop: 14, gap: 8 }}>
            {nextsFor(reason).filter((n) => n !== "later").map((n) => <Btn key={n} busy={saving.busy} onClick={() => go(n)}>{t(`mo.next.${n}`, { d: f.day(again) })}</Btn>)}
          </div>
        </Sect>
      )}
      {payer !== undefined && how !== "paid" && how !== "cancelled" && payer["no_mail_reason"] !== "died" ? <Sect small title={t("mo.back.newTitle")}><p>{t("mo.back.newSub")}</p><div style={{ paddingTop: 12 }}><Btn onClick={() => setAccount(true)}>{t("mo.file.newMandate")}</Btn></div></Sect> : null}
      {payer === undefined ? null : <p className="row wrap" style={{ gap: 24 }}>{str(payer["phone"]) === null ? null : <a href={`tel:${String(payer["phone"])}`}><bdi>{str(payer["phone"])}</bdi></a>}{str(payer["email"]) === null ? null : <a href={`mailto:${String(payer["email"])}`}><bdi>{str(payer["email"])}</bdi></a>}</p>}
      {account ? <AccountSheet port={port} payer={String(line["payer_id"])} name={name} onClose={() => setAccount(false)} /> : null}
    </MoneyPage>
  );
}
/** From the bank file: a payer whose debit can't go out, because there is no account that is good. */
function Payer({ port, payer }: { port: StaffPort; payer: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const [account, setAccount] = useState(false);
  const read = useRows(async () => ({ person: await port.row("people", payer), mandates: await port.rows("mandates", { where: [{ column: "payer_id", op: "eq", value: payer }], order: "id.desc" }) }), [port, payer]);
  if (read.status !== "ready") return <NotYet title={t("mo.back.accounts")} read={read} />;
  const { person, mandates } = read.value;
  const name = str(person?.["name"]) ?? "–";
  return (
    <MoneyPage shown title={t("mo.back.accountsOf", { who: name })} onBack={() => goStaff("bankfile", "all")} act={<NextStep onPress={() => setAccount(true)}>{t("mo.file.newMandate")}</NextStep>}>
      {mandates.length === 0 ? <p>{t("mo.back.noMandate")}</p> : <ul className="mo-rows">{mandates.map((m) => <li key={String(m["id"])}><span className="grow"><Ends last={m["last4"]} /><br /><span className="mut">{t("mo.back.signedOn", { d: f.dayYear(day(m["signed_on"])!) })}</span></span><StateChip of="mandates" state={m["state"]} /></li>)}</ul>}
      {account ? <AccountSheet port={port} payer={payer} name={name} onClose={() => setAccount(false)} /> : null}
    </MoneyPage>
  );
}
/** The account from the paper the payer signed. */
export function AccountSheet({ port, payer, name, onClose }: { port: StaffPort; payer: string; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const saving = useSaving();
  const [holder, setHolder] = useState(name);
  const [iban, setIban] = useState("");
  const [signed, setSigned] = useState("");
  const [tried, setTried] = useState(false);
  const found = checkIban(iban);
  const now = today(port);
  const save = () => {
    setTried(true);
    if (!found.ok || holder.trim() === "" || signed === "" || signed > now) return;
    void saving.run(async () => {
      // A second press after a lost answer finds the account there and only goes on with what is left.
      const last = (await port.rows("mandates", { where: [{ column: "payer_id", op: "eq", value: payer }, { column: "state", op: "eq", value: "active" }], order: "id.desc" }))[0];
      if (last?.["iban"] !== found.iban || idOf((await port.row("people", payer))?.["mandate_id"]) !== String(last["id"])) await newAccount(port, club, payer, { holder: holder.trim(), iban: found.iban, signedOn: signed });
      changed();
      tell(t("mo.account.saved", { a: found.last4 }));
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.account.title", { who: name })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.account.save")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.account.sub")}</p>
      <TextField label={t("mo.account.holder")} value={holder} maxLength={70} onChange={(e) => setHolder(e.target.value)} error={tried && holder.trim() === "" ? t("mo.account.noHolder") : null} />
      <TextField label="IBAN" mono value={iban} maxLength={50} autoComplete="off" onChange={(e) => setIban(e.target.value)} onBlur={() => (found.ok ? setIban(inFours(found.iban)) : undefined)} error={tried && !found.ok ? t(`mo.iban.${found.fault}`) : null} />
      <TextField type="date" label={t("mo.account.signed")} hint={t("mo.account.signedHint")} value={signed} max={now} onChange={(e) => setSigned(e.target.value)} error={tried && signed === "" ? t("mo.day.none") : signed > now ? t("mo.account.future") : null} />
      <p className="mut">{t("mo.account.then", { d: f.day(againOn(port, club)) })}</p>
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
const REASONS = ["AM04", "AC04", "AC01", "MD01", "MD06", "MD07", "MS03"] as const;
/** For a club that reads no list: the debit is looked up by name, and what stands on the statement is typed in. */
function ByHand({ port, onClose }: { port: StaffPort; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const saving = useSaving();
  const [find, setFind] = useState("");
  const [line, setLine] = useState<Row | null>(null);
  const [reason, setReason] = useState<string>("MS03");
  const [on, setOn] = useState(today(port));
  const [took, setTook] = useState("");
  const read = useRows(async () => {
    const lines = await port.rows("debit_lines", { where: [{ column: "state", op: "eq", value: "booked" }, { column: "due_on", op: "gte", value: addDays(today(port), -400) }] });
    return { lines, people: byId(lines.length === 0 ? [] : await port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set(lines.map((l) => l["payer_id"]))] }] })) };
  }, [port]);
  const list = read.status !== "ready" || !enough(find) ? [] : read.value.lines.filter((l) => finds(find, nameOf(read.value.people, l["payer_id"]))).slice(0, 10);
  const typing = useTyping();
  const charge = took.trim() === "" ? 0 : typing.read(took);
  const save = () => {
    if (line === null || charge === null) return;
    void saving.run(async () => {
      await giveBack(port, club, { line, reason, on, took: charge, next: "later", words: t("mo.back.words", { d: f.dayYear(on) }) });
      changed();
      goStaff("returned", String(line["id"]));
    });
  };
  if (line === null)
    return (
      <Sheet title={t("mo.back.byHand")} onClose={onClose}>
        <TextField type="search" label={t("mo.hand.who")} value={find} onChange={(e) => setFind(e.target.value)} hint={t("mo.hand.whoHint")} />
        <ul className="mo-rows">{list.map((l) => <li key={String(l["id"])}><span className="grow"><b><bdi>{nameOf((read as { value: { people: Map<string, Row> } }).value.people, l["payer_id"])}</bdi></b><br /><span className="mut">{t("mo.hand.debited", { d: f.dayYear(day(l["due_on"])!) })}</span></span><Sum of={l["amount"]} /><Btn onClick={() => setLine(l)}>{t("mo.find.this")}</Btn></li>)}</ul>
        {enough(find) && list.length === 0 && read.status === "ready" ? <p className="mut">{t("mo.hand.none")}</p> : null}
      </Sheet>
    );
  return (
    <Sheet title={t("mo.hand.title", { m: f.money(num(line["amount"]) ?? 0) })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.hand.save")}</Btn><Btn kind="quiet" onClick={() => setLine(null)}>{t("common.back")}</Btn></div>}>
      <SelectField label={t("mo.hand.why")} value={reason} options={REASONS.map((r) => ({ value: r, label: t(reasonKey(reasonOf(r))) }))} onChange={(e) => setReason(e.target.value)} />
      <TextField type="date" label={t("mo.back.on")} value={on} max={today(port)} onChange={(e) => setOn(e.target.value)} />
      <TextField label={t("mo.back.bankTook")} inputMode="decimal" mono value={took} placeholder={(3.5).toLocaleString(locale, { minimumFractionDigits: 2 })} onChange={(e) => setTook(e.target.value)} error={charge === null ? typing.wrong(took) : null} />
      <p>{t("mo.hand.then", { m: f.money(chargeOn(club, charge ?? 0) / 100) })}</p>
      <Note icon="mail">{t("mo.hand.mail")}</Note>
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
