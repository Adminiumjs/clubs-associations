/**
 * What a visitor does not have to press themselves on the evening of the general meeting: forty at the door, the counts of
 * the items after the one they counted, and the end. Done as the person at the door, through the port the page uses.
 *
 * Demo build only.
 */
import { byId, idOf, num, str, yes, type Row } from "../data/rows.ts";
import type { Needs } from "../screens/meetings/logic/count.ts";
import type { StaffPort } from "../staff/port.ts";
import { begin, close, evening, inForce, minutesOf, startMinutes, takesOffice, votesNow, writeResult } from "../staff/ports/meetings.ts";

/** Who works for the club comes, and every fourth of the others. */
const COME = 45;
export async function gather(port: StaffPort, meeting: string, open: string, but: string | null = null): Promise<void> {
  const list = (await port.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: meeting }] })).filter((r) => yes(r["has_vote"]));
  const people = byId(await port.rows("people"));
  const staff = new Set((await port.rows("office_terms")).map((t) => idOf(t["person_id"])));
  const mine = list.filter((r) => idOf(r["person_id"]) === idOf(r["told_id"]));
  const others = mine.filter((r) => !staff.has(idOf(r["person_id"])) && people.get(String(r["person_id"]))?.["name"] !== but);
  const chosen = [...mine.filter((r) => staff.has(idOf(r["person_id"])) && people.get(String(r["person_id"]))?.["name"] !== but), ...others.filter((_, i) => i % 4 === 1), ...others.filter((_, i) => i % 4 === 3)].slice(0, but === null ? COME : COME - 1);
  const at = Date.parse(open);
  const here = list.filter((r) => yes(r["votes_here"])).length;
  // Somebody who is there already, by whomever's press, stays as they are.
  if (here < COME - 1) for (const [i, r] of chosen.entries()) if (str(r["came_at"]) === null) await port.update("meeting_people", String(r["id"]), { here: "hall", votes_here: true, came_at: new Date(at + (i % 20) * 60_000).toISOString() });
  if (but === null) for (const r of mine) if (people.get(String(r["person_id"]))?.["name"] === "Dirk Naumann" && str(r["came_at"]) === null) await port.update("meeting_people", String(r["id"]), { here: "hall", votes_here: true, came_at: new Date(at + 25 * 60_000).toISOString() });
}
/** So many of those here say no, and so many keep out of it: item by item. */
const VOTES: Record<number, readonly [number, number]> = { 3: [0, 7], 4: [0, 2], 5: [4, 3], 6: [6, 5] };
export async function vote(port: StaffPort, meeting: string): Promise<void> {
  const e = (await evening(port, meeting))!;
  if (e.meeting["state"] !== "invited") return;
  const row: Row = await begin(port, e.meeting);
  const here = await votesNow(port, meeting);
  const there = new Set(inForce(e.results).map((r) => String(r["agenda_item_id"])));
  for (const item of e.items) {
    const [no, abstained] = VOTES[num(item["position"]) ?? 0] ?? [];
    if (no === undefined || abstained === undefined || there.has(String(item["id"]))) continue;
    const elected = item["kind"] === "election" ? String([...e.people.values()].find((p) => p["name"] === "Nils Roth")!["id"]) : null;
    const result = await writeResult(port, e.rules, { item, question: str(item["question"]) ?? str(item["title"])!, yes: here - no - abstained, no, abstained, needs: String(item["needs"] ?? "simple") as Needs, elected });
    if (elected !== null) await takesOffice(port, String(result["id"]), true);
  }
  await close(port, row);
  const name = (who: string) => [...e.people.values()].find((p) => p["name"] === who)?.["id"];
  if ((await minutesOf(port, meeting)).length === 0) await startMinutes(port, meeting, { leader: String(name("Petra Winkler")), writer: String(name("Lena Hoffmann")) });
}
