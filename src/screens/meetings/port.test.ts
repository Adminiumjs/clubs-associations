// @vitest-environment happy-dom
/** The meetings' port on the made-up club in memory: whom it calls, two people at one row, a count put right, minutes that stay. */
import { beforeEach, describe, expect, it } from "vitest";

import { yes, type Row } from "../../data/rows.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { World } from "../../data/world.ts";
import type { StaffPort } from "../../staff/port.ts";
import { agendaOf, Already, bringUpToDate, callOff, changedSince, close, correct, dropItem, evening, everybody, finish, inForce, invite, lettersOf, lock, minutesOf, missingIn, motionsOf, move, nextSheet, planOf, posted, proofsOf, putInOrder, rulesOf, saveItem, sendPress, startMinutes, takeMotion, TooMany, traceOf, voteByHand, votesNow, writeResult, type Rules, type Typed } from "../../staff/ports/meetings.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { comes, gives, leaves, seatOf, type Seat } from "./logic/door.ts";

const as = (world: World, id: string): StaffPort => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === id)!);
const code = (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: { code?: string; why?: string }) => e.why ?? e.code ?? String(e));
let world: World;
let lena: StaffPort;
let rules: Rules;
let meeting: Row;
const where = (column: string, value: unknown) => ({ where: [{ column, op: "eq" as const, value }] });
const listOf = () => lena.rows("meeting_people", where("meeting_id", meeting["id"]));
const again = async () => (meeting = (await lena.row("meetings", String(meeting["id"])))!);
const NAMES = ["Petra Winkler", "Lena Hoffmann", "Nils Roth", "Dirk Naumann", "Karim Haddad", "Selin Brandt", "Mila Brandt", "Ewald Thiel", "Hermann Stolz", "Rita Olsen"];
/** Two hundred and forty saves take their time: thirty members show the same. */
function few(): void {
  const people = new Map(world.rows.get("people")!.map((p) => [p["id"], String(p["name"])]));
  const all = world.rows.get("members")!;
  const named = all.filter((m) => NAMES.includes(people.get(m["person_id"])!));
  world.rows.set("members", [...named, ...all.filter((m) => !named.includes(m)).slice(0, 30 - named.length)]);
}
beforeEach(async () => {
  world = sampleWorld();
  few();
  lena = as(world, "lena");
  rules = await rulesOf(lena);
  meeting = (await lena.rows("meetings")).find((m) => m["state"] === "planned")!;
});

