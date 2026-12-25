/** What the pages of departments and training share: the stripes across the page, a page with its next step at the thumb, and what a trainer has to know about a child. */
import { useState, type ReactNode } from "react";

import "./sport.css";

import { PhotoAnswers, PHOTO_ANSWERS, Shirt, Strip } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, classes, Icon, TextArea, TextField } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { firstName, noteOf, saveNote, type Note } from "../../staff/ports/sport.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useWide } from "../money/parts.tsx";
import { Ask, Line, saved } from "../office/parts.tsx";

/** The department's stripes, over the whole width. Its name stands under them. */
export const Band = ({ kind, slim = false }: { kind: unknown; slim?: boolean }) => (str(kind) === null ? null : <div className={classes("sp-band", slim && "slim")}><Strip kind={kind} height={slim ? 20 : 44} /></div>);

/** The number, who it is about, and the one next step: beside the page where there is room, at the thumb on a phone. */
export function ThumbPage({ band, title, no, say, note, foot, side, onBack, children }: { band?: unknown; title: ReactNode; no: string; say: ReactNode; note?: ReactNode; foot?: ReactNode; side?: ReactNode; onBack?: () => void; children: ReactNode }) {
  const wide = useWide();
  return (
    <Page
      title={<Shirt name={title} no={no} size={wide ? 150 : 128} />}
      onBack={onBack}
      sub={<span className="o-say"><span className="o-lead">{say}</span></span>}
      className={classes("o", "shirted", "beside", "sp-thumb", str(band) !== null && "sp-striped")}
      {...(wide || foot === undefined || foot === null ? {} : { act: foot })}
    >
      <Band kind={band} slim />
      {wide ? <aside className="o-aside">{foot === undefined || foot === null ? null : <div className="o-act">{foot}</div>}{side === undefined ? null : <div className="o-side">{side}</div>}</aside> : null}
      <div className="o-main">
        {note === undefined ? null : <div className="sp-note">{note}</div>}
        {children}
        {wide || side === undefined ? null : <div className="o-side">{side}</div>}
      </div>
    </Page>
  );
}

// ── photos ──
/** "No photos", or only where somebody may be shown. Whoever said yes to everything has no mark. */
export function PhotoMark({ of, onOpen }: { of: Row; onOpen: () => void }) {
  const { t, list } = useI18n();
  const given = Object.entries(PHOTO_ANSWERS).filter(([column]) => yes(of[column]));
  if (given.length === Object.keys(PHOTO_ANSWERS).length) return null;
  const words = given.length === 0 ? t("sp.noPhotos") : list(given.map(([, word]) => t(word)));
  return (
    <button type="button" className="sp-photo" aria-label={t("sp.photosLabel", { name: firstName(of), what: words })} onClick={onOpen}>
      <Icon name={given.length === 0 ? "camera-off" : "camera"} size={20} /><span>{words}</span>
    </button>
  );
}
export function PhotoSheet({ of, onClose }: { of: Row; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Sheet title={t("sp.photosOf", { name: firstName(of) })} onClose={onClose}>
      <div className="rule"><PhotoAnswers member={of} /></div>
      <p>{t("sp.photosSay")}</p>
    </Sheet>
  );
}

