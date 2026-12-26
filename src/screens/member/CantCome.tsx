/** The one press before a training: somebody can't come. Asked once more, then the trainer's list has it. */
import { useState } from "react";

import { Failed } from "../../components/saving.tsx";
import { Btn, Icon, Say } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { cantCome, sayCantCome, type Training } from "../../data/public/training.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { takesFocus, useNames, useSigned } from "./parts.tsx";
import { useOffline } from "./useOffline.ts";

/** `of`: one training, and everybody this page speaks for who is in its group. `open`: with two of them, the question stands there from the start. */
export function CantCome({ port, of, line = true, open = false, onSaid }: { port: PublicPort; of: readonly Training[]; line?: boolean; open?: boolean; onSaid: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const names = useNames();
  const offline = useOffline();
  const saving = useSigned();
  const [asking, setAsking] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const one = of[0]!;
  const day = f.day(one.starts);
  const said = of.filter(cantCome);
  const left = of.filter((x) => !cantCome(x));
  const stands = open && left.length > 1;
  const chosen = left.length === 1 ? left : who === "all" ? left : left.filter((x) => x.spot === who);
  const tell = () =>
    void saving.run(async () => {
      for (const x of chosen) await sayCantCome(port, x);
      setAsking(false);
      setWho(null);
      onSaid();
    });
  // A long name on a phone gets a line of its own, and stands there whole.
  const long = left.some((x) => x.who.first.length > 9);
  return (
    <div className="col">
      <div className="row wrap" style={{ gap: "8px 12px", justifyContent: "space-between" }}>
        {line ? <p style={{ fontSize: 16 }}>{day}<br /><bdi>{one.group}</bdi> {f.time(one.starts)}</p> : null}
        {left.length === 0 || asking || stands ? null : <Btn onClick={() => setAsking(true)} aria-label={t("mb.cant.label", { k: names(left.map((x) => x.who.first)), d: day })}>{t("mb.cant")}</Btn>}
      </div>
      {said.length === 0 ? null : <p className="mb-why" role="status"><Icon name="check" size={22} /><span>{t("mb.cant.said", { k: names(said.map((x) => x.who.first)), d: day })}</span></p>}
      {left.length === 0 || !(asking || stands) ? null : (
        <div className="col" role="group" aria-label={t("mb.cant")} {...(stands ? {} : { tabIndex: -1, ref: takesFocus })}>
          {left.length === 1 ? <p>{rich("mb.cant.misses", { name: <bdi>{left[0]!.who.first}</bdi>, group: <bdi>{one.group}</bdi>, d: <b>{day}</b> })}</p> : (
            <fieldset>
              <legend className="lbl">{t("mb.cant.who")}</legend>
              <div className={long ? "mb-names long" : "mb-names"}>
                {[...left.map((x) => ({ value: x.spot, label: long ? x.who.name : x.who.first })), { value: "all", label: t(left.length === 2 ? "mb.both" : "mb.all") }].map((x) => (
                  <Btn key={x.value} aria-pressed={who === x.value} icon={who === x.value ? "check" : undefined} onClick={() => setWho(x.value)}><bdi>{x.label}</bdi></Btn>
                ))}
              </div>
            </fieldset>
          )}
          {offline ? <Say tone="warn" icon="wifi-off" title={t("state.offline")}>{t("mb.cant.offline")}</Say> : null}
          <Failed saving={saving} onRetry={tell} />
          {stands && who === null ? null : <div className="row wrap" style={{ gap: 10 }}>
            <Btn kind="main" className="grow" busy={saving.busy} disabled={chosen.length === 0} onClick={tell}>{t(saving.busy ? "mb.cant.telling" : "mb.cant.tell")}</Btn>
            <Btn onClick={() => { setAsking(false); setWho(null); }}>{t("mb.notNow")}</Btn>
          </div>}
        </div>
      )}
    </div>
  );
}
