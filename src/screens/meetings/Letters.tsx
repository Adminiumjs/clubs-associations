/** The invitation as a letter, for whoever has no mail address; and the letter that says it is another day, or that it is off. */
import { Paper } from "../../components/club.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { Letter } from "../../staff/ports/meetings.ts";
import { fromText } from "./logic/sheet.ts";

const placeOf = (r: Row | undefined): string => [str(r?.["zip"]), str(r?.["town"])].filter((x) => x !== null).join(" ");
export function MeetingLetter({ club, meeting, items, letter, people, on, by, votes, again = false }: { club: Row; meeting: Row; items: readonly Row[]; letter: Letter; people: ReadonlyMap<string, Row>; on: string; /** Who sends it, for the board. */ by: string; /** Whether a member votes, or a parent for them. */ votes: (row: Row) => "own" | "parent" | "none"; again?: boolean }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const to = letter.person;
  const names = letter.rows.map((r) => people.get(String(r["person_id"])));
  const child = letter.rows.filter((r) => String(r["person_id"]) !== String(to?.["id"]));
  // Living under one roof, a child's own row may hold the address its parent's does not.
  const home = [to, ...names].find((p) => str(p?.["street"]) !== null);
  const at = String(meeting["starts_at"]);
  const off = meeting["state"] === "called_off";
  return (
    <Paper label={t("gm.l.title", { name: str(to?.["name"]) ?? "" })}>
      <div className="col gm-letter">
        <p className="sm">{[str(club["club_name"]), str(club["street"]), placeOf(club)].filter((x) => x !== null && x !== "").join(" · ")}</p>
        <address><bdi>{str(to?.["name"])}</bdi><br /><bdi>{str(home?.["street"])}</bdi><br /><bdi>{placeOf(home)}</bdi></address>
        <p className="end">{f.date(on)}</p>
        <h2>{t(off ? "gm.l.off" : again ? "gm.l.again" : "gm.l.subject", { title: str(meeting["title"]) ?? "" })}</h2>
        <p>{t("gm.l.hello", { name: str(to?.["name"]) ?? "" })}</p>
        {off ? <><p>{t("gm.l.offSay", { title: str(meeting["title"]) ?? "", day: f.dayYear(at) })}</p><p style={{ whiteSpace: "pre-line" }}>{str(meeting["why"])}</p></> : (
          <>
            <p>{child.length === 0 ? t("gm.l.say") : t("gm.l.sayChild", { names: child.map((r) => str(people.get(String(r["person_id"]))?.["name"]) ?? "").join(comma) })}</p>
            <p className="gm-l-when"><b>{f.dayYear(at)}{comma}{f.time(at)}</b><br />{[str(meeting["place"]), meeting["way"] === "hall" ? null : t("gm.l.online")].filter((x) => x !== null).join(comma)}</p>
            {str(meeting["how_to_join"]) === null ? null : <p style={{ whiteSpace: "pre-line" }}>{str(meeting["how_to_join"])}</p>}
            <h3>{t("gm.l.agenda")}</h3>
            <ol className="gm-l-items">
              {items.map((i) => <li key={String(i["id"])}><b>{String(i["position"])}</b><div><b><bdi>{str(i["title"])}</bdi></b>{str(i["text"]) === null ? null : fromText(str(i["text"])!).map((b, k) => ("text" in b ? <p key={k} className={b.kind === "quote" ? "gm-quote" : undefined}><bdi>{b.text}</bdi></p> : null))}{str(i["question"]) === null ? null : <p><bdi>{str(i["question"])}</bdi></p>}</div></li>)}
            </ol>
            {letter.rows.map((r) => <p key={String(r["id"])}>{t(`gm.l.vote.${votes(r)}`, { name: str(people.get(String(r["person_id"]))?.["name"]) ?? "" })}</p>)}
          </>
        )}
        <p className="end-of">{t("gm.l.end")}<br /><br /><br /><bdi>{by}</bdi><br />{t("gm.l.board", { club: str(club["club_name"]) ?? "" })}</p>
      </div>
    </Paper>
  );
}
