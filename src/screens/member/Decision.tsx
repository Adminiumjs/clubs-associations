/** Why the board ended a membership, for the one it concerns: opened by the link in their mail and nowhere else. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";

export default function Decision({ port }: MemberProps) {
  const { t } = useI18n();
  const f = useFormat();
  const held = port.holds("decision");
  const read = useAsync(async () => (held ? { row: (await port.rows("decision", { limit: 1 }))[0] ?? null, club: (await port.rows("decision_club", { limit: 1 }))[0] ?? {} } : { row: null, club: {} }), [port, held]);
  if (read.status === "loading") return <MemberPage title={t("member.decision")}><Loading /></MemberPage>;
  if (read.status === "error") return <MemberPage title={t("member.decision")}><NotRead error={read.error} onRetry={read.reload} /></MemberPage>;
  const { row, club } = read.value;
  if (row === null) return <MemberPage title={t("decision.gone")}><p>{t("decision.goneSub")}</p></MemberPage>;
  const on = str(row["leaves_on"])?.slice(0, 10);
  const mail = str((club as Record<string, unknown>)["email"]);
  return (
    <MemberPage title={t("member.decision")}>
      <p>{t(row["state"] === "excluded" ? "decision.excluded" : "decision.struck", { day: on === undefined ? "–" : f.date(on), club: str((club as Record<string, unknown>)["club_name"]) ?? "" })}</p>
      <h2>{t("decision.reason")}</h2>
      <p style={{ whiteSpace: "pre-wrap" }}><bdi>{str(row["left_reason"]) ?? "–"}</bdi></p>
      <p>{t("decision.object")}</p>
      {mail === null ? null : <p><a href={`mailto:${mail}`}>{t("decision.write", { mail })}</a></p>}
    </MemberPage>
  );
}