// ── what a trainer has to know ──
const NOTHING: Note = { call_name: "", call_phone: "", care: "", goes: "", fetched_by: "", said_by: "" };
const noteFrom = (row: Row | null): Note => (row === null ? NOTHING : Object.fromEntries(Object.keys(NOTHING).map((k) => [k, k === "said_by" ? "" : (str(row[k]) ?? "")])) as unknown as Note);
/** Opened by a press, held on this page alone, and gone with it: Adminium writes down each time who looked. */
export function KnowSheet({ port, place, write = false, onClose }: { port: StaffPort; place: Row; /** Nothing is written down yet: the form stands there at once. */ write?: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useAsync(() => noteOf(port, place), [port, place["id"]]);
  const [typed, setTyped] = useState<Note | null>(write ? NOTHING : null);
  const saving = useSaving();
  const name = str(place["name"]) ?? "";
  if (read.status !== "ready") return <Sheet title={name} onClose={onClose}>{read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Loading />}</Sheet>;
  const row = read.value;
  if (typed === null && row !== null) {
    const [phone, who, care, goes] = [str(row["call_phone"]), str(row["call_name"]), str(row["care"]), str(row["goes"])];
    return (
      <Sheet title={name} onClose={onClose} foot={<div className="row wrap"><Btn icon="pencil" onClick={() => setTyped(noteFrom(row))}>{t("sp.know.change")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
        <dl className="sp-know">
          {care === null ? null : <div><dt>{t("sp.know.care")}</dt><dd className="big"><bdi>{care}</bdi></dd></div>}
          {phone === null && who === null ? null : <div><dt>{t("sp.know.call")}</dt><dd>{who === null ? null : <bdi>{who}</bdi>}{phone === null ? null : <a className="btn w" href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" /><bdi dir="ltr">{phone}</bdi></a>}</dd></div>}
          {goes === null ? null : <div><dt>{t("sp.know.goes")}</dt><dd>{goes === "named" ? <><b>{t("sp.know.named")}</b><b><bdi>{str(row["fetched_by"])}</bdi></b></> : <b>{t(goes === "alone" ? "sp.know.alone" : "sp.know.parents")}</b>}</dd></div>}
          {care === null && phone === null && who === null && goes === null ? <div><dd>{t("sp.know.nothing")}</dd></div> : null}
        </dl>
        <p className="sm mut">{t("sp.know.said", { name: str(row["said_by"]) ?? "–", day: f.date(String(row["said_on"])) })}</p>
        <Line icon="eye">{t("sp.know.trace")}</Line>
      </Sheet>
    );
  }
  const form = typed ?? NOTHING;
  const set = (k: keyof Note) => ({ value: form[k], autoComplete: "off", onChange: (e: { target: { value: string } }) => setTyped({ ...form, [k]: e.target.value }) });
  const off = form.said_by.trim() === "" || (form.goes === "named" && form.fetched_by.trim() === "");
  const save = () => void saving.run(async () => {
    await saveNote(port, place, form, row);
    saved(t("sp.know.done", { name: firstName(place) }));
    onClose();
  });
  return (
    <Ask title={t("sp.know.title", { name: firstName(place) })} go={t("common.save")} saving={saving} off={off} onGo={save} onClose={onClose}>
      <p>{t("sp.know.only")}</p>
      <TextArea label={t("sp.know.care")} hint={t("sp.know.careHint")} rows={2} maxLength={300} {...set("care")} />
      <div className="o-cols">
        <TextField label={t("sp.know.call")} maxLength={120} {...set("call_name")} />
        <TextField label={t("sp.know.phone")} type="tel" maxLength={32} {...set("call_phone")} />
      </div>
      <Choose stack cols={1} label={t("sp.know.goes")} value={form.goes === "" ? null : form.goes} onPick={(goes) => setTyped({ ...form, goes: form.goes === goes ? "" : goes })} list={[{ value: "alone", label: t("sp.know.alone") }, { value: "parents", label: t("sp.know.parents") }, { value: "named", label: t("sp.know.named") }]} />
      {form.goes === "named" ? <TextArea label={t("sp.know.who")} rows={2} maxLength={300} required {...set("fetched_by")} /> : null}
      <TextField label={t("sp.know.saidBy")} hint={t("sp.know.saidHint")} required maxLength={120} {...set("said_by")} />
    </Ask>
  );
}
/** "Something to know": a press, never the thing itself. */
export const KnowBtn = ({ of, onOpen }: { of: Row; onOpen: () => void }) => {
  const { t } = useI18n();
  return <button type="button" className="sp-knows" aria-label={t("sp.know.label", { name: str(of["name"]) ?? "" })} onClick={onOpen}><Icon name="circle-alert" size={20} /><span>{t("sp.know.open")}</span></button>;
};
