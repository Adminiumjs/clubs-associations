/** The five steps every run takes, with the days that are known. */
import { Way, type Step } from "../../components/club.tsx";
import { Icon } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { fileDays } from "../../sepa/index.ts";

/** On a phone only the step the run stands at is named, under all five of them. */
export function RunWay({ due, now, run = null }: { due: string; now: number; run?: Row | null }) {
  const { t, rich } = useI18n();
  const steps = useRunSteps(due, now, run);
  const at = steps[now];
  return <div className="mo-wayed"><Way label={t("mo.way.label")} now={now} steps={steps} />{at === undefined ? null : <p className="mo-way" aria-hidden="true">{rich("mo.way.of", { name: <b>{at.name}</b>, a: now + 1, b: steps.length })}</p>}</div>;
}
function useRunSteps(due: string, now: number, run: Row | null): Step[] {
  const { t } = useI18n();
  const f = useFormat();
  const { from, until } = fileDays(due);
  const on = (moment: unknown): string | undefined => { const at = str(moment); return at === null ? undefined : f.day(at); };
  return [
    { name: t(now > 0 ? "mo.way.checked" : "run.check"), under: on(run?.["created_at"]) },
    { name: t("mo.way.look"), under: on(run?.["announced_at"]) },
    { name: t("mo.way.told"), under: on(run?.["announced_at"]) },
    { name: t("run.file"), under: t("mo.way.fromUntil", { a: f.day(from), b: f.day(until) }) },
    { name: t("run.booked"), under: f.day(due) },
  ].map(({ name, under }, i) => {
    const below = i === now && i < 3 ? t("mo.way.here") : i > now && i < 3 ? undefined : under;
    return { name: i < now ? <>{name} <Icon name="check" size={16} style={{ display: "inline", verticalAlign: "-2px" }} /></> : name, ...(below === undefined ? {} : { under: below }) };
  });
}
