/** The trainings of the next two weeks, of everybody this page speaks for, and saying that somebody can't come. */
import { addDays, instantIn } from "../../i18n/format.ts";
import { byId, idOf, str, yes, type Row } from "../rows.ts";
import { today, type Someone } from "./people.ts";
import { isRefusal, type PublicPort } from "./port.ts";

export const DAYS_SHOWN = 14;
export interface Training {
  id: string;
  starts: string;
  ends: string;
  place: string | null;
  cancelled: boolean;
  why: string | null;
  group: string;
  department: Row | null;
  who: Someone;
  /** Their place in the group, which a mark hangs on. */
  spot: string;
  /** What is noted already. */
  mark: Row | null;
}
export const cantCome = (t: Pick<Training, "mark">): boolean => t.mark?.["mark"] === "excused";

async function ofOne(port: PublicPort, who: Someone, departments: ReadonlyMap<string, Row>, days: number): Promise<Training[]> {
  const child = who.child;
  const [spots, groups, marks, trainings] = await Promise.all([
    port.rows("my_places", { child }), port.rows("my_groups", { child }).then(byId), port.rows("marks", { child }),
    port.rows("trainings", { child, order: "starts_at.asc", where: [{ column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }, { column: "starts_at", op: "lte", value: instantIn(addDays(today(port), days), "00:00", port.zone()) }] }),
  ]);
  return trainings.flatMap((t) => {
    const spot = spots.find((s) => yes(s["active"]) && idOf(s["group_id"]) === idOf(t["group_id"]));
    const group = groups.get(String(t["group_id"]));
    if (spot === undefined || group === undefined) return [];
    return [{
      id: String(t["id"]), starts: String(t["starts_at"]), ends: String(t["ends_at"]), place: str(t["place"]) ?? str(group["place_text"]), cancelled: t["state"] === "cancelled", why: str(t["why"]),
      group: str(group["name"]) ?? "", department: departments.get(String(group["department_id"])) ?? null, who, spot: String(spot["id"]),
      mark: marks.find((m) => idOf(m["training_id"]) === idOf(t["id"]) && idOf(m["group_member_id"]) === idOf(spot["id"])) ?? null,
    }];
  });
}
/** By time; two children in one group stand beside each other. */
export async function readTrainings(port: PublicPort, people: readonly Someone[], days = DAYS_SHOWN): Promise<Training[]> {
  if (!port.has("sport") || people.length === 0) return [];
  const departments = byId(await port.rows("departments"));
  const all = (await Promise.all(people.map((p) => ofOne(port, p, departments, days)))).flat();
  return all.sort((a, b) => a.starts.localeCompare(b.starts) || a.id.localeCompare(b.id) || a.who.first.localeCompare(b.who.first));
}
/** Tells the trainer. Pressed again after an answer that got lost, the note is there already. */
export async function sayCantCome(port: PublicPort, t: Training): Promise<void> {
  const whom = { child: t.who.child };
  if (t.mark !== null) return void (await port.change("say_again", String(t.mark["id"]), { mark: "excused" }, whom));
  try {
    await port.make("marks", { training_id: t.id, group_member_id: t.spot, mark: "excused" }, whom);
  } catch (error) {
    if (!isRefusal(error)) throw error;
    const there = (await port.rows("marks", whom)).find((m) => idOf(m["training_id"]) === t.id && idOf(m["group_member_id"]) === t.spot);
    if (there === undefined) throw error;
    if (there["mark"] !== "excused") await port.change("say_again", String(there["id"]), { mark: "excused" }, whom);
  }
}
