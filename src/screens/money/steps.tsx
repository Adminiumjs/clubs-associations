/** The five steps every run takes, with the days that are known. */
import type { Step } from "../../components/club.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { fileDays } from "../../sepa/index.ts";

export function useRunSteps(due: string, now = 0): Step[] {
  const { t } = useI18n();
  const f = useFormat();
  const { from } = fileDays(due);
  return [
    { name: t("run.check") },
    { name: t("mo.way.look") },
    { name: t("mo.way.told") },
    { name: t("run.file"), under: t("mo.way.from", { d: f.day(from) }) },
    { name: t("run.booked"), under: f.day(due) },
  ].map((s, i) => (i === now ? { ...s, under: t("mo.way.here") } : s));
}
