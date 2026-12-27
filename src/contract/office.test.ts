/** The office on a real Adminium: members, households, applications, certificates, settings and what is due today, each as whoever does it in the club. */
import { beforeAll, describe, expect, it } from "vitest";

import { yes } from "../data/rows.ts";
import { formatFor } from "../i18n/format.ts";
import { dueAfterNotice } from "../sepa/index.ts";
import { readToday, waiting } from "../screens/office/today.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";
import { accept, addGuardian, addHousehold, addMember, alike, answer, applicants, askToSign, canTakeBack, change, checkGuardian, comeBack, confirmNotice, countAgain, died, groupFor, intoGroup, join, letGo, listOf, mailOf, makeBook, nameOf, notNeeded, outOfHousehold, paperMandate, payerOf, paysFor, priceByHand, priceOf, quit, refuse, register, savePerson, seenCertificate, signInWith, strike, takeBack, withdrawNotice } from "../staff/ports/office.ts";
import { closeOn, hasCalendar, holidaysAhead, WHOLE } from "../staff/ports/holidays.ts";
import { saveGiver } from "../staff/ports/book.ts";
import { preview } from "../staff/ports/money.ts";
import { refOf } from "../data/public/doors.ts";
import { clubOn, DAY, HOUR, IBANS, ok, why, ZONE, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const code = (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));
const day = (v: unknown) => (v === null || v === undefined ? null : String(v).slice(0, 10));
/** The day's list by its keys: "application-3", "notice-1". Words are the screens' own business. */
const keysOf = async (port: StaffPort): Promise<string[]> => waiting(port, await readToday(port), { t: ((k: string) => k) as never, list: (x) => [...x].join(", "), gap: " " }, formatFor("en-US", ZONE, "EUR")).map((w) => w.key);

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "office", { addOns: ["holiday-calendars"], staff: ["board", "secretary", "treasurer", "head", "child", "setup"] });
    let [lena, petra, murat]: StaffPort[] = [];
    const s = () => lena!;
    const b = () => petra!;
    const home = { street: "Lindenweg 1", zip: "12345", town: "Ahornfeld" };
    const kind = () => ({ kind_id: co.at.active["id"], joined_on: "2024-01-01" });
    const memberNow = async (m: Row) => (await s().row("members", String(m["id"])))!;
    /** Adminium lets go of whoever was leaving, once the last day is over. */
    const left = (m: Row) => co.until(async () => (await memberNow(m))["state"] === "left", `no. ${String(m["number_seq"])} has left`, 180_000, 1_000);

    beforeAll(async () => {
      [lena, petra, murat] = [await co.portOf("secretary"), await co.portOf("board"), await co.portOf("treasurer")];
      await co.make("fee_bands", { rule_id: co.at.base["id"], age_to: 17, amount: "30.00" });
      await co.make("fee_bands", { rule_id: co.at.family["id"], adults_from: 1, children_from: 1, amount: "70.00" });
    });

    it("takes in a family from an application", async () => {
      // Noé was a member once; Marie herself does not join.
      const was = await addMember(s(), { person: { first_name: "Noe", last_name: "Castellan", born_on: "2016-05-14", ...home }, member: kind(), departments: [String(co.at.football["id"])] });
      await s().update("members", String(was.member["id"]), { state: "leaving", leaves_on: "2025-12-31" });
      await left(was.member);
      const mail = co.mailbox("marie");
      await co.inBrowser(async (page) => {
        await page.make("join", { first_name: "Marie", last_name: "Castellan", email: mail, phone: "030 0000 02", ...home, language: "en-US", payer_is: "applicant", mandate_wanted: true, iban: IBANS[1], last4: IBANS[1].slice(-4), holder: "Marie Castellan", typed_at: co.iso(co.now()), wanted_from: "2027-02-01" }, {
          children: { application_people: [{ first_name: "Noé", last_name: "Castellan", born_on: "2016-05-14", departments_wanted: [String(co.at.swimming["id"])], consents: { photo_website: true, photo_press: false } }, { first_name: "Lia", last_name: "Castellan", born_on: "2019-09-02", departments_wanted: [String(co.at.swimming["id"])] }] }, clientKey: newKey(),
        });
      });
      const [application] = await s().rows("applications", { where: [{ column: "state", op: "eq", value: "new" }] });
      expect(await keysOf(s())).toContain(`application-${String(application!["id"])}`);
      // The account is nobody's business in the office.
      for (const port of [s(), b()]) expect(["iban", "holder", "typed_from"].filter((c) => c in application! || port === null)).toEqual([]);
      const people = await applicants(s(), String(application!["id"]));
      const noe = people.find((p) => p["first_name"] === "Noé")!;
      const [same] = alike(await register(s()), noe);
      expect(String(same!["id"])).toBe(String(was.person["id"]));
      const groups = await s().rows("groups");
      const placed = Object.fromEntries(people.map((p) => [String(p["id"]), listOf(p["departments_wanted"]).flatMap((d) => { const g = groupFor(groups, d, p["born_on"]); return g === null ? [] : [String(g["id"])]; })]));
      const { members } = await accept(s(), application!, String(co.at.active["id"]), { [String(noe["id"])]: { person: same! } }, { groups: placed });
      expect(members).toHaveLength(2);
      const all = await register(s());
      const castellans = [...all.people.values()].filter((p) => p["last_name"] === "Castellan");
      expect(castellans).toHaveLength(3);
      const marie = castellans.find((p) => p["first_name"] === "Marie")!;
      expect(all.members.some((m) => String(m["person_id"]) === String(marie["id"]))).toBe(false);
      for (const m of members) expect(payerOf(all, m, "2027-02-01")).toBe(String(marie["id"]));
      // Noé has a number of today, and the old one stays.
      expect(all.members.filter((m) => String(m["person_id"]) === String(was.person["id"])).map((m) => m["state"]).sort()).toEqual(["active", "left"]);
      expect((await s().rows("group_members")).filter((g) => members.some((m) => String(m["id"]) === String(g["member_id"])))).toHaveLength(2);
      const done = (await s().row("applications", String(application!["id"])))!;
      expect([done["state"], String(done["member_numbers"]).split(/\D+/).filter((x) => x !== "").sort()]).toEqual(["accepted", members.map((m) => String(m["number_seq"])).sort()]);
      const mandates = (await co.rows("mandates")).filter((m) => String(m["payer_id"]) === String(marie["id"]));
      expect(mandates).toHaveLength(1);
      const welcome = await co.until(async () => (await co.mails(mail)).find((m) => members.every((x) => m.text.includes(String(x["number_seq"])))), "the welcome with both numbers", 90_000, 1_000);
      expect(welcome.to).toContain(mail);
      // Somebody else presses "Take in" on the same page.
      expect(await code(accept(b(), application!, String(co.at.active["id"])))).toBe("ROW_CHANGED");
      expect((await keysOf(s())).some((k) => k.startsWith("application-"))).toBe(false);
    });

    it("lets a parent see a child only after both have said so", async () => {
      const all = await register(s());
      const marie = [...all.people.values()].find((p) => p["last_name"] === "Castellan" && p["first_name"] === "Marie")!;
      const ties = await s().rows("guardian_links", { where: [{ column: "guardian_id", op: "eq", value: marie["id"] }] });
      expect(ties.map((g) => g["state"])).toEqual(["waiting", "waiting"]);
      // The office first, then the parent: and the other way round for the second child.
      await checkGuardian(s(), ties[0]!);
      const page = await co.member(co.mailbox("marie"));
      for (const g of ties) ok(await page.ask("POST", `guardians/${String(g["id"])}/prove`, {}));
      const first = await co.until(async () => { const g = (await s().row("guardian_links", String(ties[0]!["id"])))!; return g["state"] === "active" ? g : null; }, "the first tie stands", 30_000, 500).catch(async () => (await s().row("guardian_links", String(ties[0]!["id"])))!);
      if (first["state"] !== "active") expect(await checkGuardian(s(), first)).toMatchObject({ state: "active" });
      const second = (await s().row("guardian_links", String(ties[1]!["id"])))!;
      expect(second["state"]).toBe("waiting");
      expect((await keysOf(s())).some((k) => k.startsWith("parent-"))).toBe(true);
      expect(await checkGuardian(s(), second)).toMatchObject({ state: "active" });
      expect((await keysOf(s())).some((k) => k.startsWith("parent-"))).toBe(false);
    });

    it("refuses with a line, and the line is in the mail", async () => {
      const mail = co.mailbox("otto");
      await co.inBrowser((page) => page.make("join", { first_name: "Otto", last_name: "Spät", email: mail, ...home, language: "en-US", payer_is: "applicant" }, { children: { application_people: [{ first_name: "Otto", last_name: "Spät", born_on: "1990-01-01" }] }, clientKey: newKey() }).then(() => undefined));
      const [application] = await s().rows("applications", { where: [{ column: "state", op: "eq", value: "new" }] });
      await refuse(s(), String(application!["id"]), "We are full until autumn.");
      await co.until(async () => (await co.mails(mail)).find((m) => m.text.includes("We are full until autumn.")), "the refusal", 90_000, 1_000);
    });

    it("changes a department from a day on, and the next fees follow", async () => {
      const { person, member } = await addMember(s(), { person: { first_name: "Hanna", last_name: "Vogt", born_on: "1988-02-03", ...home }, member: kind(), departments: [String(co.at.swimming["id"])] });
      const total = async (term: string) => {
        const bill = (await preview(murat!, { term, dueOn: dueAfterNotice(today(murat!)) })).bills.find((x) => x.payerId === String(person["id"]))!;
        return bill.lines.map((l) => l.code).sort();
      };
      expect(await total("2027-H1")).toEqual(["base", "swim"]);
      const [place] = await s().rows("department_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] });
      await quit(s(), place!, "2027-06-30");
      await join(s(), member, String(co.at.football["id"]), "2027-07-01");
      expect(await total("2027-H1")).toEqual(["base", "swim"]);
      expect(await total("2027-H2")).toEqual(["base"]);
      // Back again: the same line, no second one.
      await join(s(), member, String(co.at.swimming["id"]), "2027-07-01");
      expect(await total("2027-H2")).toEqual(["base", "swim"]);
      expect(await s().rows("department_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] })).toHaveLength(2);
    });

    it("tells the second of two people at one member that the first was quicker", async () => {
      const { person } = await addMember(s(), { person: { first_name: "Jonas", last_name: "Beck", born_on: "1980-06-07", email: co.mailbox("jonas"), sign_in_email: co.mailbox("jonas"), ...home }, member: kind() });
      const seen = (await s().row("people", String(person["id"])))!;
      await change(b(), "people", (await b().row("people", String(person["id"])))!, { street: "Bachweg 2" });
      expect(await code(change(s(), "people", seen, { street: "Bachweg 3" }))).toBe("ROW_CHANGED");
      // Another field is nobody's quarrel.
      expect(await code(change(s(), "people", seen, { phone: "030 0000 03" }))).toBe("taken");
      expect((await s().row("people", String(person["id"])))!).toMatchObject({ street: "Bachweg 2", phone: "030 0000 03" });
      // An address the family shares: letters go there, one of them signs in with it.
      const wife = await addMember(s(), { person: { first_name: "Ida", last_name: "Beck", born_on: "1981-06-07", email: co.mailbox("jonas"), sign_in_email: await signInWith(s(), co.mailbox("jonas")), ...home }, member: kind() });
      expect(wife.person["sign_in_email"] ?? null).toBeNull();
      const now = await savePerson(s(), (await s().row("people", String(person["id"])))!, { ...seen, street: "Bachweg 2", phone: "030 0000 03", email: co.mailbox("jonas2") });
      expect(now).toMatchObject({ email: co.mailbox("jonas2"), sign_in_email: co.mailbox("jonas2") });
    });

    it("puts the family's name first where a name is written in Chinese characters", async () => {
      const { person, member } = await addMember(s(), { person: { first_name: "小明", last_name: "王", born_on: "1990-04-05", ...home }, member: kind() });
      const whole = async () => [(await s().row("people", String(person["id"])))!["name"], (await s().row("members", String(member["id"])))!["person_name"]];
      expect(await whole()).toEqual(["王小明", "王小明"]);
      await savePerson(s(), (await s().row("people", String(person["id"])))!, { last_name: "陈" });
      expect(await whole()).toEqual(["陈小明", "陈小明"]);
      await savePerson(s(), (await s().row("people", String(person["id"])))!, { first_name: "Ming" });
      expect(await whole()).toEqual(["Ming 陈", "Ming 陈"]);
      // The treasurer may write down who gave something, and the name comes out the same.
      expect((await saveGiver(murat!, { name: "李 小红", street: "", zip: "", town: "", email: "", country: null, language: null }))["name"]).toBe("李小红");
    });

    it("keeps a household with one price and two payers, and lets one of them move out", async () => {
      const [ruth, karl, nele] = [await addMember(s(), { person: { first_name: "Ruth", last_name: "Klee", born_on: "1985-01-01", ...home }, member: kind() }), await addMember(s(), { person: { first_name: "Karl", last_name: "Klee", born_on: "1950-01-01", email: co.mailbox("karl"), ...home }, member: kind() }), await addMember(s(), { person: { first_name: "Nele", last_name: "Klee", born_on: "2015-01-01", ...home }, member: kind() })];
      const made = await addHousehold(s(), "Klee", String(ruth.person["id"]), [{ id: String(ruth.person["id"]), as: "adult" }, { id: String(nele.person["id"]), as: "child" }]);
      await paysFor(s(), nele.member, made, String(karl.person["id"]));
      let all = await register(s());
      const nelesNow = all.members.find((m) => m["id"] === nele.member["id"])!;
      expect([payerOf(all, nelesNow, "2027-01-11"), mailOf(all, nelesNow, "2027-01-11")?.["email"]]).toEqual([String(karl.person["id"]), co.mailbox("karl")]);
      const household = all.householdOf.get(String(ruth.person["id"]))!;
      const ids = [String(ruth.member["id"]), String(nele.member["id"])];
      // 70 for both instead of 60 and 30, shared in the same way; the secretary reads the same price as the board.
      for (const port of [s(), b()]) {
        const { lines, price } = (await priceOf(port, household, ids, "2027-H1"))!;
        expect(price!.options.some((o) => o.taken)).toBe(true);
        expect(lines.reduce((sum, l) => sum + l.amount, 0)).toBe(7_000);
        expect([...new Set(lines.map((l) => l.payerId))].sort()).toEqual([String(ruth.person["id"]), String(karl.person["id"])].sort());
      }
      await outOfHousehold(s(), all.householdPeople.find((h) => String(h["person_id"]) === String(nele.person["id"]))!);
      all = await register(s());
      expect(all.householdOf.has(String(nele.person["id"]))).toBe(false);
      // The half-year that has begun keeps its price; from the next one each pays alone.
      const later = async (term: string) => (await priceOf(s(), household, ids, term))!.lines.reduce((sum, l) => sum + l.amount, 0);
      expect([await later("2027-H1"), await later("2027-H2")]).toEqual([7_000, 9_000]);
      // The treasurer changes who pays and the price, and leaves the family to the office.
      const [hers, home_] = [await memberNow(ruth.member), (await s().row("households", String(household["id"])))!];
      expect(await code(paysFor(murat!, hers, home_, String(karl.person["id"])))).toBe("taken");
      expect(await code(priceByHand(murat!, home_, String(co.at.family["id"]), "The board said so", "2027-12-31"))).toBe("taken");
      expect(await code(countAgain(murat!, (await s().row("households", String(household["id"])))!))).toBe("taken");
      expect(await code(outOfHousehold(murat!, (await s().rows("household_people", { where: [{ column: "person_id", op: "eq", value: ruth.person["id"] }] }))[0]!))).toBe("TABLE_FORBIDDEN");
    });

    it("types in a signed sheet, and can't read the account afterwards", async () => {
      const { person } = await addMember(s(), { person: { first_name: "Vera", last_name: "Blum", born_on: "1950-01-01", email: co.mailbox("vera"), language: "en-US", ...home }, member: kind() });
      const now = async () => (await s().row("people", String(person["id"])))!;
      await askToSign(s(), person);
      await co.until(async () => (await co.mails(co.mailbox("vera"))).length > 0, "the mail with the link to sign", 90_000, 1_000);
      await paperMandate(s(), person, { holder: "Vera Blum", iban: IBANS[0], last4: IBANS[0].slice(-4), signedOn: "2027-01-08" });
      expect(yes((await now())["has_mandate"])).toBe(true);
      expect(await code(s().rows("mandates"))).toBe("TABLE_FORBIDDEN");
      // Another account is a new sheet: the one before it ends.
      await paperMandate(s(), await now(), { holder: "Vera Blum", iban: IBANS[2], last4: IBANS[2].slice(-4), signedOn: "2027-01-11" });
      const hers = (await co.rows("mandates")).filter((m) => String(m["payer_id"]) === String(person["id"]));
      expect(hers.map((m) => [m["last4"], m["state"], String(m["id"]) === String(hers.at(-1)!["id"])]).sort()).toEqual([[IBANS[0].slice(-4), "ended", false], [IBANS[2].slice(-4), "active", true]].sort());
      const mine = hers.find((m) => m["state"] === "active")!;
      expect(String((await now())["mandate_id"])).toBe(String(mine["id"]));
    });

    it("confirms a notice, takes it back, and ends a membership only with day and reason", async () => {
      const { person, member } = await addMember(s(), { person: { first_name: "Paul", last_name: "Reich", born_on: "1970-01-01", email: co.mailbox("paul"), sign_in_email: co.mailbox("paul"), language: "en-US", ...home }, member: kind(), departments: [String(co.at.swimming["id"])] });
      const notice = await s().save("notices", { person_id: person["id"], member_id: member["id"], received_on: "2027-01-11", from_whom: "member", last_day: "2027-12-31" });
      expect(await keysOf(b())).toContain(`notice-${String(notice["id"])}`);
      await confirmNotice(b(), notice);
      expect(await memberNow(member)).toMatchObject({ state: "leaving" });
      const place = async () => (await s().rows("department_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] }))[0]!;
      expect([day((await memberNow(member))["leaves_on"]), day((await place())["to_on"])]).toEqual(["2027-12-31", "2027-12-31"]);
      await withdrawNotice(s(), (await s().row("notices", String(notice["id"])))!);
      expect([(await memberNow(member))["state"], day((await place())["to_on"])]).toEqual(["active", null]);
      await intoGroup(s(), await place(), String(co.at.sharks["id"]));
      // Only the board strikes off, and the member hears where the reason stands.
      expect(await code(strike(s(), await memberNow(member), "struck", "2027-01-11", "Two years without a fee"))).not.toBe("taken");
      expect((await memberNow(member))["state"]).toBe("active");
      await strike(b(), await memberNow(member), "struck", "2027-01-11", "Two years without a fee");
      expect(await memberNow(member)).toMatchObject({ state: "struck", left_reason: "Two years without a fee" });
      const mail = await co.until(async () => (await co.mails(co.mailbox("paul"))).find((m) => m.text.includes("has decided to end your membership")), "the board's mail", 90_000, 1_000);
      // Adminium leaves the reason out of the mail; it says where the reason stands, and the link opens it.
      expect(mail.text).not.toContain("Two years without a fee");
      const token = /decision#([A-Za-z0-9_-]{8,})/.exec(mail.text)?.[1];
      const page = await co.visitor("decision", token);
      expect((await page.list(refOf("decision"))).map((r) => r["left_reason"])).toEqual(["Two years without a fee"]);
      // The board thinks better of it: the same membership, and the member hears it.
      expect(canTakeBack(await memberNow(member), "2027-01-11")).toBe(true);
      await takeBack(b(), await memberNow(member));
      expect(await memberNow(member)).toMatchObject({ state: "active", left_reason: null, leaves_on: null, number_seq: member["number_seq"] });
      expect(day((await place())["to_on"])).toBeNull();
      expect((await s().rows("group_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] })).map((g) => [String(g["group_id"]), yes(g["active"])])).toEqual([[String(co.at.sharks["id"]), true]]);
      expect(await page.list(refOf("decision"))).toEqual([]);
      await co.until(async () => (await co.mails(co.mailbox("paul"))).find((m) => m.text.includes("has taken back its decision")), "the mail that it goes on", 90_000, 1_000);
      // Struck again, a second mail goes: one a kind for ever would be silent.
      await strike(b(), await memberNow(member), "struck", "2027-01-11", "Two years without a fee");
      await co.until(async () => (await co.mails(co.mailbox("paul"))).filter((m) => m.text.includes("has decided to end your membership")).length === 2, "the second mail", 90_000, 1_000);
      // Whoever comes back later has a new membership, and the old one stays in the history.
      const again = await comeBack(s(), person, { ...kind(), joined_on: "2027-01-11" }, [String(co.at.swimming["id"])]);
      expect(again["number_seq"]).not.toBe(member["number_seq"]);
      expect((await s().rows("members", { where: [{ column: "person_id", op: "eq", value: person["id"] }] })).map((m) => m["state"]).sort()).toEqual(["active", "struck"]);
    });

    it("sends a parent no promise of a reason, and no link that is the child's", async () => {
      const mother = await addMember(s(), { person: { first_name: "Rita", last_name: "Falk", born_on: "1984-01-01", email: co.mailbox("rita"), sign_in_email: co.mailbox("rita"), language: "en-US", ...home }, member: kind() });
      const child = await addMember(s(), { person: { first_name: "Ben", last_name: "Falk", born_on: "2015-01-01", ...home }, member: { ...kind(), payer_id: mother.person["id"] } });
      const tie = await addGuardian(s(), String(mother.person["id"]), child.person);
      await (await co.member(co.mailbox("rita"))).ask("POST", `guardians/${String(tie["id"])}/prove`, {});
      await checkGuardian(s(), (await s().row("guardian_links", String(tie["id"])))!);
      expect((await co.row("guardian_links", tie["id"]))["state"]).toBe("active");
      await strike(b(), await memberNow(child.member), "struck", "2027-01-11", "Hit the referee");
      const mail = await co.until(async () => (await co.mails(co.mailbox("rita"))).find((m) => m.text.includes("your child")), "the mail to the parent", 90_000, 1_000);
      expect(mail.text).toContain("please ask the office");
      expect(mail.text).not.toMatch(/decision#|Hit the referee/);
    });

    it("writes nothing more to somebody who died", async () => {
      const { person, member } = await addMember(s(), { person: { first_name: "Erna", last_name: "Alt", born_on: "1935-01-01", email: co.mailbox("erna"), ...home }, member: kind(), departments: [String(co.at.football["id"])] });
      const before = (await co.mails(co.mailbox("erna"))).length;
      await died(s(), member, "2027-01-09");
      expect(await memberNow(member)).toMatchObject({ state: "died" });
      expect((await s().row("people", String(person["id"])))!["no_mail_reason"]).toBe("died");
      await co.later(co.now() + 120_000);
      expect(await co.mails(co.mailbox("erna"))).toHaveLength(before);
    });

    it("has a photo answer on the member and on paper, and a no at once", async () => {
      const { person, member } = await addMember(s(), { person: { first_name: "Mats", last_name: "Lund", born_on: "2016-01-01", ...home }, member: kind() });
      await answer(s(), member, "photo_website", true);
      expect(yes((await memberNow(member))["photo_website"])).toBe(true);
      await answer(s(), await memberNow(member), "photo_website", false);
      expect(yes((await memberNow(member))["photo_website"])).toBe(false);
      const [paper] = await s().rows("consents", { where: [{ column: "person_id", op: "eq", value: person["id"] }] });
      expect([paper!["state"], paper!["withdrawn_at"] != null]).toEqual(["withdrawn", true]);
      const uncle = await addMember(s(), { person: { first_name: "Uwe", last_name: "Lund", born_on: "1980-01-01", ...home }, member: kind() });
      expect(await addGuardian(s(), String(uncle.person["id"]), person)).toMatchObject({ state: "waiting" });
    });

    it("shows a certificate to one role only, and never two that count", async () => {
      const port = await co.portOf("child");
      const [somebody] = await port.rows("people");
      expect(Object.keys(somebody!).filter((c) => ["email", "born_on", "street", "phone", "note"].includes(c))).toEqual([]);
      await seenCertificate(port, String(somebody!["id"]), "2021-12-01", "2022-01-10", "2026-12-01");
      await seenCertificate(port, String(somebody!["id"]), "2026-12-15", "2027-01-11", "2031-12-15");
      const notes = await port.rows("certificate_notes");
      expect(notes.filter((n) => n["last_duty_on"] == null).map((n) => [day(n["next_on"]), n["seen_by"]])).toEqual([["2031-12-15", co.staff.child.id]]);
      for (const other of [s(), murat!, await co.portOf("setup")]) expect(await code(other.rows("certificate_notes"))).toBe("TABLE_FORBIDDEN");
      // Board and head see until when a look counts, for a trainer's line, and nothing of the certificate itself.
      for (const other of [b(), await co.portOf("head")]) expect(Object.keys((await other.rows("certificate_notes"))[0]!).filter((c) => ["person_id", "issued_on", "seen_on", "seen_by"].includes(c))).toEqual([]);
      expect(Object.keys((await port.rows("settings"))[0]!)).not.toContain("creditor_iban");
      for (const table of ["members", "households", "bills"]) expect(await code(port.rows(table)), table).toBe("TABLE_FORBIDDEN");
    });

    it("gives the head of a department its own people and nothing of the others", async () => {
      const head = await co.portOf("head");
      const own = await head.rows("department_members");
      expect(own.length).toBeGreaterThan(0);
      expect(own.every((p) => String(p["department_id"]) === String(co.at.swimming["id"]))).toBe(true);
      expect(own.some((p) => "email" in p || "street" in p || "note" in p)).toBe(false);
      for (const table of ["people", "members", "households", "applications", "notices", "bills", "mandates", "consents"]) expect(await code(head.rows(table)), table).toBe("TABLE_FORBIDDEN");
      expect(await code(head.save("departments", { name: "Chess" }))).toBe("TABLE_FORBIDDEN");
      expect(await code(quit(head, own[0]!, "2027-01-31"))).not.toBe("taken");
    });

    it("keeps the settings with whoever answers for them", async () => {
      const row = async () => (await b().rows("settings"))[0]!;
      await change(b(), "settings", await row(), { vote_from_age: 16, guardian_votes: false, color: "#1b2f7a", page_look: "soft", welcome_on: true });
      expect(yes((await row())["voting_said"])).toBe(true);
      expect(await code(change(s(), "settings", await row(), { color: "#000000" }))).toBe("TABLE_FORBIDDEN");
      expect(await code(change(murat!, "settings", await row(), { bank_name: "Volksbank", creditor_iban: IBANS[2] }))).toBe("taken");
      expect(await row()).toMatchObject({ bank_name: "Volksbank", account_changed_by: co.staff.treasurer.id });
      for (const patch of [{ club_name: "Mine" }, { second_look: 0 }, { vote_from_age: 6 }]) expect(await code(change(murat!, "settings", await row(), patch)), JSON.stringify(patch)).not.toBe("taken");
      // Out of what is there already, the book is not made a second time.
      const books = (await murat!.rows("book_years")).length;
      await makeBook(murat!, { bank: "Bank", fees: "Fees", gifts: "Gifts", costs: "Costs" });
      expect([(await murat!.rows("book_years")).length, (await murat!.rows("accounts")).length]).toEqual([books, 2]);
      const chess = await b().save("departments", { name: "Chess", strip: "hoops" });
      await b().save("groups", { department_id: chess["id"], name: "Beginners", born_from: 2010, born_to: 2018 });
      await b().save("department_staff", { department_id: chess["id"], user_id: co.staff.head.id, from_on: today(b()) });
      const closed = await s().save("closures", { from_on: "2027-03-26", to_on: "2027-04-05", reason: "Easter" });
      await change(s(), "closures", closed, { active: false });
    });

    it("takes public holidays over as closed days: none twice, and a training made by hand stays", async () => {
      const ahead = (port: StaffPort) => holidaysAhead(port, "de", today(port));
      expect([hasCalendar(s()), [...(await ahead(s())).keys()]]).toEqual([true, [WHOLE]]);
      const days = (await ahead(b())).get(WHOLE)!;
      const [first, second] = [days.find((d) => d.name === "Karfreitag")!, days.find((d) => d.name === "Ostermontag")!];
      const training = await co.make("trainings", { group_id: (await b().rows("groups"))[0]!["id"], starts_at: `${first.day}T10:00:00.000Z`, ends_at: `${first.day}T11:00:00.000Z` });
      expect([await closeOn(s(), [first]), await closeOn(b(), [first, second])]).toEqual([1, 1]);
      const closed = await s().rows("closures", { where: [{ column: "from_on", op: "in", value: [first.day, second.day] }, { column: "holiday_id", op: "not_null" }], order: "from_on.asc" });
      expect(closed.map((c) => [day(c["from_on"]), day(c["to_on"]), c["reason"], String(c["holiday_id"]), yes(c["active"])])).toEqual([first, second].map((d) => [d.day, d.day, d.name, d.id, true]));
      expect((await b().row("trainings", String(training["id"])))!["state"]).toBe("planned");
      expect(await code(ahead(murat!))).not.toBe("taken");
    });

    it("shows today what waits, and nothing that is done", async () => {
      const [chair, { person }] = [await b().save("offices", { name: "Chair" }), await addMember(s(), { person: { first_name: "Olga", last_name: "Vor", born_on: "1960-01-01", ...home }, member: kind() })];
      const term = await b().save("office_terms", { office_id: chair["id"], person_id: person["id"], from_on: "2025-01-15", to_on: "2027-01-31" });
      const [ben] = [await addMember(s(), { person: { first_name: "Ben", last_name: "Jung", born_on: "2009-01-20", ...home }, member: kind() })];
      const waits = await keysOf(b());
      expect(waits).toEqual(expect.arrayContaining([`term-${String(term["id"])}`, `eighteen-${String(ben.person["id"])}`]));
      await change(b(), "office_terms", term, { to_on: "2029-01-31" });
      await savePerson(s(), ben.person, { ...ben.person, email: co.mailbox("ben") });
      const after = await keysOf(b());
      expect(after.filter((k) => k.startsWith("term-") || k.startsWith("eighteen-"))).toEqual([]);
      // The set-up is done, so nobody is sent there.
      expect(after).not.toContain("setup");
    });

    it("proposes whom nobody needs any more, and lets go only of whom somebody picks", async () => {
      const [gone, going]: Row[][] = [[], []];
      for (const last of ["Eins", "Zwei"]) {
        const { person, member } = await addMember(s(), { person: { first_name: "Alt", last_name: last, born_on: "1960-01-01", ...home }, member: { ...kind(), joined_on: "2015-01-01" } });
        await s().update("members", String(member["id"]), { state: "leaving", leaves_on: "2023-12-31" });
        gone.push(person);
        going.push(member);
      }
      for (const m of going) await left(m);
      const list = await notNeeded(b(), await register(b()));
      const names = list.map((n) => nameOf(n.person));
      expect(names).toEqual(expect.arrayContaining(["Alt Eins", "Alt Zwei"]));
      // Noé left in 2025 and is back; Paul was struck off and is back; nobody who is here is ever on it.
      expect(names.filter((n) => /Castellan|Reich|Klee/.test(n))).toEqual([]);
      await letGo(b(), list.filter((n) => nameOf(n.person) === "Alt Eins"));
      expect((await s().row("people", String(gone[0]!["id"])))!["done_on"]).not.toBeNull();
      expect((await s().row("people", String(gone[1]!["id"])))!["done_on"] ?? null).toBeNull();
      expect((await notNeeded(b(), await register(b()))).map((n) => nameOf(n.person))).not.toContain("Alt Eins");
    });

    // Moves the clock by a day: it stays the last one.
    it("ends a place in a group a day after the last day in the department, and no other place", async () => {
      const { member } = await addMember(s(), { person: { first_name: "Lea", last_name: "Ende", born_on: "1990-01-01", ...home }, member: kind(), departments: [String(co.at.swimming["id"]), String(co.at.football["id"])] });
      const places = await co.rows("department_members").then((all) => all.filter((p) => String(p["member_id"]) === String(member["id"])));
      for (const p of places) await intoGroup(s(), p, String((String(p["department_id"]) === String(co.at.swimming["id"]) ? co.at.sharks : co.at.minis)["id"]));
      const mine = async () => (await co.rows("group_members")).filter((g) => String(g["member_id"]) === String(member["id"])).map((g) => [String(g["group_id"]) === String(co.at.sharks["id"]) ? "sharks" : "minis", yes(g["active"]), day(g["left_on"])]).sort();
      await quit(s(), places.find((p) => String(p["department_id"]) === String(co.at.swimming["id"]))!, "2027-01-11");
      expect(await mine()).toEqual([["minis", true, null], ["sharks", true, null]]);
      // Lena's own port is out by then: read as the server's admin.
      await co.later(co.now() + 2 * DAY + 2 * HOUR);
      await co.until(async () => (await mine()).some(([, on]) => on === false), "the place that ends", 120_000, 2_000);
      expect((await mine()).map(([g, on]) => [g, on])).toEqual([["minis", true], ["sharks", false]]);
      expect((await mine())[1]![2]).toBe("2027-01-13");
    });
  });
