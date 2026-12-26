/** Somebody the club had let go, and is needed again: the nights leave them what they need. And what ends with a membership ends without a press. */
import { describe, expect, it } from "vitest";

import { addHousehold, comeBack, letGo, notNeeded, paysFor, paysForAll, register, savePerson, strike, takeBack } from "../staff/ports/office.ts";
import { clubOn, DAY, ok, until, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "needed-again", { staff: ["secretary", "board"] });
    const sweep = async (at: number): Promise<void> => {
      await co.later(at);
      await until(async () => ((ok(await co.root.get<{ data: { at: number | null } }>("/api/v1/privacy/records/sweep")).data.at ?? 0) >= at - 5_000 ? true : null), "the night", 120_000);
    };
    /** Two nights: what is found in the first is emptied a week later. */
    const nights = async (day: string): Promise<void> => {
      const at = Date.parse(`${day}T03:05:00Z`);
      await sweep(at);
      await sweep(at + 8 * DAY);
    };
    const left = async (first: string, person: Row = {}) => {
      const one = await co.join(first, "Wieder", "1960-01-01", { mail: first.toLowerCase(), person: { street: "Weg 1", ...person } });
      await co.set("members", one.member["id"], { state: "leaving", leaves_on: "2024-06-30" });
      await co.set("members", one.member["id"], { state: "left" });
      return one;
    };
    const has = async (p: Row) => {
      const r = await co.row("people", p["id"]);
      return [r["street"], r["email"] !== null, r["born_on"] !== null];
    };
    let grandfather: Row;
    let late: Row;

    it("whoever comes back keeps address, mail and birthday, also after asking for no letters once", async () => {
      const [s, b] = [await co.portOf("secretary"), await co.portOf("board")];
      const kurt = await left("Kurt", { no_mail_since: "2024-01-01", no_mail_reason: "asked" });
      grandfather = (await left("Opa")).person;
      late = (await left("Spät")).person;
      const nobody = (await left("Niemand")).person;
      await letGo(b, await notNeeded(s, await register(s)));
      expect((await co.row("people", kurt.person["id"]))["done_on"]).not.toBeNull();
      const again = await comeBack(s, (await s.row("people", String(kurt.person["id"])))!, { kind_id: co.at.active["id"], joined_on: "2027-01-11" });
      const child = await co.join("Lea", "Wieder", "2016-07-08");
      await paysFor(s, child.member, null, String(grandfather["id"]));
      // Written straight into the table, past the page: the nights ask who is needed too.
      await co.join("Lars", "Wieder", "2017-07-08", { member: { payer_id: late["id"] } });
      await co.later(co.now() + 2 * 3_600_000);
      await until(async () => ((await co.row("people", late["id"]))["done_on"] === null ? true : null), "the day taken away", 130_000);
      await nights("2027-01-13");
      expect((await co.row("members", again["id"]))["state"]).toBe("active");
      // Whoever asked for no letters is still written none.
      expect((await co.row("people", kurt.person["id"]))["gets_mail"]).toBeFalsy();
      expect(await has(kurt.person)).toEqual(["Weg 1", true, true]);
      expect(await has(nobody)).toEqual([null, false, false]);
    });
    it("so does a former member who pays for a grandchild now", async () => {
      expect([await has(grandfather), await has(late)]).toEqual([["Weg 1", true, true], ["Weg 1", true, true]]);
    });
    it("and what the office types in again stays", async () => {
      await co.again("secretary");
      const s = await co.portOf("secretary");
      await savePerson(s, (await s.row("people", String(grandfather["id"])))!, { street: "Neuer Weg 3", email: co.mailbox("opa") });
      await nights("2027-02-01");
      expect((await has(grandfather)).slice(0, 2)).toEqual(["Neuer Weg 3", true]);
    });
    it("whoever pays for a household, holds an office, signs in or is a parent by Adminium's own pages is needed as well", async () => {
      await co.again("secretary");
      await co.again("board");
      const [s, b] = [await co.portOf("secretary"), await co.portOf("board")];
      const secretary = co.staff["secretary"]!;
      const who: Record<string, Row> = {};
      for (const n of ["Mama", "Haus", "Amt", "Bald", "Login", "Abend"]) who[n] = (await left(n)).person;
      const list = await notNeeded(s, await register(s));
      const abend = list.filter((n) => String(n.person["id"]) === String(who["Abend"]!["id"]));
      expect(await letGo(b, list.filter((n) => !abend.includes(n)))).toBeGreaterThanOrEqual(5);
      const kid = (first: string) => co.join(first, "Wieder", "2016-07-08");
      const by = secretary.caller;
      await co.make("guardian_links", { guardian_id: who["Mama"]!["id"], person_id: (await kid("Lena")).person["id"] }, undefined, by);
      await co.make("households", { name: "Tabelle", payer_id: who["Haus"]!["id"] }, { household_people: [{ person_id: (await kid("Eva")).person["id"], as_what: "child" }] }, by);
      const office = await co.make("offices", { name: "Chair", position: 1 });
      await co.make("office_terms", { office_id: office["id"], person_id: who["Amt"]!["id"], from_on: "2027-02-01" }, undefined, by);
      await co.make("office_terms", { office_id: office["id"], person_id: who["Bald"]!["id"], from_on: "2027-02-01", to_on: "2027-12-31" }, undefined, by);
      await co.set("people", who["Login"]!["id"], { user_id: secretary.id }, by);
      // The list was opened in the morning; by noon one of them pays for a household; in the evening the board presses.
      const tom = await kid("Tom");
      await paysForAll(s, await addHousehold(s, "Abend", String(tom.person["id"]), [{ id: String(tom.person["id"]), as: "child" }]), [tom.member], String(who["Abend"]!["id"]));
      expect(await letGo(b, abend)).toBe(0);
      await co.later(co.now() + 2 * 3_600_000);
      await until(async () => ((await Promise.all(Object.values(who).map((p) => co.row("people", p["id"])))).every((r) => r["done_on"] === null) ? true : null), "nobody is on the way out", 130_000);
      await nights("2027-02-10");
      for (const [name, person] of Object.entries(who)) expect(await has(person), name).toEqual(["Weg 1", true, true]);
    });
    it("a parent goes once the child left long ago, and the word that they are the parent ends with them", async () => {
      await co.again("secretary");
      await co.again("board");
      const [s, b] = [await co.portOf("secretary"), await co.portOf("board")];
      const [mum, dad] = [(await left("Mutter")).person, (await left("Vater")).person];
      const [gone, here] = [await left("Lange"), await co.join("Hier", "Wieder", "2016-07-08")];
      const tie = async (guardian: Row, child: Row) => co.make("guardian_links", { guardian_id: guardian["id"], person_id: child["id"] });
      const [old, stands] = [await tie(mum, gone.person), await tie(dad, here.person)];
      const list = await notNeeded(s, await register(s));
      const on = (p: Row) => list.some((n) => String(n.person["id"]) === String(p["id"]));
      expect([on(mum), on(dad)]).toEqual([true, false]);
      await letGo(b, list);
      const link = await co.row("guardian_links", old["id"]);
      expect([link["state"], link["ended_by"], (await co.row("guardian_links", stands["id"]))["state"]]).toEqual(["ended", "left", "waiting"]);
      await nights("2027-02-24");
      expect([await has(mum), await has(dad)]).toEqual([[null, false, false], ["Weg 1", true, true]]);
    });
    it("a no to photos stands again when a strike is taken back, and ends once that is past", async () => {
      await co.again("board");
      const b = await co.portOf("board");
      const [mum, ida] = [await co.join("Eva", "Foto", "1983-02-03"), await co.join("Ida", "Foto", "2016-07-08")];
      const no = await co.make("photo_noes", { person_id: ida.person["id"], member_id: ida.member["id"], purpose: "photo_website", by_id: mum.person["id"], how: "office" });
      const state = async () => (await co.row("photo_noes", no["id"]))["state"];
      const out = async () => { const p = await co.portOf("board"); await strike(p, (await p.row("members", String(ida.member["id"])))!, "struck", co.iso(co.now()).slice(0, 10), "By mistake"); };
      await out();
      await sweep(co.now() + 3 * DAY);
      await co.again("board");
      const later = await co.portOf("board");
      expect(b).toBeDefined();
      await takeBack(later, (await later.row("members", String(ida.member["id"])))!);
      expect([(await co.row("members", ida.member["id"]))["state"], await state()]).toEqual(["active", "stands"]);
      await out();
      await sweep(co.now() + 40 * DAY);
      await until(async () => ((await state()) === "taken_back" ? true : null), "the no ended", 130_000);
    });
    it("somebody entered as dead or as wanting no letters gets no mail either", async () => {
      await co.again("secretary");
      const row = await co.make("people", { first_name: "Alt", last_name: "Eintrag", email: co.mailbox("alt"), no_mail_since: "2027-01-01", no_mail_reason: "died" }, undefined, co.staff["secretary"]!.caller);
      await until(async () => (Number((await co.row("people", row["id"]))["gets_mail"]) === 0 ? true : null), "no mail", 130_000);
    });
    it("a certificate that ended counts again once its owner leads a department", async () => {
      const user = co.staff["board"]!.id;
      const tara = await co.join("Tara", "Leitung", "1980-01-01", { person: { user_id: user } });
      const seen = await co.make("certificate_notes", { person_id: tara.person["id"], issued_on: "2027-01-01", seen_on: "2027-01-10", next_on: "2032-01-10" });
      await co.make("group_staff", { group_id: co.at.dolphins["id"], user_id: user, from_on: "2027-01-01", to_on: "2027-01-10" });
      const ended = async () => (await co.row("certificate_notes", seen["id"]))["last_duty_on"] != null;
      await co.later(co.now() + 2 * DAY);
      await until(async () => ((await ended()) ? true : null), "the note ended by itself", 130_000);
      await co.make("department_staff", { department_id: co.at.swimming["id"], user_id: user, from_on: "2027-01-01" });
      await co.later(co.now() + 2 * DAY);
      await until(async () => ((await ended()) ? null : true), "it counts again", 130_000);
    });
    it("a yes to photos and the note on a certificate end with the membership, and go when the privacy text says", async () => {
      const gone = await left("Weg");
      const stays = await co.join("Bleibt", "Wieder", "1970-01-01");
      const of = async (table: string, who: Row) => (await co.rows(table)).filter((r) => String(r["person_id"]) === String(who["id"]));
      for (const one of [gone, stays]) {
        await co.make("consents", { person_id: one.person["id"], member_id: one.member["id"], purpose: "photo_website" });
        await co.make("certificate_notes", { person_id: one.person["id"], issued_on: "2026-01-01", seen_on: "2026-01-10", next_on: "2031-01-10" });
      }
      await sweep(Date.parse("2027-05-12T03:05:00Z"));
      await until(async () => ((await of("certificate_notes", gone.person))[0]?.["last_duty_on"] != null && (await of("consents", gone.person))[0]?.["state"] === "withdrawn" ? true : null), "both ended by themselves", 130_000);
      expect([(await of("certificate_notes", stays.person))[0]!["last_duty_on"], (await of("consents", stays.person))[0]!["state"]]).toEqual([null, "given"]);
      await nights("2027-09-01");
      expect([(await of("certificate_notes", gone.person)).length, (await of("consents", gone.person)).length]).toEqual([0, 1]);
      await nights("2030-08-01");
      expect([(await of("consents", gone.person)).length, (await of("consents", stays.person)).length]).toEqual([0, 1]);
    });
  });