describe("calling it", () => {
  it("tells every member: with a vote and without, children, whoever has no address", async () => {
    world = sampleWorld();
    lena = as(world, "lena");
    const steps: number[] = [];
    await invite(lena, String(meeting["id"]), (p) => steps.push(p.done));
    const list = await listOf();
    expect([list.length, steps.at(-1), (await again())["state"]]).toEqual([240, 240, "invited"]);
    expect(list.every((r) => r["invited_how"] === "post" ? r["invited_on"] === null : r["invited_on"] === "2027-03-01")).toBe(true);
    expect([list.filter((r) => r["invited_how"] === "post").length, meeting["invite_by"], list.filter((r) => !yes(r["has_vote"])).every((r) => r["no_vote_why"] !== null)]).toEqual([7, "2027-03-05", true]);
  }, 30_000);
  it("sends nothing on the day after the last one, and writes nobody down", async () => {
    const last = planOf(await everybody(lena, rules), rules, "2027-03-19", "2027-03-01", lena).last.last;
    world.setNow(Date.parse(`${last}T22:30:00Z`));
    expect(await code(invite(as(world, "lena"), String(meeting["id"]))), last).toBe("taken");
    world = sampleWorld(Date.parse(`${last}T23:30:00Z`));
    lena = as(world, "lena");
    expect(await code(invite(lena, String(meeting["id"])))).toBe("late");
    expect(await listOf()).toEqual([]);
  }, 30_000);
  it.each([["was kept", true], ["never arrived", false]])("looks at the meeting when the word that calls it gets no answer and %s", async (_, kept) => {
    const deaf: StaffPort = { ...lena, update: async (ref, ...rest) => { if (ref !== "meetings") return lena.update(ref, ...rest); if (kept) await lena.update(ref, ...rest); throw new TypeError("Failed to fetch"); } };
    const going = invite(deaf, String(meeting["id"]), undefined, [1, 1]);
    if (kept) expect((await going)["state"]).toBe("invited");
    else await expect(going).rejects.toThrow("Failed to fetch");
    expect((await again())["state"]).toBe(kept ? "invited" : "planned");
  }, 30_000);
  it("does not begin so late on the last day that the last mails would leave on the next", async () => {
    world = sampleWorld(Date.parse("2027-03-05T22:57:00Z"));
    lena = as(world, "lena");
    const plan = planOf(await everybody(lena, rules), rules, "2027-03-19", "2027-03-05", lena);
    expect([plan.last.mail, plan.midnight, plan.move !== null && plan.move > "2027-03-19"]).toEqual(["2027-03-05", true, true]);
    expect(await code(invite(lena, String(meeting["id"])))).toBe("late");
    expect(await listOf()).toEqual([]);
  }, 30_000);
  it.each([
    ["voting", (w: World) => Object.assign(w.rows.get("settings")![0]!, { guardian_votes: null })],
    ["missing", (w: World) => Object.assign(w.rows.get("agenda_items")!.find((i) => i["kind"] === "statutes" && i["meeting_id"] === meeting["id"])!, { text: null })],
    ["missing", (w: World) => Object.assign(w.rows.get("agenda_items")!.find((i) => i["kind"] === "statutes" && i["meeting_id"] === meeting["id"])!, { text: "New:\n> § 8 The board has five people." })],
    ["agenda", (w: World) => w.rows.set("agenda_items", [])],
    ["many", (w: World) => { const list = w.rows.get("agenda_items")!; const like = list.find((i) => i["kind"] === "report" && i["meeting_id"] === meeting["id"])!; for (let i = 0; i < 50; i += 1) list.push({ ...like, id: 90_000 + i, position: 10 + i }); }],
  ])("does not go out: %s", async (why, spoil) => {
    spoil(world);
    expect(await code(invite(lena, String(meeting["id"])))).toBe(why);
    expect(await listOf()).toEqual([]);
  });
  it("goes on after it broke off, and takes in what has changed since", async () => {
    let calls = 0;
    const broken: StaffPort = { ...lena, save: (...a) => ((calls += 1) > 20 ? Promise.reject(new TypeError("no line")) : lena.save(...a)) };
    expect(await code(invite(broken, String(meeting["id"])))).toContain("no line");
    const half = await listOf();
    expect([half.length, (await again())["state"]]).toEqual([20, "planned"]);
    const [gone, silent] = [half[0]!, half.find((r) => r["invited_how"] === "mail" && r !== half[0])!];
    Object.assign(world.rows.get("members")!.find((m) => m["id"] === gone["member_id"])!, { state: "left", leaves_on: "2027-03-02" });
    Object.assign(world.rows.get("people")!.find((p) => p["id"] === (silent["told_id"] ?? silent["person_id"]))!, { bounced_at: "2027-03-02T08:00:00.000Z" });
    // A letter that has to arrive in time could not leave two days later.
    const day = "2027-03-03";
    world.setNow(Date.parse(`${day}T21:00:00Z`));
    await invite(lena, String(meeting["id"]));
    const list = new Map((await listOf()).map((r) => [r["member_id"], r]));
    expect(list.size).toBe(30);
    expect(list.get(gone["member_id"])).toMatchObject({ invited_how: null, invited_on: null, has_vote: false });
    expect(list.get(silent["member_id"])).toMatchObject({ invited_how: "post", invited_on: null });
    expect([...list.values()].filter((r) => r["invited_how"] === "mail").every((r) => r["invited_on"] === day)).toBe(true);
  }, 30_000);
  it("is not sent for another day than the one that was read", async () => {
    const moved: StaffPort = { ...lena, save: async (...a) => { if (a[0] === "meeting_people") world.rows.get("meetings")!.find((m) => m["id"] === meeting["id"])!["starts_at"] = "2027-03-26T18:00:00.000Z"; return lena.save(...a); } };
    expect(await code(invite(moved, String(meeting["id"])))).toBe("ROW_CHANGED");
  }, 30_000);
  it("writes one letter for an address, and the day it was posted", async () => {
    await invite(lena, String(meeting["id"]));
    const people = new Map((await lena.rows("people")).map((p) => [String(p["id"]), p]));
    const letters = lettersOf(await listOf(), people);
    expect(letters.length).toBeGreaterThan(1);
    await posted(lena, letters.slice(1), "2027-03-02");
    expect(lettersOf(await listOf(), people).map((l) => l.person?.["id"])).toEqual([letters[0]!.person!["id"]]);
    expect(lettersOf(await listOf(), people, true)).toHaveLength(letters.length);
  }, 30_000);
  it("says a mail is sent once the mail server has taken it, and that it failed when it came back", async () => {
    const mail = (id: number, person_id: number, more: Row) => world.rows.get("messages")!.push({ id, kind: "invitation", meeting_id: meeting["id"], person_id, state: "sent", sent_at: "2027-03-01T09:00:00.000Z", ...more });
    mail(99_001, 1, { accepted_at: null });
    mail(99_002, 2, { accepted_at: "2027-03-01T09:00:04.000Z" });
    mail(99_003, 3, { accepted_at: null, state: "failed" });
    const proofs = await proofsOf(lena, String(meeting["id"]));
    expect(["1", "2", "3"].map((id) => [proofs.get(id)!.state, proofs.get(id)!.at])).toEqual([["waiting", null], ["sent", "2027-03-01T09:00:04.000Z"], ["failed", null]]);
  });
  it("tells everybody again when the day moves, and why it is called off", async () => {
    await invite(lena, String(meeting["id"]));
    const people = new Map((await lena.rows("people")).map((p) => [String(p["id"]), p]));
    await posted(lena, lettersOf(await listOf(), people), "2027-03-02");
    world.setNow(Date.parse("2027-03-10T10:00:00Z"));
    await move(lena, rules, await again(), { starts_at: "2027-04-02T17:00:00.000Z" });
    const list = await listOf();
    expect(lettersOf(list, people).length).toBeGreaterThan(1);
    expect(list.filter((r) => r["invited_how"] === "mail").every((r) => r["invited_on"] === "2027-03-10")).toBe(true);
    expect(await code(move(as(world, "petra"), rules, meeting, { starts_at: "2027-05-07T17:00:00.000Z" }))).toBe("ROW_CHANGED");
    await callOff(lena, await again(), "The heating is broken.");
    expect(await again()).toMatchObject({ state: "called_off", why: "The heating is broken." });
  }, 30_000);
});

