/** A member by a few letters, for a shift or for hours by hand. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Choose, TextField } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { plainOf } from "../../staff/ports/office.ts";
import type { Helping } from "../../staff/ports/sport.ts";
import { saved, Trouble } from "../office/parts.tsx";

const GONE = ["left", "struck", "excluded", "died"];
export function FindMember({ all, onPick, busy = false }: { all: Helping; onPick: (member: Row) => void; busy?: boolean }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const words = plainOf(typed).split(/\s+/).filter((w) => w !== "");
  const found = typed.trim().length < 2 ? null : [...all.members.values()].filter((m) => !GONE.includes(String(m["state"])) && words.every((w) => plainOf(m["name"]).includes(w)));
  return (
    <div className="col" style={{ gap: 8 }}>
      <TextField label={t("sp.find.who")} type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      {found === null ? null : found.length === 0 ? <p className="mut" role="status">{t("sp.find.nobody")}</p> : (
        <ul className="rows" aria-label={t("sp.find.found")}>
          {found.slice(0, 8).map((m) => <li key={String(m["id"])} className="row" style={{ paddingBlock: 4 }}><span className="grow"><b><bdi>{str(m["name"])}</bdi></b> <span className="mut">{str(m["birth_year"])}</span></span><Btn busy={busy} aria-label={t("sp.find.takeWho", { name: str(m["name"]) ?? "" })} onClick={() => onPick(m)}>{t("sp.find.take")}</Btn></li>)}
        </ul>
      )}
    </div>
  );
}
export function FindHelper({ all, duties, onPick, onClose }: { all: Helping; duties: readonly Row[]; onPick: (duty: string, member: Row) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [duty, setDuty] = useState<string | null>(duties.length === 1 ? String(duties[0]!["id"]) : null);
  const what = str(duties.find((d) => String(d["id"]) === duty)?.["title"]) ?? "";
  return (
    <Sheet title={t("sp.duty.putDown")} onClose={onClose} foot={<Btn disabled={saving.busy} onClick={onClose}>{t("office.notNow")}</Btn>}>
      <div className="o-form">
      {duties.length === 1 ? null : <Choose stack cols={1} label={t("sp.duty.for")} value={duty} onPick={setDuty} list={duties.map((d) => ({ value: String(d["id"]), label: <bdi>{str(d["title"])}</bdi> }))} />}
      {duty === null ? null : <FindMember all={all} busy={saving.busy} onPick={(m) => void saving.run(async () => { await onPick(duty, m); saved(t("sp.duty.isOn", { name: str(m["name"]) ?? "", what })); onClose(); })} />}
      </div>
      <Trouble saving={saving} />
    </Sheet>
  );
}
