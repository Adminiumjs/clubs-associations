/** An invitation: the day as big as a number on a shirt, whether one has a vote, and every item with its whole text. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Shirt } from "../../components/club.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { calendarFile, idOfMeeting, isAhead, readInvitations, type Invitation } from "../../data/public/meeting.ts";
import type { Family } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { str, yes, type Row } from "../../data/rows.ts";
import { weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { fromText } from "../meetings/logic/sheet.ts";
import { LinkTo, Read, Sect, Signed, useNames } from "./parts.tsx";

const back = () => goCustomer("home");
export default function Meeting({ port, rest }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("member.meeting")} back={back}>{(family) => <Found port={port} family={family} id={rest} />}</Signed>;
}
function Found({ port, family, id }: { port: PublicPort; family: Family; id: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useAsync(() => readInvitations(port, family.people), [port, family]);
  const all = read.status === "ready" ? read.value : [];
  const one = id === null ? all[0] : all.find((m) => idOfMeeting(m) === id);
  const off = one?.meeting["state"] === "called_off";
  const title = one === undefined ? t(read.status === "ready" ? "mb.meet.none" : "member.meeting") : off ? t("mb.meet.off", { d: f.day(String(one.meeting["starts_at"])) }) : (str(one.meeting["title"]) ?? t("member.meeting"));
  return (
    <MemberPage title={title} onBack={back}>
      <Read of={read}>{(list) => (one === undefined ? <p>{t("mb.meet.noneSub")}</p> : <><Shown port={port} one={one} /><More list={list.filter((m) => m !== one)} /></>)}</Read>
    </MemberPage>
  );
}
const LINK = /(https?:\/\/[^\s<>"]+)/g;
/** The club's own words, with an address in them to press. */
const Words = ({ children }: { children: string }) => <p style={{ whiteSpace: "pre-line" }}><bdi>{children.split(LINK).map((x, i) => (i % 2 === 1 ? <a key={i} href={x} rel="noopener noreferrer"><bdi dir="ltr">{x}</bdi></a> : x))}</bdi></p>;

/** What is decided on, word for word, and how many yes it takes. */
function Item({ item, no }: { item: Row; no: number }) {
  const { t } = useI18n();
  const [text, question] = [str(item["text"]), item["kind"] === "report" ? null : str(item["question"])];
  const needs = item["kind"] !== "report" && (item["needs"] === "two_thirds" || item["needs"] === "three_quarters") ? item["needs"] : null;
  return (
    <li className="row" style={{ alignItems: "flex-start", gap: 8 }}>
      <b className="hd" style={{ flex: "0 0 28px", fontSize: 19 }} aria-hidden="true">{no}</b>
      <div className="grow col" style={{ gap: 6 }}>
        <p style={{ fontSize: 18, lineHeight: 1.4 }}><b><bdi>{str(item["title"]) ?? ""}</bdi></b></p>
        {text === null ? null : item["kind"] !== "statutes" ? <Words>{text}</Words> : fromText(text).map((b, i) => ("text" in b ? (b.kind === "quote" ? <blockquote key={i} className="mb-quote"><bdi>{b.text}</bdi></blockquote> : <p key={i}><bdi>{b.text}</bdi></p>) : null))}
        {question === null ? null : <p><b><bdi>{question}</bdi></b></p>}
        {needs === null ? null : <p className="mut">{t(`mb.meet.needs.${needs}`)}</p>}
        {yes(item["late"]) ? <p className="mut">{t("mb.meet.late")}</p> : null}
      </div>
    </li>
  );
}
function Shown({ port, one }: { port: PublicPort; one: Invitation }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const names = useNames();
  const { meeting, agenda, invited } = one;
  const at = String(meeting["starts_at"]);
  const day = f.dayOf(at);
  const [place, how, why] = [str(meeting["place"]), str(meeting["how_to_join"]), str(meeting["why"])];
  const online = meeting["way"] === "both" || meeting["way"] === "online";
  if (meeting["state"] === "called_off")
    return <div className="rule col" style={{ paddingTop: 16 }}>{why === null ? null : <p className="mb-lead"><bdi>{why}</bdi></p>}<p>{t("mb.meet.offSub")}</p></div>;
  const save = () => {
    const file = URL.createObjectURL(new Blob([calendarFile({ id: idOfMeeting(one), title: str(meeting["title"]) ?? "", starts: at, place, words: how ?? "", host: window.location.hostname }, port.now())], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = file;
    a.download = "meeting.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(file), 60_000);
  };
  const self = invited.find((x) => x.who.child === null);
  const kids = invited.filter((x) => x.who.child !== null);
  const [vote, no] = [kids.filter((x) => x.votes), kids.filter((x) => !x.votes)];
  const called = (list: typeof kids) => names(list.map((x) => x.who.first));
  const on = invited.find((x) => x.on !== null)?.on ?? null;
  const ahead = isAhead(port, one);
  return (
    <>
      <div className="col">
        <div className="mb-day">
          <Shirt name={new Intl.DateTimeFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale, { month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`))} no={String(Number(day.slice(8, 10)))} size={150} />
          <p className="mb-lead"><b>{weekdayText(locale, day, "long")}</b><br />{f.time(at)}</p>
        </div>
        <p className="mb-lead">{[place, meeting["way"] === "both" ? t("mb.meet.orOnline") : meeting["way"] === "online" ? t("mb.meet.online") : null].filter((x) => x !== null).map((x, i) => <span key={i}>{i > 0 ? " · " : null}<bdi>{x}</bdi></span>)}</p>
      </div>
      {!ahead ? <p className="mut">{t("mb.meet.over")}</p> : (
        <div className="mb-why">
          <Icon name={self?.votes === true || vote.length > 0 ? "vote" : "info"} size={26} />
          <div className="col" style={{ gap: 6 }}>
            {self === undefined ? null : <p className="mb-lead"><b>{t(self.votes ? "mb.meet.vote" : "mb.meet.noVote")}</b></p>}
            {vote.length === 0 ? null : <p>{t("mb.meet.voteFor", { k: called(vote) })}</p>}
            {no.length === 0 ? null : <p>{t("mb.meet.noVoteFor", { k: called(no) })}</p>}
            <p>{t("mb.meet.justCome")}</p>
          </div>
        </div>
      )}
      {ahead ? <Btn wide icon="calendar-plus" onClick={save}>{t("mb.meet.calendar")}</Btn> : null}
      {agenda.length === 0 ? null : (
        <Sect title={t("mb.meet.items", { n: agenda.length })}>
          <ol className="rows">
            {agenda.map((a, i) => <Item key={String(a["id"])} item={a} no={i + 1} />)}
          </ol>
        </Sect>
      )}
      {online && how !== null ? <Sect title={t("mb.meet.joinOnline")}><div style={{ paddingTop: 12 }}><Words>{how}</Words></div></Sect> : null}
      {on === null ? null : <p className="mut">{t("mb.meet.invited", { d: f.date(on) })}</p>}
    </>
  );
}
function More({ list }: { list: readonly Invitation[] }) {
  const { t } = useI18n();
  const f = useFormat();
  if (list.length === 0) return null;
  return <Sect title={t("mb.meet.others")}><ul className="rows mb-links">{list.map((m) => <li key={idOfMeeting(m)}><LinkTo icon="gavel" view="meeting" rest={idOfMeeting(m)}><b><bdi>{str(m.meeting["title"]) ?? ""}</bdi></b><br /><span className="mut">{f.date(String(m.meeting["starts_at"]))}</span></LinkTo></li>)}</ul></Sect>;
}
