/**
 * What each person of the club reads and writes on a real server, as themselves: a trainer their own groups and no address,
 * a head their own departments, the secretary no amount, the treasurer no certificate, an auditor the year they are named for.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { answersOf } from "../staff/ports/money.ts";
import { clubOn, EVERYBODY, IBANS, ok, why, type Row, type StaffKey } from "../testing/club.ts";
import { ENGINES, type Reply } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "roles");
    const as = (who: StaffKey) => co.staff[who].caller;
    const no = (reply: Reply<unknown>, status = 403) => expect(reply.status, JSON.stringify(reply.body).slice(0, 300)).toBe(status);
    const never = (reply: Reply<unknown>) => expect(reply.status, JSON.stringify(reply.body).slice(0, 300)).toBeGreaterThanOrEqual(400);
    const ids = async (who: StaffKey, table: string) => (await co.rows(table, as(who))).map((r) => String(r["id"])).sort();
    const hides = (row: Row, ...columns: string[]) => expect(columns.filter((c) => c in row)).toEqual([]);
    /** Mia swims with the Dolphins and Leo plays with the Minis; their mother pays, by debit. */
    const the = {} as Record<"mother" | "mia" | "leo", { person: Row; member: Row }>;
    let [swims, plays, inDolphins, inMinis, training, other, bill, line, old, theirs]: Row[] = [];
    beforeAll(async () => {
      the.mother = await co.join("Jana", "Berg", "1985-02-03", { mail: "jana", person: { street: "Lindenweg 1", zip: "12345", town: "Ahornfeld", phone: "0400 0000 09" } });
      const child = { payer_id: the.mother.person["id"], trainer_phone: "0400 0000 01", photo_website: false };
      the.mia = await co.join("Mia", "Berg", "2017-07-08", { member: child });
      the.leo = await co.join("Leo", "Berg", "2018-09-10", { member: child });
      const mandate = await co.mandate(the.mother.person);
      swims = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: the.mia.member["id"], from_on: "2024-01-01" });
      plays = await co.make("department_members", { department_id: co.at.football["id"], member_id: the.leo.member["id"], from_on: "2024-01-01" });
      inDolphins = await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: swims["id"] });
      inMinis = await co.make("group_members", { group_id: co.at.minis["id"], department_member_id: plays["id"] });
      const at = { starts_at: "2027-01-13T16:00:00Z", ends_at: "2027-01-13T17:00:00Z", place: "Pool" };
      training = await co.make("trainings", { group_id: co.at.dolphins["id"], ...at });
      other = await co.make("trainings", { group_id: co.at.minis["id"], ...at });
      const run = await co.make("fee_runs", { title: "First half", term: "2027-H1", due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-11", file_last_call: "2027-02-12", payers_wanted: 1, wanted: "60.00" });
      await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 }, { bills: [{ payer_id: the.mother.person["id"], way: "debit", due_on: "2027-02-15", children: { dues: [{ member_id: the.mia.member["id"], rule_id: co.at.base["id"], charge_key: "m1-half", kind: "fee", text: "Base fee", amount: "60.00" }] } }] });
      bill = (await co.rows("bills"))[0]!;
      line = (await co.rows("dues"))[0]!;
      old = await co.make("book_years", { name: "2026", from_on: "2026-01-01", to_on: "2026-12-31" });
      for (const [year, text] of [[co.at.year, "This year"], [old, "Last year"]] as const) await co.make("entries", { year_id: year["id"], account_id: co.at.bank["id"], day: `${String(year["name"])}-01-05`, amount: "10.00", text });
      theirs = await co.make("certificate_notes", { person_id: the.mother.person["id"], issued_on: "2025-01-01", seen_on: "2025-01-10", next_on: "2030-01-10" });
      expect(mandate["last4"]).toMatch(/^\d{4}$/);
    }, 300_000);

    it("a trainer sees their own groups: a name, a year, a phone, and who must not be in a picture", async () => {
      expect(await ids("trainer", "groups")).toEqual([String(co.at.dolphins["id"])]);
      expect(await ids("trainer", "group_members")).toEqual([String(inDolphins!["id"])]);
      expect(await ids("trainer", "trainings")).toEqual([String(training!["id"])]);
      const [seen] = await co.rows("group_members", as("trainer"));
      expect(seen).toMatchObject({ name: "Mia Berg", birth_year: 2017, trainer_phone: "0400 0000 01" });
      hides(seen!, "born_on", "street", "email", "phone");
      expect([false, 0]).toContain(seen!["photo_website"]);
      never(await as("trainer").get(`${co.url("group_members")}/${String(inMinis!["id"])}`));
      for (const table of ["people", "members", "households", "bills", "dues", "mandates", "entries", "certificate_notes", "applications"]) no(await as("trainer").get(co.url(table)));
      // Of the settings whoever is on the team sees what the frame of the page shows: whose club it is.
      for (const who of ["trainer", "head", "auditor"] as const) {
        const [club] = await co.rows("settings", as(who));
        expect(club!["club_name"]).toBeTruthy();
        // An auditor writes to the board: that address, and no other.
        expect(Object.keys(club!).filter((c) => /iban|bic|tax|creditor|email|phone|account/.test(c)), who).toEqual(who === "auditor" ? ["board_email"] : []);
        no(await co.change(as(who), "settings", club!["id"], { club_name: "Mine" }));
      }
    });
    it("a trainer marks their own training, in nobody else's group, and may not carry the list away", async () => {
      const mark = (t: Row, m: Row, person: Row) => co.save(as("trainer"), "attendance", { training_id: t["id"], group_member_id: m["id"], person_id: person["id"], mark: "here" });
      const made = ok(await mark(training!, inDolphins!, the.mia.person), 201).data;
      ok(await co.change(as("trainer"), "attendance", made["id"], { mark: "excused" }));
      never(await mark(other!, inMinis!, the.leo.person));
      ok(await co.change(as("trainer"), "trainings", training!["id"], { state: "cancelled", why: "The pool is shut" }));
      never(await co.change(as("trainer"), "trainings", other!["id"], { state: "cancelled", why: "Not mine" }));
      // Moved to another day by whoever trains it, and by nobody else.
      const moved = { starts_at: "2027-01-14T16:00:00Z", ends_at: "2027-01-14T17:00:00Z" };
      ok(await co.change(as("trainer"), "trainings", training!["id"], moved));
      never(await co.change(as("trainer2"), "trainings", training!["id"], moved));
      no(await co.change(as("trainer"), "group_members", inDolphins!["id"], { active: false }));
      const list = (who: StaffKey, table: string) => as(who).post("/api/v1/exports", { connectionId: co.connection(), source: { kind: "table", table: co.ids()[table] }, format: "csv" });
      for (const table of ["group_members", "attendance"]) no(await list("trainer", table));
      ok(await list("secretary", "members"), 202);
      expect(await ids("trainer2", "group_members")).toEqual([String(inMinis!["id"])]);
    });
    it("a trainer who stopped sees nothing from the next day on", async () => {
      const mine = await co.find("group_staff", (r) => r["user_id"] === co.staff.trainer2.id);
      await co.set("group_staff", mine["id"], { to_on: "2027-01-10" });
      expect([await ids("trainer2", "groups"), await ids("trainer2", "group_members"), await ids("trainer2", "attendance")]).toEqual([[], [], []]);
      await co.set("group_staff", mine["id"], { to_on: null });
      expect(await ids("trainer2", "groups")).toEqual([String(co.at.minis["id"])]);
    });
    it("a head runs their own department, and no other's", async () => {
      expect(await ids("head", "departments")).toEqual([String(co.at.swimming["id"])]);
      expect(await ids("head", "groups")).toEqual([co.at.dolphins, co.at.sharks].map((g) => String(g["id"])).sort());
      expect(await ids("head", "department_members")).toEqual([String(swims!["id"])]);
      ok(await co.save(as("head"), "groups", { department_id: co.at.swimming["id"], name: "Seals" }), 201);
      never(await co.change(as("head"), "groups", co.at.minis["id"], { name: "Taken over" }));
      for (const table of ["people", "bills", "mandates", "applications"]) no(await as("head").get(co.url(table)));
      // Until when a look counts, for a trainer's line, and nothing of the certificate itself.
      for (const who of ["head", "board"] as const) hides((await co.rows("certificate_notes", as(who)))[0]!, "person_id", "issued_on", "seen_on", "seen_by");
    });
    it("the secretary keeps the members, sees whether a bill is paid, and no amount and no account", async () => {
      const seen = await co.row("bills", bill!["id"], as("secretary"));
      expect(seen).toHaveProperty("is_paid");
      hides(seen, "total", "balance", "paid", "owed");
      for (const table of ["payments", "entries", "debit_files", "bank_lines", "donations", "certificate_notes"]) no(await as("secretary").get(co.url(table)));
      // For whom something is open, which may cost them their vote; not what, and not how much.
      expect(Object.keys((await co.rows("dues", as("secretary")))[0]!).sort()).toEqual(["bill_id", "id", "member_id"]);
      no(await as("secretary").get(co.url("mandates")));
      ok(await co.change(as("secretary"), "people", the.mother.person["id"], { street: "Lindenweg 2" }));
      ok(await co.change(as("secretary"), "people", the.mother.person["id"], { user_id: co.staff.board.id }));
      expect((await co.row("people", the.mother.person["id"]))["user_id"]).toBe(co.staff.board.id);
      no(await co.change(as("treasurer"), "people", the.mother.person["id"], { user_id: co.staff.treasurer.id }));
      ok(await co.change(as("secretary"), "people", the.mother.person["id"], { user_id: null }));
      // An account from a paper form goes in, and what comes back does not say it.
      const typed = ok(await co.save(as("secretary"), "mandates", { payer_id: the.mother.person["id"], old_reference: "PAPER-1", typed_holder: "Jana Berg", typed_iban: IBANS[1], typed_last4: IBANS[1].slice(-4), signed_on: "2027-01-08", how: "paper" }), 201);
      expect(JSON.stringify(typed.data)).not.toContain(IBANS[1]);
      no(await co.change(as("secretary"), "settings", co.at.settings["id"], { club_name: "Mine" }));
      never(await co.change(as("secretary"), "members", the.leo.member["id"], { state: "struck", left_reason: "Did not pay" }));
    });
    it("the board reads what is owed, the last four of an account, and writes no line of money", async () => {
      expect(await co.row("bills", bill!["id"], as("board"))).toHaveProperty("balance");
      for (const m of await co.rows("mandates", as("board"))) hides(m, "iban", "holder", "typed_iban", "typed_holder", "form_iban");
      no(await as("board").get(co.url("bank_lines")));
      no(await co.change(as("board"), "dues", line!["id"], { amount: "1.00" }));
      no(await co.save(as("board"), "payments", { bill_id: bill!["id"], amount: "60.00", method: "bank", paid_on: "2027-01-11", paid_at: "2027-01-11T08:00:00Z" }));
      ok(await co.change(as("board"), "settings", co.at.settings["id"], { phone: "030 0000 43" }));
    });
    it("the board takes back that a name was struck off, within four weeks, and nobody else does", async () => {
      const { member } = await co.join("Otto", "Kern", "1975-01-01", { mail: "otto" });
      const strike = (state: string, on: string, m = member) => co.change(as("board"), "members", m["id"], { state, leaves_on: on, left_reason: "Did not pay" });
      const back = (who: StaffKey, m = member) => co.change(as(who), "members", m["id"], { state: "active" }, "struck");
      ok(await strike("struck", "2027-01-11"));
      never(await back("secretary"));
      never(await back("treasurer"));
      no(await co.change(as("secretary"), "members", member["id"], { taken_back_at: "2027-01-11T08:00:00Z" }));
      expect(await co.row("members", member["id"])).toMatchObject({ state: "struck", left_reason: "Did not pay" });
      ok(await back("board"));
      expect(await co.row("members", member["id"])).toMatchObject({ state: "active", leaves_on: null, left_reason: null });
      // Whoever has given notice can be struck off too, by the board alone.
      ok(await co.change(as("secretary"), "members", member["id"], { state: "leaving", leaves_on: "2027-12-31" }));
      never(await co.change(as("secretary"), "members", member["id"], { state: "struck", leaves_on: "2027-01-11", left_reason: "Did not pay" }));
      ok(await strike("struck", "2027-01-11"));
      ok(await back("board"));
      // After the four weeks it stands, and an exclusion stands at once.
      ok(await strike("struck", "2026-12-13"));
      never(await back("board"));
      const other = await co.join("Udo", "Kern", "1976-01-01");
      ok(await strike("excluded", "2027-01-11", other.member));
      never(await co.change(as("board"), "members", other.member["id"], { state: "active" }, "excluded"));
    });
    it("the secretary writes down a proof and never what it is worth, and the club's own data stay shut", async () => {
      const proof = { member_id: the.mother.member["id"], what: "student", valid_until: "2027-09-30", remind_on: "2027-09-02" };
      const made = ok(await co.save(as("secretary"), "proofs", proof), 201).data;
      no(await co.change(as("secretary"), "proofs", made["id"], { valid_until: "2030-09-30" }));
      no(await co.save(as("secretary"), "fee_exceptions", { member_id: the.mother.member["id"], rule_id: co.at.base["id"], amount: "1.00", reason: "A friend" }));
      for (const who of ["head", "trainer", "child"] as const) no(await co.save(as(who), "proofs", proof));
      // The parts of the settings that are theirs.
      ok(await co.save(as("secretary"), "departments", { name: "Chess" }), 201);
      ok(await co.save(as("secretary"), "member_kinds", { name: "Guest" }), 201);
      for (const patch of [{ club_name: "Mine" }, { creditor_iban: IBANS[1] }, { office_email: "me@club-proof.dev" }]) no(await co.change(as("secretary"), "settings", co.at.settings["id"], patch));
    });
    it("the treasurer says who pays and what a household costs, and nothing else of either", async () => {
      const home = await co.make("households", { name: "Berg", payer_id: the.mother.person["id"] }, { household_people: [{ person_id: the.mother.person["id"], as_what: "adult" }, { person_id: the.mia.person["id"], as_what: "child" }] });
      ok(await co.change(as("treasurer"), "members", the.mia.member["id"], { payer_id: null }));
      ok(await co.change(as("treasurer"), "households", home["id"], { price_rule_id: co.at.family["id"], price_reason: "The board said so", price_until: "2027-12-31" }));
      ok(await co.change(as("treasurer"), "members", the.mia.member["id"], { payer_id: the.mother.person["id"] }));
      for (const patch of [{ trainer_phone: "0400 0000 99" }, { kind_id: co.at.supporter["id"] }, { photo_website: true }, { joined_on: "2019-01-01" }]) no(await co.change(as("treasurer"), "members", the.mia.member["id"], patch));
      no(await co.change(as("treasurer"), "households", home["id"], { name: "Mine" }));
      never(await co.change(as("treasurer"), "members", the.leo.member["id"], { state: "leaving", leaves_on: "2027-12-31" }));
      no(await co.save(as("treasurer"), "members", { person_id: the.mother.person["id"], kind_id: co.at.active["id"], joined_on: "2027-01-01" }));
      no(await co.save(as("treasurer"), "household_people", { household_id: home["id"], person_id: the.leo.person["id"], as_what: "child" }));
      for (const who of ["head", "trainer", "child"] as const) never(await co.change(as(who), "members", the.mia.member["id"], { payer_id: null }));
    });
    it("a run keeps its answers and who was asked, and only a second person says what is wrong", async () => {
      const run = ok(await co.save(as("treasurer"), "fee_runs", { title: "Asked", term: "2027-X", due_on: "2027-03-15", file_from: "2027-03-01", file_until: "2027-03-11", payers_wanted: 1, wanted: "5.00", answers: { later: ["7"], billRest: [], seen: [] } }), 201).data;
      const kept = await co.row("fee_runs", run["id"]);
      expect(answersOf(kept)).toEqual({ later: ["7"], billRest: [], seen: [] });
      const who = ok(await co.save(as("treasurer"), "lookers", { user_id: co.staff.board.id }), 201).data;
      expect((await co.save(as("treasurer"), "lookers", { user_id: co.staff.board.id })).status, "each person once").toBe(409);
      ok(await co.change(as("treasurer"), "fee_runs", run["id"], { asked_id: who["id"], asked_at: "2027-01-11T08:00:00Z" }));
      // The board reads both, and names nobody and answers nothing itself.
      expect(await co.rows("lookers", as("board"))).toHaveLength(1);
      for (const patch of [{ asked_id: null }, { asked_at: "2027-01-12T08:00:00Z" }, { answers: { later: [] } }, { title: "Mine" }]) no(await co.change(as("board"), "fee_runs", run["id"], patch));
      no(await co.save(as("board"), "lookers", { user_id: co.staff.child.id }));
      ok(await co.change(as("board"), "fee_runs", run["id"], { sent_back_note: "One bill is wrong." }));
      no(await co.change(as("treasurer"), "lookers", who["id"], { user_id: co.staff.child.id }));
      for (const other of ["secretary", "head", "trainer", "child", "auditor"] as const) {
        no(await as(other).get(co.url("lookers")));
        never(await co.change(as(other), "fee_runs", run["id"], { sent_back_note: "Mine" }));
      }
    });
    it("the board alone decides about somebody behind, the treasurer reads it, and nobody writes it over", async () => {
      const word = { payer_id: the.mother.person["id"], what: "wait", until_on: "2027-03-01", note: "Until the new job." };
      for (const who of ["treasurer", "secretary", "head", "trainer", "child", "auditor"] as const) no(await co.save(as(who), "arrears", word));
      const made = ok(await co.save(as("board"), "arrears", word), 201).data;
      expect(await co.row("arrears", made["id"])).toMatchObject({ what: "wait", decided_by: co.staff.board.id });
      expect((await co.rows("arrears", as("treasurer"))).map((r) => r["note"])).toEqual(["Until the new job."]);
      for (const who of ["board", "treasurer"] as const) no(await co.change(as(who), "arrears", made["id"], { until_on: "2030-01-01" }));
      for (const who of ["secretary", "head", "trainer", "child", "auditor"] as const) no(await as(who).get(co.url("arrears")));
    });
    it("the treasurer reads the accounts, changes no member and no name of the club", async () => {
      const [mandate] = await co.rows("mandates", as("treasurer"));
      expect(IBANS).toContain(mandate!["iban"]);
      no(await co.change(as("treasurer"), "settings", co.at.settings["id"], { club_name: "Mine" }));
      ok(await co.change(as("treasurer"), "settings", co.at.settings["id"], { bank_name: "Neue Bank" }));
      no(await co.change(as("treasurer"), "members", the.leo.member["id"], { left_reason: "Moved" }));
      no(await co.change(as("treasurer"), "people", the.mother.person["id"], { born_on: "1980-01-01" }));
      no(await as("treasurer").get(co.url("certificate_notes")));
      never(await co.change(as("treasurer"), "book_years", old!["id"], { state: "closed" }));
    });
    it("a certificate is read by whoever looks after them, and by nobody else", async () => {
      expect(await ids("child", "certificate_notes")).toEqual([String(theirs!["id"])]);
      const [person] = await co.rows("people", as("child"));
      expect(Object.keys(person!).sort()).toEqual(["id", "name", "user_id"]);
      const [club] = await co.rows("settings", as("child"));
      expect(club).toHaveProperty("club_name");
      hides(club!, "email", "creditor_iban", "office_email", "board_email", "street");
      expect((await co.rows("group_staff", as("child"))).map((r) => String(r["user_id"])).sort()).toContain(co.staff.trainer.id);
      no(await co.save(as("child"), "group_staff", { group_id: co.at.minis["id"], user_id: co.staff.child.id }));
      for (const table of ["members", "bills", "group_members"]) no(await as("child").get(co.url(table)));
      no(await as("setup").get(co.url("certificate_notes")));
    });
    it("an auditor reads the year they are named for, without the names of the bank's list, and changes nothing", async () => {
      expect(await ids("auditor", "book_years")).toEqual([String(co.at.year["id"])]);
      expect((await co.rows("entries", as("auditor"))).map((e) => e["text"])).toEqual(["This year"]);
      never(await co.change(as("auditor"), "entries", (await ids("auditor", "entries"))[0], { sorted: true }));
      for (const table of ["people", "bills", "members", "mandates"]) no(await as("auditor").get(co.url(table)));
    });
    it("whoever sets it up may do nearly all of it, and a session of nobody's nothing", async () => {
      ok(await co.save(as("setup"), "member_kinds", { name: "Honorary", pays: false }), 201);
      expect((await fetch(`${co.base}${co.url("people")}`)).status).toBe(401);
    });
    it("tells everybody what they may do, and hides what is not theirs", async () => {
      const slugs: Record<StaffKey, string> = { board: "board", treasurer: "treasurer", secretary: "secretary", head: "head", trainer: "trainer", trainer2: "trainer", child: "child-protection", auditor: "auditor", setup: "set-up" };
      for (const who of EVERYBODY) {
        const doc = ok(await as(who).get<{ access: { tables: Record<string, string[]>; roles: { slug: string }[] } }>("/apps/clubs/staff/surface-config.json"));
        expect(doc.access.roles.map((r) => r.slug), who).toEqual([`clubs-${slugs[who]}`]);
        const reads = Object.entries(doc.access.tables).filter(([, may]) => may.includes("read")).map(([t]) => t);
        for (const table of reads.slice(0, 4)) expect((await as(who).get(co.url(table))).status, `${who} at ${table}`).toBe(200);
      }
    });
  });