describe("the agenda", () => {
  it("is put in order, filled and cut, numbered from one", async () => {
    const id = String(meeting["id"]);
    const items = await agendaOf(lena, id);
    await putInOrder(lena, [items[1]!, items[0]!, ...items.slice(2)]);
    await saveItem(lena, id, null, { title: "The shed", kind: "decision" });
    await dropItem(lena, id, String(items[6]!["id"]));
    expect((await agendaOf(lena, id)).map((i) => [i["position"], i["title"]])).toEqual([items[1], items[0], ...items.slice(2, 6), { title: "The shed" }].map((i, at) => [at + 1, i!["title"]]));
    expect(missingIn(items)).toEqual([]);
    expect(missingIn([{ kind: "statutes", text: " " }, { kind: "decision", text: null }])).toHaveLength(1);
  });
  it("is shut once everybody was invited", async () => {
    await invite(lena, String(meeting["id"]));
    const [item] = await agendaOf(lena, String(meeting["id"]));
    expect([await code(saveItem(lena, String(meeting["id"]), item!, { title: "Something else" })), await code(lena.remove("agenda_items", String(item!["id"])))]).toEqual(["RECORD_LOCKED", "RECORD_LOCKED"]);
  }, 30_000);
  it("takes a motion in, and gives it back when its item goes", async () => {
    const [motion] = await motionsOf(lena, String(meeting["id"]));
    const item = await takeMotion(lena, motion!);
    expect(await motionsOf(lena, String(meeting["id"]))).toMatchObject([{ state: "on_agenda", agenda_item_id: item["id"] }]);
    // The other one had it open too: one item, not two.
    expect((await takeMotion(as(world, "petra"), motion!))["id"]).toBe(item["id"]);
    await dropItem(lena, String(meeting["id"]), String(item["id"]));
    expect(await motionsOf(lena, String(meeting["id"]))).toMatchObject([{ state: "new", agenda_item_id: null }]);
  });
});

