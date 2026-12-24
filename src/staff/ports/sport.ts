/** Departments and training: a trainer's own groups, who came, who helps. Its screens read and save through here. */
import type { Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

/** The groups of whoever is signed in; Adminium gives them no others. */
export const myGroups = (port: StaffPort): Promise<Row[]> => port.rows("groups", { order: "position.asc" });
export const listOf = (port: StaffPort, group: string): Promise<Row[]> => port.rows("group_members", { where: [{ column: "group_id", op: "eq", value: group }], order: "name.asc" });
export const trainingsFrom = (port: StaffPort, at: number, group?: string): Promise<Row[]> =>
  port.rows("trainings", { where: [{ column: "starts_at", op: "gte", value: new Date(at).toISOString() }, ...(group === undefined ? [] : [{ column: "group_id", op: "eq" as const, value: group }])], order: "starts_at.asc" });
/** One tick beside a name; pressed again it is changed, never made twice. */
export async function mark(port: StaffPort, training: string, groupMember: Row, how: "here" | "away" | "excused"): Promise<Row> {
  const [there] = await port.rows("attendance", { where: [{ column: "training_id", op: "eq", value: training }, { column: "group_member_id", op: "eq", value: groupMember["id"] }] });
  return there === undefined ? port.save("attendance", { training_id: training, person_id: groupMember["person_id"], group_member_id: groupMember["id"], mark: how }) : port.update("attendance", String(there["id"]), { mark: how });
}
