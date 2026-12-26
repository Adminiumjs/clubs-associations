/**
 * Every mail the app can send, sent by Adminium itself. A name nothing fills stops a message, and only then: so each kind is
 * put in the queue once for rows of the sample, and none may stay behind. The kinds that wait for a day are sent on that day.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { idOf, str } from "../data/rows.ts";
import { MAIL_KINDS } from "../manifest/message-kinds.ts";
import { OUTBOX } from "../manifest/outbox.ts";
import { KEY } from "../manifest/build.ts";
import { ABOUT } from "../manifest/tables/messages.ts";
import { clubOn, IBANS, ok, until, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const OPEN = /\{\{|\}\}|\bundefined\b|\bnull\b|\[object/;
/**
 * `confirm_parent`: its button is a proof of its own, made for a parent who was just named, and `member` sends it.
 * `helpers_wanted` goes only to whoever agreed to it, and is switched off until a member can.
 */
const ELSEWHERE = new Set(["confirm_parent", "helpers_wanted"]);
/** The day a mail waits for, by the table it is about. */
const DAY_OF: Record<string, string> = { proofs: "remind_on", guardian_links: "warn_on", office_terms: "warn_on" };

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "mails", { bare: true, page: true, staff: [] });
    const all = new Map<string, Row[]>();
    const byId = (ref: string, id: unknown): Row | undefined => all.get(ref)!.find((r) => String(r["id"]) === String(id));
    /** Whom a message about this row goes to. */
    const reader = (ref: string, row: Row): string | null => {
      if (ref === "people") return String(row["id"]);
      const own = idOf(row["payer_id"]) ?? idOf(row["person_id"]) ?? idOf(row["donor_id"]);
      if (own !== null) return own;
      for (const [column, table] of [["bill_id", "bills"], ["member_id", "members"]] as const) {
        const next = idOf(row[column]) === null ? undefined : byId(table, row[column]);
        if (next !== undefined) return reader(table, next);
      }
      return null;
    };

    beforeAll(async () => {
      const { jobId } = ok(await co.root.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
      const job = await until(async () => {
        const reply = await co.root.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null);
        return reply !== null && ["succeeded", "failed"].includes(ok(reply).data.status) ? ok(reply).data : undefined;
      }, "the sample to be added", 600_000, 1_000);
      expect(job.lastError ?? null).toBeNull();
      // Until the sample has a gift of its own.
      if ((await co.rows("donations")).length === 0) {
        const [donor] = await co.rows("people");
        const gift = await co.make("donations", { person_id: donor!["id"], day: "2027-01-08", amount: "200.00" });
        ok(await co.save(co.root, "receipts", { person_id: donor!["id"], name: "Dora Lang", address: "Ahornfeld", form: "letter" }, { receipt_lines: [{ donation_id: gift["id"] }] }), 201);
      }
      for (const ref of new Set(Object.values(ABOUT).map(([, table]) => table as string))) all.set(ref, await co.rows(ref));
      // Adminium sends nothing to an address kept for examples, and a private link only to the address its owner has on file.
      // The made-up club says nothing of itself: who it is, is the owner's to say.
      await co.make("settings", { club_name: "TSV Ahornfeld 1921", street: "Am Sportplatz 1", zip: "12345", town: "Ahornfeld", country: "DE", phone: "030 0000 42", vote_from_age: 16, guardian_votes: false, creditor_name: "TSV Ahornfeld", creditor_id: "DE98ZZZ09999999999", creditor_iban: IBANS[0], bank_name: "Musterbank", mails_on: true, email: co.mailbox("club"), board_email: co.mailbox("board"), office_email: co.mailbox("office"), treasurer_email: co.mailbox("money") });
    }, 900_000);

    it("leaves no word open in any of them", async () => {
      const sent: { id: string; kind: string }[] = [];
      const moved = new Set<string>();
      const yesterday = co.iso(co.now() - 86_400_000).slice(0, 10);
      for (const { kind } of MAIL_KINDS.filter((k) => !ELSEWHERE.has(k.kind))) {
        const producer = OUTBOX.producers.find((p) => p.kind === kind)!;
        const [, table] = Object.values(ABOUT).find(([column]) => column === producer.link)!;
        const rows = all.get(table)!;
        // The first and the last: one of them often has less on it than the other.
        for (const row of new Set(rows.length === 0 ? [] : [rows[0]!, rows.at(-1)!])) {
          const person = reader(table, row) ?? String(all.get("people")![0]!["id"]);
          if (!moved.has(person)) await co.set("people", person, { email: co.mailbox(`p${person}`) });
          moved.add(person);
          const waits = DAY_OF[table];
          if (waits !== undefined) await co.set(table, row["id"], { [waits]: yesterday });
          sent.push({ kind, id: String((await co.make("messages", { kind, state: "queued", person_id: person, [producer.link]: row["id"], language: "en-US", due_at: co.iso(co.now() - 60_000) }))["id"]) });
        }
      }
      const ids = new Set(sent.map((m) => m.id));
      const mine = async () => (await co.rows("messages")).filter((m) => ids.has(String(m["id"])));
      // Adminium sends fifty a minute; what is still waiting after that is named below, with its reason.
      const on = (m: Row) => ["queued", "sending"].includes(String(m["state"]));
      await co.until(async () => ((await mine()).some(on) ? null : true), "every mail to go", 400_000, 3_000).catch(() => undefined);
      if ((await mine()).some((m) => m["state"] === "failed")) console.warn(engine, co.server().log().split("\n").filter((line) => line.includes("could not be prepared")).slice(0, 3).join("\n").slice(0, 4000));
      expect((await mine()).filter((m) => m["state"] !== "sent").map((m) => `${String(m["kind"])}: ${String(m["state"])}, ${str(m["error"]) ?? str(m["skip_reason"]) ?? ""}`)).toEqual([]);
      const kinds = new Set(sent.map((m) => m.kind));
      expect(MAIL_KINDS.map((k) => k.kind).filter((k) => !ELSEWHERE.has(k) && !kinds.has(k)), "a kind with no row in the sample").toEqual([]);
      const mails = await co.until(async () => { const got = await co.mails(); return got.length >= sent.length ? got : null; }, "all of them in the post box", 120_000, 1_000);
      expect(mails.filter((m) => OPEN.test(m.subject) || OPEN.test(m.text) || OPEN.test(m.html ?? "")).map((m) => m.subject)).toEqual([]);
    }, 900_000);

    it("names what a row points at: the group, the office, the mandate, and the day somebody comes of age", async () => {
      const today = new Date(co.now()).toISOString().slice(0, 10);
      const mails = async (who: string, words: RegExp) => co.until(async () => (await co.mails(co.mailbox(who))).find((m) => words.test(`${m.subject}\n${m.text}`)) ?? null, `the mail "${String(words)}"`, 120_000, 1_000);
      const swim = await co.make("departments", { name: "Diving" });
      const group = await co.make("groups", { department_id: swim["id"], name: "Herons" });
      const kind = (await co.rows("member_kinds"))[0]!;
      const kim = await co.make("people", { first_name: "Kim", last_name: "Heron", born_on: "2009-02-10", birth_year: 2009, email: co.mailbox("kim") });
      const member = await co.make("members", { person_id: kim["id"], kind_id: kind["id"], joined_on: "2020-01-01" });
      const place = await co.make("department_members", { department_id: swim["id"], member_id: member["id"], from_on: "2020-01-01" });
      await co.make("group_members", { group_id: group["id"], department_member_id: place["id"] });
      const training = await co.make("trainings", { group_id: group["id"], starts_at: co.iso(co.now() + 3 * 86_400_000), ends_at: co.iso(co.now() + 3 * 86_400_000 + 3_600_000) });
      await co.set("trainings", training["id"], { state: "cancelled", why: "The hall is closed" });
      expect((await mails("kim", /No training/)).text).toMatch(/The training of Herons on /);

      const parent = await co.make("people", { first_name: "Pat", last_name: "Heron", email: co.mailbox("pat"), sign_in_email: co.mailbox("pat") });
      const tie = await co.make("guardian_links", { guardian_id: parent["id"], person_id: kim["id"], warn_on: today });
      ok(await (await co.member(co.mailbox("pat"))).ask("POST", `guardians/${String(tie["id"])}/prove`, {}));
      await co.set("guardian_links", tie["id"], { office_confirmed_at: co.iso(co.now()), state: "active" });
      expect((await mails("kim", /of age soon/)).text).toMatch(/From [^.\n]*(February 10|10 February)/);

      const office = await co.make("offices", { name: "Keeper of the boats" });
      await co.make("office_terms", { office_id: office["id"], person_id: parent["id"], from_on: "2025-01-01", to_on: "2027-04-01", warn_on: today });
      expect((await mails("board", /Keeper of the boats/)).subject).toBe("A term of office ends: Keeper of the boats");

      const mandate = await co.mandate(parent);
      const run = await co.make("fee_runs", { title: "Boats", term: "2027", due_on: "2027-03-01", file_from: "2027-02-15", file_until: "2027-02-25", payers_wanted: 1, wanted: "25.00" });
      const part = await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 });
      const bill = await co.make("bills", { part_id: part["id"], payer_id: parent["id"], way: "debit", due_on: "2027-03-01" }, { dues: [{ member_id: member["id"], text: "Boats", amount: "25.00" }] });
      await co.make("messages", { kind: "notice", state: "queued", person_id: parent["id"], bill_id: bill["id"], language: "en-US" });
      expect((await mails("pat", /We collect/)).text).toContain(String(mandate["reference"]));
    }, 600_000);
  });
