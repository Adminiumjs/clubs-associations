/** What somebody reaches past their own: a role in Adminium's own tables, a former member, a member who dates things, and whoever takes their data along. */
import { describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { takeAlong } from "../data/public/my-data.ts";
import type { PublicPort } from "../data/public/port.ts";
import { everybody, planOf, rulesOf } from "../staff/ports/meetings.ts";
import { addHousehold, outOfHousehold } from "../staff/ports/office.ts";
import { figureInput } from "../staff/ports/sport.ts";
import { clubOn, ok, until, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { unzip } from "../testing/unzip.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "reach");
    type Who = "treasurer" | "head" | "trainer" | "secretary" | "board" | "setup";
    const as = (who: Who) => co.staff[who].caller;
    const at = (door: Parameters<typeof refOf>[0]) => `records/${refOf(door)}`;
    const swims = async (member: Row) => {
      const d = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: member["id"], from_on: "2024-01-01" });
      return { d, g: await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: d["id"] }) };
    };
    const leaves = async (member: Row, place: { d: Row; g: Row }) => {
      await co.set("department_members", place.d["id"], { to_on: "2027-01-10" });
      await co.set("group_members", place.g["id"], { active: false });
      await co.set("members", member["id"], { state: "leaving", leaves_on: "2027-01-10" });
      await co.set("members", member["id"], { state: "left" });
    };

    describe("in the tables of Adminium", () => {
      it("the note, the gender and why somebody was excluded are read by the office alone", async () => {
        const one = await co.join("Eva", "Trenn", "1985-02-03", { person: { note: "Lives apart, the address is secret", gender: "female" } });
        await co.set("members", one.member["id"], { state: "excluded", leaves_on: "2027-01-10", left_reason: "Hit somebody" }, as("board"));
        const seen = async (who: Who) => {
          const [person, member] = [await co.row("people", one.person["id"], as(who)), await co.row("members", one.member["id"], as(who))];
          return [person["note"], person["gender"], member["left_reason"], member["state"]].map((v) => v ?? null);
        };
        expect(await seen("secretary")).toEqual(["Lives apart, the address is secret", "female", "Hit somebody", "excluded"]);
        for (const who of ["treasurer", "board", "setup"] as const) expect(await seen(who), who).toEqual([null, null, null, "excluded"]);
        // What it can't read it can't write over, and no figure calls it an answer that is missing.
        for (const patch of [{ note: "Moved" }, { gender: "male" }]) expect((await co.change(as("board"), "people", one.person["id"], patch)).status).toBeGreaterThanOrEqual(400);
        ok(await co.change(as("board"), "people", one.person["id"], { phone: "0400 5" }));
        expect([(await figureInput(await co.portOf("board"))).split, (await figureInput(await co.portOf("secretary"))).split]).toEqual([false, true]);
      });
      it("a trainer reads nobody who has left the group", async () => {
        const kim = await co.join("Kim", "Weg", "2016-01-01", { member: { trainer_phone: "0400 9" } });
        const place = await swims(kim.member);
        const seen = async () => (await co.rows("group_members", as("trainer"))).filter((r) => r["name"] === "Kim Weg").length;
        expect(await seen()).toBe(1);
        await leaves(kim.member, place);
        expect(await seen()).toBe(0);
      });
      it("a count once written down is not written over", async () => {
        const meeting = await co.make("meetings", { title: "Meeting", starts_at: "2027-02-19T18:00:00Z", place: "Hall" }, { agenda_items: [{ position: 1, title: "Discharge", kind: "decision", question: "Shall they?" }] });
        const item = await co.find("agenda_items", (i) => String(i["meeting_id"]) === String(meeting["id"]));
        const result = await co.make("results", { agenda_item_id: item["id"], question: "Shall they?", yes: 5, no: 6, slot: "1", by_ballot: true }, undefined, as("secretary"));
        for (const who of ["secretary", "board"] as const) expect((await co.change(as(who), "results", result["id"], { yes: 9, no: 2 })).status, who).not.toBe(200);
        // Nothing in it says who voted.
        expect(Object.keys(result).filter((c) => /member|person|voter|_by$/.test(c))).toEqual([]);
      });
      it("an item that comes after the invitation is marked as late, whatever is written, and changes no statutes", async () => {
        const meeting = await co.make("meetings", { title: "Meeting", starts_at: "2027-03-19T18:00:00Z", place: "Hall" }, { agenda_items: [{ position: 1, title: "Report", kind: "report" }] });
        await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false }, as("board"));
        await co.set("meetings", meeting["id"], { state: "invited", settings_id: co.at.settings["id"] });
        const add = (values: Row) => co.save(as("secretary"), "agenda_items", { meeting_id: meeting["id"], position: 2, question: "Shall it?", needs: "simple", ...values });
        expect((await add({ title: "Change of the statutes", kind: "statutes", late: 0 })).status).toBeGreaterThanOrEqual(400);
        const made = ok(await add({ title: "A bench", kind: "decision" }), 201).data;
        expect(Number((await co.row("agenda_items", made["id"]))["late"])).toBe(1);
      });
      it("an export holds what the role reads; trainer, head and auditor get none of the people", async () => {
        const asked = async (who: Who, table: string) => (await as(who).post("/api/v1/exports", { connectionId: co.connection(), source: { kind: "table", table: co.ids()[table] }, format: "csv" })).status;
        for (const [who, table] of [["trainer", "people"], ["head", "people"], ["secretary", "bank_lines"], ["treasurer", "certificate_notes"]] as const) expect(await asked(who, table), `${who} ${table}`).toBeGreaterThanOrEqual(400);
        expect(await asked("secretary", "people")).toBe(202);
      });
    });

    it("whoever moved out of a household keeps the vote, whatever its payer owes", async () => {
      const s = await co.portOf("secretary");
      const [rita, tim] = [await co.join("Rita", "Schuld", "1970-01-01"), await co.join("Tim", "Schuld", "2000-01-01")];
      await addHousehold(s, "Schuld", String(rita.person["id"]), [{ id: String(rita.person["id"]), as: "adult" }, { id: String(tim.person["id"]), as: "adult" }]);
      const run = await co.make("fee_runs", { title: "Fees", term: "2027-H1", due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-11", payers_wanted: 1, wanted: "120.00" }, undefined, as("treasurer"));
      const line = (member: Row, key: string) => ({ member_id: member["id"], rule_id: co.at.base["id"], charge_key: key, kind: "fee", text: "Base", amount: "60.00" });
      await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 }, { bills: [{ payer_id: rita.person["id"], way: "transfer", due_on: "2027-02-15", children: { dues: [line(rita.member, "rita"), line(tim.member, "tim")] } }] }, as("treasurer"));
      await co.set("fee_runs", run["id"], { state: "checked" }, as("treasurer"));
      await co.set("fee_runs", run["id"], { looked: 1, state: "announced" }, as("board"));
      await co.set("bills", (await co.find("bills", (b) => String(b["run_id"]) === String(run["id"])))["id"], { state: "announced" }, as("board"));
      await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false, vote_lost_after: 30 }, as("board"));
      const right = async (m: Row) => {
        const rules = await rulesOf(s);
        return planOf(await everybody(s, rules), rules, "2027-04-30", "2027-01-11", s).list.find((l) => String(l.member["id"]) === String(m["id"]))!.right;
      };
      expect([(await right(rita.member)).why, (await right(tim.member)).why]).toEqual(["owes", "owes"]);
      await outOfHousehold(s, (await s.rows("household_people")).find((h) => String(h["person_id"]) === String(tim.person["id"]))!);
      expect([(await right(rita.member)).why, (await right(tim.member)).vote]).toEqual(["owes", true]);
    });

    describe("at the members' page", () => {
      it("whoever has left no longer reads when and where the group trains", async () => {
        const olga = await co.join("Olga", "Fort", "1970-01-01", { mail: "olga" });
        const place = await swims(olga.member);
        const next = await co.make("trainings", { group_id: co.at.dolphins["id"], starts_at: "2027-01-20T16:00:00Z", ends_at: "2027-01-20T17:00:00Z", place: "Pool" });
        const page = await co.member(co.mailbox("olga"));
        const sees = async () => (await page.list(refOf("trainings"), "limit=50")).some((t) => String(t["id"]) === String(next["id"]));
        expect(await sees()).toBe(true);
        await leaves(olga.member, place);
        expect(await sees()).toBe(false);
      });
      it("a member does not say when the notice came: the day Adminium took it in counts", async () => {
        const paul = await co.join("Paul", "Eilig", "1970-01-01", { mail: "paul" });
        const page = await co.member(co.mailbox("paul"));
        const asked = { member_id: paul.member["id"], from_whom: "member", wanted_on: "2027-01-12", last_day: "2027-01-12" };
        expect((await page.ask("POST", at("notices"), { values: { ...asked, received_on: "2026-06-01" } }, await page.proof())).status).toBeGreaterThanOrEqual(400);
        const { id } = ok(await page.ask("POST", at("notices"), { values: asked }, await page.proof()), 201).data;
        expect(await co.row("notices", id)).toMatchObject({ received_on: null, state: "new" });
        expect((await co.row("members", paul.member["id"]))["state"]).toBe("active");
      });
      it("nobody writes down help of a day to come", async () => {
        const one = await co.join("Eins", "Hilft", "1970-01-01", { mail: "eins" });
        const page = await co.member(co.mailbox("eins"));
        const helped = async (day: string) => (await page.ask("POST", at("hours"), { values: { member_id: one.member["id"], department_id: co.at.swimming["id"], season: "2027", day, minutes: 60, what: "Bar" } }, await page.proof())).status;
        expect([await helped("2031-01-10"), await helped("2027-01-10")].map((s) => s === 201)).toEqual([false, true]);
      });
      it("what the trainer wrote down stays, and one's own word counts only until it begins", async () => {
        const olaf = await co.join("Olaf", "Horn", "1970-01-01", { mail: "olaf" });
        const { g } = await swims(olaf.member);
        const training = (day: string) => co.make("trainings", { group_id: co.at.dolphins["id"], starts_at: `${day}T16:00:00Z`, ends_at: `${day}T17:00:00Z`, place: "Pool" });
        const [past, soon] = [await training("2027-01-04"), await training("2027-01-14")];
        const mark = await co.make("attendance", { training_id: past["id"], person_id: olaf.person["id"], group_member_id: g["id"], mark: "away" }, undefined, as("trainer"));
        const page = await co.member(co.mailbox("olaf"));
        const again = async (id: unknown) => (await page.ask("PATCH", `${at("say_again")}/${String(id)}`, { values: { mark: "excused" } })).status;
        expect(await again(mark["id"])).toBeGreaterThanOrEqual(400);
        expect((await co.row("attendance", mark["id"]))["mark"]).toBe("away");
        const own = ok(await page.ask("POST", at("marks"), { values: { training_id: soon["id"], group_member_id: g["id"], mark: "excused" } }, await page.proof()), 201).data;
        expect(await again(own["id"])).toBe(200);
      });
      it("taking one's data along asks for a new code after a while, and holds what the club keeps about them", async () => {
        const lars = await co.join("Lars", "Datei", "1970-01-01", { mail: "lars", person: { street: "Secret Lane 7", note: "Pays late" } });
        await swims(lars.member);
        await co.make("consents", { person_id: lars.person["id"], member_id: lars.member["id"], purpose: "photo_press", text_version: "wording-of-lars" });
        await co.make("hours", { person_id: lars.person["id"], member_id: lars.member["id"], department_id: co.at.swimming["id"], season: "2027", day: "2027-01-05", minutes: 90, what: "Painted the hut" });
        const page = await co.visitor();
        ok(await page.ask("POST", "claim/link", { email: co.mailbox("lars"), lang: "en-US" }, await page.proof("claim")), 202);
        const link = await until(async () => (await co.mails(co.mailbox("lars"))).map((m) => /#([A-Za-z0-9_-]{20,})/.exec(m.text)?.[1]).find((t) => t !== undefined), "the link", 60_000);
        const session = ok(await page.ask<{ session: string }>("POST", "claim/link/verify", { token: link })).data.session;
        page.hold(session);
        const file = () => fetch(`${co.base}/api/v1/public/account/data`, { headers: { authorization: `Bearer ${co.keys().customer!}`, origin: co.base, "x-adminium-public-session": session } });
        const got = await file();
        expect([got.status, got.headers.get("content-type")]).toEqual([200, "application/zip"]);
        expect(unzip(Buffer.from(await got.arrayBuffer())).has("read-me.txt")).toBe(true);
        // The button gives Adminium's file with what the pages read in it: one zip, nobody else's rows.
        await co.inBrowser(async (own: PublicPort) => {
          await own.sendLink(co.mailbox("lars"), "en-US");
          const again = await until(async () => (await co.mails(co.mailbox("lars"))).map((m) => /#([A-Za-z0-9_-]{20,})/.exec(m.text)?.[1]).find((t) => t !== undefined && t !== link), "the second link", 60_000);
          await own.openSignIn(again);
          const mine = await takeAlong(own);
          expect(mine.name).toBe("my-data.zip");
          const files = unzip(Buffer.from(await mine.file.arrayBuffer()));
          const pages = JSON.parse(files.get("club-pages.json")!) as Record<string, Row[]>;
          expect(pages["my_departments"]).toMatchObject([{ department: "Swimming" }]);
          expect([pages["members"], pages["consents"], pages["hours"]].map((rows) => rows!.length)).toEqual([1, 1, 1]);
          const all = [...files.values()].join("\n");
          for (const words of ["Secret Lane 7", co.mailbox("lars"), "wording-of-lars", "Painted the hut"]) expect(all.includes(words), `${words}, in ${[...files.keys()].join()}`).toBe(true);
          expect(all).not.toMatch(/Olga|Eva Trenn/);
        });
        await co.later(co.now() + 11 * 60_000);
        expect((await page.ask("GET", at("me"))).status).toBe(200);
        const late = await page.ask("GET", "account/data");
        expect([late.status, late.code]).toEqual([403, "PUBLIC_CODE_STEP_UP"]);
      });
    });
  });
