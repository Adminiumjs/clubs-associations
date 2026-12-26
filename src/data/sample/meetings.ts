/**
 * What the meetings' part adds: last spring's meeting with its signed minutes and the second sheet that puts a name right, and
 * the one ahead, planned and not yet called, with its seven items.
 */
import { TABLES } from "../../manifest/tables.ts";
import { full, HOUSEHOLDS, type Somebody } from "./ahornfeld.ts";
import { member, named, somebody } from "./club.ts";
import { link, type Both, type Made, type Sample } from "./maker.ts";

const knows = (table: string, column: string): boolean => TABLES.find((t) => t.ref === table)?.columns.some((c) => c.ref === column) === true;
/** Columns the app's tables do not have yet are left out. */
const only = (table: string, row: Made): Made => Object.fromEntries(Object.entries(row).filter(([c]) => knows(table, c)));

const CLUB_HOUSE: Both = ["Club house, Am Sportplatz 1", "Vereinsheim, Am Sportplatz 1"];
const LAST = { day: "2026-03-20", invited: "2026-03-06", present: 45 };
const NEXT = { day: "2027-03-19" };
interface Item { title: Both; kind: "report" | "decision" | "election" | "statutes"; text?: Both; question?: Both; needs?: string; office?: string; until?: string }
const AHEAD: readonly Item[] = [
  { title: ["Reports of the board and the treasurer", "Berichte des Vorstands und der Kasse"], kind: "report" },
  { title: ["Report of the auditors", "Bericht der Kassenprüfung"], kind: "report" },
  { title: ["Discharge of the board for 2026", "Entlastung des Vorstands für 2026"], kind: "decision", question: ["Shall the board be discharged for 2026?", "Soll der Vorstand für 2026 entlastet werden?"] },
  { title: ["Election of a treasurer", "Wahl der Kassenwartin oder des Kassenwarts"], kind: "election", text: ["Nils Roth stands", "Nils Roth tritt an"], office: "treasurer", until: "2029-03-31" },
  {
    title: ["Change of the statutes, § 8", "Änderung der Satzung, § 8"], kind: "statutes", needs: "three_quarters", question: ["Shall the head of youth belong to the board?", "Soll die Jugendleitung zum Vorstand gehören?"],
    text: [
      "Today:\n> “The board consists of the chair, the deputy chair, the treasurer and the secretary.”\nProposed:\n> “The board consists of the chair, the deputy chair, the treasurer, the secretary and the head of youth.”",
      "Heute:\n> „Der Vorstand besteht aus der oder dem Vorsitzenden, der Stellvertretung, der Kassenführung und der Schriftführung.“\nVorschlag:\n> „Der Vorstand besteht aus der oder dem Vorsitzenden, der Stellvertretung, der Kassenführung, der Schriftführung und der Jugendleitung.“",
    ],
  },
  { title: ["Fees for 2028", "Beiträge 2028"], kind: "decision", text: ["About 3% more, to full euros", "Etwa 3 % mehr, auf volle Euro"], question: ["Shall the fees rise by about 3% from 2028?", "Sollen die Beiträge ab 2028 um etwa 3 % steigen?"] },
  { title: ["Any other business", "Verschiedenes"], kind: "report" },
];
const BEFORE: readonly (Item & { result?: readonly [number, number, number]; elected?: string })[] = [
  { title: ["Reports of the board and the treasurer", "Berichte des Vorstands und der Kasse"], kind: "report" },
  { title: ["Report of the auditors", "Bericht der Kassenprüfung"], kind: "report" },
  { title: ["Discharge of the board for 2025", "Entlastung des Vorstands für 2025"], kind: "decision", question: ["Shall the board be discharged for 2025?", "Soll der Vorstand für 2025 entlastet werden?"], result: [38, 0, 7] },
  { title: ["Election of the auditors", "Wahl der Kassenprüfung"], kind: "election", question: ["Shall Ruth Seidel and Goran Ilic check the books of 2026?", "Sollen Ruth Seidel und Goran Ilic die Kasse 2026 prüfen?"], result: [43, 0, 2] },
  { title: ["Election of the secretary", "Wahl der Schriftführung"], kind: "election", office: "secretary", until: "2029-03-31", question: ["Shall Lena Hoffmann become secretary until 2029?", "Soll Lena Hoffmann bis 2029 die Schriftführung übernehmen?"], result: [44, 0, 1], elected: "Lena Hoffmann" },
  { title: ["Any other business", "Verschiedenes"], kind: "report" },
];
const MINUTES: Both = [
  `TSV Ahornfeld 1921 e.V.
# Minutes of the general meeting
Fri 20 Mar 2026, 19:00 to 20:40, Club house, Am Sportplatz 1. In the chair: Petra Winkler. Minutes: Lena Hoffmann.
Invited on 6 Mar 2026 by mail and by post, 14 days before, with all six items. Of 179 with a vote 45 are here. The list of names is enclosed.
## 1 Reports of the board and the treasurer
Petra Winkler and Murat Aydin report on 2025.
## 2 Report of the auditors
The auditors have read the book of 2025 and propose the discharge.
## 3 Discharge of the board for 2025
Yes 38, no 0, abstained 7. The board is discharged.
## 4 Election of the auditors
Ruth Seidel and Goran Illic stand. Yes 43, no 0, abstained 2. They are elected and accept.
## 5 Election of the secretary
Lena Hoffmann stands. Yes 44, no 0, abstained 1. She is elected until 2029 and accepts.
## 6 Any other business
Karim Haddad thanks everybody who painted the club house.
~ Petra Winkler | in the chair
~ Lena Hoffmann | minutes`,
  `TSV Ahornfeld 1921 e.V.
# Protokoll der Mitgliederversammlung
Fr., 20. März 2026, 19:00 bis 20:40, Vereinsheim, Am Sportplatz 1. Leitung: Petra Winkler. Protokoll: Lena Hoffmann.
Eingeladen am 6. März 2026 per Mail und per Post, 14 Tage vorher, mit allen sechs Punkten. Von 179 Stimmberechtigten sind 45 da. Die Namensliste liegt bei.
## 1 Berichte des Vorstands und der Kasse
Petra Winkler und Murat Aydin berichten über 2025.
## 2 Bericht der Kassenprüfung
Die Kassenprüfung hat das Kassenbuch 2025 gelesen und schlägt die Entlastung vor.
## 3 Entlastung des Vorstands für 2025
Ja 38, Nein 0, enthalten 7. Der Vorstand ist entlastet.
## 4 Wahl der Kassenprüfung
Ruth Seidel und Goran Illic treten an. Ja 43, Nein 0, enthalten 2. Sie sind gewählt und nehmen an.
## 5 Wahl der Schriftführung
Lena Hoffmann tritt an. Ja 44, Nein 0, enthalten 1. Sie ist bis 2029 gewählt und nimmt an.
## 6 Verschiedenes
Karim Haddad dankt allen, die das Vereinsheim gestrichen haben.
~ Petra Winkler | Leitung
~ Lena Hoffmann | Protokoll`,
];
const SECOND: Both = [
  `TSV Ahornfeld 1921 e.V.
# Second sheet to the minutes of 20 Mar 2026
Item 4 of the minutes names the auditors as “Ruth Seidel and Goran Illic”. Right is: Ruth Seidel and Goran Ilic.
The first sheet stays as it was signed. Written on Tue 14 Apr 2026.
~ Petra Winkler | in the chair
~ Lena Hoffmann | minutes`,
  `TSV Ahornfeld 1921 e.V.
# Zweites Blatt zum Protokoll vom 20. März 2026
Punkt 4 des Protokolls nennt für die Kassenprüfung „Ruth Seidel und Goran Illic“. Richtig ist: Ruth Seidel und Goran Ilic.
Das erste Blatt bleibt, wie es unterschrieben wurde. Geschrieben am Di., 14. April 2026.
~ Petra Winkler | Leitung
~ Lena Hoffmann | Protokoll`,
];

