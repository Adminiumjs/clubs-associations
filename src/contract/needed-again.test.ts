/** Somebody the club had let go, and is needed again: the nights leave them what they need. And what ends with a membership ends without a press. */
import { describe, expect, it } from "vitest";

import { comeBack, letGo, notNeeded, paysFor, register, savePerson } from "../staff/ports/office.ts";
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
      await until(async () => ((await co.row("people", late["id"]))["done_on"] === null ? true : null), "the day taken away", 60_000);
      await nights("2027-01-13");
      expect((await co.row("members", again["id"]))["state"]).toBe("active");
      expect((await co.row("people", kurt.person["id"]))["gets_mail"]).toBeTruthy();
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
    it("a yes to photos and the note on a certificate end with the membership, and go when the privacy text says", async () => {
      const gone = await left("Weg");
      const stays = await co.join("Bleibt", "Wieder", "1970-01-01");
      const of = async (table: string, who: Row) => (await co.rows(table)).filter((r) => String(r["person_id"]) === String(who["id"]));
      for (const one of [gone, stays]) {
        await co.make("consents", { person_id: one.person["id"], member_id: one.member["id"], purpose: "photo_website" });
        await co.make("certificate_notes", { person_id: one.person["id"], issued_on: "2026-01-01", seen_on: "2026-01-10", next_on: "2031-01-10" });
      }
      await sweep(Date.parse("2027-02-12T03:05:00Z"));
      await until(async () => ((await of("certificate_notes", gone.person))[0]?.["last_duty_on"] != null && (await of("consents", gone.person))[0]?.["state"] === "withdrawn" ? true : null), "both ended by themselves", 60_000);
      expect([(await of("certificate_notes", stays.person))[0]!["last_duty_on"], (await of("consents", stays.person))[0]!["state"]]).toEqual([null, "given"]);
      await nights("2027-06-01");
      expect([(await of("certificate_notes", gone.person)).length, (await of("consents", gone.person)).length]).toEqual([0, 1]);
      await nights("2030-03-01");
      expect([(await of("consents", gone.person)).length, (await of("consents", stays.person)).length]).toEqual([0, 1]);
    });
  });
