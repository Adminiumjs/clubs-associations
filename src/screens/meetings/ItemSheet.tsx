/** One item of the agenda: what is to be decided, in words that everybody can vote on, and how many yes it needs. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Btn, Choose, SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { dropItem, saveItem, takeMotion } from "../../staff/ports/meetings.ts";
import { addYears, Ask, KINDS, needsOf, Rule, type ItemKind } from "./parts.tsx";
import { changed } from "../../staff/state.ts";
import { NEEDS, type Needs } from "./logic/count.ts";
import { wordingOf, wordingText } from "./logic/sheet.ts";

export function ItemSheet({ port, meeting, item, motion = null, offices, late = false, onClose }: { port: StaffPort; meeting: string; item: Row | null; /** Puts somebody's motion on the agenda. */ motion?: Row | null; offices: readonly Row[]; /** Taken in by the meeting itself: nobody was told, so it changes no statutes and fills no office. */ late?: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const words = wordingOf(str(item?.["text"]));
  const [kind, setKind] = useState<ItemKind>((item?.["kind"] as ItemKind | undefined) ?? "decision");
  const [title, setTitle] = useState(str((item ?? motion)?.["title"]) ?? "");
  const [text, setText] = useState(item?.["kind"] === "statutes" ? "" : (str((item ?? motion)?.["text"]) ?? ""));
  const [old, setOld] = useState(item?.["kind"] === "statutes" ? words.old : "");
  const [now, setNow] = useState(item?.["kind"] === "statutes" ? words.new : "");
  const [question, setQuestion] = useState(str(item?.["question"]) ?? "");
  const [needs, setNeeds] = useState<Needs | null>(item === null ? null : needsOf(item));
  const [office, setOffice] = useState(idOf(item?.["office_id"]) ?? "");
  const [until, setUntil] = useState(str(item?.["until_on"])?.slice(0, 10) ?? "");
  const wants = needs ?? (kind === "statutes" ? "three_quarters" : "simple");
  const go = () => void saving.run(async () => {
    const typed: Row = {
      title: title.trim(), kind, needs: kind === "report" ? "simple" : wants, question: kind === "report" || question.trim() === "" ? null : question.trim(),
      text: kind === "statutes" ? wordingText({ old, new: now }, { today: t("gm.wording.today"), proposed: t("gm.wording.proposed") }) : text.trim() === "" ? null : text.trim(),
      office_id: kind === "election" && office !== "" ? office : null, until_on: kind === "election" && until !== "" ? until : null, ...(late ? { late: true } : {}),
    };
    if (motion !== null) await takeMotion(port, motion, typed);
    else await saveItem(port, meeting, item, typed);
    changed();
    onClose();
  });
  const drop = () => void saving.run(async () => {
    await dropItem(port, meeting, String(item!["id"]));
    changed();
    onClose();
  });
  const pickKind = (next: ItemKind) => {
    setKind(next);
    if (needs === null || (kind === "statutes") !== (next === "statutes")) setNeeds(null);
  };
  return (
    <Ask title={t(item === null ? (late ? "gm.lateItem" : "gm.addItem") : "gm.changeItem")} go={t("common.save")} saving={saving} off={title.trim() === ""} onGo={go} onClose={onClose} more={item === null || late ? undefined : <Btn size="big" kind="quiet" icon="trash-2" disabled={saving.busy} onClick={drop}>{t("gm.dropItem")}</Btn>}>
      {late ? <p>{t("gm.lateSay")}</p> : null}
      <TextField label={t("gm.i.title")} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
      <Choose label={t("gm.i.kind")} value={kind} onPick={pickKind} cols={2} list={KINDS.filter((k) => !late || k === "report" || k === "decision").map((value) => ({ value, label: t(`gm.i.${value}`), sub: t(`gm.i.${value}Sub`) }))} />
      {kind === "election" ? (
        <div className="gm-cols">
          <SelectField label={t("gm.i.office")} value={office} onChange={(e) => { setOffice(e.target.value); if (until === "" && e.target.value !== "") setUntil(addYears(today(port), 2)); }} options={[{ value: "", label: t("gm.i.noOffice") }, ...offices.map((o) => ({ value: String(o["id"]), label: str(o["name"]) ?? "" }))]} />
          <TextField label={t("gm.i.until")} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
      ) : null}
      {kind === "statutes" ? (
        <>
          <TextArea label={t("gm.i.old")} hint={t("gm.i.oldHint")} value={old} rows={3} onChange={(e) => setOld(e.target.value)} />
          {old.trim() === "" ? <Btn onClick={() => setOld(t("gm.wording.nothing"))}>{t("gm.i.isNew")}</Btn> : null}
          <TextArea label={t("gm.i.new")} hint={t("gm.i.newHint")} value={now} rows={3} onChange={(e) => setNow(e.target.value)} />
          {now.trim() === "" ? <Btn onClick={() => setNow(t("gm.wording.struck"))}>{t("gm.i.isStruck")}</Btn> : null}
        </>
      ) : <TextArea label={t(kind === "election" ? "gm.i.who" : "gm.i.text")} {...(late && kind !== "election" ? {} : { hint: t(kind === "election" ? "gm.i.whoHint" : "gm.i.textHint") })} value={text} rows={3} onChange={(e) => setText(e.target.value)} />}
      {kind === "report" || kind === "election" ? null : <TextField label={t("gm.i.question")} hint={t("gm.i.questionHint")} maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} />}
      {kind === "report" ? null : <Choose label={t("gm.i.needs")} value={wants} onPick={setNeeds} list={NEEDS.map((value) => ({ value, label: t(`gm.i.needs.${value}`) }))} />}
      {kind === "statutes" ? <Rule>{t("gm.i.statutesRule")}</Rule> : null}
    </Ask>
  );
}
