/** Departments on a real Adminium: a list in the hall over a line that breaks, what is known of a child, training called off and moved, helping hours, and the figures; each as whoever does it in the club, through the port the screens use. */
import { beforeAll, describe, expect, it } from "vitest";

import { sayCantCome, readTrainings } from "../data/public/training.ts";
import { help, readHelping } from "../data/public/hours.ts";
import type { PublicPort } from "../data/public/port.ts";
import { readFamily } from "../data/public/people.ts";
import { num, str, yes } from "../data/rows.ts";
import { figuresOn, tableText } from "../figures/index.ts";
import { formatFor } from "../i18n/format.ts";
import { readToday, waiting } from "../screens/office/today.ts";
import { hallDesk, waitingHere } from "../screens/sport/hall.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";
import { checkGuardian, intoGroup, seenCertificate } from "../staff/ports/office.ts";
import { bringUpToDate, callOff, callOn, comes, confirmHours, countDay, daysOf, departmentOf, dutyValues, figureInput, giveHours, goesOn, guest, hallOf, helping, readsPickups, knowsGuest, listOf, mark, moveHelper, moveOf, moveTraining, myGroups, newTrainer, pickupOf, openFor, outOf, refuseHours, savePickup, season, seesSeason, standing, trainingsFrom, trainNow, withoutCertificate, type Pickup } from "../staff/ports/sport.ts";
import { clubOn, HOUR, MINUTE, ok, why, ZONE, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const code = (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));
const day = (v: unknown) => (v === null || v === undefined ? null : String(v).slice(0, 10));
const id = (r: Row | undefined): string => String(r!["id"]);
const refused = async (work: Promise<unknown>) => expect(["FORBIDDEN", "NOT_FOUND", "ROW_NOT_FOUND", "TABLE_FORBIDDEN", "FK_VIOLATION"]).toContain(await code(work));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "sport", { staff: ["board", "secretary", "head", "trainer", "trainer2", "child"] });
    const the = {} as Record<"jana" | "mia" | "ben" | "karl" | "leo" | "tom", { person: Row; member: Row }>;
    const spot = {} as Record<"mia" | "ben" | "karl" | "leo", Row>;
    let [wednesday, minis]: Row[] = [];
    const seen = new Map<string, number>();
    /** Whoever has been away for a while is signed in again. */
    const as = async (who: "board" | "secretary" | "head" | "trainer" | "trainer2" | "child"): Promise<StaffPort> => {
      if (co.now() - (seen.get(who) ?? 0) > 20 * MINUTE) await co.again(who);
      seen.set(who, co.now());
      return co.portOf(who);
    };
    const marks = async (training: Row): Promise<string[]> => (await co.rows("attendance")).filter((a) => String(a["training_id"]) === id(training)).map((a) => `${String(a["group_member_id"])}:${String(a["mark"])}`).sort();
    const training = (group: Row, starts: string, more: Row = {}) => co.make("trainings", { group_id: group["id"], starts_at: starts, ends_at: new Date(Date.parse(starts) + HOUR).toISOString(), place: "Pool", ...more });
    /** Jana's own page, signed in by the link in her mail. */
    const jana = (run: (page: PublicPort) => Promise<void>) =>
      co.inBrowser(async (page) => {
        const before = (await co.mails(co.mailbox("jana"))).length;
        await page.sendLink(co.mailbox("jana"), "en-US");
        const link = /#([A-Za-z0-9_-]{20,})/;
        const mail = await co.until(async () => (await co.mails(co.mailbox("jana"))).slice(before).find((m) => link.test(m.text)), "the sign-in mail", 60_000, 250);
        expect(await page.openSignIn(link.exec(mail.text)![1]!)).toBe(true);
        await run(page);
      });

    beforeAll(async () => {
      // As in a browser: what is kept are its own keys, and what it can do is not among them.
      const kept: Record<string, string> = {};
      const hidden = (value: unknown) => ({ value, enumerable: false });
      Object.defineProperty(globalThis, "localStorage", { configurable: true, value: Object.defineProperties(kept, { getItem: hidden((k: string) => kept[k] ?? null), setItem: hidden((k: string, v: string) => void (kept[k] = v)), removeItem: hidden((k: string) => void delete kept[k]) }) });
      const at = co.now();
      for (const who of ["board", "secretary", "head", "trainer", "trainer2", "child"]) seen.set(who, at);
      the.jana = await co.join("Jana", "Berg", "1985-02-03", { mail: "jana", person: { gender: "female" } });
      const child = { payer_id: the.jana.person["id"], trainer_phone: "0400 0000 01" };
      the.mia = await co.join("Mia", "Berg", "2017-07-08", { member: child, person: { gender: "female" } });
      the.ben = await co.join("Ben", "Berg", "2016-09-10", { member: child, person: { gender: "male" } });
      the.karl = await co.join("Karl", "Maier", "2018-01-02", { person: { gender: "male" } });
      the.leo = await co.join("Leo", "Horn", "2018-03-04");
      the.tom = await co.join("Tom", "Horn", "1980-05-06", { person: { gender: "male" } });
      for (const [who, dept, group] of [["mia", co.at.swimming, co.at.dolphins], ["ben", co.at.swimming, co.at.dolphins], ["karl", co.at.swimming, co.at.dolphins], ["leo", co.at.football, co.at.minis]] as const) {
        const place = await co.make("department_members", { department_id: dept["id"], member_id: the[who].member["id"], from_on: "2024-01-01" });
        spot[who] = await co.make("group_members", { group_id: group["id"], department_member_id: place["id"] });
      }
      // Mia swims and plays, and Jana swims without a group.
      await co.make("department_members", { department_id: co.at.football["id"], member_id: the.mia.member["id"], from_on: "2025-01-01" });
      await co.make("department_members", { department_id: co.at.swimming["id"], member_id: the.jana.member["id"], from_on: "2024-01-01" });
      wednesday = await training(co.at.dolphins, "2027-01-13T16:00:00Z");
      minis = await training(co.at.minis, "2027-01-13T16:00:00Z");
      const lena = await as("secretary");
      const ties = [];
      for (const c of [the.mia, the.ben]) ties.push(await lena.save("guardian_links", { guardian_id: the.jana.person["id"], person_id: c.person["id"] }));
      for (const g of ties) await checkGuardian(lena, g);
      const page = await co.member(co.mailbox("jana"));
      for (const g of ties) ok(await page.ask("POST", `guardians/${id(g)}/prove`, {}));
      await co.until(async () => (await co.rows("guardian_links")).every((g) => g["state"] === "active"), "both ties stand", 60_000, 500);
    }, 400_000);

    it("shows a trainer their own group, and the trainer of another one nothing of it", async () => {
      const [tobias, other] = [await as("trainer"), await as("trainer2")];
      expect((await myGroups(tobias)).map((g) => g["name"])).toEqual(["Dolphins"]);
      const hall = (await hallOf(tobias, id(wednesday)))!;
      expect(hall.list.map((m) => [m["name"], num(m["birth_year"])])).toEqual([["Ben Berg", 2016], ["Karl Maier", 2018], ["Mia Berg", 2017]]);
      expect(await hallOf(other, id(wednesday)).catch(() => null)).toBeNull();
      expect(await listOf(other, String(co.at.dolphins["id"]))).toEqual([]);
      await refused(mark(other, id(wednesday), spot.mia, "away"));
      await refused(callOff(other, wednesday!, "Not mine"));
      expect((await daysOf(other)).next.map(id)).toEqual([id(minis)]);
      expect(await marks(wednesday!)).toEqual([]);
    });

    it("keeps what a parent wrote, and takes the list over a line that breaks in the middle, once", async () => {
      await jana(async (page) => {
        const family = (await readFamily(page))!;
        const ben = (await readTrainings(page, family.people)).find((t) => t.id === id(wednesday) && t.who.first === "Ben")!;
        await sayCantCome(page, ben);
      });
      await co.later(Date.parse("2027-01-13T15:58:00Z"));
      const real = await as("trainer");
      const line = { up: true, eats: false, writes: 1 };
      const cut = <A extends unknown[], R>(work: (...a: A) => Promise<R>, writes = false) => async (...a: A): Promise<R> => {
        if (!line.up || (writes && line.writes <= 0)) throw new TypeError("no line");
        if (writes) line.writes -= 1;
        const out = await work(...a);
        if (writes && line.eats) throw new TypeError("the answer was lost");
        return out;
      };
      const phone: StaffPort = { ...real, rows: cut(real.rows), row: cut(real.row), save: cut(real.save, true), update: cut(real.update, true) };
      expect((await daysOf(phone)).now.map(id)).toEqual([id(wednesday)]);
      const desk = hallDesk(phone, id(wednesday));
      await desk.refresh();
      desk.tick(id(spot.karl), false);
      // Adminium took one mark, and its answer never came.
      line.eats = true;
      desk.done();
      expect(await desk.settled()).toBe(false);
      expect((await marks(wednesday!)).length).toBe(2);
      expect((await co.row("trainings", id(wednesday)))["state"]).toBe("planned");
      expect(waitingHere(phone)).toEqual([id(wednesday)]);
      Object.assign(line, { eats: false, writes: 99 });
      expect(await desk.settled()).toBe(true);
      expect(await marks(wednesday!)).toEqual([`${id(spot.ben)}:excused`, `${id(spot.karl)}:away`, `${id(spot.mia)}:here`].sort());
      expect([(await co.row("trainings", id(wednesday)))["state"], waitingHere(phone)]).toEqual(["held", []]);
      // Two trainers press the same name at once: one mark.
      await Promise.all([mark(real, id(wednesday), spot.karl, "here"), mark(await co.portOf("trainer"), id(wednesday), spot.karl, "here")]);
      expect(await marks(wednesday!)).toHaveLength(3);
    });

    it("shows whom to call for a child to whoever trains or leads the group, writes down each look, and hides it from everybody else", async () => {
      const typed: Pickup = { call_name: "Jana Berg", call_phone: "0400 0000 01", goes: "named", fetched_by: "Jana or Tom Horn", said_by: "Jana Berg" };
      const tobias = await as("trainer");
      const place = (await listOf(tobias, String(co.at.dolphins["id"]))).find((m) => m["name"] === "Mia Berg")!;
      const lookedAt = async () => ok(await co.root.get<{ data: { actorId: string; row: string; table: string }[] }>("/api/v1/privacy/records/log?limit=100")).data.filter((r) => r.table === co.ids()["pickups"]);
      const made = await savePickup(tobias, place, typed, null);
      const again = (await listOf(tobias, String(co.at.dolphins["id"]))).find((m) => m["name"] === "Mia Berg")!;
      expect(yes(again["has_pickup"])).toBe(true);
      const before = (await lookedAt()).filter((r) => r.actorId === co.staff.trainer.id).length;
      expect(await pickupOf(tobias, again)).toMatchObject({ fetched_by: "Jana or Tom Horn", said_by: "Jana Berg" });
      expect((await lookedAt()).filter((r) => r.actorId === co.staff.trainer.id && r.row === id(made)).length).toBeGreaterThan(before === 0 ? 0 : before - 1);
      expect(await pickupOf(await as("head"), again)).toMatchObject({ call_name: "Jana Berg" });
      expect((await lookedAt()).some((r) => r.actorId === co.staff.head.id)).toBe(true);
      // Neither the trainer of another group, nor the board, nor child protection.
      expect(await pickupOf(await as("trainer2"), again).catch(() => null)).toBeNull();
      expect(readsPickups(await as("child"))).toBe(false);
      expect(readsPickups(await as("board"))).toBe(false);
      await refused((await as("trainer2")).update("pickups", id(made), { call_name: null }));
      await savePickup(tobias, again, { ...typed, call_name: "", call_phone: "", goes: "" }, made);
      expect(yes((await listOf(tobias, String(co.at.dolphins["id"]))).find((m) => m["name"] === "Mia Berg")!["has_pickup"])).toBe(false);
    });

    it("writes a guest down once, and the head finds out who it was", async () => {
      const [tobias, key] = [await as("trainer"), newKey()];
      await guest(tobias, id(wednesday), "Noé", key);
      await guest(tobias, id(wednesday), "Noé", key);
      expect((await hallOf(tobias, id(wednesday)))!.guests.map((g) => g["name"])).toEqual(["Noé"]);
      const ines = await as("head");
      const [noe] = (await departmentOf(ines, null)).guests;
      await knowsGuest(ines, noe!);
      expect((await departmentOf(ines, null)).guests).toEqual([]);
    });

    it("tells the family that a training is off, and of a new time in one mail", async () => {
      const tobias = await as("trainer");
      const next = await training(co.at.dolphins, "2027-01-20T16:00:00Z");
      const mail = co.mailbox("jana");
      const before = (await co.mails(mail)).length;
      await callOff(tobias, next, "The pool is shut");
      const off = async () => (await co.mails(mail)).slice(before).filter((m) => m.text.includes("The pool is shut"));
      await co.until(async () => (await off()).length > 0, "the mail that it is off", 90_000, 1_000);
      // Whoever has a finger too quick takes it back, before it would have begun.
      expect((await callOn(tobias, next))["state"]).toBe("planned");
      expect(["ROW_CHANGED", "STATE_MOVE_REFUSED"]).toContain(await code(callOn(tobias, next)));
      // One mail to one address, with two children in the group.
      expect(await off()).toHaveLength(1);
      const now = await tobias.row("trainings", id(next));
      // That it takes place after all is told too.
      await callOff(tobias, now!, "The pool is shut");
      await co.until(async () => (await off()).length === 2, "the second mail that it is off", 90_000, 1_000);
      const again = (await co.mails(mail)).length;
      await callOn(tobias, now!);
      await co.until(async () => (await co.mails(mail)).length > again, "the mail that it takes place", 90_000, 1_000);
      await moveTraining(tobias, now!, { ...moveOf(tobias, now!), from: "18:30", to: "19:30", place: "Lake" });
      const moved = await co.until(async () => { const l = (await co.mails(mail)).slice(before).filter((m) => m.text.includes("Lake")); return l.length > 0 ? l : null; }, "the mail with the new place", 90_000, 1_000);
      expect([moved.length, /18:30|6:30/.test(moved[0]!.text)]).toEqual([1, true]);
      expect(yes((await co.row("trainings", id(next)))["time_by_hand"])).toBe(true);
      await refused(moveTraining(await as("trainer2"), now!, { ...moveOf(tobias, now!), place: "Mine" }));
    });

    it("makes one training of two presses in the hall", async () => {
      const tobias = await as("trainer");
      await co.later(Date.parse("2027-01-15T15:00:00Z"));
      const port = await as("trainer");
      const [group] = await myGroups(port);
      const one = await trainNow(port, group!, wednesday);
      const two = await trainNow(port, group!, wednesday);
      expect(id(one)).toBe(id(two));
      expect(Date.parse(String(one["ends_at"])) - Date.parse(String(one["starts_at"]))).toBe(HOUR);
      await refused(trainNow(await as("trainer2"), group!));
      expect(tobias.me().roles).toContain("trainer");
    });

    it("lets a head lead their own department and no other", async () => {
      const ines = await as("head");
      const all = await departmentOf(ines, null);
      expect([all.departments.map((d) => d["name"]), all.groups.map((g) => g["name"]).sort(), all.places.map((p) => p["name"])]).toEqual([["Swimming"], ["Dolphins", "Sharks"], ["Ben Berg", "Jana Berg", "Karl Maier", "Mia Berg"]]);
      const karl = all.places.find((p) => p["name"] === "Karl Maier")!;
      await intoGroup(ines, karl, String(co.at.sharks["id"]));
      await intoGroup(ines, karl, String(co.at.sharks["id"]));
      const sharks = await listOf(ines, String(co.at.sharks["id"]));
      expect(sharks).toHaveLength(1);
      await outOf(ines, sharks[0]!);
      expect((await departmentOf(ines, null)).list.map((m) => m["name"])).toEqual(["Ben Berg", "Karl Maier", "Mia Berg"]);
      // Leo plays football: he is nobody here.
      const leo = (await co.rows("department_members")).find((p) => String(p["member_id"]) === id(the.leo.member))!;
      expect(await code(intoGroup(ines, leo, String(co.at.sharks["id"])))).not.toBe("taken");
      await refused(intoGroup(ines, leo, String(co.at.minis["id"])));
      const given = await newTrainer(ines, String(co.at.sharks["id"]), co.staff.trainer.id, "2027-01-16");
      expect((await myGroups(await as("trainer"))).map((g) => g["name"]).sort()).toEqual(["Dolphins", "Sharks"]);
      await goesOn(ines, [given], "2027-01-17");
      await refused(newTrainer(ines, String(co.at.minis["id"]), co.staff.trainer.id, null));
      expect(ines.me().can("people", "read") || ines.me().can("bills", "read")).toBe(false);
    });

    it("lets a trainer see nobody any more once their last day is over", async () => {
      await co.later(Date.parse("2027-01-18T09:00:00Z"));
      const tobias = await as("trainer");
      expect((await myGroups(tobias)).map((g) => g["name"])).toEqual(["Dolphins"]);
      expect(await listOf(tobias, String(co.at.sharks["id"]))).toEqual([]);
      const dolphins = (await co.rows("group_staff")).find((s) => String(s["user_id"]) === co.staff.trainer.id && String(s["group_id"]) === String(co.at.dolphins["id"]))!;
      await (await as("head")).update("group_staff", id(dolphins), { to_on: "2027-01-17" });
      const days = await daysOf(tobias);
      expect([days.groups.size, days.now, days.open]).toEqual([0, [], []]);
      expect(days.ended).toEqual({ on: "2027-01-17", groups: 2 });
      expect(await hallOf(tobias, id(wednesday)).catch(() => null)).toBeNull();
      await refused(mark(tobias, id(wednesday), spot.mia, "away"));
      await (await as("head")).update("group_staff", id(dolphins), { to_on: null });
      expect((await myGroups(tobias)).map((g) => g["name"])).toEqual(["Dolphins"]);
    });

    it("tells the board and the head whose certificate does not count at the next training, and nobody else", async () => {
      const person = await co.make("people", { first_name: "Tobias", last_name: "Renk", user_id: co.staff.trainer.id });
      await training(co.at.dolphins, "2027-01-27T16:00:00Z");
      const missing = async (who: "board" | "head") => (await withoutCertificate(await as(who)))!.map((u) => ({ user: u.user, until: u.until, next: u.next === null ? null : day(u.next["starts_at"]) }));
      expect(await missing("head")).toEqual([{ user: co.staff.trainer.id, until: null, next: "2027-01-20" }]);
      expect((await missing("board")).map((u) => u.user).sort()).toEqual([co.staff.trainer.id, co.staff.trainer2.id].sort());
      expect(await standing(await as("trainer"))).toBeNull();
      // On the board's Today it stands from the first day; the office, which may not see it, is told nothing.
      const due = async (who: "board" | "secretary") => waiting(await as(who), await readToday(await as(who)), { t: ((k: string) => k) as never, list: (x) => [...x].join(", "), gap: " " }, formatFor("en-US", ZONE, "EUR")).filter((w) => w.key.startsWith("cert")).map((w) => w.key);
      expect([await due("board"), await due("secretary")]).toEqual([["cert-none"], []]);
      // Child protection looks at it: it counts until the day before the training after next.
      await seenCertificate(await as("child"), id(person), "2022-01-20", "2022-01-26", "2027-01-26");
      expect(await missing("head")).toEqual([]);
      await co.set("trainings", (await co.find("trainings", (t) => day(t["starts_at"]) === "2027-01-20"))["id"], { state: "cancelled", why: "Closed" });
      expect(await missing("head")).toEqual([{ user: co.staff.trainer.id, until: "2027-01-26", next: "2027-01-27" }]);
      // Of the certificate itself the board sees until when a look counts, and no more.
      const [note] = await (await as("board")).rows("certificate_notes");
      expect(["issued_on", "seen_on", "seen_by", "person_id"].filter((c) => c in note!)).toEqual([]);
    });

    it("counts the hours of a day once for each, whoever presses, and brings the members' pages up to date", async () => {
      await co.make("fee_rules", { code: "hours", name: "Helping hours", for_what: "hours", every: "year", amount: "10.00", minutes_owed: 600, from_on: "2026-01-01" });
      const ines = await as("head");
      const make = async (title: string, from: string, to: string, wanted: number, by = ines) => by.save("duties", dutyValues(by, { title, event: "Party", day: "2027-01-23", from, to, place: "Club house", wanted, department: String(co.at.swimming["id"]) }));
      const [tents, cake] = [await make("Tents", "08:00", "10:00", 2), await make("Cake", "11:00", "14:30", 1)];
      await openFor(ines, [tents, cake]);
      await jana(async (page) => {
        const family = (await readFamily(page))!;
        const me = family.people.find((p) => p.first === "Jana")!;
        expect((await readHelping(page, [me])).duties.map((d) => d.left)).toEqual([2, 1]);
        await help(page, me, id(tents));
      });
      const all = await helping(ines, today(ines));
      expect([all.occasions.length, all.occasions[0]!.duties.length, all.helpers.get(id(tents))!.length]).toEqual([1, 2, 1]);
      expect(all.names(all.helpers.get(id(tents))![0]!)).toBe("Jana Berg");
      const karl = [...all.members.values()].find((m) => m["name"] === "Karl Maier")!;
      await comes(ines, id(tents), karl);
      await comes(ines, id(tents), karl);
      const now = await helping(ines, today(ines));
      expect(now.helpers.get(id(tents))).toHaveLength(2);
      await moveHelper(ines, now.helpers.get(id(tents))!.find((h) => String(h["member_id"]) === id(the.karl.member))!, id(cake), []);
      await co.later(Date.parse("2027-01-24T09:00:00Z"));
      const head = await as("head");
      const duties = (await helping(head, "2027-01-20")).occasions[0]!.duties;
      expect(await countDay(head, duties, () => true, 1)).toEqual({ people: 2, minutes: 330 });
      expect(await countDay(head, duties, () => true, 1)).toEqual({ people: 2, minutes: 330 });
      const counted = async () => (await co.rows("hours")).filter((h) => h["duty_id"] !== null).map((h) => [String(h["member_id"]), num(h["minutes"]), h["season"], h["state"]]).sort();
      expect(await counted()).toEqual([[id(the.jana.member), 120, "2027", "confirmed"], [id(the.karl.member), 210, "2027", "confirmed"]].sort());
      // Whoever trains sees no list of helpers, and counts nobody.
      expect(await countDay(await as("trainer2"), duties, () => true, 1).catch(() => ({ people: 0, minutes: 0 }))).toEqual({ people: 0, minutes: 0 });
      // Both the head and the secretary press at the same moment.
      const lone = await make("Late", "15:00", "16:00", 1, head);
      await comes(head, id(lone), karl);
      await Promise.all([countDay(head, [lone], () => true, 1), countDay(await as("secretary"), [lone], () => true, 1)]);
      expect((await co.rows("hours")).filter((h) => String(h["duty_id"]) === id(lone))).toHaveLength(1);

      const lena = await as("secretary");
      expect([seesSeason(lena), seesSeason(head)]).toEqual([true, false]);
      const before = await season(lena);
      const open = (s: typeof before, m: Row) => s.owes.get(id(m))?.open;
      expect([before.name, open(before, the.jana.member), open(before, the.tom.member)]).toEqual(["2027", 480, 600]);
      await bringUpToDate(lena, before.stale);
      expect(num((await co.row("members", id(the.jana.member)))["hours_open"])).toBe(480);
      expect((await season(lena)).stale.size).toBe(0);
      const noted = await co.make("hours", { member_id: the.tom.member["id"], person_id: the.tom.person["id"], season: "2027", day: "2027-01-20", minutes: 60, what: "Snow", state: "noted", department_id: co.at.swimming["id"] });
      await confirmHours(lena, noted);
      expect(await code(confirmHours(lena, noted))).toBe("ROW_CHANGED");
      await giveHours(lena, { ...the.tom.member, person_id: the.tom.person["id"] }, { what: "Roof", day: "2026-12-30", minutes: 600, department: null }, 1, newKey());
      // What was done in December belongs to the season before.
      expect(open(await season(lena), the.tom.member)).toBe(540);
      const wrong = await co.make("hours", { member_id: the.tom.member["id"], person_id: the.tom.person["id"], season: "2027", day: "2027-01-21", minutes: 60, what: "Nothing", state: "noted", department_id: co.at.swimming["id"] });
      expect((await refuseHours(head, wrong, "You were not there"))["refused_why"]).toBe("You were not there");
      expect(open(await season(lena), the.tom.member)).toBe(540);
    });

    it("counts the members of a day as they were on it, in two departments too, and who has left since", async () => {
      const lena = await as("secretary");
      const gone = await co.join("Eva", "Lang", "1970-02-02", { person: { gender: "female" }, member: { joined_on: "2019-05-01" } });
      await co.set("members", gone.member["id"], { state: "leaving", leaves_on: "2027-01-10" });
      await co.join("Uwe", "Lang", "1971-02-02", { person: { gender: "male" }, member: { kind_id: co.at.supporter["id"] } });
      await co.join("Pia", "Neu", "2015-02-02", { person: { gender: "diverse" }, member: { joined_on: "2027-01-02" } });
      const { input, departments } = await figureInput(lena);
      const [first, now] = [figuresOn(input, "2027-01-01"), figuresOn(input, "2027-01-24")];
      expect(first.total).toEqual({ female: 3, male: 3, diverse: 0, no_answer: 1, all: 7 });
      expect(now.total).toEqual({ female: 2, male: 3, diverse: 1, no_answer: 1, all: 7 });
      expect([first.notReported, departments.map((d) => str(d["name"])).sort()]).toEqual([1, ["Football", "Swimming"]]);
      expect([co.at.swimming, co.at.football].map((d) => figuresOn(input, "2027-01-01", String(d["id"])).total.all)).toEqual([4, 2]);
      expect(tableText(first.years.map((y) => [String(y.born), y.counts.all]))).toBe("2018\t2\n2017\t1\n2016\t1\n1985\t1\n1980\t1\n1970\t1");
      // Whoever has left is gone from the list of today, and stays in the count of the first of January.
      await co.until(async () => (await co.row("members", id(gone.member)))["state"] === "left", "Eva has left", 180_000, 1_000);
      expect(figuresOn((await figureInput(lena)).input, "2027-01-01").total.all).toBe(7);
      await refused((async () => figureInput(await as("trainer")))());
    });

    it("shows the trainings of the next days to whoever trains", async () => {
      const tobias = await as("trainer");
      const list = await trainingsFrom(tobias, co.now());
      expect(list.every((t) => String(t["group_id"]) === String(co.at.dolphins["id"]))).toBe(true);
    });
  });
