/**
 * What the nights of the coming years delete, and what they leave alone: somebody who left loses address, account and marks in
 * their time, the sums of the money papers stay for good, and nobody who is still a member loses a letter of anything.
 *
 * Adminium says a week ahead what goes when much of it falls due at once, so each year is looked at twice.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { addPhoto } from "../staff/ports/book.ts";
import { clubOn, DAY, IBANS, ok, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const PIXEL = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "keeping", { staff: ["treasurer", "board"] });
    const the = {} as Record<"gone" | "stays", { person: Row; member: Row }>;
    /** The rows of the one who left and of the one who stays, table by table. */
    const of = {} as Record<"gone" | "stays", Record<string, unknown>>;
    let form: Row = {};
    const sweep = async (at: number): Promise<void> => {
      await co.later(at);
      const ran = await co.until(async () => {
        const { data } = ok(await co.root.get<{ data: { state: string; at: number | null; classes: Record<string, { failed: boolean }> } }>("/api/v1/privacy/records/sweep"));
        return (data.at ?? 0) >= at - 5_000 ? data : null;
      }, `the night of ${co.iso(at)}`, 120_000);
      expect(Object.entries(ran.classes).filter(([, c]) => c.failed), "a class that failed").toEqual([]);
    };
    /** Said one night, gone eight nights later. */
    const nights = async (day: string): Promise<void> => {
      const at = Date.parse(`${day}T03:05:00Z`);
      await sweep(at);
      await sweep(at + 8 * DAY);
    };
    const left = async (who: "gone" | "stays", table: string): Promise<Row | null> => (await co.rows(table)).find((r) => String(r["id"]) === String(of[who][table])) ?? null;
    const emptied = (row: Row | null, ...columns: string[]) => expect(columns.map((c) => row?.[c] ?? null), JSON.stringify(row).slice(0, 400)).toEqual(columns.map(() => null));

    beforeAll(async () => {
      const [tr, board] = [co.staff.treasurer.caller, co.staff.board.caller];
      const slot = { group_id: co.at.dolphins["id"], starts_at: "2027-01-08T16:00:00Z", ends_at: "2027-01-08T17:00:00Z", place: "Pool" };
      const training = await co.make("trainings", slot);
      const meeting = await co.make("meetings", { title: "General meeting", starts_at: "2027-01-10T18:00:00Z", place: "Hall" }, { agenda_items: [{ position: 1, title: "Report of the board" }] });
      for (const who of ["gone", "stays"] as const) {
        the[who] = await co.join(who === "gone" ? "Gerda" : "Stella", "Muster", "1980-02-03", { mail: who, person: { street: "Lindenweg 1", zip: "12345", town: "Ahornfeld", phone: "0400 0000 07" }, member: { trainer_phone: "0400 0000 01" } });
        const { person, member } = the[who];
        const mandate = await co.mandate(person);
        const department = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: member["id"], from_on: "2024-01-01" });
        const place = await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: department["id"] });
        const mark = await co.make("attendance", { training_id: training["id"], person_id: person["id"], group_member_id: place["id"], mark: "here" });
        const consent = await co.make("consents", { person_id: person["id"], purpose: "photo_website" });
        const hours = await co.make("hours", { person_id: person["id"], member_id: member["id"], season: "2027", day: "2027-01-05", minutes: 60, what: "Swept the hall" });
        const listed = await co.make("meeting_people", { meeting_id: meeting["id"], member_id: member["id"], invited_how: "mail" });
        const household = await co.make("households", { name: String(person["last_name"]) });
        const lives = await co.make("household_people", { household_id: household["id"], person_id: person["id"], as_what: "adult" });
        of[who] = { people: person["id"], members: member["id"], mandates: mandate["id"], attendance: mark["id"], consents: consent["id"], hours: hours["id"], meeting_people: listed["id"], household_people: lives["id"] };
      }
      const certificate = await co.make("certificate_notes", { person_id: the.gone.person["id"], issued_on: "2026-01-01", seen_on: "2026-01-10", next_on: "2031-01-10", last_duty_on: "2027-01-05" });
      of.gone["certificate_notes"] = certificate["id"];

      // One bill each, paid by transfer; the money stands in the book.
      const people = [the.gone, the.stays];
      const run = await co.make("fee_runs", { title: "First half", term: "2027-H1", due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-11", payers_wanted: 2, wanted: "120.00" }, undefined, tr);
      await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 }, { bills: people.map((p, i) => ({ payer_id: p.person["id"], way: "transfer", due_on: "2027-02-15", children: { dues: [{ member_id: p.member["id"], rule_id: co.at.base["id"], charge_key: `kept-${String(i)}`, kind: "fee", text: "Base fee, half a year", amount: "60.00" }] } })) }, tr);
      await co.set("fee_runs", run["id"], { state: "checked" }, tr);
      await co.set("fee_runs", run["id"], { looked: 1, state: "announced" }, board);
      for (const [i, who] of (["gone", "stays"] as const).entries()) {
        const bill = await co.find("bills", (b) => String(b["payer_id"]) === String(people[i]!.person["id"]));
        await co.set("bills", bill["id"], { state: "announced" }, board);
        const paid = await co.make("payments", { bill_id: bill["id"], amount: "60.00", method: "bank", paid_on: "2027-01-11", paid_at: "2027-01-11T07:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
        const due = await co.find("dues", (d) => String(d["bill_id"]) === String(bill["id"]));
        Object.assign(of[who], { bills: bill["id"], payments: paid["id"], dues: due["id"] });
      }

      // An application that was refused, and one of today's.
      const asks = (name: string): Row => ({ first_name: name, last_name: "Neu", email: co.mailbox(name.toLowerCase()), street: "Bachweg 2", zip: "12345", town: "Ahornfeld", mandate_wanted: true, iban: IBANS[1], last4: IBANS[1].slice(-4), holder: `${name} Neu` });
      form = await co.make("applications", asks("Nora"), { application_people: [{ first_name: "Nora", last_name: "Neu", born_on: "1995-03-04" }] });
      await co.set("applications", form["id"], { state: "refused" });

      // Gerda leaves: everything about her ends on one day.
      await co.set("mandates", of.gone["mandates"], { state: "ended" });
      await co.set("consents", of.gone["consents"], { state: "withdrawn" });
      await co.set("household_people", of.gone["household_people"], { to_on: "2027-01-11" });
      await co.set("members", the.gone.member["id"], { leaves_on: "2027-01-11", state: "leaving" });
      await co.set("members", the.gone.member["id"], { state: "left" });
      await co.set("people", the.gone.person["id"], { done_on: "2027-01-11" });
      await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false });
      await co.set("meetings", meeting["id"], { state: "invited", settings_id: co.at.settings["id"] });
      await co.set("meetings", meeting["id"], { state: "held" });
      await co.until(async () => (await co.rows("entries")).length === 2, "the two lines in the book", 90_000);
      // Both were reminded before they paid, and a slip of each line was found later.
      const round = await co.make("reminder_rounds", { day: "2027-01-11", bank_list_until: "2027-01-10" });
      for (const who of ["gone", "stays"] as const) {
        of[who]["reminders"] = (await co.make("reminders", { round_id: round["id"], bill_id: of[who]["bills"], level: 1, open_then: "60.00" }))["id"];
        const entry = await co.find("entries", (e) => String(e["payment_id"]) === String(of[who]["payments"]));
        await addPhoto(await co.portOf("treasurer"), String(entry["id"]), new Blob([PIXEL], { type: "image/png" }), "slip.png", true);
        of[who]["entry_slips"] = (await co.find("entry_slips", (s) => String(s["entry_id"]) === String(entry["id"])))["id"];
      }
      await sweep(Date.parse("2027-01-12T03:05:00Z"));
    }, 400_000);

    it("deletes nothing in the first night", async () => {
      for (const who of ["gone", "stays"] as const) for (const table of Object.keys(of[who])) expect(await left(who, table), `${who}: ${table}`).not.toBeNull();
      expect((await co.row("people", the.gone.person["id"]))["street"]).toBe("Lindenweg 1");
      expect((await co.row("applications", form["id"]))["iban"]).toBe(IBANS[1]);
    });
    it("after a year and a half: the refused application, the marks and the certificate are gone", async () => {
      await nights("2028-07-12");
      emptied(await co.row("applications", form["id"]), "first_name", "last_name", "email", "street", "iban", "holder");
      for (const table of ["attendance", "certificate_notes", "household_people"]) expect(await left("gone", table), table).toBeNull();
      // Somebody may come back: the address stays two years.
      expect((await left("gone", "people"))!["street"]).toBe("Lindenweg 1");
      for (const who of ["gone", "stays"] as const) expect((await left(who, "mandates"))!["iban"], who).not.toBeNull();
    });
    it("after three years: the address, consents, hours, lists of meetings and the account", async () => {
      await nights("2030-07-12");
      const person = await left("gone", "people");
      emptied(person, "email", "sign_in_email", "phone", "street", "zip", "town", "born_on");
      // The name stays as long as a paper of hers does.
      expect(person!["name"]).toBe("Gerda Muster");
      for (const table of ["consents", "hours", "meeting_people"]) expect(await left("gone", table), table).toBeNull();
      emptied(await left("gone", "mandates"), "iban", "holder", "typed_iban", "typed_holder");
      emptied(await left("gone", "members"), "trainer_phone");
      expect(String((await left("gone", "reminders"))!["person_id"])).toBe(String(the.gone.person["id"]));
      expect(await left("gone", "entry_slips")).not.toBeNull();
    });
    it("after eleven years: the papers of money keep their sums and lose the name", async () => {
      await nights("2038-07-12");
      const [bill, due, paid] = [await left("gone", "bills"), await left("gone", "dues"), await left("gone", "payments")];
      emptied(bill, "payer_id", "payer_email");
      emptied(due, "payer_id", "member_id", "text");
      emptied(paid, "payer_id");
      emptied(await left("gone", "reminders"), "person_id");
      expect(await left("gone", "entry_slips")).toBeNull();
      expect([bill!["total"], bill!["paid"], due!["amount"], paid!["amount"]].map((v) => Number(v).toFixed(2))).toEqual(["60.00", "60.00", "60.00", "60.00"]);
      expect((await co.rows("entries")).map((e) => Number(e["amount"]).toFixed(2))).toEqual(["60.00", "60.00"]);
    });
    it("leaves whoever is still a member with all that belongs to a membership", async () => {
      const [person, member] = [await left("stays", "people"), await left("stays", "members")];
      expect(person).toMatchObject({ name: "Stella Muster", street: "Lindenweg 1", phone: "0400 0000 07", email: co.mailbox("stays") });
      expect([member!["trainer_phone"], member!["state"]]).toEqual(["0400 0000 01", "active"]);
      // Her mandate was never used: it lapsed after thirty-six months, and its account went three years later.
      expect((await left("stays", "mandates"))!["state"]).toBe("lapsed");
      expect((await left("stays", "consents"))!["state"]).toBe("given");
      expect(await left("stays", "household_people")).not.toBeNull();
    });
  });
