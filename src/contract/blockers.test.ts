/**
 * WHAT MUST NEVER HAPPEN WITH A CLUB'S MONEY AND ITS CHILDREN, asked of a real server by the people who could do it:
 * nobody is billed twice for the same half-year, nobody waves their own run through, the bank file and the book hold what
 * the bank really took, and a photo consent that is taken back is gone from the trainer's list in the same second.
 */
import { describe, expect, it } from "vitest";

import { clubOn, ok, until, why, type Row } from "../testing/club.ts";
import { ENGINES, type Reply } from "../testing/contract-harness.ts";

const money = (v: unknown) => Number(v).toFixed(2);
/** Refused with this status, and with this code where it matters. */
const refused = (reply: Reply<unknown>, status: number, code?: string) => expect([reply.status, code === undefined ? undefined : reply.code], JSON.stringify(reply.body).slice(0, 400)).toEqual([status, code]);

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "blockers", { staff: ["treasurer", "board", "trainer"] });
    let tr!: (typeof co.staff)["treasurer"]["caller"];
    let board!: (typeof co.staff)["board"]["caller"];
    const who: Record<string, { person: Row; member: Row }> = {};
    const account: Record<string, Row> = {};
    const bill = (run: Row, person: Row) => co.find("bills", (b) => String(b["run_id"]) === String(run["id"]) && String(b["payer_id"]) === String(person["id"]));
    const key = (name: string, term = "2027-H1", code = "base") => `m${String(who[name]!.member["id"])}/${code}/${term}`;
    const line = (name: string, amount: string, charge = key(name), more: Row = {}): Row => ({ member_id: who[name]!.member["id"], rule_id: co.at.base["id"], charge_key: charge, text: "Base fee", amount, ...more });
    let named = 0;
    /** A run and its one part, as the screen saves them. */
    const save = async (term: string, bills: { payer: Row; way?: string; lines: Row[] }[]) => {
      const wanted = bills.flatMap((b) => b.lines).reduce((sum, l) => sum + Number(l["amount"]), 0);
      const run = await co.make("fee_runs", { title: `${term} no. ${String((named += 1))}`, term, due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-10", payers_wanted: bills.length, wanted: wanted.toFixed(2) }, undefined, tr);
      const part = await co.save(tr, "fee_run_parts", { run_id: run["id"], part_no: 1 }, { bills: bills.map(({ payer, way = "debit", lines }) => ({ payer_id: payer["id"], way, due_on: "2027-02-15", children: { dues: lines } })) });
      return { run, part };
    };
    const announce = async (run: Row) => {
      await co.set("fee_runs", run["id"], { state: "checked" }, tr);
      await co.set("fee_runs", run["id"], { looked: 1, state: "announced" }, board);
      for (const b of (await co.rows("bills", tr)).filter((x) => String(x["run_id"]) === String(run["id"]))) await co.set("bills", b["id"], { state: "announced" }, tr);
    };
    let tries = 0;
    const fileOf = (bills: Row[], more: Row = {}) => {
      tries += 1;
      return co.save(tr, "debit_files", { bank_ref: `F-${String(tries)}`, due_on: "2027-02-15" }, { debit_lines: bills.map((b) => ({ bill_id: b["id"], attempt: tries, mandate_id: b["mandate_id"], end_to_end: `B${String(b["id"])}-${String(tries)}`, ...more })) });
    };
    const linesOf = async (file: Row) => (await co.rows("debit_lines", tr)).filter((l) => String(l["file_id"]) === String(file["id"]));
    const inBook = async (link: string) => (await co.rows("entries", tr)).filter((e) => e[link] !== null).map((e) => money(e["amount"])).sort();
    const booked = (link: string, ...amounts: string[]) => until(async () => JSON.stringify(await inBook(link)) === JSON.stringify([...amounts].sort()), `${link}: ${amounts.join(", ")} in the book`, 60_000, 500);
    let half!: Row;

    it("a family, a couple of members, and their mandates", async () => {
      [tr, board] = [co.staff.treasurer.caller, co.staff.board.caller];
      who["aylin"] = await co.join("Aylin", "Muster", "1986-03-01", { mail: "aylin" });
      who["ben"] = await co.join("Ben", "Muster", "2017-05-02", { member: { payer_id: who["aylin"].person["id"] } });
      who["cem"] = await co.join("Cem", "Yilmaz", "1979-01-01", { mail: "cem" });
      who["dora"] = await co.join("Dora", "Lang", "1950-01-01", { mail: "dora" });
      expect([who["aylin"].person["name"], who["ben"].member["person_name"]]).toEqual(["Aylin Muster", "Ben Muster"]);
      for (const name of ["aylin", "cem", "dora"]) account[name] = await co.mandate(who[name]!.person);
    });

    it("nobody is billed twice for one half-year, in whatever run and from whatever sheet", async () => {
      const [aylin, cem, dora] = [who["aylin"]!.person, who["cem"]!.person, who["dora"]!.person];
      const first = await save("2027-H1", [
        { payer: aylin, lines: [line("aylin", "120.00"), line("ben", "0.00")] },
        { payer: cem, lines: [line("cem", "80.00")] },
        { payer: dora, lines: [line("dora", "40.00"), line("dora", "15.00", key("dora", "once", "join"), { kind: "joining", rule_id: co.at.joining["id"] })] },
      ]);
      ok(first.part, 201);
      half = first.run;
      const next = await co.make("fee_rules", { code: "base", name: "Base fee", for_what: "club", every: "half", amount: "66.00", from_on: "2027-07-01" }, undefined, tr);
      refused((await save("2027-H1", [{ payer: aylin, lines: [line("aylin", "120.00"), line("ben", "0.00")] }])).part, 409, "UNIQUE_VIOLATION");
      refused((await save("2027-H1", [{ payer: cem, lines: [line("ben", "30.00")] }])).part, 409, "UNIQUE_VIOLATION");
      refused((await save("2027-H1", [{ payer: cem, lines: [line("cem", "66.00", key("cem"), { rule_id: next["id"] })] }])).part, 409, "UNIQUE_VIOLATION");
      refused((await save("2027-H2", [{ payer: dora, lines: [line("dora", "15.00", key("dora", "once", "join"))] }])).part, 409, "UNIQUE_VIOLATION");
      // A refused part leaves nothing: the run it was for has no bill and can't be announced.
      const [empty] = (await co.rows("fee_runs", tr)).filter((r) => r["term"] === "2027-H2");
      expect([Number(empty!["payers"]), Number(empty!["ready"])]).toEqual([0, 0]);
    });

    it("a run is announced only once somebody else has looked at it, and stays as it was looked at", async () => {
      refused(await co.change(tr, "fee_runs", half["id"], { state: "announced" }), 409);
      await co.set("fee_runs", half["id"], { state: "checked" }, tr);
      const [due] = (await co.rows("dues", tr)).filter((d) => String(d["run_id"]) === String(half["id"]));
      expect((await co.change(tr, "dues", due!["id"], { amount: "1.00" })).status).toBeGreaterThanOrEqual(400);
      expect(Number((await co.row("fee_runs", half["id"], tr))["second_look"])).toBe(1);
      refused(await co.change(tr, "fee_runs", half["id"], { state: "announced" }), 409);
      expect((await co.change(tr, "fee_runs", half["id"], { looked: 1 })).status).toBe(403);
      expect((await co.change(tr, "fee_runs", half["id"], { second_look: 0 })).status).toBe(403);
      await co.set("fee_runs", half["id"], { state: "writing" }, tr);
      await announce(half);
      const run = await co.row("fee_runs", half["id"], tr);
      expect([run["state"], Number(run["looked"]), Number(run["unsent"])]).toEqual(["announced", 1, 0]);
      const bills = await Promise.all(["aylin", "cem", "dora"].map((name) => bill(half, who[name]!.person)));
      expect(bills.map((b) => [b["state"], money(b["balance"]), b["mandate_id"] !== null])).toEqual([["announced", "120.00", true], ["announced", "80.00", true], ["announced", "55.00", true]]);
    });

    it("money noted on the wrong bill, given back or sent back stands in the book once each way", async () => {
      const [cem, dora] = [await bill(half, who["cem"]!.person), await bill(half, who["dora"]!.person)];
      const slip = await co.make("payments", { bill_id: dora["id"], amount: "80.00", method: "bank", paid_on: "2027-01-09", paid_at: "2027-01-09T10:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
      expect(slip["paid_on"]).toBe("2027-01-09");
      await booked("payment_id", "80.00");
      await co.set("payments", slip["id"], { voided: true }, tr);
      await co.make("payments", { bill_id: cem["id"], amount: "80.00", method: "bank", paid_on: "2027-01-09", paid_at: "2027-01-09T10:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
      await booked("payment_id", "80.00", "80.00");
      await booked("voided_id", "-80.00");
      expect([money((await co.row("bills", dora["id"], tr))["balance"]), money((await co.row("bills", cem["id"], tr))["balance"])]).toEqual(["55.00", "0.00"]);

      await co.make("payments", { bill_id: cem["id"], amount: "40.00", method: "bank", paid_on: "2027-01-10", paid_at: "2027-01-10T10:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
      const over = await co.row("bills", cem["id"], tr);
      expect([money(over["balance"]), Number(over["has_credit"])]).toEqual(["-40.00", 1]);
      const back = await co.make("refunds", { bill_id: cem["id"], amount: "40.00", reason: "Paid twice" }, undefined, tr);
      await co.set("refunds", back["id"], { state: "paid", paid_on: "2027-01-11" }, tr);
      await booked("refund_id", "-40.00");
      expect(money((await co.row("bills", cem["id"], tr))["balance"])).toBe("0.00");

      const gift = await co.make("donations", { person_id: who["dora"]!.person["id"], day: "2027-01-08", amount: "200.00" }, undefined, tr);
      await booked("donation_id", "200.00");
      await co.set("donations", gift["id"], { state: "returned", returned_on: "2027-01-11" }, tr);
      await booked("donation_back_id", "-200.00");
      // A waived expense is a gift, and no money moved.
      await co.make("donations", { person_id: who["dora"]!.person["id"], day: "2027-01-08", amount: "30.00", way: "waived_expense" }, undefined, tr);
      await booked("donation_id", "200.00");
    });

    it("a bank file takes what is open today, on a mandate that is good today, and nothing after it was uploaded", async () => {
      const [aylin, cem, dora] = [await bill(half, who["aylin"]!.person), await bill(half, who["cem"]!.person), await bill(half, who["dora"]!.person)];
      await co.make("payments", { bill_id: dora["id"], amount: "5.00", method: "bank", paid_on: "2027-01-11", paid_at: "2027-01-11T07:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
      // The screen was opened before those five euros came: the line takes the balance of this moment, and whoever types a sum is refused.
      expect((await fileOf([dora], { amount: "55.00" })).status).toBe(403);
      const trial = ok(await fileOf([dora]), 201).data;
      expect([money((await linesOf(trial))[0]!["amount"]), money((await co.row("debit_files", trial["id"], tr))["total"])]).toEqual(["50.00", "50.00"]);
      // While it is in a file, neither the bill nor a second file can move it.
      refused(await co.save(tr, "dues", { bill_id: dora["id"], kind: "correction", text: "Later", amount: "-10.00" }), 422);
      refused(await fileOf([dora]), 422);
      refused(await co.change(tr, "bills", dora["id"], { state: "cancelled", cancel_reason: "Later" }), 409);
      await co.set("debit_lines", (await linesOf(trial))[0]!["id"], { state: "withdrawn" }, tr);
      await co.set("debit_files", trial["id"], { state: "withdrawn" }, tr);
      refused(await fileOf([{ ...aylin, mandate_id: account["cem"]!["id"] }]), 422);
      refused(await fileOf([cem]), 422);

      const file = ok(await fileOf([aylin, dora]), 201).data;
      await co.set("debit_files", file["id"], { state: "sent" }, tr);
      expect((await co.save(tr, "debit_lines", { file_id: file["id"], bill_id: aylin["id"], attempt: 99, mandate_id: aylin["mandate_id"], end_to_end: "LATE" })).status).toBeGreaterThanOrEqual(400);
      refused(await co.change(tr, "debit_files", file["id"], { state: "booked" }), 409);
      const lines = await linesOf(file);
      const [ofAylin, ofDora] = [aylin, dora].map((b) => lines.find((l) => String(l["bill_id"]) === String(b["id"]))!);
      await co.set("debit_lines", ofAylin!["id"], { state: "booked" }, tr);
      // Missing from what the bank credited, with no word why: refused, and the book hears nothing of it.
      await co.set("debit_lines", ofDora!["id"], { state: "refused", returned_on: "2027-02-15" }, tr);
      await co.set("debit_files", file["id"], { state: "booked" }, tr);
      await booked("file_id", "120.00");
      expect([money((await co.row("bills", aylin["id"], tr))["balance"]), money((await co.row("bills", dora["id"], tr))["balance"]), await inBook("line_id")]).toEqual(["0.00", "50.00", []]);
      // What was sent to the bank is never written over.
      const anEntry = await until(async () => (await co.rows("entries", tr))[0]?.["id"], "a line of the book");
      for (const [table, id, values] of [["debit_lines", ofAylin!["id"], { bill_id: dora["id"] }], ["debit_files", file["id"], { due_on: "2027-03-01" }], ["entries", anEntry, { amount: "1.00" }], ["payments", (await co.rows("payments", tr))[0]!["id"], { amount: "1.00" }]] as const)
        refused(await co.change(tr, table, id, values), 403, "COLUMN_FORBIDDEN");
      // Taken back later: owed again, and a minus in the book. That one names the bank's reason.
      refused(await co.change(tr, "debit_lines", ofAylin!["id"], { state: "returned", returned_on: "2027-02-20" }), 422);
      await co.set("debit_lines", ofAylin!["id"], { state: "returned", returned_on: "2027-02-20", reason: "AM04" }, tr);
      await booked("line_id", "-120.00");
      // What the bank credited stays what it was: its line in the book may be written after the return, and must not count it twice.
      expect(money((await co.row("debit_files", file["id"], tr))["booked_total"])).toBe("120.00");
      expect([money((await co.row("bills", aylin["id"], tr))["balance"]), (await co.row("debit_lines", ofAylin!["id"], tr))["back_until"]]).toEqual(["120.00", "2027-04-12"]);
      await until(async () => (await co.told("returned")).length === 2, "a mail for each debit that did not come");
    });

    it("a new account is a new mandate: the old one ends and what is still open moves to it", async () => {
      const fresh = await co.mandate(who["aylin"]!.person, { how: "typed" });
      expect((await co.row("mandates", account["aylin"]!["id"], tr))["state"]).toBe("ended");
      expect(String((await bill(half, who["aylin"]!.person))["mandate_id"])).toBe(String(fresh["id"]));
      expect(fresh["lapses_on"]).toBe("2029-06-30");
      refused(await co.change(tr, "people", who["aylin"]!.person["id"], { mandate_id: account["aylin"]!["id"] }), 422);
      for (const day of ["2027-05-03", "2027-05-10"]) await co.set("bills", (await bill(half, who["aylin"]!.person))["id"], { due_on: day }, tr);
      await until(async () => (await co.told("try_again")).length === 2, "a mail for each new day");
    });

    it("one address signs in one person, however it is written", async () => {
      const [aylin, ben] = [who["aylin"]!.person, who["ben"]!.person];
      const address = co.mailbox("aylin");
      expect((await co.set("people", aylin["id"], { sign_in_email: ` ${address.replace("aylin", "Aylin")} ` }))["sign_in_email"]).toBe(address);
      refused(await co.change(co.root, "people", ben["id"], { sign_in_email: address.toUpperCase() }), 409, "UNIQUE_VIOLATION");
    });

    it("what was cancelled can be billed again, once its key is free", async () => {
      const cem = await bill(half, who["cem"]!.person);
      // His 80.00 lie on it: they are given back first.
      refused(await co.change(tr, "bills", cem["id"], { state: "cancelled", cancel_reason: "Wrong price" }), 409);
      const back = await co.make("refunds", { bill_id: cem["id"], amount: "80.00", reason: "Wrong price" }, undefined, tr);
      await co.set("refunds", back["id"], { state: "paid", paid_on: "2027-01-11" }, tr);
      await co.set("bills", cem["id"], { state: "cancelled", cancel_reason: "Wrong price" }, tr);
      refused((await save("2027-H1", [{ payer: who["cem"]!.person, lines: [line("cem", "80.00")] }])).part, 409, "UNIQUE_VIOLATION");
      const due = await co.find("dues", (d) => String(d["bill_id"]) === String(cem["id"]), tr);
      await co.set("dues", due["id"], { charge_key: null }, tr);
      ok((await save("2027-H1", [{ payer: who["cem"]!.person, lines: [line("cem", "80.00")] }])).part, 201);
    });

    it("a consent taken back is gone from the trainer's list in the same second", async () => {
      const { person, member } = who["ben"]!;
      await co.set("members", member["id"], { photo_website: true, trainer_phone: "0170 0000 11" });
      const swims = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: member["id"], from_on: "2025-01-01" });
      await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: swims["id"] });
      const sees = async () => (await co.rows("group_members", co.staff.trainer.caller)).map((r) => [r["name"], r["photo_website"] === true || r["photo_website"] === 1, Number(r["birth_year"]), r["trainer_phone"]]);
      expect(await sees()).toEqual([["Ben Muster", true, 2017, "0170 0000 11"]]);
      await co.set("members", member["id"], { photo_website: false, trainer_phone: null });
      await co.set("people", person["id"], { last_name: "Kaya", name: "Ben Kaya" });
      expect(await sees()).toEqual([["Ben Kaya", false, 2017, null]]);
      const listed = await co.find("department_members", (r) => String(r["member_id"]) === String(member["id"]));
      expect([listed["name"], listed["photo_website"] === true || listed["photo_website"] === 1]).toEqual(["Ben Kaya", false]);
    });

    it("a year closes only with every line sorted and in its own year, and then for good", async () => {
      const late = await co.make("payments", { bill_id: (await bill(half, who["dora"]!.person))["id"], amount: "10.00", method: "bank", paid_on: "2028-01-04", paid_at: "2028-01-04T10:00:00Z", account_id: co.at.bank["id"] }, undefined, tr);
      const stray = await until(async () => (await co.rows("entries", tr)).find((e) => String(e["payment_id"]) === String(late["id"])), "the line of January", 60_000, 500);
      const year = co.at.year["id"];
      await co.set("book_years", year, { state: "checking" }, tr);
      refused(await co.change(board, "book_years", year, { state: "closed" }), 409);
      for (const e of await co.rows("entries", tr)) await co.set("entries", e["id"], { sorted: true }, tr);
      expect([Number((await co.row("book_years", year, tr))["unsorted"]), Number((await co.row("book_years", year, tr))["wrong_year"])]).toEqual([0, 1]);
      refused(await co.change(board, "book_years", year, { state: "closed" }), 409);
      const next = await co.make("book_years", { name: "2028", from_on: "2028-01-01", to_on: "2028-12-31" }, undefined, tr);
      await co.set("entries", stray["id"], { year_id: next["id"] }, tr);
      expect((await co.change(tr, "book_years", year, { state: "closed" })).status).toBe(403);
      await co.set("book_years", year, { state: "closed" }, board);
      const [kept] = (await co.rows("entries", tr)).filter((e) => String(e["year_id"]) === String(year));
      refused(await co.change(tr, "entries", kept!["id"], { text: "Later" }), 409);
      refused(await co.save(tr, "entries", { year_id: year, day: "2027-06-01", amount: "1.00", account_id: co.at.bank["id"], category_id: co.at.fees["id"] }), 409);
    });

    it("no German gift receipt without the tax notice and checked words, and one gift on one receipt", async () => {
      const dora = who["dora"]!.person;
      const gift = await co.make("donations", { person_id: dora["id"], day: "2027-01-10", amount: "50.00" }, undefined, tr);
      const issue = (more: Row) => co.save(tr, "receipts", { person_id: dora["id"], name: "Dora Lang", address: "Ahornfeld", ...more }, { receipt_lines: [{ donation_id: gift["id"] }] });
      refused(await issue({ form: "de_single" }), 422);
      refused(await issue({ form: "de_single", settings_id: co.at.settings["id"], printed: { said: ["As it was"] } }), 422);
      await co.set("settings", co.at.settings["id"], { tax_office: "Musterstadt", tax_number: "00/000/00000", tax_notice_kind: "exempt", tax_notice_on: "2026-05-04", purposes_text: "Sport" }, tr);
      refused(await issue({ form: "de_single", settings_id: co.at.settings["id"], printed: { said: ["As it was"] } }), 422);
      await co.set("settings", co.at.settings["id"], { receipt_wording_checked_on: "2027-01-05", receipt_wording_checked_by: "The tax adviser" }, tr);
      const paper = ok(await issue({ form: "de_single", settings_id: co.at.settings["id"], printed: { said: ["As it was"] } }), 201).data;
      const out = await co.set("receipts", paper["id"], { state: "issued" }, tr);
      expect([money(out["total"]), out["issued_on"]]).toEqual(["50.00", co.iso(co.now()).slice(0, 10)]);
      refused(await co.change(tr, "receipts", paper["id"], { name: "Somebody else" }), 409);
      refused(await issue({ form: "letter" }), 409, "UNIQUE_VIOLATION");
      expect((await co.save(tr, "receipt_lines", { receipt_id: paper["id"], donation_id: null })).status).toBe(409);
      const [printed] = (await co.rows("receipt_lines", tr)).filter((l) => String(l["receipt_id"]) === String(paper["id"]));
      refused(await co.change(tr, "receipt_lines", printed!["id"], { donation_id: null }), 409);
      await co.set("receipts", paper["id"], { state: "withdrawn", reason: "Wrong address" }, tr);
      // Withdrawn, it lets go of its gift, by hand and only then; day and sum stay on it as they were printed.
      refused(await issue({ form: "letter" }), 409, "UNIQUE_VIOLATION");
      const freed = await co.set("receipt_lines", printed!["id"], { donation_id: null }, tr);
      expect([freed["day"], money(freed["amount"]), money((await co.row("receipts", paper["id"], tr))["total"])]).toEqual(["2027-01-10", "50.00", "50.00"]);
      ok(await issue({ form: "letter" }), 201);
    });

    it("the treasurer brings in a giver, and no more about a person than that", async () => {
      ok(await co.save(tr, "people", { first_name: "Otto", last_name: "Butcher", email: co.mailbox("otto") }), 201);
      refused(await co.save(tr, "people", { last_name: "Lang", born_on: "1990-01-01" }), 403, "COLUMN_FORBIDDEN");
      refused(await co.change(tr, "people", who["dora"]!.person["id"], { sign_in_email: co.mailbox("thief") }), 403, "COLUMN_FORBIDDEN");
    });
  });
