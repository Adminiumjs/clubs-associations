// @vitest-environment happy-dom
/** The door with a bad line, and with two phones: nothing that was pressed is lost, nothing is counted twice, and the page says what waits. */
import { beforeEach, expect, it } from "vitest";

import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { World } from "../../data/world.ts";
import type { StaffPort } from "../../staff/port.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { deskOf, type Desk } from "./desk.ts";
import { comes, freeProxy, gives, leaves, votesHere, type Seat } from "./logic/door.ts";

const FULL = "motion_days" in sampleWorld().rows.get("settings")![0]!;
let world: World;
let line: { up: boolean; eats: boolean };
/** Somebody's phone; `line` cuts it off, or loses the answer after Adminium has saved. */
function phone(id: string): StaffPort {
  const port = sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === id)!);
  const cut = <A extends unknown[], R>(work: (...a: A) => Promise<R>, writes = false) => async (...a: A): Promise<R> => {
    if (!line.up) throw new TypeError("no line");
    const out = await work(...a);
    if (writes && line.eats) throw new TypeError("the answer was lost");
    return out;
  };
  return { ...port, rows: cut(port.rows), row: cut(port.row), update: cut(port.update, true) };
}
let id: string;
beforeEach(() => {
  localStorage.clear();
  line = { up: true, eats: false };
  world = sampleWorld();
  const meeting = world.rows.get("meetings")!.find((m) => m["state"] === "planned")!;
  id = String(meeting["id"]);
  const list = world.rows.get("meeting_people")!;
  const like = list[0]!;
  world.rows.get("members")!.slice(0, 12).forEach((m, i) => list.push({ ...like, id: 90_000 + i, meeting_id: meeting["id"], member_id: m["id"], person_id: m["person_id"], member_no: 1001 + i, has_vote: true, votes_here: false, here: "no", votes_through_id: null, ...(FULL ? { came_at: null, left_at: null, proxy_no: null } : {}) }));
  meeting["state"] = "invited";
});
const seat = (d: Desk, i: number): Seat => d.seats(d.store.get()).find((s) => s.id === String(90_000 + i))!;
const here = (d: Desk): number => votesHere(d.seats(d.store.get()));
const saved = (): number => world.rows.get("meeting_people")!.filter((r) => String(r["meeting_id"]) === id && r["votes_here"] === true).length;
const at = (s: number): string => new Date(Date.parse("2027-03-19T18:00:00Z") + s * 1000).toISOString();
const come = (d: Desk, i: number, s = i): void => d.press(comes(d.seats(d.store.get()), seat(d, i), "hall", at(s)));

it("counts a press at once, and keeps it through a lost line and a closed page", async () => {
  const door = deskOf(phone("lena"), id);
  await door.refresh();
  line.up = false;
  come(door, 0);
  come(door, 1);
  expect(here(door)).toBe(2);
  expect(await door.settled()).toBe(false);
  expect([saved(), door.store.get().waiting.length, door.store.get().offline]).toEqual([0, 2, true]);
  // The browser is opened again: another desk, the same person.
  line.up = true;
  const next = deskOf(phone("lena"), id);
  expect(next.store.get().waiting).toHaveLength(2);
  await next.refresh();
  expect(await next.settled()).toBe(true);
  expect([saved(), here(next), localStorage.length]).toEqual([2, 2, 0]);
});
it("keeps no name in the browser", async () => {
  const door = deskOf(phone("lena"), id);
  await door.refresh();
  line.up = false;
  come(door, 0);
  await door.settled();
  const kept = Object.values({ ...localStorage }).join();
  expect(kept).toContain("90000");
  expect(kept).not.toContain(seat(door, 0).name);
});
it("sends a press again whose answer was lost, and it counts once", async () => {
  const door = deskOf(phone("lena"), id);
  await door.refresh();
  line.eats = true;
  come(door, 0);
  expect(await door.settled()).toBe(false);
  expect([saved(), door.store.get().waiting.length]).toEqual([1, 1]);
  line.eats = false;
  expect(await door.settled()).toBe(true);
  expect([saved(), here(door), door.store.get().lost]).toEqual([1, 1, []]);
});
it("shows on one phone what the other one pressed; for one member the later moment counts", async () => {
  const [a, b] = [deskOf(phone("lena"), id), deskOf(phone("petra"), id)];
  await Promise.all([a.refresh(), b.refresh()]);
  come(a, 0, 1);
  come(b, 0, 2);
  come(b, 1, 3);
  await Promise.all([a.settled(), b.settled()]);
  await Promise.all([a.refresh(), b.refresh()]);
  expect([here(a), here(b), saved()]).toEqual([2, 2, 2]);
  // Leaves on the one, and a stale press of the other from before that.
  b.press(leaves(b.seats(b.store.get()), seat(b, 0), at(60)));
  await b.settled();
  a.press([{ row: "90000", patch: { here: "online", votes_here: true, ...(FULL ? { came_at: at(30) } : {}) }, at: at(30) }]);
  await a.settled();
  if (FULL) expect([saved(), a.store.get().lost.map((l) => l.why)]).toEqual([1, ["theirs"]]);
});
it.skipIf(!FULL)("does not hold up the door for a press that is refused: two phones give one hand a second vote", async () => {
  const [a, b] = [deskOf(phone("lena"), id), deskOf(phone("petra"), id)];
  await a.refresh();
  come(a, 0);
  await a.settled();
  await Promise.all([a.refresh(), b.refresh()]);
  const give = (d: Desk, i: number): void => d.press([gives(seat(d, i), seat(d, 0), freeProxy(d.seats(d.store.get()), seat(d, 0).person, 1)!, at(100 + i))]);
  give(a, 3);
  await a.settled();
  give(b, 4);
  come(b, 5);
  expect(await b.settled()).toBe(true);
  await b.refresh();
  expect([b.store.get().lost.map((l) => l.why), here(b), saved()]).toEqual([["taken"], 3, 3]);
});
