/** The letter of a membership the board has ended: from the club to the member, or to whoever answers for them. */
import { Paper } from "../../components/club.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { nameOf } from "../../staff/ports/office.ts";

export function StruckLetter({ club, member, person, to, on }: { club: Row; member: Row; person: Row; to: Row; on: string }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const day = String(member["leaves_on"]).slice(0, 10);
  const same = to["id"] === person["id"];
  return (
    <Paper label={t("office.letter.title", { name: nameOf(person) })}>
      <div className="col" style={{ gap: 28 }}>
        <p>{[str(club["club_name"]), str(club["street"]), [str(club["zip"]), str(club["town"])].filter((x) => x !== null).join(" ")].filter((x) => x !== null && x !== "").join(" · ")}</p>
        <address style={{ fontStyle: "normal" }}>
          <bdi>{nameOf(to)}</bdi><br />
          <bdi>{str(to["street"]) ?? str(person["street"])}</bdi><br />
          <bdi>{[str(to["zip"]) ?? str(person["zip"]), str(to["town"]) ?? str(person["town"])].filter((x) => x !== null).join(" ")}</bdi>
        </address>
        <p className="end">{f.date(on)}</p>
        <h2>{t("office.letter.subject", { no: String(member["number_seq"]) })}</h2>
        <p>{t("office.letter.hello", { name: nameOf(to) })}</p>
        <p>{same ? t(member["state"] === "excluded" ? "office.letter.excluded" : "office.letter.struck", { day: f.date(day) }) : t("office.letter.child", { day: f.date(day), name: nameOf(person) })}</p>
        <p style={{ whiteSpace: "pre-line" }}>{str(member["left_reason"]) ?? str(member["board_reason"])}</p>
        <p>{t("office.letter.object", { mail: str(club["board_email"]) ?? str(club["email"]) ?? t("office.letter.board") })}</p>
        <p>{t("office.letter.end")}</p>
        <p style={{ paddingTop: 40 }}>{str(club["club_name"])}{comma}{t("office.letter.board")}</p>
      </div>
    </Paper>
  );
}
