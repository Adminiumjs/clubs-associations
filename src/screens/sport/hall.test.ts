// @vitest-environment happy-dom
/** The list in a hall with a bad line: nothing ticked is lost, nobody is marked twice, and what a family said is not written over. */
import { beforeEach, expect, it } from "vitest";

import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { World } from "../../data/world.ts";
import { SessionPortError } from "@adminiumjs/app-kit/staff";
import type { StaffPort } from "../../staff/port.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { comeCount, hallDesk, markOf, waitingHere, type Desk } from "./hall.ts";

let world: World;
let line: { up: boolean; eats: boolean; /** The line breaks after so many more writes. */ writes: number };
/** Somebody's phone; `line` cuts it off, or loses the answer after Adminium has saved. */
function phone(who = "tobias"): StaffPort {
  const port = sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === who)!);
  const cut = <A extends unknown[], R>(work: (...a: A) => Promise<R>, writes = false) => async (...a: A): Promise<R> => {
    if (!line.up || (writes && line.writes <= 0)) throw new TypeError("no line");
    if (writes) line.writes -= 1;
    const out = await work(...a);
    if (writes && line.eats) throw new TypeError("the answer was lost");
    return out;
  };
  return { ...port, rows: cut(port.rows), row: cut(port.row), update: cut(port.update, true), save: cut(port.save, true) };
}
let id: string;
beforeEach(() => {
  localStorage.clear();
  line = { up: true, eats: false, writes: Number.POSITIVE_INFINITY };
  world = sampleWorld();
  const dolphins = world.rows.get("groups")!.find((g) => g["name"] === "Dolphins")!;
  // Tuesday's training, two days after the sample's own Monday evening.
  id = String(world.rows.get("trainings")!.find((t) => t["group_id"] === dolphins["id"] && t["state"] === "planned" && String(t["starts_at"]) > "2027-03-01")!["id"]);
  // The sample has a child off for the dentist; here every list starts untouched.
  world.rows.set("attendance", world.rows.get("attendance")!.filter((a) => String(a["training_id"]) !== id));
});
const saved = () => world.rows.get("attendance")!.filter((a) => String(a["training_id"]) === id);
const here = () => saved().filter((a) => a["mark"] === "here").length;
const training = () => world.rows.get("trainings")!.find((t) => String(t["id"]) === id)!;
const place = (d: Desk, i: number): string => String(d.store.get().hall!.list[i]!["id"]);
/** The mother of the child at this place has written. */
const excuse = (d: Desk, i: number) => {
  const m = d.store.get().hall!.list[i]!;
  const list = world.rows.get("attendance")!;
  list.push({ ...(list[0] ?? {}), id: String(90_000 + i), training_id: id, person_id: m["person_id"], group_member_id: m["id"], guardian_id: null, mark: "excused", said_by: "member", created_at: "2027-03-02T10:00:00Z" });
};
const open = async (who = "tobias"): Promise<Desk> => {
  const d = hallDesk(phone(who), id);
  await d.refresh();
  return d;
};

