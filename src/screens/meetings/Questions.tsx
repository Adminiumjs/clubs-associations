/** The two things only a club's own statutes can say, asked where they stop the invitation. Nothing is chosen beforehand. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Btn, Choose, TextField } from "../../components/ui.tsx";
import { num } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";
import type { Rules } from "../../staff/ports/meetings.ts";
import { changed } from "../../staff/state.ts";
import { Sect } from "../money/parts.tsx";
import { Trouble } from "./parts.tsx";

const AGES = ["14", "16", "18"] as const;
export function Questions({ port, rules, may }: { port: StaffPort; rules: Rules; may: boolean }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [other, setOther] = useState(false);
  const [typed, setTyped] = useState("");
  const age = rules.vote.fromAge;
  const keep = (patch: Record<string, unknown>) => void saving.run(async () => { await port.update("settings", String(rules.club["id"]), patch); setOther(false); changed(); });
  const years = num(typed);
  return (
    <Sect id="gm-questions" title={t("gm.q.title")}>
      <div className="rule col" style={{ paddingTop: 16, gap: 20 }}>
        <p>{t("gm.q.say")}</p>
        <Trouble saving={saving} />
        {may ? (
          <>
            <Choose label={t("gm.q.age")} value={other ? "other" : age === null ? null : (AGES as readonly string[]).includes(String(age)) ? (String(age) as (typeof AGES)[number]) : "other"} list={[...AGES.map((value) => ({ value, label: value })), { value: "other" as const, label: age !== null && !(AGES as readonly string[]).includes(String(age)) ? t("gm.q.from", { n: age }) : t("gm.q.other") }]} onPick={(v) => (v === "other" ? setOther(true) : keep({ vote_from_age: Number(v) }))} />
            {other ? <div className="row" style={{ alignItems: "end", gap: 10 }}><TextField label={t("gm.q.which")} type="number" inputMode="numeric" min={6} max={30} value={typed} onChange={(e) => setTyped(e.target.value)} /><Btn kind="main" busy={saving.busy} disabled={years === null || years < 6 || years > 30} onClick={() => keep({ vote_from_age: years })}>{t("common.save")}</Btn></div> : null}
            <Choose label={t("gm.q.parents")} value={rules.vote.parents === null ? null : rules.vote.parents ? "yes" : "no"} list={[{ value: "yes" as const, label: t("common.yes") }, { value: "no" as const, label: t("common.no") }]} onPick={(v) => keep({ guardian_votes: v === "yes" })} />
            <p className="mut">{t("gm.q.kept")}</p>
          </>
        ) : (
          <>
            <ul className="col" style={{ gap: 4 }}>{age === null ? <li><b>{t("gm.q.age")}</b></li> : null}{rules.vote.parents === null ? <li><b>{t("gm.q.parents")}</b></li> : null}</ul>
            <p>{t("gm.q.board")}</p>
          </>
        )}
      </div>
    </Sect>
  );
}
