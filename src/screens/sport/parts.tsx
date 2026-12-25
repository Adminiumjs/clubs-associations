/** What the pages of departments and training share: the stripes across the page, a page with its next step at the thumb, and whom to call for a child. */
import { useState, type ReactNode } from "react";

import "./sport.css";

import { PhotoAnswers, PHOTO_ANSWERS, Shirt, Strip } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, classes, Icon, TextField } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { firstName, pickupOf, savePickup, type Pickup } from "../../staff/ports/sport.ts";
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

// ── whom to call, and who may fetch ──
const NOTHING: Pickup = { call_name: "", call_phone: "", goes: "", fetched_by: "", said_by: "" };
const typedFrom = (row: Row | null): Pickup => (row === null ? NOTHING : Object.fromEntries(Object.keys(NOTHING).map((k) => [k, k === "said_by" ? "" : (str(row[k]) ?? "")])) as unknown as Pickup);
/** Opened by a press, held on this page alone, and gone with it: Adminium writes down each time who looked. */
export function PickupSheet({ port, place, write = false, onClose }: { port: StaffPort; place: Row; /** Nothing is written down yet: the form stands there at once. */ write?: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useAsync(() => pickupOf(port, place), [port, place["id"]]);
  const [typed, setTyped] = useState<Pickup | null>(write ? NOTHING : null);
  const saving = useSaving();
  const name = str(place["name"]) ?? "";
  if (read.status !== "ready") return <Sheet title={name} onClose={onClose}>{read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Loading />}</Sheet>;
  const row = read.value;
  if (typed === null && row !== null) {
    const [phone, who, goes] = [str(row["call_phone"]), str(row["call_name"]), str(row["goes"])];
    return (
      <Sheet title={name} onClose={onClose} foot={<div className="row wrap"><Btn icon="pencil" onClick={() => setTyped(typedFrom(row))}>{t("sp.pick.change")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
        <dl className="sp-call">
          {phone === null && who === null ? null : <div><dt>{t("sp.pick.open")}</dt><dd>{who === null ? null : <bdi>{who}</bdi>}{phone === null ? null : <a className="btn w" href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" /><bdi dir="ltr">{phone}</bdi></a>}</dd></div>}
          {goes === null ? null : <div><dt>{t("sp.pick.goes")}</dt><dd>{goes === "named" ? <><b>{t("sp.pick.named")}</b><b><bdi>{str(row["fetched_by"])}</bdi></b></> : <b>{t(goes === "alone" ? "sp.pick.alone" : "sp.pick.parents")}</b>}</dd></div>}
          {phone === null && who === null && goes === null ? <div><dd>{t("sp.pick.nothing")}</dd></div> : null}
        </dl>
        <p className="sm mut">{t("sp.pick.said", { name: str(row["said_by"]) ?? "–", day: f.date(String(row["said_on"])) })}</p>
        <Line icon="eye">{t("sp.pick.trace")}</Line>
      </Sheet>
    );
  }
  const form = typed ?? NOTHING;
  const set = (k: keyof Pickup) => ({ value: form[k], autoComplete: "off", onChange: (e: { target: { value: string } }) => setTyped({ ...form, [k]: e.target.value }) });
  const off = form.said_by.trim() === "" || (form.goes === "named" && form.fetched_by.trim() === "");
  const save = () => void saving.run(async () => {
    await savePickup(port, place, form, row);
    saved(t("sp.pick.done", { name: firstName(place) }));
    onClose();
  });
  return (
    <Ask title={t("sp.pick.title", { name: firstName(place) })} go={t("common.save")} saving={saving} off={off} onGo={save} onClose={onClose}>
      <p>{t("sp.pick.only")}</p>
      <div className="o-cols">
        <TextField label={t("sp.pick.call")} maxLength={120} {...set("call_name")} />
        <TextField label={t("sp.pick.phone")} type="tel" maxLength={32} {...set("call_phone")} />
      </div>
      <Choose stack cols={1} label={t("sp.pick.goes")} value={form.goes === "" ? null : form.goes} onPick={(goes) => setTyped({ ...form, goes: form.goes === goes ? "" : goes })} list={[{ value: "alone", label: t("sp.pick.alone") }, { value: "parents", label: t("sp.pick.parents") }, { value: "named", label: t("sp.pick.named") }]} />
      {form.goes === "named" ? <TextField label={t("sp.pick.who")} hint={t("sp.pick.whoHint")} maxLength={160} required {...set("fetched_by")} /> : null}
      <TextField label={t("sp.pick.saidBy")} hint={t("sp.pick.saidHint")} required maxLength={120} {...set("said_by")} />
    </Ask>
  );
}
/** "Whom to call": a press, never the name itself. */
export const PickupBtn = ({ of, onOpen }: { of: Row; onOpen: () => void }) => {
  const { t } = useI18n();
  return <button type="button" className="sp-call-btn" aria-label={t("sp.pick.label", { name: str(of["name"]) ?? "" })} onClick={onOpen}><Icon name="phone" size={20} /><span>{t("sp.pick.open")}</span></button>;
};
