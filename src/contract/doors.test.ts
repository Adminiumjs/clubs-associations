/**
 * Who sees and does what at every public door: a stranger, a member, a parent with a checked link, somebody holding the link of
 * one bill, one mandate or one decision of the board. What is theirs opens, nothing else does, and nothing they typed about money is ever read back.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { ALL_DOORS, keyOf, refOf, type Door } from "../data/public/doors.ts";
import { newKey } from "../staff/port.ts";
import { clubOn, IBANS, ok, why, type Row } from "../testing/club.ts";
import { ENGINES, type Reply } from "../testing/contract-harness.ts";

const FOR_ALL: readonly Door[] = ["settings", "departments", "groups", "slots", "kinds", "fees", "steps"];
const OPEN: Record<"stranger" | "member" | "by the bill's link" | "by the mandate's link" | "by the decision's link", readonly Door[]> = {
  stranger: FOR_ALL,
  member: [...FOR_ALL, "me", "members", "my_departments", "my_places", "consents", "my_groups", "trainings", "bills", "lines", "mandates", "club_account"],
  "by the bill's link": ["bill", "bill_club"],
  "by the mandate's link": ["mandate", "mandate_club"],
  "by the decision's link": ["decision", "decision_club"],
};
/** What no door says to anybody, whoever asks: but for the reason in a decision, and to each member the address they themselves sign in with. */
const NEVER = ["iban", "typed_iban", "form_iban", "holder", "typed_holder", "sign_in_email", "note", "link_token", "tax_number", "tax_office", "payer_name", "payer_email", "charge_key", "left_reason", "typed_from", "person_email"];

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "doors", { staff: ["board", "treasurer", "secretary"] });
    type Page = Awaited<ReturnType<typeof co.visitor>>;
    const never = (reply: Reply<unknown>, what = "") => expect(reply.status, `${what} ${JSON.stringify(reply.body).slice(0, 300)}`).toBeGreaterThanOrEqual(400);
    const pages = {} as Record<keyof typeof OPEN, Page>;
    const the = {} as Record<"jana" | "mia" | "olaf" | "tim" | "karl", { person: Row; member: Row }>;
    let [mandate, janas, olafs, place, training, stranger]: Row[] = [];
    const link = async (table: string, id: unknown) => String((await co.row(table, id))["link_token"]);
    const application = (mail: string, more: Row = {}): Row => ({ first_name: "Nora", last_name: "Neu", email: mail, street: "Bachweg 2", zip: "12345", town: "Ahornfeld", language: "en-US", payer_is: "applicant", ...more });
    const who = [{ first_name: "Nora", last_name: "Neu", born_on: "1995-03-04" }];

    beforeAll(async () => {
      the.jana = await co.join("Jana", "Berg", "1985-02-03", { mail: "jana" });
      the.mia = await co.join("Mia", "Berg", "2017-07-08", { member: { payer_id: the.jana.person["id"], trainer_phone: "0400 0000 01" } });
      the.olaf = await co.join("Olaf", "Horn", "1970-01-01", { mail: "olaf", person: { note: "Owes us a story", street: "Hidden Lane 9" } });
      the.tim = await co.join("Tim", "Horn", "2016-01-01", { member: { payer_id: the.olaf.person["id"] } });
      mandate = await co.mandate(the.jana.person);
      await co.mandate(the.olaf.person);
      for (const [m, group] of [[the.jana, co.at.sharks], [the.mia, co.at.dolphins], [the.olaf, co.at.sharks], [the.tim, co.at.dolphins]] as const) {
        const in_ = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: m.member["id"], from_on: "2024-01-01" });
        const at = await co.make("group_members", { group_id: group["id"], department_member_id: in_["id"] });
        if (m === the.mia) place = at;
      }
      await co.make("fee_bands", { rule_id: co.at.base["id"], age_to: 17, amount: "30.00" });
      await co.make("training_slots", { group_id: co.at.minis["id"], weekday: "fri", starts: "16:00", minutes: 60, place: "Hall", from_on: "2027-01-11" });
      const at = { starts_at: "2027-01-13T16:00:00Z", ends_at: "2027-01-13T17:00:00Z", place: "Pool" };
      training = await co.make("trainings", { group_id: co.at.dolphins["id"], ...at });
      await co.make("trainings", { group_id: co.at.sharks["id"], ...at });
      stranger = await co.make("trainings", { group_id: co.at.minis["id"], ...at });
      await co.make("consents", { person_id: the.jana.person["id"], purpose: "photo_website" });
      const run = await co.make("fee_runs", { title: "First half", term: "2027-H1", due_on: "2027-02-15", file_from: "2027-02-01", file_until: "2027-02-11", payers_wanted: 2, wanted: "180.00" }, undefined, co.staff.treasurer.caller);
      await co.make("fee_run_parts", { run_id: run["id"], part_no: 1 }, {
        bills: [the.jana, the.olaf].map((p, i) => ({ payer_id: p.person["id"], way: "debit", due_on: "2027-02-15", children: { dues: [{ member_id: p.member["id"], rule_id: co.at.base["id"], charge_key: `half-${String(i)}`, kind: "fee", text: "Base fee", amount: i === 0 ? "60.00" : "120.00" }] } })),
      }, co.staff.treasurer.caller);
      await co.set("fee_runs", run["id"], { state: "checked" }, co.staff.treasurer.caller);
      await co.set("fee_runs", run["id"], { looked: 1, state: "announced" }, co.staff.board.caller);
      for (const b of await co.rows("bills")) await co.set("bills", b["id"], { state: "announced" }, co.staff.board.caller);
      const bills = await co.rows("bills");
      [janas, olafs] = [the.jana, the.olaf].map((p) => bills.find((b) => String(b["payer_id"]) === String(p.person["id"]))!);
      the.karl = await co.join("Karl", "Zorn", "1980-05-06", { mail: "karl" });
      await co.set("members", the.karl.member["id"], { state: "struck", leaves_on: "2027-01-11", left_reason: "Two years without a fee" }, co.staff.board.caller);
      pages["by the decision's link"] = await co.visitor("decision", await link("members", the.karl.member["id"]));
      pages.stranger = await co.visitor();
      pages.member = await co.member(co.mailbox("jana"));
      pages["by the bill's link"] = await co.visitor("bill", await link("bills", janas!["id"]));
      pages["by the mandate's link"] = await co.visitor("mandate", await link("mandates", mandate["id"]));
    }, 300_000);

    for (const name of Object.keys(OPEN) as (keyof typeof OPEN)[])
      it(`shows ${name === "stranger" || name === "member" ? `a ${name}` : `somebody ${name}`} what is theirs at each door, and nothing at the others`, async () => {
        const read: Door[] = [];
        for (const door of ALL_DOORS.filter((d) => d !== "join")) if ((await pages[name].list(refOf(door))).length > 0) read.push(door);
        expect(read).toEqual(ALL_DOORS.filter((d) => OPEN[name].includes(d)));
        for (const door of read) {
          const rows = await pages[name].list(refOf(door));
          const said = new Set(rows.flatMap((r) => Object.keys(r)));
          // Why the board decided so is said at one door, to the one it concerns.
          expect(NEVER.filter((c) => said.has(c) && !(door === "decision" && c === "left_reason") && !(door === "me" && c === "sign_in_email")), `${name} at ${door}`).toEqual([]);
          expect(JSON.stringify(rows), `${name} at ${door}`).not.toMatch(/Olaf|Hidden Lane|story/);
          // The club's own account stands on the pages where somebody transfers to it, and nowhere else.
          if (!["club_account", "bill_club"].includes(door)) expect(said.has("creditor_iban"), door).toBe(false);
        }
      });
    it("says why the board ended a membership by that member's own link, and to no other member", async () => {
      expect(await pages["by the decision's link"].list(refOf("decision"))).toEqual([expect.objectContaining({ state: "struck", left_reason: "Two years without a fee" })]);
      // The link of somebody who is a member opens nothing.
      const other = await co.visitor("decision");
      const reply = await other.open(await link("members", the.jana.member["id"]));
      expect(reply.status === 200 ? await other.list(refOf("decision")) : []).toEqual([]);
      never(await pages["by the decision's link"].change(refOf("decision"), the.karl.member["id"], { left_reason: "None" }), "written by the member");
    });
    it("asks for a key at every door", async () => {
      for (const door of ALL_DOORS) never(await fetch(`${co.base}/api/v1/public/records/${refOf(door)}`).then(async (r) => ({ status: r.status, body: await r.text(), details: {}, code: undefined })), `${keyOf(door)}: ${door}`);
    });

    // ── joining ──
    it("takes an application with an account, says nothing of it again, and lets no page decide on it", async () => {
      const page = await co.visitor();
      const mail = co.mailbox("nora");
      const made = ok(await page.make(refOf("join"), application(mail, { mandate_wanted: true, iban: IBANS[1], last4: IBANS[1].slice(-4), holder: "Nora Neu", typed_at: co.iso(co.now()) }), { application_people: who }, { clientKey: newKey() }), 201);
      expect(JSON.stringify(made)).not.toContain(IBANS[1]);
      expect(await page.list(refOf("join"))).toEqual([]);
      for (const [column, value] of Object.entries({ state: "accepted", member_numbers: "1", closed_on: "2027-01-11" })) never(await page.make(refOf("join"), application(co.mailbox("cheat"), { [column]: value }), { application_people: who }), column);
      never(await page.make(refOf("join"), application(co.mailbox("cheat")), { application_people: [] }), "nobody on it");
      never(await page.make(refOf("join"), application(co.mailbox("cheat")), { application_people: Array.from({ length: 11 }, () => who[0]!) }), "eleven at once");
      never(await page.ask("POST", `records/${refOf("join")}`, { values: application(co.mailbox("cheat")), children: { application_people: [{ values: who[0] }] } }), "without the proof of work");
      const [row] = (await co.rows("applications")).filter((a) => a["email"] === mail);
      expect([row!["state"], row!["iban"]]).toEqual(["new", IBANS[1]]);
    });
    it("answers an address it knows like one it does not, for joining and for signing in, and takes three a day", async () => {
      const join = async (mail: string) => (await co.visitor()).make(refOf("join"), application(mail), { application_people: who }, { clientKey: newKey() });
      const [known, fresh] = [await join(co.mailbox("jana")), await join(co.mailbox("nobody"))];
      expect([known.status, Object.keys(known.body.data)]).toEqual([fresh.status, Object.keys(fresh.body.data)]);
      const ask = async (mail: string) => {
        const page = await co.visitor();
        const reply = await page.ask("POST", "claim/link", { email: mail, lang: "en-US" }, await page.proof("claim"));
        // The address comes back half hidden, as it was typed.
        return [reply.status, JSON.stringify(reply.body).replace(/\w•+@/, "")];
      };
      const before = (await co.mails(co.mailbox("nobody"))).filter((m) => /#[A-Za-z0-9_-]{20,}/.test(m.text)).length;
      expect(await ask(co.mailbox("nobody"))).toEqual(await ask(co.mailbox("olaf")));
      expect((await co.mails(co.mailbox("nobody"))).filter((m) => /#[A-Za-z0-9_-]{20,}/.test(m.text))).toHaveLength(before);
      ok(await join(co.mailbox("nobody")), 201);
      ok(await join(co.mailbox("nobody")), 201);
      never(await join(co.mailbox("nobody")), "the fourth of a day");
    });

    // ── one's own, and nobody else's ──
    it("opens no row of another household by its number, to read or to change", async () => {
      const jana = pages.member;
      for (const [door, row] of [["me", the.olaf.person], ["me", the.mia.person], ["members", the.olaf.member], ["bills", olafs!], ["trainings", stranger!]] as const) {
        never(await jana.ask("GET", `records/${refOf(door)}/${String(row["id"])}`), door);
        never(await jana.change(refOf(door), row["id"], door === "members" ? { photo_website: true } : { phone: "0" }), `${door}: a change`);
      }
      expect((await jana.list(refOf("bills"))).map((b) => String(b["id"]))).toEqual([String(janas!["id"])]);
      expect([...new Set((await jana.list(refOf("lines"))).map((l) => String(l["bill_id"])))]).toEqual([String(janas!["id"])]);
    });
    it("lets a parent at a child only once the office has checked the two", async () => {
      const child = { "x-adminium-public-for": String(the.mia.person["id"]) };
      const page = await co.member(co.mailbox("jana"));
      const reads = async () => (await page.ask<Row[]>("GET", `records/${refOf("members")}?limit=10`, undefined, child));
      never(await reads(), "without a link");
      const tie = await co.make("guardian_links", { guardian_id: the.jana.person["id"], person_id: the.mia.person["id"] }, undefined, co.staff.secretary.caller);
      never(await reads(), "with a link nobody checked");
      await page.ask("POST", `guardians/${String(tie["id"])}/prove`, {});
      never(await reads(), "proved by the parent alone");
      ok(await co.change(co.staff.secretary.caller, "guardian_links", tie["id"], { office_confirmed_at: co.iso(co.now()), state: "active" }));
      const seen = ok(await reads()).data;
      expect(seen.map((m) => String(m["id"]))).toEqual([String(the.mia.member["id"])]);
      // A training missed for a child, in the parent's name; and nobody else's child.
      const said = ok(await page.ask<Row>("POST", `records/${refOf("marks")}`, { values: { training_id: training!["id"], group_member_id: place!["id"], mark: "excused" } }, { ...child, ...(await page.proof()) }), 201);
      expect(String((await co.row("attendance", said.data["id"]))["guardian_id"])).toBe(String(the.jana.person["id"]));
      never(await page.ask("GET", `records/${refOf("members")}`, undefined, { "x-adminium-public-for": String(the.tim.person["id"]) }), "another's child");
      ok(await co.change(co.staff.secretary.caller, "guardian_links", tie["id"], { state: "ended" }));
      never(await reads(), "after it ended");
    });
    it("takes a new account as a new mandate, never reads one back, and tells the old address", async () => {
      const page = await co.member(co.mailbox("jana"));
      const values = { typed_holder: "Jana Berg", typed_iban: IBANS[3], typed_last4: IBANS[3].slice(-4), signed_on: "2027-01-11", how: "typed" };
      const made = ok(await page.make(refOf("mandates"), values), 201).data;
      expect(JSON.stringify(made)).not.toContain(IBANS[3]);
      ok(await page.change(refOf("me"), the.jana.person["id"], { mandate_id: made["id"] }));
      expect(JSON.stringify(await page.list(refOf("mandates")))).not.toContain(IBANS[3]);
      never(await page.make(refOf("mandates"), { ...values, how: "paper" }), "a paper nobody saw");
      never(await page.make(refOf("mandates"), { ...values, payer_id: the.olaf.person["id"] }), "for somebody else");
      const [his] = (await co.rows("mandates")).filter((m) => String(m["payer_id"]) === String(the.olaf.person["id"]));
      never(await page.change(refOf("me"), the.jana.person["id"], { mandate_id: his!["id"] }), "another's mandate");
      await co.until(async () => (await co.told("account_changed", { person_id: the.jana.person["id"] })).length > 0, "the mail that says so", 90_000);
      // "That was not me", by the link in that mail: it stops the new one and can do nothing else.
      const stop = await co.visitor("mandate", await link("mandates", made["id"]));
      never(await stop.change(refOf("mandate"), made["id"], { last4: "0000" }));
      ok(await stop.change(refOf("mandate"), made["id"], { state: "ended" }));
      expect((await co.row("mandates", made["id"]))["state"]).toBe("ended");
      never(await stop.change(refOf("mandate"), made["id"], { state: "active" }), "back again");
    });
    it("takes a notice for oneself, and for nobody else", async () => {
      const page = pages.member;
      const notice = (m: Row): Row => ({ member_id: m["id"], from_whom: "member", wanted_on: "2027-12-31", last_day: "2027-12-31" });
      ok(await page.make(refOf("notices"), notice(the.jana.member)), 201);
      never(await page.make(refOf("notices"), notice(the.olaf.member)));
      never(await page.make(refOf("notices"), { ...notice(the.jana.member), state: "confirmed" }));
    });
    it("notes hours as noted, never as confirmed, and a consent for one's own person alone", async () => {
      const page = pages.member;
      const work = { member_id: the.jana.member["id"], department_id: co.at.swimming["id"], season: "2027", day: "2027-01-09", minutes: 90, what: "Cleaned the boats" };
      const made = ok(await page.make(refOf("hours"), work), 201).data;
      expect((await co.row("hours", made["id"]))["state"]).toBe("noted");
      never(await page.make(refOf("hours"), { ...work, state: "confirmed" }));
      never(await page.make(refOf("hours"), { ...work, refused_why: "Me" }), "the club's own word");
      await co.set("hours", made["id"], { state: "refused", refused_why: "That was the training" }, co.staff.secretary.caller);
      expect((await page.list(refOf("hours"))).find((h) => String(h["id"]) === String(made["id"]))).toMatchObject({ state: "refused", refused_why: "That was the training" });
      never(await page.make(refOf("hours"), { ...work, member_id: the.olaf.member["id"] }));
      const said = { purpose: "photo_press", state: "given", text_version: "1" };
      never(await page.make(refOf("consents"), { ...said, member_id: the.jana.member["id"], person_id: the.olaf.person["id"] }));
      never(await page.make(refOf("consents"), { ...said, member_id: the.olaf.member["id"] }));
      never(await page.make(refOf("consents"), said), "for no membership");
      ok(await page.make(refOf("consents"), { ...said, member_id: the.jana.member["id"] }), 201);
    });

    // ── links that are passed on ──
    it("shows a bill by its link with number, day and sum alone, and offers no payment while the bank has it", async () => {
      const [seen] = await pages["by the bill's link"].list(refOf("bill"));
      expect(Object.keys(seen!).sort()).toEqual(["balance", "can_pay", "due_on", "id", "in_file", "is_paid", "number_seq", "state", "way"]);
      const tr = co.staff.treasurer.caller;
      const now = await co.row("bills", olafs!["id"], tr);
      ok(await co.save(tr, "debit_files", { bank_ref: "DOORS-1", due_on: "2027-02-15" }, { debit_lines: [{ bill_id: now["id"], attempt: 1, mandate_id: now["mandate_id"], end_to_end: "DOORS-1-1" }] }), 201);
      const page = await co.visitor("bill", await link("bills", olafs!["id"]));
      const [held] = await page.list(refOf("bill"));
      expect([Number(held!["in_file"]), Number(held!["can_pay"])]).toEqual([1, 0]);
      never(await page.change(refOf("bill"), olafs!["id"], { state: "cancelled" }));
    });
    it("answers a wrong link like one that never was, and a link of one kind opens nothing at another's door", async () => {
      const wrong = await (await co.visitor("bill")).open("AAAA2222BBBB3333");
      never(wrong);
      expect((await (await co.visitor("mandate")).open(await link("bills", janas!["id"]))).code).toBe(wrong.code);
      expect((await (await co.visitor("bill")).open(await link("mandates", mandate!["id"]))).code).toBe(wrong.code);
    });
  });
