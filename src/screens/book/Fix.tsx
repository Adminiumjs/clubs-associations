/** A line that is wrong. It stays as it is: one line takes it back and says why, and the right one comes after it. */
import { useState } from "react";

import { Day, Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, Empty, Icon, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { idOf, str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { changeInPlace, dayOfRight, putRight, type Book } from "../../staff/ports/book.ts";
import { changed, tell } from "../../staff/state.ts";
import { MoneyPage, Sect } from "../money/parts.tsx";
import { isShut } from "./logic/closing.ts";
import { monthOf, rootOf, takenBackBy } from "./logic/entries.ts";
import { offered } from "./logic/guess.ts";
import { Amt, Categories, nameOfRow, SumField, titleOf, To, useSums } from "./parts.tsx";
import { back } from "./WriteDown.tsx";

export function Fix({ port, book, id }: { port: StaffPort; book: Book; id: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const { m, read, typed } = useSums();
  const saving = useSaving();
  const wrong = book.entries.find((e) => e.id === id);
  const [category, setCategory] = useState(wrong?.categoryId ?? null);
  const [sum, setSum] = useState(wrong === undefined ? "" : typed(Math.abs(wrong.cents)));
  const [account, setAccount] = useState(wrong?.accountId ?? "");
  const [text, setText] = useState(wrong?.text ?? "");
  const [gone, setGone] = useState(false);
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  if (wrong === undefined) return <MoneyPage title={t("bk.fix.title")} shown onBack={back}><Empty>{t("bk.fix.none")}</Empty></MoneyPage>;
  const taken = takenBackBy(book.entries, id);
  const at = dayOfRight(book);
  const title = titleOf(t, book, wrong);
  // The sum of a payment, a file or a gift is that row's: it is put right there, and the book follows by itself.
  const own = wrong.from === null && wrong.betweenKey === null;
  const listed = wrong.bankLineId !== null;
  const shut = isShut(wrong.day, book.shut) || book.year["state"] === "closed";
  const cents = read(sum);
  const amount = own && !listed && cents !== null ? Math.sign(wrong.cents || 1) * cents : wrong.cents;
  const only = !gone && amount === wrong.cents && account === (wrong.accountId ?? "");
  const same = only && category === wrong.categoryId && text.trim() === (wrong.text ?? "");
  // While its month is open, another category or other words are no second line's business.
  const inPlace = only && !shut;
  const save = () => {
    setTried(true);
    if (cents === null || category === null || (same && !gone) || (!inPlace && (why.trim() === "" || at === null))) return;
    void saving.run(async () => {
      if (inPlace) await changeInPlace(port, id, { category, ...(text.trim() === (wrong.text ?? "") ? {} : { text: text.trim() }) });
      else await putRight(port, book, wrong, gone ? null : { cents: amount, accountId: account, categoryId: category, text: text.trim() || title }, why.trim());
      tell(t(inPlace ? "bk.fix.changed" : "bk.fix.done"));
      changed();
      back();
    });
  };
  const accounts = book.accounts.filter((a) => (yes(a["active"] ?? true) && a["kind"] !== "provider") || String(a["id"]) === wrong.accountId);
  const heads = <thead><tr><th scope="col">{t("bk.h.day")}</th><th scope="col">{t("bk.h.what")}</th><th scope="col">{t("bk.h.category")}</th><th scope="col" className="end">{t("bk.h.sum")}</th></tr></thead>;
  if (taken !== null || wrong.correctsId !== null)
    return (
      <MoneyPage title={t("bk.fix.title")} shown onBack={back} side={<To view="book" wide>{t("nav.book")}</To>}>
        <Say tone="info" icon="circle-help" title={t(taken !== null ? "bk.fix.already" : "bk.fix.isOne", taken === null ? { d: f.day(rootOf(new Map(book.entries.map((e) => [e.id, e])), wrong).day) } : { d: f.day(taken.day), why: taken.text ?? "" })} />
      </MoneyPage>
    );
  const moved = at !== null && idOf(at.year["id"]) !== idOf(book.year["id"]);
  return (
    <MoneyPage title={t("bk.fix.title")} shown onBack={back} act={<Next icon="check" busy={saving.busy} line={t(inPlace ? "bk.fix.open" : gone ? "bk.fix.balanceGone" : amount === wrong.cents && account === wrong.accountId ? "bk.fix.balance" : "bk.fix.balanceMoves", { m: f.month(wrong.day) })} onPress={save}>{t(inPlace ? "bk.fix.change" : gone ? "bk.fix.goBack" : "bk.fix.go")}</Next>}>
      <Failed saving={saving} onRetry={save} />
      {at === null && !inPlace ? <Say tone="danger" icon="circle-alert" title={t("bk.fix.noYear")} /> : null}
      <Sect title={t(inPlace ? "bk.fix.isNow" : "bk.fix.stays")}>
        <table className="tbl mo-tbl bk-list">{heads}<tbody><tr><td><Day>{f.dayYear(wrong.day)}</Day></td><td className="wide"><b><bdi>{title}</bdi></b></td><td>{nameOfRow(book.categories, wrong.categoryId)}</td><td className="end up"><Amt of={wrong.cents} /></td></tr></tbody></table>
        {shut ? <p className="row" style={{ paddingTop: 10, gap: 8 }}><Icon name="lock" size={20} /><span>{book.year["state"] === "closed" ? t("bk.fix.yearShut", { year: str(book.year["name"]) ?? "" }) : t("bk.fix.monthShut", { m: f.month(`${monthOf(wrong.day)}-01`) })}</span></p> : null}
      </Sect>
      <Sect title={t("bk.fix.right")}>
        <div className="col bk-form rule" style={{ paddingTop: 14 }}>
          {own ? <Tick on={gone} onChange={setGone} label={t("bk.fix.never")} sub={t("bk.fix.neverSub")} /> : <p>{t(wrong.from === null ? "bk.fix.move" : "bk.fix.source")}</p>}
          {gone ? null : (
            <>
              <Categories label={t("bk.h.category")} list={offered(book.categories, wrong.cents)} value={category} onPick={setCategory} />
              {!own || listed ? null : <div className="bk-two"><SumField label={t("bk.h.sum")} value={sum} onValue={setSum} tried={tried} /><SelectField label={t(wrong.cents > 0 ? "bk.write.to" : "bk.write.from")} value={account} onChange={(e) => setAccount(e.target.value)} options={accounts.map((a) => ({ value: String(a["id"]), label: str(a["name"]) ?? "" }))} /></div>}
              {own ? <TextField label={t("bk.write.what")} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} /> : null}
              {listed ? <p className="mut">{t("bk.fix.listed")}</p> : null}
            </>
          )}
        </div>
      </Sect>
      {inPlace ? null : (
        <Sect title={t(gone ? "bk.fix.one" : "bk.fix.two")}>
          <table className="tbl mo-tbl bk-list">{heads}<tbody>
            {[{ k: "a", what: t("bk.fix.back"), c: wrong.categoryId, s: -wrong.cents }, ...(gone ? [] : [{ k: "b", what: text.trim() || title, c: category, s: amount }])].map((r) => (
              <tr key={r.k}><td><Day>{at === null ? "–" : f.day(at.day)}</Day></td><td className="wide"><b><bdi>{r.what}</bdi></b><br /><span className="mut">{t("bk.fix.belongs", { d: f.day(wrong.day) })}</span></td><td>{nameOfRow(book.categories, r.c)}</td><td className="end up"><Amt of={r.s} /></td></tr>
            ))}
          </tbody></table>
          {moved ? <p style={{ paddingTop: 10 }}>{t("bk.fix.nextYear", { year: str(at.year["name"]) ?? "" })}</p> : null}
        </Sect>
      )}
      {inPlace ? null : <TextField label={t("bk.fix.why")} value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} error={tried && why.trim() === "" ? t("bk.fix.whyNone") : undefined} />}
      {tried && same && !gone ? <p className="err" role="alert">{t("bk.fix.same")}</p> : null}
      {inPlace ? null : <p className="sm mut">{t("bk.fix.sum", { m: m(wrong.cents), no: wrong.no })}</p>}
      <div><Btn kind="quiet" onClick={back}>{t("common.cancel")}</Btn></div>
    </MoneyPage>
  );
}
