/** Every shared part on one page (`?parts`, with `&theme=dark` and `&lang=ar`), for looking at them and for the sweep in a real browser. */
import { useState, type ReactNode } from "react";

import { Account, BillLines, ByPost, Facts, Next, Odd, Paper, Past, PersonRow, PhotoAnswers, PrintBtn, Saving, Shirt, STATE_CHIPS, StateChip, Strip, Waiting, Way, type StateOf } from "../components/club.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Offline, Refused } from "../components/States.tsx";
import { Btn, Empty, Say, SelectField, TextField, Tick } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider, useFormat } from "../i18n/useFormat.tsx";
import { clubStyle } from "../lib/clubColour.ts";

const DEPARTMENTS = [["Football", "bars"], ["Gymnastics", "diagonal"], ["Swimming", "steps"], ["Brass band", "hoops"], ["Chess", "solid"]].map(([name, strip], i) => ({ id: String(i), name, strip }));
const Part = ({ letter, title, wide = false, children }: { letter: string; title: string; wide?: boolean; children: ReactNode }) => (
  <section className="sect" style={wide ? { gridColumn: "1 / -1" } : undefined}>
    <h2><span aria-hidden="true">{letter}&ensp;</span>{title}</h2>
    <div className="rule col">{children}</div>
  </section>
);
function All() {
  const { t } = useI18n();
  const f = useFormat();
  const [ok, setOk] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <main id="main" className="m-main" style={{ maxWidth: 1200 }}>
      <h1>{t("parts.title")}</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "34px 34px", alignItems: "start", marginTop: 20 }}>
        <Part letter="A" title={t("parts.numbers")} wide>
          <div className="row wrap" style={{ gap: 40 }}>
            <Shirt name="Brandt" no="1023" />
            <Shirt name={t("runs.checked")} no={f.money(22788)} size={92} hollow />
            <Shirt name={t("runs.announced")} no={f.money(22788)} size={92} fill={0.6} />
          </div>
        </Part>
        <Part letter="B" title={t("parts.strips")}>{DEPARTMENTS.map((d) => <div key={d.id} className="row"><Strip kind={d.strip} /><bdi>{d.name}</bdi></div>)}</Part>
        <Part letter="C" title={t("parts.chips")} wide>
          {(Object.keys(STATE_CHIPS) as StateOf[]).map((of) => <div key={of} className="row wrap">{Object.keys(STATE_CHIPS[of]).map((state) => <StateChip key={state} of={of} state={state} />)}</div>)}
        </Part>
        <Part letter="D" title={t("parts.next")}><Next onPress={() => undefined} line={f.money(22788)}>{t("parts.save")}</Next><Next slim onPress={() => undefined}>{t("parts.save")}</Next></Part>
        <Part letter="E" title={t("parts.way")}><Way label={t("parts.way")} now={1} steps={[{ name: t("runs.writing") }, { name: t("runs.checked"), under: f.day("2027-01-17") }, { name: t("runs.announced") }, { name: t("runs.closed") }]} /></Part>
        <Part letter="F" title={t("parts.bill")}><BillLines total={264} open={264} lines={[{ key: "a", text: "Family", amount: 180 }, { key: "b", who: "Mila", text: "Swimming", amount: 24 }, { key: "c", who: "Mila", text: "Gymnastics", amount: 36 }, { key: "d", who: "Emil", text: "Football", amount: 24 }]} /></Part>
        <Part letter="G" title={t("parts.odd")}><ul className="rows"><Odd who="Leon Marek" answers={<Btn>{t("common.yes")}</Btn>}>{t("person.byPost")}</Odd></ul></Part>
        <Part letter="H" title={t("parts.rows")}><PersonRow no="1025" name="Mila Brandt" year={2015} departments={DEPARTMENTS.slice(1, 3)} right={<StateChip of="members" state="active" />} /><PersonRow no="1028" name="Łukasz Wilk" year={1988} departments={DEPARTMENTS.slice(0, 1)} /></Part>
        <Part letter="I" title={t("parts.saving")}><Saving done={2} parts={5} size={(i) => (i === 4 ? 14 : 34)} saved={68} of={150} /></Part>
        <Part letter="J" title={t("parts.say")}>
          <Say tone="pos" icon="circle-check" title={t("runs.announced")} />
          <Say tone="warn" icon="wifi-off" title={t("parts.noSignal")} />
          <Offline onRetry={() => undefined} />
          <Refused error={{ status: 403, code: "FORBIDDEN" }} />
        </Part>
        <Part letter="K" title={t("parts.account")}><Account last="3000">Selin Brandt</Account><Account last={null} /></Part>
        <Part letter="L" title={t("parts.photos")}><PhotoAnswers member={{ photo_website: true, photo_press: false, photo_social: null }} /></Part>
        <Part letter="M" title={t("parts.past")}><Past events={[{ key: "a", at: "2027-01-22T18:10:00Z", what: t("runs.announced"), who: "Murat Aydin" }, { key: "b", at: "2027-01-17T17:02:00Z", what: t("runs.checked"), who: "Murat Aydin" }]} /><Facts rows={[[t("parts.name"), "Selin"], [t("parts.mail"), <ByPost key="post" />]]} /></Part>
        <Part letter="N" title={t("parts.empty")}><Empty act={<Btn kind="main">{t("parts.first")}</Btn>}><b>{t("parts.none")}</b> {t("parts.noneSub")}</Empty></Part>
        <Part letter="O" title={t("parts.waiting")}><Waiting /></Part>
        <Part letter="P" title={t("parts.form")}>
          <TextField label={t("parts.name")} defaultValue="Selin" autoComplete="given-name" />
          <TextField label={t("parts.mail")} error={t("refused.required")} type="email" autoComplete="email" />
          <SelectField label={t("common.language")} options={[{ value: "en", label: "English" }, { value: "de", label: "Deutsch" }]} />
          <Tick on={ok} onChange={setOk} label={t("parts.tick")} />
          <Btn kind="main" size="big" wide onClick={() => setOpen(true)}>{t("parts.sheet")}</Btn>
        </Part>
        <Part letter="Q" title={t("parts.letter")} wide><Paper label={t("parts.letter")} lang="de"><h2>TSV Ahornfeld 1921 e.V.</h2><p>Liebe Mitglieder, wir laden Sie zur Mitgliederversammlung ein.</p></Paper><PrintBtn>{t("parts.letter")}</PrintBtn></Part>
      </div>
      {open ? <Sheet title={t("parts.sheet")} onClose={() => setOpen(false)} foot={<Btn kind="main" onClick={() => setOpen(false)}>{t("common.yes")}</Btn>}><p>{t("parts.noneSub")}</p></Sheet> : null}
    </main>
  );
}
export function Parts({ theme }: { theme: "light" | "dark" }) {
  const { locale, dir } = useI18n();
  return (
    <FormatProvider zone="Europe/Berlin" currency="EUR">
      <div className="jy customer" data-theme={theme} dir={dir} lang={locale} style={clubStyle("#c2410c")}><All /></div>
    </FormatProvider>
  );
}
