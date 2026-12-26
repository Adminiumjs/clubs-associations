/** A gift that goes back. While it stands on a receipt, that receipt is taken back first: nobody may keep paper for money they have again. */
import { useState } from "react";

import { Facts, Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Empty, Say, SelectField, TextField } from "../../components/ui.tsx";
import { idOf } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { accountOfGift, inHand } from "../../staff/ports/accounts.ts";
import { returnGift, withdraw, type Gifts } from "../../staff/ports/book.ts";
import { changed, tell } from "../../staff/state.ts";
import { MoneyPage } from "../money/parts.tsx";
import { takenBackBy } from "./logic/entries.ts";
import { MOVED } from "./logic/missing.ts";
import { numberOf } from "./logic/receipts.ts";
import { dateOf, giverOf, sumOf, toGifts } from "./GiftNew.tsx";
import { receiptsOf } from "./Gifts.tsx";
import { Amt } from "./parts.tsx";

export function ReturnGift({ port, all, id }: { port: StaffPort; all: Gifts; id: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const gift = all.gifts.find((g) => String(g["id"]) === id);
  const [on, setOn] = useState(all.today);
  const [why, setWhy] = useState("");
  const [out, setOut] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  if (gift === undefined || gift["state"] === "returned") return <MoneyPage title={t("gf.back")} shown onBack={toGifts}><Empty>{t("gf.back.done")}</Empty></MoneyPage>;
  const live = receiptsOf(all, id).find((r) => r["state"] !== "withdrawn");
  const more = live === undefined ? 0 : all.lines.filter((l) => idOf(l["receipt_id"]) === String(live["id"])).length;
  // The bank's list may have brought the same money already: then that line stands for it, and Adminium writes no other.
  const listed = all.entries.find((e) => e.bankLineId !== null && e.from === null && e.correctsId === null && e.cents === -sumOf(gift) && e.day >= dateOf(gift) && takenBackBy(all.entries, e.id) === null);
  const bad = !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > all.today || on < dateOf(gift);
  const at = listed?.day ?? on;
  const moved = MOVED.includes(String(gift["way"]));
  const from = moved && listed === undefined ? inHand(all.accounts) : [];
  const account = out ?? idOf(gift["account_id"]) ?? accountOfGift(all.accounts, all.settings, String(gift["way"]));
  const save = () => {
    setTried(true);
    if (why.trim() === "" || (listed === undefined && bad)) return;
    void saving.run(async () => {
      if (live !== undefined) await withdraw(port, String(live["id"]), why.trim());
      await returnGift(port, id, at, listed ?? null, from.length === 0 || account === null ? undefined : account);
      tell(t("gf.back.saved"));
      changed();
      toGifts();
    });
  };
  return (
    <MoneyPage title={t("gf.back.of", { who: giverOf(all, gift) })} shown onBack={toGifts} side={<Facts rows={[[t("gf.h.gift"), <b key="s"><Amt of={sumOf(gift)} /></b>], [t("bk.h.day"), f.day(dateOf(gift))]]} />}
      act={<Next icon="undo-2" busy={saving.busy} line={t(live !== undefined ? "gf.back.lineReceipt" : moved ? "gf.back.line" : "gf.new.noMoney")} onPress={save}>{t("gf.back.go")}</Next>}>
      <Failed saving={saving} onRetry={save} />
      {live === undefined ? null : <Say tone="warn" icon="triangle-alert" title={t("gf.back.receipt", { n: numberOf(live, all.today) })}>{t(more > 1 ? "gf.back.receiptMore" : "gf.back.receiptSub", { n: more })}</Say>}
      <div className="col bk-form">
        {listed === undefined ? <TextField label={t("gf.back.on")} type="date" min={dateOf(gift)} max={all.today} value={on} onChange={(e) => setOn(e.target.value)} error={bad ? t("bk.day.ahead") : undefined} /> : <Say tone="info" icon="landmark" title={t("gf.back.listed", { d: f.day(listed.day) })}>{t("gf.back.listedSub")}</Say>}
        {from.length < 2 ? null : <SelectField label={t("gf.back.from")} value={account ?? ""} options={from.map((a) => ({ value: String(a["id"]), label: String(a["name"]) }))} onChange={(e) => setOut(e.target.value)} />}
        <TextField label={t("bk.fix.why")} value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("bk.fix.whyNone") : undefined} />
        <p className="mut">{t("gf.back.money")}</p>
      </div>
    </MoneyPage>
  );
}
