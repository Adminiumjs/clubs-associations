/** Bills that would be another sum by now, each for the treasurer to decide: a line that puts it right, or the bill as it was told. */
import { useState } from "react";

import { Sum } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, TextField } from "../../components/ui.tsx";
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { changed as reload, tell } from "../../staff/state.ts";
import { useWhy, type Names } from "./Bills.tsx";
import { keepBilled, putChanged, type Changed } from "./logic/changed.ts";
import { nameOf, Sect } from "./parts.tsx";

const STEP = 8;
export function ChangedBills({ port, list, names }: { port: StaffPort; list: readonly Changed[]; names: Names }) {
  const { t } = useI18n();
  const f = useFormat();
  const [most, setMost] = useState(STEP);
  const [one, setOne] = useState<Changed | null>(null);
  const who = (x: Changed) => nameOf(names.people, names.members.get(x.member)?.["person_id"] ?? x.payer);
  const fee = (x: Changed) => str(names.rules.get(x.rule ?? "")?.["name"]) ?? "";
  return (
    <Sect title={t("mo.diff.title", { n: list.length })}>
      <p style={{ paddingBottom: 12 }}>{t("mo.diff.sub")}</p>
      <ul className="mo-rows">
        {list.slice(0, most).map((x) => (
          <li key={x.key}>
            <span className="grow"><b><bdi>{who(x)}</bdi></b><br /><span className="mut"><bdi>{fee(x)}</bdi> {x.term} · {t("mo.diff.was", { a: f.money(x.was / 100), b: f.money((x.was + x.amount) / 100) })}</span></span>
            <Sum of={x.amount / 100} />
            {(num(x.bill["in_file"]) ?? 0) > 0 ? <span className="mut">{t("mo.diff.inFile")}</span> : <Btn onClick={() => setOne(x)}>{t("mo.diff.go")}</Btn>}
          </li>
        ))}
      </ul>
      {list.length > most ? <p style={{ paddingTop: 14 }}><Btn onClick={() => setMost(most + STEP)}>{t("mo.bills.more", { n: Math.min(STEP, list.length - most), of: list.length })}</Btn></p> : null}
      {one === null ? null : <Decide port={port} one={one} who={who(one)} fee={fee(one)} onClose={() => setOne(null)} />}
    </Sect>
  );
}
function Decide({ port, one, who, fee, onClose }: { port: StaffPort; one: Changed; who: string; fee: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const words = useWhy();
  const saving = useSaving();
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const does = (work: (text: string) => Promise<unknown>, said: string) => {
    setTried(true);
    if (text.trim() === "") return;
    void saving.run(async () => {
      await work(text.trim());
      reload();
      tell(said);
      onClose();
    });
  };
  const why = one.why.map(words).filter((x) => x !== null);
  return (
    <Sheet title={t("mo.diff.of", { who })} onClose={onClose} foot={(
      <div className="row wrap">
        <Btn kind="main" busy={saving.busy} onClick={() => does((x) => putChanged(port, one, x), t("mo.diff.rightDone", { who }))}>{t("mo.diff.right")}</Btn>
        {one.alone && one.rule !== null ? <Btn disabled={saving.busy} onClick={() => does((x) => keepBilled(port, one, x), t("mo.diff.keepDone"))}>{t("mo.diff.keep")}</Btn> : null}
        <Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn>
      </div>
    )}>
      <p><bdi>{fee}</bdi> {one.term}: <b>{t("mo.diff.was", { a: f.money(one.was / 100), b: f.money((one.was + one.amount) / 100) })}</b></p>
      {why.map((x, i) => <p key={i}>{x}</p>)}
      <p>{t(one.amount < 0 ? "mo.diff.less" : "mo.diff.more", { m: f.money(Math.abs(one.amount) / 100) })}</p>
      <TextField label={t("mo.price.why")} hint={t("mo.diff.whyHint")} maxLength={160} value={text} onChange={(e) => setText(e.target.value)} error={tried && text.trim() === "" ? t("mo.price.noWhy") : null} />
      <Failed saving={saving} />
    </Sheet>
  );
}
