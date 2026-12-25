/** The accounts the club has, and the categories its money goes under: each belongs to one of the four areas of the year sheet. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Chip, Choose, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { keepCash, saveAccount, saveCategory, usualCategories, type Book } from "../../staff/ports/book.ts";
import { changed, tell } from "../../staff/state.ts";
import { MoneyPage, Note, Sect } from "../money/parts.tsx";
import { AREAS, BETWEEN } from "./logic/entries.ts";
import { positionOf } from "./logic/missing.ts";
import { areaName } from "./papers.tsx";
import { back } from "./WriteDown.tsx";

/** What most clubs have, beside the fees and the gifts. */
export const USUAL = [
  ["grants", "purpose", "in"], ["trainers", "purpose", "out"], ["halls", "purpose", "out"], ["associations", "purpose", "out"], ["referees", "purpose", "out"], ["gear", "purpose", "out"], ["office", "purpose", "out"], ["charges", "purpose", "out"],
  ["interest", "assets", "in"], ["rent", "assets", "in"], ["repairs", "assets", "out"], ["entry", "purpose_business", "in"], ["prizes", "purpose_business", "out"], ["parties", "taxable_business", "in"], ["adverts", "taxable_business", "in"], ["goods", "taxable_business", "out"],
] as const;
type Open = { is: "account" | "category"; row: Row | null } | null;
export function Places({ port, book }: { port: StaffPort; book: Book }) {
  const { t, comma } = useI18n();
  const saving = useSaving();
  const [open, setOpen] = useState<Open>(null);
  const may = port.me().can("categories", "create");
  const write = (work: () => Promise<unknown>, said: string) => void saving.run(async () => {
    await work();
    setOpen(null);
    tell(said);
    changed();
  });
  const cash = yes(book.settings["cash_box_on"]);
  const wayOf = (c: Row) => t(c["way"] === "in" ? "bk.way.in" : c["way"] === "out" ? "bk.way.out" : "bk.way.both");
  const kindOf = (a: Row) => t(a["kind"] === "bank" ? "bk.acc.bank" : a["kind"] === "cash_box" ? "bk.acc.box" : "bk.acc.provider");
  const byArea = [...AREAS, BETWEEN].map((area) => ({ area, list: book.categories.filter((c) => c["area"] === area).sort((a, b) => positionOf(a) - positionOf(b)) })).filter((x) => x.list.length > 0);
  return (
    <MoneyPage title={t("bk.places")} shown onBack={back}>
      <Failed saving={saving} />
      <Sect title={t("bk.accounts.all")} {...(may ? { right: <Btn icon="plus" onClick={() => setOpen({ is: "account", row: null })}>{t("bk.acc.add")}</Btn> } : {})}>
        <ul className="rule bk-plain">
          {book.accounts.map((a) => <li key={String(a["id"])} className="row wrap"><span className="grow"><b><bdi>{str(a["name"])}</bdi></b><br /><span className="mut">{kindOf(a)}{str(a["iban_last4"]) === null ? null : <>{comma}<bdi className="m">…{str(a["iban_last4"])}</bdi></>}</span></span>{yes(a["active"] ?? true) ? null : <Chip icon="minus">{t("bk.unused")}</Chip>}{may ? <Btn icon="pencil" onClick={() => setOpen({ is: "account", row: a })}>{t("bk.change")}</Btn> : null}</li>)}
        </ul>
        {port.me().can("settings", "update") ? <div style={{ paddingTop: 14 }}><Tick on={cash} onChange={(on) => write(() => keepCash(port, book, on, t("bk.acc.box")), t("bk.places.saved"))} label={t("bk.cash")} sub={t("bk.cash.sub")} /></div> : null}
      </Sect>
      <Sect title={t("bk.cats")} {...(may ? { right: <Btn icon="plus" onClick={() => setOpen({ is: "category", row: null })}>{t("bk.cat.add")}</Btn> } : {})}>
        <p style={{ marginBottom: 14 }}>{t("bk.cats.sub")}</p>
        {byArea.map(({ area, list }) => (
          <div key={area} style={{ marginBottom: 22 }}>
            <h3 style={{ marginBottom: 8 }}>{areaName(t, area)}</h3>
            <ul className="rule bk-plain">{list.map((c) => <li key={String(c["id"])} className="row wrap"><b className="grow"><bdi>{str(c["name"])}</bdi></b><span className="mut">{wayOf(c)}{str(c["code"]) === null ? null : `${comma}${str(c["code"])!}`}</span>{yes(c["active"] ?? true) ? null : <Chip icon="minus">{t("bk.unused")}</Chip>}{may && area !== BETWEEN ? <Btn icon="pencil" onClick={() => setOpen({ is: "category", row: c })}>{t("bk.change")}</Btn> : null}</li>)}</ul>
          </div>
        ))}
        {may ? <div className="col" style={{ gap: 10, alignItems: "flex-start" }}><Btn icon="list" busy={saving.busy} onClick={() => write(() => usualCategories(port, USUAL.map(([key, area, way]) => ({ name: t(`bk.usual.${key}`), area, way }))), t("bk.places.saved"))}>{t("bk.usual")}</Btn><p className="hint">{t("bk.usual.sub")}</p></div> : null}
      </Sect>
      <Note icon="circle-help">{t("yr.noAdvice")}</Note>
      {open?.is === "account" ? <AccountSheet row={open.row} busy={saving.busy} failed={<Failed saving={saving} />} main={idOf(book.main?.["id"])} onClose={() => setOpen(null)} onSave={(patch) => write(() => saveAccount(port, idOf(open.row?.["id"]), patch), t("bk.places.saved"))} /> : null}
      {open?.is === "category" ? <CategorySheet row={open.row} used={open.row !== null && book.entries.some((e) => e.categoryId === String(open.row!["id"]))} next={Math.max(0, ...book.categories.filter((c) => c["area"] !== BETWEEN).map(positionOf)) + 1} busy={saving.busy} failed={<Failed saving={saving} />} onClose={() => setOpen(null)} onSave={(patch) => write(() => saveCategory(port, idOf(open.row?.["id"]), patch), t("bk.places.saved"))} /> : null}
    </MoneyPage>
  );
}
interface SheetProps { row: Row | null; busy: boolean; failed: React.ReactNode; onSave: (patch: Row) => void; onClose: () => void }
function AccountSheet({ row, busy, failed, main, onSave, onClose }: SheetProps & { main: string | null }) {
  const { t } = useI18n();
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [kind, setKind] = useState(str(row?.["kind"]) ?? "bank");
  const [last, setLast] = useState(str(row?.["iban_last4"]) ?? "");
  const [active, setActive] = useState(row === null || yes(row["active"] ?? true));
  const [tried, setTried] = useState(false);
  const four = last.trim() === "" || /^[0-9A-Za-z]{4}$/.test(last.trim());
  const save = () => {
    setTried(true);
    if (name.trim() !== "" && four) onSave({ name: name.trim(), iban_last4: kind === "bank" && last.trim() !== "" ? last.trim() : null, ...(row === null ? { kind } : { active }) });
  };
  return (
    <Sheet title={row === null ? t("bk.acc.add") : t("bk.acc.change")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={busy} onClick={save}>{t("common.save")}</Btn><Btn onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <div className="col bk-form">
        <TextField label={t("bk.name")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={tried && name.trim() === "" ? t("bk.name.none") : undefined} />
        {row !== null ? null : <Choose label={t("bk.acc.kind")} value={kind} onPick={setKind} list={[{ value: "bank", label: t("bk.acc.bank") }, { value: "cash_box", label: t("bk.acc.box") }, { value: "provider", label: t("bk.acc.provider") }]} />}
        {kind === "bank" ? <TextField label={t("bk.acc.last4")} hint={t("bk.acc.last4Hint")} mono value={last} maxLength={4} onChange={(e) => setLast(e.target.value)} error={tried && !four ? t("bk.acc.last4Bad") : undefined} /> : null}
        {row === null || String(row["id"]) === main ? null : <Tick on={active} onChange={setActive} label={t("bk.inUse")} sub={t("bk.inUse.sub")} />}
        {failed}
      </div>
    </Sheet>
  );
}
function CategorySheet({ row, used, next, busy, failed, onSave, onClose }: SheetProps & { used: boolean; next: number }) {
  const { t } = useI18n();
  const [name, setName] = useState(str(row?.["name"]) ?? "");
  const [area, setArea] = useState(str(row?.["area"]) ?? "purpose");
  const [way, setWay] = useState(str(row?.["way"]) ?? "out");
  const [code, setCode] = useState(str(row?.["code"]) ?? "");
  const [active, setActive] = useState(row === null || yes(row["active"] ?? true));
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    if (name.trim() !== "") onSave({ name: name.trim(), area, way, code: code.trim() === "" ? null : code.trim(), ...(row === null ? { position: next } : { active }) });
  };
  return (
    <Sheet title={row === null ? t("bk.cat.add") : t("bk.cat.change")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={busy} onClick={save}>{t("common.save")}</Btn><Btn onClick={onClose}>{t("common.cancel")}</Btn></div>}>
      <div className="col bk-form">
        <TextField label={t("bk.name")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={tried && name.trim() === "" ? t("bk.name.none") : undefined} />
        <SelectField label={t("bk.h.area")} hint={t(`area.${area as (typeof AREAS)[number]}.sub`)} value={area} onChange={(e) => setArea(e.target.value)} options={AREAS.map((a) => ({ value: a, label: t(`area.${a}`) }))} />
        <Choose label={t("bk.way")} value={way} onPick={setWay} list={[{ value: "in", label: t("bk.way.in") }, { value: "out", label: t("bk.way.out") }, { value: "both", label: t("bk.way.both") }]} />
        <TextField label={t("bk.h.code")} hint={t("bk.code.hint")} mono value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} />
        {used ? <p className="mut">{t("bk.cat.used")}</p> : null}
        {row === null ? null : <Tick on={active} onChange={setActive} label={t("bk.inUse")} sub={t("bk.inUse.sub")} />}
        {failed}
      </div>
    </Sheet>
  );
}