it("has everybody here at first, takes who is not off, and writes the list with one press", async () => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  expect([all > 5, comeCount(d.store.get())]).toEqual([true, all]);
  d.tick(place(d, 2), false);
  expect([comeCount(d.store.get()), saved().length]).toEqual([all - 1, 0]);
  d.done();
  expect(await d.settled()).toBe(true);
  expect([saved().length, here(), training()["state"], localStorage.length]).toEqual([all, all - 1, "held", 0]);
});
it("keeps the list through a lost line and a closed page, and sends it once", async () => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  line.up = false;
  d.tick(place(d, 0), false);
  d.done();
  expect(await d.settled()).toBe(false);
  expect([d.store.get().offline, saved().length, comeCount(d.store.get())]).toEqual([true, 0, all - 1]);
  // The phone was put away, and is opened again at home.
  line.up = true;
  const port = phone();
  expect(waitingHere(port)).toEqual([id]);
  const next = hallDesk(port, id);
  await next.refresh();
  expect(await next.settled()).toBe(true);
  expect([saved().length, here(), training()["state"], waitingHere(port)]).toEqual([all, all - 1, "held", []]);
});
it.each([1, 4, 7])("goes on where the line broke, after %i of the marks", async (writes) => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  d.tick(place(d, 1), false);
  line.writes = writes;
  d.done();
  expect(await d.settled()).toBe(false);
  expect([saved().length, training()["state"]]).toEqual([writes, "planned"]);
  line.writes = Number.POSITIVE_INFINITY;
  expect(await d.settled()).toBe(true);
  expect([saved().length, new Set(saved().map((a) => a["group_member_id"])).size, here()]).toEqual([all, all, all - 1]);
});
it("marks nobody twice when every answer gets lost on its way back", async () => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  d.tick(place(d, 3), false);
  line.eats = true;
  d.done();
  for (let i = 0; i < 3; i += 1) await d.settled();
  line.eats = false;
  expect(await d.settled()).toBe(true);
  expect([saved().length, here(), training()["state"]]).toEqual([all, all - 1, "held"]);
});
it("leaves what a family wrote while the phone had no line", async () => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  line.up = false;
  d.done();
  await d.settled();
  excuse(d, 4);
  line.up = true;
  expect(await d.settled()).toBe(true);
  expect([saved().length, here(), markOf(d.store.get(), place(d, 4))]).toEqual([all, all - 1, "excused"]);
});
it("lets somebody who came all the same be ticked, and unticked again without losing the reason", async () => {
  const d = await open();
  excuse(d, 4);
  await d.refresh();
  expect(markOf(d.store.get(), place(d, 4))).toBe("excused");
  d.tick(place(d, 4), true);
  expect(markOf(d.store.get(), place(d, 4))).toBe("here");
  d.tick(place(d, 4), false);
  expect(markOf(d.store.get(), place(d, 4))).toBe("excused");
});
it("changes a list that was written: only what is different is sent", async () => {
  const d = await open();
  d.done();
  await d.settled();
  const before = here();
  let writes = 0;
  const count = line;
  Object.defineProperty(count, "writes", { get: () => 1_000 - writes, set: () => { writes += 1; } });
  d.tick(place(d, 5), false);
  d.done();
  expect(await d.settled()).toBe(true);
  expect([here(), writes]).toEqual([before - 1, 1]);
});
it("sends what was ticked while the list was on its way", async () => {
  const d = await open();
  const all = d.store.get().hall!.list.length;
  d.done();
  d.tick(place(d, 0), false);
  expect(await d.settled()).toBe(true);
  expect(here()).toBe(all - 1);
});
it("lets a second trainer finish without writing over the first one's list", async () => {
  const [first, second] = [await open(), await open()];
  first.tick(place(first, 0), false);
  first.done();
  await first.settled();
  second.tick(place(second, 1), false);
  second.done();
  expect(await second.settled()).toBe(true);
  expect([markOf(second.store.get(), place(second, 0)), markOf(second.store.get(), place(second, 1))]).toEqual(["away", "away"]);
});
it("says so when the training was called off meanwhile, and writes nothing", async () => {
  const d = await open();
  training()["state"] = "cancelled";
  training()["why"] = "No water";
  d.done();
  expect(await d.settled()).toBe(true);
  expect([d.store.get().lost, saved().length]).toEqual([["list"], 0]);
});
it("goes on with the others when one mark is refused", async () => {
  const port = phone();
  const save = port.save;
  let bad = "";
  const d = hallDesk({ ...port, save: (table, values, more) => (values["group_member_id"] === bad ? Promise.reject(new SessionPortError("no", 403, "TABLE_FORBIDDEN", {})) : save(table, values, more)) }, id);
  await d.refresh();
  bad = place(d, 0);
  d.done();
  expect(await d.settled()).toBe(true);
  expect([d.store.get().lost, saved().length, training()["state"]]).toEqual([[bad], d.store.get().hall!.list.length - 1, "held"]);
});
it("keeps no name of the list in the browser", async () => {
  const d = await open();
  line.up = false;
  d.tick(place(d, 0), false);
  d.done();
  await d.settled();
  const text = Object.values({ ...localStorage }).join();
  expect(text).toContain(place(d, 0));
  for (const m of d.store.get().hall!.list) expect(text).not.toContain(String(m["name"]));
});
