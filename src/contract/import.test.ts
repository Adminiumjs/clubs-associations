/**
 * Bringing an old list in, on a real Adminium, as whoever sets the club up. With `CONTRACT_LARGE=1` the club has two thousand
 * members instead of 238 (`CONTRACT_SHOW=1` says how long each step takes).
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { check, type Choices } from "../screens/import/logic/check.ts";
import { guess, type FieldKey } from "../screens/import/logic/fields.ts";
import { forecast } from "../screens/import/logic/forecast.ts";
import { fingerprintOf, readText } from "../screens/import/logic/sheet.ts";
import { BY_HAND, PROGRAMS } from "../screens/import/testing/languages.ts";
import { madeUp } from "../screens/import/testing/lists.ts";
import type { StaffPort } from "../staff/port.ts";
import { bringIn, imports, otherwise, readClub, StillUsed, Stopped, takeBack, UnderWay, whyNot, type BringIn } from "../staff/ports/import.ts";
import { dropRun, preview, saveRun } from "../staff/ports/money.ts";
import { addMember } from "../staff/ports/office.ts";
import { clubOn, why, type StaffKey } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const LARGE = process.env["CONTRACT_LARGE"] === "1";
const SIZE = LARGE ? 2_000 : 238;
vi.setConfig({ testTimeout: LARGE ? 5_400_000 : 900_000, hookTimeout: 900_000 });
const words: BringIn["words"] = { run: "Open from before", open: "Open from before", free: "Paid nothing in the old list" };
const MADE = ["people", "members", "households", "household_people", "department_members", "proofs", "fee_exceptions", "mandates", "fee_runs", "fee_run_parts", "bills", "dues", "import_parts"];

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "import", { staff: ["setup", "treasurer", "board", "secretary"] });
    const shows = (what: string) => { if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: ${what}\n`); };
    const timed = async <T>(what: string, work: () => Promise<T>): Promise<T> => {
      const from = Date.now();
      const out = await work();
      shows(`${what} ${((Date.now() - from) / 1000).toFixed(1)} s`);
      return out;
    };
    const counts = async () => Object.fromEntries(await Promise.all(MADE.map(async (t) => [t, (await co.rows(t)).length] as const)));
    /** The list looked at beside the club as it is now. */
    const look = async (port: StaffPort, text: string, { says = {}, ...more }: Partial<Choices> & { says?: Record<string, FieldKey> } = {}, but: string | null = null) => {
      const club = await readClub(port, but);
      const sheet = readText(text);
      const { map } = guess(sheet.heads, sheet.rows, club.there.departments);
      const done = check(sheet, { map: map.map((field, c) => says[sheet.heads[c]!] ?? field), edits: {}, ways: {}, answers: {}, ...more }, club.there, { today: "2027-01-11", yearStart: club.yearStart, currency: port.currency(), words: { credit: (c) => `Credit ${String(c)}`, member: "Member" } });
      return { club, done, options: { sheet: fingerprintOf(sheet), words } };
    };
    /** Somebody comes back signed in anew, as after a while away. */
    const fresh = async (who: StaffKey) => { await co.again(who); return co.portOf(who); };
    /** Nobody was written to. Adminium tells each of the staff once that their second factor is on, sooner or later: that is no mail of the club. */
    const quiet = async () => {
      const got = (await co.mails()).map((m) => m.to);
      const own = Object.values(co.staff).map((p) => p.email);
      expect(got.filter((to, i) => !own.includes(to) || got.indexOf(to) !== i)).toEqual([]);
      expect(await co.rows("messages")).toEqual([]);
    };
    let nils: StaffPort;
    beforeAll(async () => { nils = await co.portOf("setup"); });

    const small = (domain: string) => madeUp(12, { domain, full: 60, half: 60, family: 120, swim: 24 });

    it("is for whoever sets the club up, and nobody else", async () => {
      const { done, options } = await look(nils, small("one.club-proof.dev").text);
      for (const who of ["secretary", "treasurer", "board"] as const) await expect(bringIn(await co.portOf(who), done.plan, options), who).rejects.toMatchObject({ status: 403 });
      const lena = await co.portOf("secretary");
      const all = await counts();
      expect(new Set(Object.values(all))).toEqual(new Set([0]));
      expect(await co.rows("imports")).toEqual([]);
      await addMember(lena, { person: { first_name: "Olga", last_name: "Old", born_on: "1970-01-01" }, member: { kind_id: String(co.at.active["id"]), joined_on: "2020-01-01" } });
      // Whoever sets up may take away what came with a list, and nobody has any other row of theirs to lose by it.
      await expect(lena.remove("members", String((await co.rows("members"))[0]!["id"]))).rejects.toMatchObject({ status: 403 });
    });

    it("comes in once, though two windows press at once, and another list waits", async () => {
      const before = await counts();
      const { done, options } = await look(nils, small("two.club-proof.dev").text);
      const second = await co.portOf("setup");
      const [a, b] = await Promise.all([bringIn(nils, done.plan, options), bringIn(second, done.plan, options)]);
      expect([a.id, a.state]).toEqual([b.id, "done"]);
      const after = await counts();
      expect([after["members"]! - before["members"]!, after["people"]! - before["people"]!, after["mandates"]! - before["mandates"]!]).toEqual([12, done.plan.people.length, done.plan.mandates.length]);
      expect((await bringIn(nils, done.plan, options)).id).toBe(a.id);
      expect(await counts()).toEqual(after);
      const again = await look(nils, small("two.club-proof.dev").text);
      expect([again.done.count.members, again.done.count.here]).toEqual([0, 12]);
      // Number 1 was Olga's already, so the first on the list got the next free one: that is all that differs.
      expect((await otherwise(nils, again.done.here)).map((x) => [x.line, x.what.map((w) => [w.said, w.list])])).toEqual([[2, [["number", "1"]]]]);
      await quiet();
      expect(await whyNot(nils, a.id)).toBeNull();
      await takeBack(nils, a.id);
      expect(await counts()).toEqual(before);
    });

    it("goes on after a line that broke in the middle, or goes back to nothing", async () => {
      const before = await counts();
      const text = small("three.club-proof.dev").text;
      const { done, options } = await look(nils, text);
      // The answer to the third save never comes, though Adminium has written it.
      let saves = 0;
      const broken: StaffPort = { ...nils, save: async (...a) => { const row = await nils.save(...a); saves += 1; if (saves === 4) throw new Error("the line broke"); return row; } };
      await expect(bringIn(broken, done.plan, options)).rejects.toThrow("the line broke");
      const [half] = await imports(nils);
      expect(half).toMatchObject({ state: "writing", mine: true });
      const other = await look(nils, "Vorname;Nachname;Eintritt\nEva;Neu;1.1.2020");
      await expect(bringIn(nils, other.done.plan, other.options)).rejects.toBeInstanceOf(UnderWay);
      // Opened again on another day of work: the same file beside the club without its own half is the same plan.
      const again = await look(await fresh("setup"), text, {}, half!.id);
      expect(again.done.plan).toEqual(done.plan);
      nils = await co.portOf("setup");
      const list = await bringIn(nils, again.done.plan, options);
      expect(list).toMatchObject({ id: half!.id, state: "done" });
      expect((await counts())["members"]! - before["members"]!).toBe(12);
      await takeBack(nils, list.id);
      expect(await counts()).toEqual(before);

      let id = "";
      await expect(bringIn(nils, done.plan, { ...options, onStart: (x) => void (id = x), onStep: () => undefined, stopped: () => true })).rejects.toBeInstanceOf(Stopped);
      await takeBack(nils, id);
      expect(await counts()).toEqual(before);
      await quiet();
    });

    it("leaves in the club what was there: a household grows, whoever leaves is leaving, a proof waits", async () => {
      const text = [
        "Nr;Vorname;Nachname;Geb.;Haushalt;Eintritt;Austritt;Ermäßigung;Ermäßigt bis;Beitrag;Abteilung;Kegeln;E-Mail",
        "901;Selin;Brandt;1.5.1985;7;1.1.2015;;;;;;", "902;Mila;Brandt;9.6.2015;7;1.1.2020;;;;;Swimming;x", "903;Jan;Ohm;1.1.2004;;1.1.2020;;Student;31.12.2027;;;;jan@proof.club-proof.dev", "904;Uta;Pohl;1.1.1950;;1.1.1990;31.12.2027;;;;;", "905;Gerd;Ehren;1.1.1940;;1.1.1980;;;;0;;",
      ].join("\n");
      const first = await look(nils, text);
      const map = first.done.plan.members.map((m) => m.departments);
      expect(map[1]).toContain("swimming");
      const a = await bringIn(nils, first.done.plan, first.options);
      // The mail to whoever has a proof waits for the end of it, with their address on it.
      await expect.poll(async () => (await co.rows("messages")).map((m) => [m["kind"], m["state"], String(m["due_at"]).slice(0, 7)]), { timeout: 60_000 }).toEqual([["proof_ends", "queued", "2027-12"]]);
      const members = (await co.rows("members")).filter((m) => Number(m["number_seq"]) > 900);
      expect(members.map((m) => [Number(m["number_seq"]), m["state"]]).sort((x, y) => Number(x[0]) - Number(y[0]))).toEqual([[901, "active"], [902, "active"], [903, "active"], [904, "leaving"], [905, "active"]]);
      expect([(await co.rows("proofs")).length, (await co.rows("fee_exceptions")).length]).toEqual([1, 1]);
      const more = await look(nils, `${text}\n906;Ole;Brandt;3.3.2018;7;1.1.2027;;;;;;`);
      const b = await bringIn(nils, more.done.plan, more.options);
      expect([(await co.rows("households")).length, (await co.rows("household_people")).length]).toEqual([1, 3]);
      // The first list has got somebody new in its household since: that is found, and said.
      await takeBack(nils, b.id);
      expect((await co.rows("household_people")).length).toBe(2);
      // Whoever is made after a list gets a number beyond it.
      await addMember(await co.portOf("secretary"), { person: { first_name: "Nora", last_name: "Next", born_on: "1990-01-01" }, member: { kind_id: String(co.at.active["id"]), joined_on: "2027-01-01" } });
      expect(Number((await co.rows("members")).find((m) => Number(m["number_seq"]) > 905)?.["number_seq"])).toBeGreaterThan(905);
      expect(await whyNot(nils, a.id)).toBeNull();
      await takeBack(nils, a.id);
      await quiet();
    });

    it("reads a list out of a German club program, and a Chinese one with Taiwan's years, as they are written", async () => {
      nils = await fresh("setup");
      const before = await counts();
      const saved = async (list: string) => {
        const rows = (await co.rows("members")).filter((m) => m["import_part_id"] != null);
        const people = new Map((await co.rows("people")).map((p) => [String(p["id"]), p]));
        const inOnes = await co.rows("department_members");
        const day = (x: unknown) => String(x).slice(0, 10);
        expect(rows.length, list).toBe(2);
        return rows.map((m) => { const p = people.get(String(m["person_id"]))!; return [p["last_name"], p["first_name"], p["born_on"] == null ? null : day(p["born_on"]), p["gender"], day(m["joined_on"]), inOnes.filter((d) => String(d["member_id"]) === String(m["id"])).length]; }).sort((a, b) => String(a[2]).localeCompare(String(b[2])));
      };
      const german = await look(nils, PROGRAMS.MeinVerein.text, { says: { "Übergeordnetes Mitglied": "payer" } });
      expect(german.done.fees).toEqual([12_000, 6_000]);
      const a = await bringIn(nils, german.done.plan, german.options);
      expect(await saved("German")).toEqual([["Falk", "Dora", "1979-03-02", "female", "2012-01-01", 1], ["Falk", "Emil", "2014-06-05", "male", "2021-01-01", 1]]);
      const [mandate] = (await co.rows("mandates")).filter((m) => m["import_part_id"] != null);
      expect([mandate!["reference"], String(mandate!["signed_on"]).slice(0, 10), mandate!["last4"] ?? mandate!["typed_last4"]]).toEqual(["MV-71", "2012-01-01", "3000"]);
      await quiet();
      await takeBack(nils, a.id);

      const chinese = await look(nils, BY_HAND["zh-TW"].text, { answers: { homes: "address", proofUntil: "none" } });
      // The club counts in euros here, so its Taiwan dollars are said to be another money and are not taken for euros.
      expect(chinese.done.faults.map((f) => f.kind)).toContain("other_money");
      const b = await bringIn(nils, chinese.done.plan, chinese.options);
      expect(await saved("Chinese")).toEqual([["陳", "美玲", "1984-04-05", "female", "2015-12-31", 2], ["陳", "志豪", "2014-06-09", "male", "2020-03-01", 1]]);
      expect((await co.rows("members")).filter((m) => m["import_part_id"] != null).map((m) => m["person_name"])).toEqual(["陳美玲", "陳志豪"]);
      const again = await look(nils, BY_HAND["zh-TW"].text, { answers: { homes: "address", proofUntil: "none" } });
      expect([again.done.count.members, again.done.count.here]).toEqual([0, 2]);
      await quiet();
      await takeBack(nils, b.id);
      expect(await counts()).toEqual(before);
    });

    it(`brings ${String(SIZE)} people in without a mail, and the first fee run comes to what the list says`, async () => {
      nils = await fresh("setup");
      const before = await counts();
      const others = before["members"]!;
      const made = madeUp(SIZE, { domain: `${engine}.club-proof.dev`, full: 60, half: 60, family: 120, swim: 24 });
      const { club, done, options } = await timed("read and checked", () => look(nils, made.text));
      expect(done.questions.filter((q) => !q.answered)).toEqual([]);
      expect(done.count).toMatchObject({ rows: SIZE, members: SIZE, out: 0 });
      const ahead = forecast(club.fees, done, club.next, club.kinds, club.departments);
      expect([ahead.ready, ahead.total, ahead.differs]).toEqual([true, made.cents, []]);
      const steps = new Map<string, number>();
      let last = Date.now();
      const list = await timed("saved", () => bringIn(nils, done.plan, { ...options, onStep: (s) => { steps.set(s.step, (steps.get(s.step) ?? 0) + Date.now() - last); last = Date.now(); } }));
      shows([...steps].map(([s, ms]) => `${s} ${(ms / 1000).toFixed(0)}`).join(", "));
      expect(list).toMatchObject({ state: "done", people: SIZE });
      const people = await co.rows("people");
      expect(people.filter((p) => p["mandate_id"] != null).length).toBe(done.plan.mandates.length);
      // An account hangs on the person it belongs to.
      const [mandate, wanted] = [new Map((await co.rows("mandates")).map((m) => [String(m["id"]), m])), new Map(done.plan.mandates.map((m) => [m.reference, m]))];
      for (const p of people.filter((x) => x["mandate_id"] != null)) {
        const m = mandate.get(String(p["mandate_id"]))!;
        const plan = wanted.get(String(m["reference"]))!;
        const who = done.plan.people[plan.payer as number]!;
        expect([p["last_name"], p["first_name"], m["last4"] ?? m["typed_last4"]]).toEqual([who.last, who.first, plan.last4]);
      }
      await co.later(Date.parse("2027-01-11T12:00:00Z"));
      await quiet();
      nils = await fresh("setup");

      await timed("taken back", () => takeBack(nils, list.id));
      expect(await counts()).toEqual(before);
      nils = await fresh("setup");
      const twice = await look(nils, made.text);
      const kept = await timed("saved again", () => bringIn(nils, twice.done.plan, twice.options));
      expect(kept.id).not.toBe(list.id);

      const murat = await fresh("treasurer");
      const run = await timed("the first run worked out", () => preview(murat, club.next));
      expect([run.problems, run.held]).toEqual([[], []]);
      const ours = new Set((await co.rows("members")).filter((m) => m["import_part_id"] != null).map((m) => String(m["id"])));
      const cents = run.bills.flatMap((b) => b.lines).filter((l) => ours.has(l.memberId)).reduce((n, l) => n + l.amount, 0);
      expect([ours.size, cents]).toEqual([SIZE, made.cents]);
      expect((await co.rows("members")).length).toBe(others + SIZE);
      const first = await timed("the first run saved", () => saveRun(murat, { title: "First half of 2027", ...club.next }, run));
      expect(Number((await co.row("fee_runs", first["id"]))["total"]) * 100).toBeCloseTo(run.totals.total, 0);
      nils = await fresh("setup");
      expect(await whyNot(nils, kept.id)).toMatchObject({ used: "run", n: made.payers });
      await expect(takeBack(nils, kept.id)).rejects.toBeInstanceOf(StillUsed);
      expect((await co.rows("members")).length).toBe(others + SIZE);
      await quiet();
      // Thrown away again, nobody was told of anything: then the list may go too.
      await dropRun(await fresh("treasurer"), String(first["id"]));
      nils = await fresh("setup");
      expect(await whyNot(nils, kept.id)).toBeNull();
    });
  });
