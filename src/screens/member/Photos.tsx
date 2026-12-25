/** Where somebody may be shown: each question on its own, saved at the press, with a parent answering for a child. */
import { useState } from "react";

import { PHOTO_ANSWERS } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Choose, Icon } from "../../components/ui.tsx";
import type { Someone } from "../../data/public/people.ts";
import { answerPhoto, PHOTO_PURPOSES, photosOf, type PhotoPurpose } from "../../data/public/photos.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { Sect, SubPage, useSigned } from "./parts.tsx";

export function PhotoQuestions({ port, one, onSaved }: { port: PublicPort; one: Someone; onSaved: () => void }) {
  const { t, colon } = useI18n();
  const saving = useSigned();
  const [said, setSaid] = useState<Partial<Record<PhotoPurpose, boolean>>>({});
  const [last, setLast] = useState<{ purpose: PhotoPurpose; on: boolean } | null>(null);
  const now = { ...photosOf(one), ...said };
  const answer = (purpose: PhotoPurpose, on: boolean) => {
    setLast({ purpose, on });
    void saving.run(async () => {
      await answerPhoto(port, one, purpose, on);
      setSaid((s) => ({ ...s, [purpose]: on }));
      onSaved();
    });
  };
  return (
    <div style={{ padding: "8px 0 14px" }}>
      {PHOTO_PURPOSES.map((purpose) => (
        <div key={purpose} className="mb-photo">
          <span aria-hidden="true">{t(`mb.photo.${purpose}`)}</span>
          <Choose label={<span className="vh">{`${one.first}${colon}${t(PHOTO_ANSWERS[purpose])}`}</span>} cols={2} value={now[purpose] ? "yes" : "no"} onPick={(v) => ((v === "yes") === now[purpose] ? undefined : answer(purpose, v === "yes"))} list={[{ value: "yes", label: t("common.yes") }, { value: "no", label: t("common.no") }]} />
        </div>
      ))}
      <div role="status" className="sm mut">{saving.busy ? t("mb.saving") : last !== null && now[last.purpose] === last.on ? <span className="mb-why"><Icon name="check" />{t("mb.saved")}</span> : null}</div>
      <Failed saving={saving} onRetry={() => last !== null && answer(last.purpose, last.on)} />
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
