/** The cash box, counted once a day as one sum. Fees somebody paid into it are lines of their own already and are taken off. */
import { useRef, useState } from "react";

import { Facts, Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Empty, Say, SelectField, TextField } from "../../components/ui.tsx";
import { idOf, str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { heldOn, lastNumber, writeDown, type Book } from "../../staff/ports/book.ts";
import { changed, tell } from "../../staff/state.ts";
import { Head, MoneyPage, Sect } from "../money/parts.tsx";
import { countOf } from "./logic/count.ts";
import { offered } from "./logic/guess.ts";
import { Amt, Categories, nameOfPerson, sized, SumField, sumOr0, To, useSums } from "./parts.tsx";
import { back, dayFault, limits } from "./WriteDown.tsx";

export function Count({ port, book }: { port: StaffPort; book: Book }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const { m, read } = useSums();
  const saving = useSaving();
  const boxes = book.accounts.filter((a) => a["kind"] === "cash_box" && yes(a["active"] ?? true));
  const [box, setBox] = useState(String(boxes[0]?.["id"] ?? ""));
  const [on, setOn] = useState(limits(book).max);
  const [sum, setSum] = useState("");
  const [what, setWhat] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const above = useRef<number | null>(null);
  if (!yes(book.settings["cash_box_on"]) || boxes.length === 0)
    return <MoneyPage title={t("bk.count")} shown onBack={back}><Empty act={<To view="book" rest="places" icon="settings">{t("bk.places")}</To>}>{t("bk.count.off")}</Empty></MoneyPage>;
  const counted = sumOr0(sum, read);
  const at = countOf(book.entries, box, on, counted ?? 0, heldOn(book, on).get(box) ?? 0);
  const fault = dayFault(t, book, on, f.date, f.month) ?? (at.done === null ? null : t("bk.count.twice", { d: f.day(on) }));
  const less = at.fresh < 0;
  const paid = at.fees.map((e) => nameOfPerson(book, book.sources.payments?.find((p) => String(p["id"]) === e.from?.id)?.["payer_id"])).filter((x) => x !== null);
  const save = () => {
    setTried(true);
    if (counted === null || counted < 0 || fault !== null || what.trim() === "" || (category === null && at.fresh !== 0)) return;
    void saving.run(async () => {
      above.current ??= await lastNumber(port);
      await writeDown(port, book, { day: on, cents: at.fresh, accountId: box, categoryId: category ?? idOf(book.settings["dues_category_id"])!, text: what.trim(), countDay: on }, above.current);
      tell(t("bk.write.done"));
      changed();
      back();
    });
  };
  return (
    <MoneyPage title={t("bk.count")} onBack={back} side={<Facts rows={[[t("bk.count.before"), <b key="a"><Amt of={at.before} /></b>], [t("bk.count.now"), <b key="b" className={at.now < 0 ? "bad" : undefined}><Amt of={at.now} /></b>]]} />}
      act={<Next icon="check" busy={saving.busy} line={t("bk.count.once")} onPress={save}>{t("bk.write.go")}</Next>}>
      <Head name={t(on === book.today ? "bk.count.title" : "bk.count.titleDay", { d: f.day(on) })} no={m(counted ?? 0)} hollow={counted === null} size={sized(m(counted ?? 0), 140)}>{f.day(on)}{what.trim() === "" ? null : <>{comma}<bdi>{what.trim()}</bdi></>}</Head>
      <Failed saving={saving} onRetry={save} />
      <div className="col bk-form">
        {boxes.length < 2 ? null : <SelectField label={t("bk.count.which")} value={box} onChange={(e) => setBox(e.target.value)} options={boxes.map((b) => ({ value: String(b["id"]), label: str(b["name"]) ?? "" }))} />}
        <SumField label={t("bk.count.ask")} hint={t("bk.count.hint")} value={sum} onValue={setSum} tried={tried} empty />
        <div className="bk-two">
          <TextField label={t("bk.count.what")} value={what} maxLength={200} onChange={(e) => setWhat(e.target.value)} error={tried && what.trim() === "" ? t("bk.write.whatNone") : undefined} />
          <TextField label={t("bk.h.day")} type="date" value={on} {...limits(book)} onChange={(e) => setOn(e.target.value)} error={fault ?? undefined} />
        </div>
        <Categories label={t("bk.h.category")} list={offered(book.categories, 1)} value={category} onPick={setCategory} />
        {tried && category === null && at.fresh !== 0 ? <p className="err" role="alert">{t("bk.write.noCategory")}</p> : null}
      </div>
      <Sect>
        <table className="tbl bk-sums"><tbody>
          <tr><td>{t("bk.count.counted")}</td><td className="end"><Amt of={counted ?? 0} /></td></tr>
          {at.fees.length === 0 ? null : <tr><td>{t("bk.count.fees")}<br /><span className="mut">{paid.length === 0 ? null : t("bk.count.paid", { who: paid.join(comma), n: paid.length })}</span></td><td className="end"><Amt of={-at.paid} /></td></tr>}
          <tr><td><b>{what.trim() === "" ? t("bk.count.new") : t("bk.count.newOf", { what: what.trim() })}</b></td><td className="end"><b className={less ? "bad" : undefined}><Amt of={at.fresh} /></b></td></tr>
        </tbody></table>
      </Sect>
      {less && counted !== null ? <Say tone="warn" icon="triangle-alert" title={t("bk.count.less", { m: m(-at.fresh) })}>{t("bk.count.lessSub")}</Say> : null}
    </MoneyPage>
  );
}
