/** What the treasurer does with one bill that was told: take a payment, put it right with a second line, cancel it with a reason. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Say, SelectField, Segments, TextField } from "../../components/ui.tsx";
import { num, yes, type Row } from "../../data/rows.ts";
import { correction } from "../../fees/index.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { cancelBill, cents, correct, pay } from "../../staff/ports/money.ts";
import { newKey, type StaffPort } from "../../staff/port.ts";
import { changed, tell } from "../../staff/state.ts";
import { centsIn } from "./CheckRun.tsx";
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
function PaySheet({ port, bill, who, onClose }: One) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [key] = useState(newKey);
  const accounts = useRows(() => port.rows("accounts"), [port]);
  const [sum, setSum] = useState(typed(cents(bill["balance"]) / 100, locale));
  const [account, setAccount] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const list = accounts.status === "ready" ? accounts.value.filter((a) => yes(a["active"]) && a["kind"] !== "provider") : [];
  const into = list.find((a) => String(a["id"]) === account) ?? list[0];
  const amount = centsIn(sum);
  const good = amount !== null && amount > 0;
  const save = () => {
    setTried(true);
    if (!good || into === undefined) return;
    void saving.run(async () => {
      await pay(port, String(bill["id"]), (amount / 100).toFixed(2), into["kind"] === "cash_box" ? "till" : "bank", String(into["id"]), key);
      changed();
      tell(t("mo.act.paidDone", { m: f.money(amount / 100), who }));
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.act.paidTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.act.paidSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.act.paidSub")}</p>
      <TextField label={t("mo.sum")} mono inputMode="decimal" value={sum} onChange={(e) => setSum(e.target.value)} error={tried && !good ? t("mo.price.noSum") : null} />
      {accounts.status === "ready" && list.length === 0 ? <Say tone="warn" icon="circle-alert">{t("mo.noAccount")}</Say> : <SelectField label={t("mo.act.into")} value={String(into?.["id"] ?? "")} options={list.map((a) => ({ value: String(a["id"]), label: String(a["name"]) }))} onChange={(e) => setAccount(e.target.value)} />}
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
function CorrectSheet({ port, bill, who, onClose }: One) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [way, setWay] = useState<"less" | "more">("less");
  const [sum, setSum] = useState("");
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const typedSum = centsIn(sum);
  const amount = typedSum === null ? 0 : way === "less" ? -typedSum : typedSum;
  const now = correction({ total: cents(bill["total"]), paid: cents(bill["total"]) - cents(bill["balance"]), inFile: false }, amount, why);
  const wrong = now.state === "refused" ? now.why : null;
  const save = () => {
    setTried(true);
    if (now.state !== "ready") return;
    void saving.run(async () => {
      await correct(port, { bill: String(bill["id"]), amount, text: now.line.text });
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.act.correctTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.act.correctSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <p>{t("mo.act.correctSub")}</p>
      <Segments label={t("mo.act.way")} value={way} onPick={setWay} list={[{ value: "less", label: t("mo.act.less") }, { value: "more", label: t("mo.act.more") }]} />
      <TextField label={t("mo.sum")} mono inputMode="decimal" value={sum} onChange={(e) => setSum(e.target.value)} error={tried && (wrong === "no_amount" || wrong === "more_than_billed") ? t(wrong === "no_amount" ? "mo.price.noSum" : "mo.act.tooMuch", { m: f.money(cents(bill["total"]) / 100) }) : null} />
      <TextField label={t("mo.price.why")} hint={t("mo.act.whyHint")} maxLength={160} value={why} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("mo.price.noWhy") : null} />
      {now.state === "ready" ? <p>{t(now.credit > 0 ? "mo.act.credit" : "mo.act.left", { m: f.money((now.credit > 0 ? now.credit : now.open) / 100) })}</p> : null}
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
function CancelSheet({ port, bill, who, onClose }: One) {
  const { t } = useI18n();
  const saving = useSaving();
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (why.trim() === "") return;
    void saving.run(async () => {
      await cancelBill(port, String(bill["id"]), why.trim());
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("mo.act.cancelTitle", { who })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("mo.act.cancelSave")}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.back")}</Btn></div>}>
      <p>{t("mo.act.cancelSub")}</p>
      <TextField label={t("mo.price.why")} maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("mo.price.noWhy") : null} />
      <Failed saving={saving} onRetry={save} />
    </Sheet>
  );
}