const itemsOf = (s: Sample, meeting: string, list: readonly Item[]) =>
  list.forEach((i, at) =>
    s.add("agenda_items", only("agenda_items", {
      meeting_id: link(meeting), late: 0, position: at + 1, title: i.title, text: i.text ?? null, kind: i.kind, needs: i.needs ?? "simple", question: i.question ?? null,
      office_id: i.office === undefined ? null : link(`office:${i.office}`), until_on: i.until ?? null,
    }), `${meeting}:item:${String(at + 1)}`));

export function meetingsRows(s: Sample): void {
  // How this club counts: fourteen days from the day a mail goes out, motions a week before, one vote for somebody else.
  s.change("club", only("settings", { invite_whole_days: false, invite_counts: "sent", motion_days: 7, proxies_most: 1 }));

  // ── last spring ──
  const last = s.add("meetings", only("meetings", {
    title: ["General meeting 2026", "Mitgliederversammlung 2026"], starts_at: `${LAST.day} 19:00`, place: CLUB_HOUSE, way: "hall", state: "signed", settings_id: link("club"), invited_at: `${LAST.invited} 18:10`, invite_by: LAST.invited, began_at: `${LAST.day} 19:02`, ended_at: `${LAST.day} 20:40`,
  }), "meeting:2026");
  itemsOf(s, "meeting:2026", BEFORE);
  const were = HOUSEHOLDS.flatMap((h) => h.people.map((p) => ({ p, mail: h.mail && p.post !== true }))).filter(({ p }) => p.no !== undefined && Number(String(s.of(`member:${full(p)}`)["joined_on"]).slice(0, 4)) < 2026);
  const votes = (p: Somebody) => p.kind !== "supporter" && p.born <= 2009;
  const must = ["Petra Winkler", "Karim Haddad", "Murat Aydin", "Lena Hoffmann", "Ines Albers", "Dirk Naumann", "Nils Roth", "Ruth Seidel", "Goran Ilic", "Ewald Thiel"];
  const voters = were.filter(({ p }) => votes(p));
  const came = new Set([...voters.filter(({ p }) => must.includes(full(p))), ...voters.filter(({ p }) => !must.includes(full(p))).filter((_, i) => i % 4 === 1)].slice(0, LAST.present).map(({ p }) => p));
  for (const { p, mail } of were) {
    const how = mail && p.kind !== "child" ? "mail" : "post";
    s.add("meeting_people", only("meeting_people", {
      meeting_id: last, member_id: member(p), member_no: p.no, told_id: named(p), invited_how: how, invited_on: LAST.invited, posted_on: how === "post" ? LAST.invited : null, has_vote: votes(p), no_vote_why: votes(p) ? null : p.kind === "supporter" ? "kind" : "age",
      ...(came.has(p) ? { here: "hall", votes_here: true, came_at: `${LAST.day} 18:${String(30 + (p.no! % 30))}`, signed: true } : {}),
    }));
  }
  BEFORE.forEach((i, at) => {
    if (i.result === undefined) return;
    const [yes, no, abstained] = i.result;
    s.add("results", only("results", { agenda_item_id: link(`meeting:2026:item:${String(at + 1)}`), question: i.question!, yes, no, abstained, needs: "simple", slot: i.elected === undefined ? "1" : "1-1", votes_here: LAST.present, elected_id: i.elected === undefined ? null : named(somebody(i.elected)), accepted: i.elected === undefined ? null : true }), `result:2026:${String(at + 1)}`);
  });
  s.change("term:secretary", { elected_at_id: link("result:2026:5") });
  const people = { meeting_id: last, leader_id: named(somebody("Petra Winkler")), writer_id: named(somebody("Lena Hoffmann")), state: "signed" };
  const first = s.add("minutes", { ...people, text: MINUTES, signed_on: "2026-03-27" }, "minutes:2026");
  s.add("minutes", only("minutes", { ...people, text: SECOND, signed_on: "2026-04-14", corrects_id: first, sheet_no: 2 }), "minutes:2026:2");

  // ── the one ahead ──
  const next = s.add("meetings", { title: ["General meeting 2027", "Mitgliederversammlung 2027"], starts_at: `${NEXT.day} 19:00`, place: CLUB_HOUSE, way: "both", how_to_join: ["The link comes with the invitation and opens at 18:45.", "Der Link kommt mit der Einladung und öffnet um 18:45 Uhr."] }, "meeting:2027");
  itemsOf(s, "meeting:2027", AHEAD);
  if (knows("motions", "id"))
    s.add("motions", { meeting_id: next, person_id: named(somebody("Dirk Naumann")), title: ["Two benches for the ground", "Zwei Bänke für den Sportplatz"], text: ["The club buys two benches for up to €600.", "Der Verein kauft zwei Bänke für höchstens 600 €."], received_on: "2027-02-26" }, "motion:benches");
}
