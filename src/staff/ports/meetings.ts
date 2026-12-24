/** The general meeting: calling it, inviting everybody who belongs there, counting, and the minutes. Its screens read and save through here. */
import { yes, type Row } from "../../data/rows.ts";
import { today, type StaffPort } from "../port.ts";

export const call = (port: StaffPort, meeting: Row, agenda: readonly Row[]): Promise<Row> => port.save("meetings", meeting, { children: { agenda_items: agenda.map((a, i) => ({ position: i + 1, ...a })) } });
/** Writes down who is invited and how, then invites. The mails go out with the word "invited", never before. */
export async function invite(port: StaffPort, meeting: string): Promise<Row> {
  const [settings, members, people, kinds, there] = await Promise.all([
    port.rows("settings", { limit: 1 }), port.rows("members", { where: [{ column: "state", op: "in", value: ["active", "leaving"] }] }), port.rows("people"), port.rows("member_kinds"), port.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: meeting }] }),
  ]);
  const listed = new Set(there.map((r) => r["member_id"]));
  const mail = new Map(people.map((p) => [p["id"], p["email"] !== null && p["no_mail_since"] === null && p["bounced_at"] === null]));
  const born = new Map(people.map((p) => [p["id"], String(p["born_on"] ?? "")]));
  const votes = new Map(kinds.map((k) => [k["id"], yes(k["votes"])]));
  const day = today(port);
  const age = Number(settings[0]?.["vote_from_age"] ?? 18);
  const oldEnough = `${String(Number(day.slice(0, 4)) - age)}${day.slice(4)}`;
  for (const m of members.filter((x) => !listed.has(x["id"])))
    await port.save("meeting_people", { meeting_id: meeting, member_id: m["id"], member_no: m["number_seq"], invited_how: mail.get(m["person_id"]) === true ? "mail" : "post", invited_on: day, has_vote: votes.get(m["kind_id"]) === true && (born.get(m["person_id"]) === "" || born.get(m["person_id"])! <= oldEnough) });
  return port.update("meetings", meeting, { state: "invited", settings_id: settings[0]?.["id"] });
}
