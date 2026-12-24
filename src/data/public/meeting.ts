/** Invitations to the club's meetings, and the file that puts one into a calendar. */
import { byId, groupBy, idOf, num, str, yes, type Row } from "../rows.ts";
import type { Someone } from "./people.ts";
import type { PublicPort } from "./port.ts";

export interface Invitation {
  meeting: Row;
  agenda: Row[];
  /** Everybody this page speaks for who was invited, and whether they vote. */
  invited: { who: Someone; votes: boolean; on: string | null; how: string | null }[];
}
/** The next one first, then those that are over, the latest first. */
export async function readInvitations(port: PublicPort, people: readonly Someone[]): Promise<Invitation[]> {
  if (!port.has("meetings")) return [];
  const each = await Promise.all(people.map(async (who) => {
    const [invited, meetings, agenda] = await Promise.all([port.rows("invited", { child: who.child }), port.rows("meetings", { child: who.child }), port.rows("agenda", { child: who.child })]);
    return { who, invited, meetings: byId(meetings), agenda: groupBy(agenda, "meeting_id") };
  }));
  const all = new Map<string, Invitation>();
  for (const { who, invited, meetings, agenda } of each)
    for (const row of invited) {
      const id = String(row["meeting_id"]);
      const meeting = meetings.get(id);
      if (meeting === undefined) continue;
      const one = all.get(id) ?? { meeting, agenda: [...(agenda.get(id) ?? [])].sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)), invited: [] };
      one.invited.push({ who, votes: yes(row["has_vote"]), on: str(row["invited_on"]), how: str(row["invited_how"]) });
      all.set(id, one);
    }
  const at = (i: Invitation) => Date.parse(String(i.meeting["starts_at"]));
  const now = port.now() - 12 * 3_600_000;
  const [ahead, past] = [[...all.values()].filter((i) => at(i) >= now), [...all.values()].filter((i) => at(i) < now)];
  return [...ahead.sort((a, b) => at(a) - at(b)), ...past.sort((a, b) => at(b) - at(a))];
}
export const isAhead = (port: PublicPort, i: Invitation): boolean => Date.parse(String(i.meeting["starts_at"])) >= port.now();
export const idOfMeeting = (i: Invitation): string => idOf(i.meeting["id"]) ?? "";

const stamp = (at: number): string => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");
const plain = (text: string): string => text.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
/** Lines of a calendar file end after 75 bytes and go on behind a space. */
function folded(line: string): string {
  const out: string[] = [];
  let part = "";
  let size = 0;
  for (const letter of line) {
    const bytes = new TextEncoder().encode(letter).length;
    if (size + bytes > 74) {
      out.push(part);
      [part, size] = [" ", 1];
    }
    part += letter;
    size += bytes;
  }
  return [...out, part].join("\r\n");
}
/** Two hours long, for a meeting has no end of its own. */
export function calendarFile({ id, title, starts, place, words, host }: { id: string; title: string; starts: string; place: string | null; words: string; host: string }, now: number): string {
  const at = Date.parse(starts);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Adminium//Clubs//EN", "BEGIN:VEVENT", `UID:meeting-${id}@${host}`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 2 * 3_600_000)}`, `SUMMARY:${plain(title)}`,
    ...(place === null ? [] : [`LOCATION:${plain(place)}`]), ...(words === "" ? [] : [`DESCRIPTION:${plain(words)}`]), "END:VEVENT", "END:VCALENDAR", "",
  ].map(folded).join("\r\n");
}
