/** Where somebody may be shown: each question on its own, saved at the press, with a parent answering for a child. */
import { useState } from "react";

import { PHOTO_ANSWERS } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Choose, Icon } from "../../components/ui.tsx";
import type { Someone } from "../../data/public/people.ts";
import { answerPhoto, PHOTO_PURPOSES, photosSaid, type PhotoPurpose, type PhotoSaid } from "../../data/public/photos.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useAsync } from "../../state/useAsync.ts";
import { Read, Sect, SubPage, useSigned } from "./parts.tsx";

export function PhotoQuestions({ port, one, onSaved }: { port: PublicPort; one: Someone; onSaved: () => void }) {
  const saving = useSigned();
  const read = useAsync(() => photosSaid(port, one), [port, one]);
  const [said, setSaid] = useState<Partial<Record<PhotoPurpose, PhotoSaid>>>({});
  const [last, setLast] = useState<{ purpose: PhotoPurpose; on: boolean } | null>(null);
  const answer = (purpose: PhotoPurpose, on: boolean) => {
    setLast({ purpose, on });
    void saving.run(async () => {
      const holds = await answerPhoto(port, one, purpose, on);
      setSaid((s) => ({ ...s, [purpose]: holds }));
      onSaved();
    });
  };
  return <Read of={read}>{(found) => <Answers one={one} now={{ ...found, ...said }} last={last} saving={saving} onAnswer={answer} />}</Read>;
}
function Answers({ one, now, last, saving, onAnswer }: { one: Someone; now: Record<PhotoPurpose, PhotoSaid>; last: { purpose: PhotoPurpose; on: boolean } | null; saving: ReturnType<typeof useSigned>; onAnswer: (purpose: PhotoPurpose, on: boolean) => void }) {
  const { t, colon } = useI18n();
  return (
    <div style={{ padding: "8px 0 14px" }}>
      {PHOTO_PURPOSES.map((purpose) => (
        <div key={purpose} className="mb-photo">
          <span aria-hidden="true">{t(`mb.photo.${purpose}`)}</span>
          <Choose
            label={<span className="vh">{`${one.first}${colon}${t(PHOTO_ANSWERS[purpose])}`}</span>} cols={2} value={now[purpose] === null ? null : now[purpose] === "yes" ? "yes" : "no"}
            onPick={(v) => (v === now[purpose] ? undefined : onAnswer(purpose, v === "yes"))} list={[{ value: "yes", label: t("common.yes") }, { value: "no", label: t("common.no") }]}
          />
          {now[purpose] === "theirs" ? <p className="sm mut" style={{ gridColumn: "1 / -1" }}>{t(one.child === null ? "mb.photoTheirsYou" : "mb.photoTheirs", { name: one.first })}</p> : null}
        </div>
      ))}
      <div role="status" className="sm mut">{saving.busy ? t("mb.saving") : last !== null && (now[last.purpose] === "yes") === last.on && now[last.purpose] !== null ? <span className="mb-why"><Icon name="check" />{t("mb.saved")}</span> : null}</div>
      <Failed saving={saving} onRetry={() => last !== null && onAnswer(last.purpose, last.on)} />
    </div>
  );
}
export function PhotosPage({ port, people, onSaved, onBack }: { port: PublicPort; people: readonly Someone[]; onSaved: () => void; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <SubPage title={t("mb.photosTitle")} onBack={onBack}>
      <p>{t("mb.photosSub")}</p>
      {people.map((one) => <Sect key={String(one.member["id"])} title={<bdi>{one.first}</bdi>}><PhotoQuestions port={port} one={one} onSaved={onSaved} /></Sect>)}
    </SubPage>
  );
}