const EVENING = Date.parse("2027-03-19T17:40:00Z");
describe("the evening", () => {
  let seats: Seat[];
  let rows: Map<string, Row>;
  const read = async () => {
    const e = (await evening(lena, String(meeting["id"])))!;
    rows = new Map(e.list.map((r) => [String(r["id"]), r]));
    seats = e.list.map((r) => seatOf(r, { name: String(e.people.get(String(r["person_id"]))!["name"]), young: false, parents: [] }));
    return e;
  };
  const seat = (name: string) => seats.find((s) => s.name === name)!;
  const at = (minutes: number) => new Date(EVENING + minutes * 60_000).toISOString();
  const send = async (port: StaffPort, presses: ReturnType<typeof comes>) => { const out: string[] = []; for (const p of presses) out.push(await sendPress(port, p, rows.get(p.row))); return out; };
  beforeEach(async () => {
    await invite(lena, String(meeting["id"]));
    world.setNow(EVENING);
    await again();
    await read();
  }, 30_000);

  it("lets in who comes, one row for two people at the door, and the later moment counts", async () => {
    const petra = as(world, "petra");
    const nils = seat("Nils Roth");
    expect(await send(lena, comes(seats, nils, "hall", at(1)))).toEqual(["sent"]);
    expect(await send(petra, comes(seats, nils, "hall", at(2)))).toEqual(["same"]);
    expect(await votesNow(lena, String(meeting["id"]))).toBe(1);
    const before = seats;
    await read();
    expect(await send(lena, leaves(seats, seat("Nils Roth"), at(60)))).toEqual(["sent"]);
    // An old press of the other phone comes in late.
    expect(await send(petra, comes(before, nils, "hall", at(3)))).toEqual(["theirs"]);
    expect(await votesNow(lena, String(meeting["id"]))).toBe(0);
  });
  it("holds one more vote in a hand and no second, also when two write at once", async () => {
    await send(lena, comes(seats, seat("Nils Roth"), "hall", at(1)));
    await read();
    const nils = seat("Nils Roth");
    expect(await send(lena, [gives(seat("Dirk Naumann"), nils, 1, at(2))])).toEqual(["sent"]);
    expect(await code(send(as(world, "petra"), [gives(seat("Karim Haddad"), nils, 1, at(2))]))).toBe("VALIDATION_FAILED");
    expect(await votesNow(lena, String(meeting["id"]))).toBe(2);
  });
  it("sees who joined, who went and who lost the vote since the invitation, and keeps a vote set by hand", async () => {
    const [ann, ben] = [seat("Nils Roth"), seat("Dirk Naumann")];
    const of = (s: Seat) => world.rows.get("members")!.find((m) => m["id"] === s.member)!;
    Object.assign(of(ann), { state: "left", leaves_on: "2027-03-10" });
    Object.assign(of(ben), { kind_id: "2" });
    const kid = seats.find((s) => !s.vote && String(of(s)["kind_id"]) === "1")!;
    await voteByHand(lena, kid.id, true, "showed an identity card");
    await lena.save("members", { person_id: (await lena.save("people", { first_name: "Uma", last_name: "Neu", born_on: "1990-01-02" }))["id"], kind_id: "1", joined_on: "2027-03-08" });
    const changes = changedSince(await everybody(lena, rules), rules, await listOf(), "2027-03-19");
    expect(changes.map((c) => [c.what, c.why]).sort()).toEqual([["joined", null], ["left", null], ["lost", "kind"]]);
    await bringUpToDate(lena, String(meeting["id"]), changes);
    await bringUpToDate(as(world, "petra"), String(meeting["id"]), changes);
    expect(changedSince(await everybody(lena, rules), rules, await listOf(), "2027-03-19")).toEqual([]);
    expect(await listOf()).toHaveLength(31);
  });

  const crowd = async (n: number) => { for (const s of seats.filter((x) => x.vote).slice(0, n)) await send(lena, comes(seats, s, "hall", at(1))); };
  const typed = async (position: number, more: Partial<Typed> = {}): Promise<Typed> => { const item = (await agendaOf(lena, String(meeting["id"])))[position - 1]!; return { item, question: "Shall it be so?", yes: 5, no: 2, abstained: 1, needs: "simple", ...more }; };
  it("writes a count down once, also when it is sent twice or by two", async () => {
    await crowd(8);
    const t = await typed(3);
    const row = await writeResult(lena, rules, t);
    expect(row).toMatchObject({ yes: 5, passed: 1, votes_here: 8, by_ballot: false });
    expect((await writeResult(as(world, "petra"), rules, t))["id"]).toBe(row["id"]);
    const other = await writeResult(as(world, "petra"), rules, { ...t, yes: 4 }).catch((e: unknown) => e);
    expect(other).toBeInstanceOf(Already);
    expect((other as Already).row["yes"]).toBe(5);
    expect(await writeResult(lena, rules, await typed(5, { yes: 7, no: 2, abstained: 1 })).catch((e: unknown) => e)).toBeInstanceOf(TooMany);
    expect(await lena.rows("results", where("meeting_id", meeting["id"]))).toHaveLength(1);
  });
  it("says no to three quarters that are not there", async () => {
    await crowd(8);
    expect(await writeResult(lena, rules, await typed(5, { needs: "three_quarters", yes: 5, no: 2, abstained: 1 }))).toMatchObject({ passed: 0 });
    expect(await writeResult(lena, rules, await typed(6, { needs: "three_quarters", yes: 6, no: 2, abstained: 0 }))).toMatchObject({ passed: 1 });
  });
  it("puts a wrong count right, and the wrong one can still be read", async () => {
    await crowd(8);
    const t = await typed(3);
    const wrong = await writeResult(lena, rules, t);
    const right = await correct(lena, rules, wrong, { ...t, yes: 2, no: 5 }, "Yes and no were typed the wrong way round.");
    const all = await lena.rows("results", where("meeting_id", meeting["id"]));
    expect([all.length, inForce(all).map((r) => r["id"])]).toEqual([2, [right["id"]]]);
    expect(traceOf(all, right).map((r) => r["yes"])).toEqual([5]);
    expect(right).toMatchObject({ votes_here: 8, passed: 0, correct_why: "Yes and no were typed the wrong way round." });
    expect(await code(correct(as(world, "petra"), rules, wrong, { ...t, yes: 3, no: 4 }, "again"))).toContain("already");
  });

  it("locks the minutes: neither they, nor the list, nor a result is changed after, and a second sheet names the first", async () => {
    await crowd(8);
    const t = await typed(4, { elected: seat("Nils Roth").person, accepted: true, question: "Shall Nils Roth become treasurer?" });
    const result = await writeResult(lena, rules, t);
    const evening = (await listOf()).find((r) => yes(r["votes_here"]))!;
    await close(lena, await again());
    const id = String(meeting["id"]);
    const sheet = await startMinutes(lena, id, { leader: seat("Petra Winkler").person, writer: seat("Lena Hoffmann").person });
    expect((await startMinutes(as(world, "petra"), id, { leader: null, writer: null }))["id"]).toBe(sheet["id"]);
    // Broken off between the sheet and the meeting: it goes on from there.
    const broken: StaffPort = { ...lena, update: (table, ...a) => (table === "meetings" ? Promise.reject(new TypeError("no line")) : lena.update(table, ...a)) };
    expect(await code(lock(broken, sheet, "# Minutes", "2027-03-26"))).toContain("no line");
    await finish(lena, id);
    await finish(lena, id);
    expect(await again()).toMatchObject({ state: "signed" });
    expect(await Promise.all([
      code(lena.update("minutes", String(sheet["id"]), { text: "# Other" })), code(lena.update("results", String(result["id"]), { yes: 8 })), code(lena.save("results", { agenda_item_id: t.item["id"], question: "?", yes: 1, no: 0, abstained: 0 })),
      code(lena.update("meeting_people", String(evening["id"]), { votes_here: false })), code(as(world, "petra").update("meetings", id, { title: "Other" })), code(as(world, "petra").remove("minutes", String(sheet["id"]))),
    ])).toEqual(["RECORD_LOCKED", "COLUMN_FORBIDDEN", "RECORD_LOCKED", "RECORD_LOCKED", "RECORD_LOCKED", "TABLE_FORBIDDEN"]);
    const second = await nextSheet(lena, (await minutesOf(lena, id))[0]!);
    expect((await minutesOf(lena, id)).map((r) => r["id"])).toEqual([sheet["id"], second["id"]]);
    const terms = (await lena.rows("office_terms")).filter((x) => x["office_id"] === t.item["office_id"]);
    expect(terms.map((x) => [x["from_on"], x["to_on"], x["warn_on"], x["elected_at_id"]])).toEqual([["2026-03-20", "2027-03-18", expect.anything() as unknown, null], ["2027-03-19", "2029-03-31", "2028-12-31", result["id"]]].map((r, i) => (i === 0 ? [r[0], r[1], terms[0]!["warn_on"], r[3]] : r)));
  });
});
