/** What the treasurer does with one bill that was told: take a payment, put it right with a second line, cancel it with a reason. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import { NextTo } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { useTyping } from "../../components/sums.ts";
import { Btn, Say, SelectField, Segments, TextField } from "../../components/ui.tsx";
import { num, yes, type Row } from "../../data/rows.ts";
import { correction } from "../../fees/index.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { cancelBill, cents, correct, pay, TakenOtherwise } from "../../staff/ports/money.ts";
import { newKey, today, type StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { useRows } from "./parts.tsx";

type Act = "pay" | "correct" | "cancel";
export function BillActs({ port, bill, who }: { port: StaffPort; bill: Row; who: string }) {
  const { t } = useI18n();
  const [act, setAct] = useState<Act | null>(null);
  if (bill["state"] !== "announced" || !port.me().can("dues", "create")) return null;
  const inFile = (num(bill["in_file"]) ?? 0) > 0;
  const close = () => setAct(null);
  return (
    <>
      {inFile ? <p className="mut">{t("mo.act.inFile")}</p> : (
        <div className="row wrap" style={{ gap: 8 }}>
          {cents(bill["balance"]) > 0 ? <Btn onClick={() => setAct("pay")}>{t("mo.act.paid")}</Btn> : null}
          <Btn onClick={() => setAct("correct")}>{t("mo.act.correct")}</Btn>
          <Btn kind="quiet" onClick={() => setAct("cancel")}>{t("mo.act.cancel")}</Btn>
        </div>
      )}
      {act === "pay" ? <PaySheet port={port} bill={bill} who={who} onClose={close} /> : null}
      {act === "correct" ? <CorrectSheet port={port} bill={bill} who={who} onClose={close} /> : null}
      {act === "cancel" ? <CancelSheet port={port} bill={bill} who={who} onClose={close} /> : null}
    </>
  );
}
interface One { port: StaffPort; bill: Row; who: string; onClose: () => void }
/** What went wrong with the press; and, where the first one had been taken after all and said something else, what stands there now. */
function Wrong({ saving, onRetry, onClose }: { saving: ReturnType<typeof useSaving>; onRetry: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  if (!(saving.error instanceof TakenOtherwise)) return <Failed saving={saving} onRetry={onRetry} />;
  return <Say tone="warn" icon="circle-alert" title={t("mo.act.firstTaken", { m: f.money(num(saving.error.row["amount"]) ?? 0) })} act={<Btn onClick={() => { changed(); onClose(); }}>{t("mo.act.seeBill")}</Btn>}>{t("mo.act.firstTakenSub")}</Say>;
}
function PaySheet({ port, bill, who, onClose }: One) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [key] = useState(newKey);
  const accounts = useRows(() => port.rows("accounts"), [port]);
  const [sum, setSum] = useState(typed(cents(bill["balance"]) / 100, locale));
  const [account, setAccount] = useState<string | null>(null);
  const [on, setOn] = useState(today(port));
  const [tried, setTried] = useState(false);
  const typing = useTyping();
  const list = accounts.status === "ready" ? accounts.value.filter((a) => yes(a["active"]) && a["kind"] !== "provider") : [];
  const into = list.find((a) => String(a["id"]) === account) ?? list[0];
  const amount = typing.read(sum);
  const good = amount !== null && amount > 0;
  // Cash of the old year, put down in the new one, is money of the old year.
  const dayWrong = !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today(port);
  const save = () => {
    setTried(true);
    if (!good || dayWrong || into === undefined) return;
    void saving.run(async () => {
      await pay(port, String(bill["id"]), (amount / 100).toFixed(2), into["kind"] === "cash_box" ? "till" : "bank", String(into["id"]), key, on);
      changed();
      tell(t("mo.act.paidDone", { m: f.money(amount / 100), who }));
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.act.paidTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.act.paidSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.act.paidSub")}</p>
      <TextField label={t("mo.sum")} mono inputMode="decimal" value={sum} onChange={(e) => setSum(e.target.value)} error={tried && !good ? (typing.asks(sum) ?? t("mo.price.noSum")) : null} />
      <TextField type="date" label={t("mo.act.on")} max={today(port)} value={on} onChange={(e) => setOn(e.target.value)} error={dayWrong && (tried || on !== "") ? t("bk.day.ahead") : null} />
      {accounts.status === "ready" && list.length === 0 ? <Say tone="warn" icon="circle-alert">{t("mo.noAccount")}</Say> : <SelectField label={t("mo.act.into")} value={String(into?.["id"] ?? "")} options={list.map((a) => ({ value: String(a["id"]), label: String(a["name"]) }))} onChange={(e) => setAccount(e.target.value)} />}
      <Wrong saving={saving} onRetry={save} onClose={onClose} />
    </Sheet>
  );
}
function CorrectSheet({ port, bill, who, onClose }: One) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [key] = useState(newKey);
  const typing = useTyping();
  const [way, setWay] = useState<"less" | "more">("less");
  const [sum, setSum] = useState("");
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const typedSum = typing.read(sum);
  const amount = typedSum === null ? 0 : way === "less" ? -typedSum : typedSum;
  const now = correction({ total: cents(bill["total"]), paid: cents(bill["total"]) - cents(bill["balance"]), inFile: false }, amount, why);
  const wrong = now.state === "refused" ? now.why : null;
  const save = () => {
    setTried(true);
    if (now.state !== "ready") return;
    void saving.run(async () => {
      await correct(port, { bill: String(bill["id"]), amount, text: now.line.text }, key);
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.act.correctTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.act.correctSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.act.correctSub")}</p>
      <Segments label={t("mo.act.way")} value={way} onPick={setWay} list={[{ value: "less", label: t("mo.act.less") }, { value: "more", label: t("mo.act.more") }]} />
      <TextField label={t("mo.sum")} mono inputMode="decimal" value={sum} onChange={(e) => setSum(e.target.value)} error={tried && (wrong === "no_amount" || wrong === "more_than_billed") ? (typing.asks(sum) ?? t(wrong === "no_amount" ? "mo.price.noSum" : "mo.act.tooMuch", { m: f.money(cents(bill["total"]) / 100) })) : null} />
      <TextField label={t("mo.price.why")} hint={t("mo.act.whyHint")} maxLength={160} value={why} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("mo.price.noWhy") : null} />
      {now.state === "ready" && amount > 0 && bill["way"] === "debit" && num(bill["noticed_sum"]) !== null ? <p>{t("mo.act.moreTold", { a: f.money(num(bill["noticed_sum"])!) })}</p> : null}
      {now.state === "ready" ? <p>{t(now.credit > 0 ? "mo.act.credit" : "mo.act.left", { m: f.money((now.credit > 0 ? now.credit : now.open) / 100) })}</p> : null}
      <Wrong saving={saving} onRetry={save} onClose={onClose} />
    </Sheet>
  );
}
/** What came in for a bill and was not given back. A bill that holds money is not cancelled: nobody would find that money again. */
const heldOn = (bill: Row): number => cents(bill["total"]) - cents(bill["balance"]);
function CancelSheet({ port, bill, who, onClose }: One) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [key] = useState(newKey);
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const [held, total] = [heldOn(bill), cents(bill["total"])];
  const save = () => {
    setTried(true);
    if (why.trim() === "") return;
    void saving.run(async () => {
      if (held > 0) await correct(port, { bill: String(bill["id"]), amount: -total, text: why.trim() }, key);
      else await cancelBill(port, String(bill["id"]), why.trim());
      changed();
      onClose();
    });
  };
  const page = t("nav.behind");
  const back = <Btn kind="quiet" onClick={onClose}>{t("common.back")}</Btn>;
  if (held > 0 && total <= 0)
    return (
      <Sheet title={t("mo.act.cancelTitle", { who })} onClose={onClose} foot={<div className="row wrap">{back}</div>}>
        <p><b>{t("mo.act.cancelPaid", { m: f.money(held / 100) })}</b></p>
        <NextTo href={hrefOf("behind")} onGo={() => goStaff("behind")} line={t("mo.act.cancelCredit", { page })}>{page}</NextTo>
      </Sheet>
    );
  return (
    <Sheet title={t("mo.act.cancelTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t(held > 0 ? "mo.act.toNothing" : "mo.act.cancelSave")}</Btn>{back}</div>}>
      {held > 0 ? <><p><b>{t("mo.act.cancelPaid", { m: f.money(held / 100) })}</b></p><p>{t("mo.act.cancelPaidSub", { page })}</p></> : <p>{t("mo.act.cancelSub")}</p>}
      <TextField label={t("mo.price.why")} {...(held > 0 ? { hint: t("mo.act.whyHint") } : {})} maxLength={held > 0 ? 160 : 200} value={why} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("mo.price.noWhy") : null} />
      <Wrong saving={saving} onRetry={save} onClose={onClose} />
    </Sheet>
  );
}
