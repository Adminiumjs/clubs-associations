/** Somebody who asks to be forgotten, erased on Adminium's own page: no name, address or word about them is left, but on papers the law keeps. */
import { describe, expect, it } from "vitest";

import { printedOf } from "../screens/book/logic/wording.ts";
import { issue, lastGift, noteGift } from "../staff/ports/book.ts";
import { cents } from "../staff/ports/money.ts";
import { accept, addGuardian, addHousehold, answer, applicants, checkGuardian } from "../staff/ports/office.ts";
import { today } from "../staff/port.ts";
import { refOf } from "../data/public/doors.ts";
import { clubOn, ok, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

interface Erased { done: boolean; left: unknown[]; kept: { label?: string | null; count: number }[] }
const empty = (v: unknown): boolean => v === null || v === undefined || String(v).trim() === "";
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "erased", { staff: ["secretary", "board", "treasurer"] });
    const erase = async (mail: string): Promise<Erased> => ok(await co.staff.board.caller.post<{ data: Erased }>("/api/v1/privacy/erase", { address: co.mailbox(mail), confirm: co.mailbox(mail) })).data;
    /** Every table of the app that still says one of these words. */
    const says = async (...words: string[]): Promise<string[]> => {
      const out: string[] = [];
      for (const ref of Object.keys(co.ids())) for (const row of await co.rows(ref)) for (const [column, value] of Object.entries(row)) if (words.some((w) => String(typeof value === "object" ? JSON.stringify(value) : value).includes(w))) out.push(`${ref}.${column}`);
      return [...new Set(out)].sort();
    };
    const left = async (first: string, last: string, mail: string, person: Row = {}): Promise<{ person: Row; member: Row }> => {
      const one = await co.join(first, last, "1950-02-03", { mail, person });
      await co.set("members", one.member["id"], { state: "leaving", leaves_on: "2026-12-31" });
      await co.set("members", one.member["id"], { state: "left" });
      return one;
    };

    it("first name, last name and everything beside them are empty at once", async () => {
      const one = await left("Ottokar", "Zimmerling", "otto", { street: "Fuchsweg 77", phone: "+49 30 5557771", note: "Ottokar rings twice", gender: "male" });
      const home = await addHousehold(await co.portOf("secretary"), "Zimmerling", String(one.person["id"]), [{ id: String(one.person["id"]), as: "adult" }]);
      await co.set("households", home["id"], { price_reason: "Ottokar repairs the roof" });
      await co.make("arrears", { payer_id: one.person["id"], what: "wait", until_on: "2027-02-01", note: "Ottokar is in hospital" });
      await co.make("fee_exceptions", { member_id: one.member["id"], reason: "Ottokar has no work" });
      await co.make("hours", { person_id: one.person["id"], member_id: one.member["id"], season: "2026", day: "2026-05-01", minutes: 60, what: "Grass", refused_why: "Ottokar was not there" });
      expect(await erase("otto")).toMatchObject({ done: true, left: [] });
      const row = await co.row("people", one.person["id"]);
      expect(["first_name", "last_name", "name", "email", "sign_in_email", "street", "phone", "born_on", "gender", "note"].filter((c) => !empty(row[c]))).toEqual([]);
      expect(await says("Ottokar", "Zimmerling", "Fuchsweg", co.mailbox("otto"), "5557771")).toEqual([]);
    });
    it("so is an application of theirs, with everybody they put on it", async () => {
      const who = { first_name: "Hedwig", last_name: "Fragtnach", email: co.mailbox("hedwig"), street: "Dachsweg 78", language: "en-US", payer_is: "applicant", typed_at: co.iso(co.now()) };
      await co.join("Hedwig", "Fragtnach", "1990-02-03", { mail: "hedwig" });
      const one = await co.make("applications", who, { application_people: [{ first_name: "Hedwig", last_name: "Fragtnach", born_on: "1990-02-03", gender: "female" }, { first_name: "Kleinhedwig", last_name: "Fragtnach", born_on: "2018-02-03" }] });
      // Asked, and never taken in: nobody of the club's people has this address.
      const other = await co.make("applications", { ...who, first_name: "Waltraut", last_name: "Niemals", email: co.mailbox("waltraut") }, { application_people: [{ first_name: "Waltraut", last_name: "Niemals", born_on: "1991-02-03" }] });
      expect(await erase("hedwig")).toMatchObject({ done: true, left: [] });
      expect(await says("Hedwig", "hedwig", "Fragtnach")).toEqual([]);
      expect([(await co.row("applications", other["id"]))["last_name"], await co.row("applications", one["id"]).then((r) => empty(r["street"]))]).toEqual(["Niemals", true]);
      expect(await erase("waltraut")).toMatchObject({ done: true, left: [] });
      expect(await says("Waltraut", "waltraut", "Niemals")).toEqual([]);
      expect((await co.rows("application_people")).filter((p) => !empty(p["born_on"]) || !empty(p["gender"]))).toEqual([]);
    });
    it("a parent who is erased leaves the child, whose page the other parent still opens", async () => {
      const s = await co.portOf("secretary");
      const [eva, udo, lea] = [await co.join("Evamaria", "Bleibt", "1983-02-03", { mail: "eva" }), await co.join("Udokar", "Bleibt", "1983-02-03", { mail: "udo" }), await co.join("Leonie", "Bleibt", "2016-07-08", { person: { street: "Mutterweg 1" } })];
      const asParent = async (one: { person: Row }, mail: string) => {
        const tie = await addGuardian(s, String(one.person["id"]), lea.person);
        const page = await co.member(co.mailbox(mail));
        ok(await page.ask("POST", `guardians/${String(tie["id"])}/prove`, {}));
        await checkGuardian(s, (await s.row("guardian_links", String(tie["id"])))!);
        return page;
      };
      const mother = await asParent(eva, "eva");
      await asParent(udo, "udo");
      await answer(s, lea.member, "photo_press", false, String(udo.person["id"]));
      expect(await erase("udo")).toMatchObject({ done: true, left: [] });
      expect(await says("Udokar", co.mailbox("udo"))).toEqual([]);
      const about = { "x-adminium-public-for": String(lea.person["id"]) };
      const seen = ok(await mother.ask("GET", `records/${refOf("members")}`, undefined, about)).data as unknown as Row[];
      expect(seen.map((m) => m["person_name"])).toEqual(["Leonie Bleibt"]);
      const child = await co.row("people", lea.person["id"]);
      expect([child["name"], child["street"], Number((await co.row("members", lea.member["id"]))["no_press"])]).toEqual(["Leonie Bleibt", "Mutterweg 1", 1]);
    });
    it("a donation letter stays whole, as the law wants, and the page says so", async () => {
      const t = await co.portOf("treasurer");
      const gerda = await left("Gerda", "Spendabel", "gerda", { street: "Igelweg 79", zip: "12345", town: "Ahornfeld" });
      const settings = await co.set("settings", co.at.settings["id"], { tax_office: "Musterstadt", tax_number: "99/999/99999", tax_notice_kind: "exempt", tax_notice_on: "2025-06-17", purposes_text: "Sport", receipt_wording_checked_on: today(t), receipt_wording_checked_by: "Tax adviser" }, co.staff.board.caller);
      const gift = await noteGift(t, { person: String(gerda.person["id"]), day: "2027-01-04", cents: 50_00, way: "bank", purpose: "Youth" }, await lastGift(t));
      const letter = await issue(t, { person_id: gerda.person["id"], name: "Gerda Spendabel", address: "Igelweg 79, 12345 Ahornfeld", settings_id: settings["id"], form: "de_single", printed: printedOf(settings, "de_single", cents(gift["amount"]), "Murat", "treasurer") }, [String(gift["id"])]);
      const done = await erase("gerda");
      expect(done).toMatchObject({ done: true, left: [] });
      const kept = await co.row("receipts", letter["id"]);
      expect([kept["name"], kept["address"], kept["state"]]).toEqual(["Gerda Spendabel", "Igelweg 79, 12345 Ahornfeld", "issued"]);
      expect(done.kept.map((k) => String(k.label ?? "")).join()).toMatch(/receipt/i);
      expect((await says("Spendabel", "Igelweg", "Gerda")).filter((at) => !at.startsWith("receipts."))).toEqual([]);
    });
    it("somebody taken in from a form is found by the address, and the form goes with them", async () => {
      const s = await co.portOf("secretary");
      const form = await co.make("applications", { first_name: "Ruprecht", last_name: "Frisch", email: co.mailbox("ruprecht"), street: "Otterweg 80", language: "en-US", payer_is: "applicant", typed_at: co.iso(co.now()) }, { application_people: [{ first_name: "Ruprecht", last_name: "Frisch", born_on: "1990-02-03" }] });
      const [on] = await applicants(s, String(form["id"]));
      await accept(s, (await s.row("applications", String(form["id"])))!, String(co.at.active["id"]), {});
      expect(on).toBeDefined();
      expect(await erase("ruprecht")).toMatchObject({ done: true, left: [] });
      expect(await says("Ruprecht", "ruprecht", "Frisch", "Otterweg")).toEqual([]);
    });
  });
