/**
 * The members' page on a real Adminium, in browsers of their own: a family joins, a bill is paid by its link, a parent acts for
 * a child, an account changes and is stopped, somebody leaves. Whoever joins, pays or leaves goes through the port and the steps
 * the screens use, signed in by the link in their mail; the office does only the office's part, through its own port.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { answerPhoto, photosOf } from "../data/public/photos.ts";
import { refOf } from "../data/public/doors.ts";
import { help, putDown, readHelping } from "../data/public/hours.ts";
import { apply, draftPrice, emptyDraft, nobody, payFaults, whoFaults, type Draft } from "../data/public/join.ts";
import { lastDay, noticeRule } from "../data/notice.ts";
import { giveNotice, lastDayOf, noticeOf } from "../data/public/leave.ts";
import { livePublic } from "../data/public/live.ts";
import { idOfMeeting, readInvitations } from "../data/public/meeting.ts";
import { activeMandate, first, payingOf, readOwing, referenceOf, useAccount } from "../data/public/owe.ts";
import { cameOfAge, keyOf, readFamily, today, type Family } from "../data/public/people.ts";
import { asksForCode, isRefusal, isSignedOut, isTooOften, type PublicPort } from "../data/public/port.ts";
import { readPrices } from "../data/public/prices.ts";
import { cantCome, readTrainings, sayCantCome } from "../data/public/training.ts";
import { num, yes } from "../data/rows.ts";
import { dueAfterNotice } from "../sepa/index.ts";
import { newKey } from "../staff/port.ts";
import { call, invite } from "../staff/ports/meetings.ts";
import { announce, preview, readyForLook, saveRun } from "../staff/ports/money.ts";
import { accept, addHousehold } from "../staff/ports/office.ts";
import { clubOn, IBANS, MINUTE, ok, why, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

/** The link that signs somebody in, and the shorter one that opens one row. */
const [SIGN_IN, OF_A_ROW] = [/#([A-Za-z0-9_-]{20,})/, /#([A-Za-z0-9_-]{16})\b/];
/** Adminium sends one address three sign-in mails in fifteen minutes. */
const [MAILS, WITHIN] = [3, 16 * MINUTE];
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "member", { online: true, staff: ["board", "treasurer", "secretary"] });
    const link = async (table: string, id: unknown) => String((await co.row(table, id))["link_token"]);
    const refused = (work: Promise<unknown>) => work.then(() => null, (error: unknown) => error as { code?: string; status?: number });
    /** The office at its desk: who has been away is signed in again. */
    const seen = new Map<string, number>();
    const desk = async (who: "board" | "treasurer" | "secretary") => {
      if (co.now() - (seen.get(who) ?? opened) > 20 * MINUTE) await co.again(who);
      seen.set(who, co.now());
      return co.portOf(who);
    };
    const asked = new Map<string, number[]>();
    const signIn = async (page: PublicPort, who: string): Promise<void> => {
      const mail = co.mailbox(who);
      const lately = (asked.get(who) ?? []).filter((at) => at > co.now() - WITHIN);
      if (lately.length >= MAILS) await co.later(lately.at(-MAILS)! + WITHIN);
      const before = (await co.mails(mail)).length;
      // Every browser of this bench is one visitor to Adminium, and that one may ask so many times an hour.
      await page.sendLink(mail, "en-US").catch(async (error: unknown) => {
        if (!isTooOften(error)) throw error;
        await co.later(co.now() + 61 * MINUTE);
        await page.sendLink(mail, "en-US");
      });
      asked.set(who, [...lately, co.now()]);
      const came = await co.until(async () => (await co.mails(mail)).slice(before).find((m) => SIGN_IN.test(m.text)), `the sign-in mail for ${who}`, 60_000, 250);
      expect(await page.openSignIn(SIGN_IN.exec(came.text)![1]!)).toBe(true);
      expect(page.holds("customer")).toBe(true);
    };
    const as = (who: string, run: (page: PublicPort) => Promise<void>) =>
      co.inBrowser(async (page) => {
        await signIn(page, who);
        await run(page);
      });
    /** The page of somebody who rehearses paying: their keys and their link decide what they may do, as for everybody. */
    const rehearsed = async (run: (page: PublicPort) => Promise<void>): Promise<void> => {
      const tab = new Map<string, string>();
      const store = { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) };
      vi.stubGlobal("window", { sessionStorage: store, localStorage: store, location: new URL(co.base) });
      try {
        const { customer, ...publicKeys } = co.keys();
        const fetchImpl: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), ...co.root.sessionHeaders(init?.method ?? "GET"), origin: co.base } });
        await run((await livePublic({ baseUrl: co.base, publishableKey: customer!, publicKeys }, { fetchImpl }))!);
      } finally {
        vi.unstubAllGlobals();
      }
    };
    /** The office ties a parent to a child, and has checked the two. */
    const tie = async (parent: Row, child: Row) => (await desk("secretary")).save("guardian_links", { guardian_id: parent["id"], person_id: child["id"] });
    const checked = async (one: Row) => (await desk("secretary")).update("guardian_links", String(one["id"]), { office_confirmed_at: co.iso(co.now()), state: "active" });
    const named = (family: Family | null, first: string) => family!.people.find((p) => p.first === first)!;
    const the = {} as Record<"rosa" | "ivo" | "lia" | "otto", { person: Row; member: Row }>;
    let [ties, bill, opened]: [Row[], Row, number] = [[], {}, 0];

    beforeAll(async () => {
      opened = co.now();
      // Parents who live apart, and their child with one of them; and somebody who pays by transfer.
      the.rosa = await co.join("Rosa", "Falk", "1985-02-03", { mail: "rosa" });
      the.ivo = await co.join("Ivo", "Maier", "1983-05-06", { mail: "ivo" });
      the.lia = await co.join("Lia", "Falk", "2017-07-08", { member: { payer_id: the.rosa.person["id"] } });
      the.otto = await co.join("Otto", "Kern", "1950-09-10", { mail: "otto" });
      await co.mandate(the.rosa.person);
      for (const m of [the.rosa, the.lia]) {
        const place = await co.make("department_members", { department_id: co.at.swimming["id"], member_id: m.member["id"], from_on: "2024-01-01" });
        if (m === the.lia) await co.make("group_members", { group_id: co.at.dolphins["id"], department_member_id: place["id"] });
      }
      await co.make("trainings", { group_id: co.at.dolphins["id"], starts_at: "2027-01-13T16:00:00Z", ends_at: "2027-01-13T17:00:00Z", place: "Pool" });
      await co.make("trainings", { group_id: co.at.sharks["id"], starts_at: "2027-01-13T18:00:00Z", ends_at: "2027-01-13T19:00:00Z", place: "Pool" });
      ties = [await tie(the.rosa.person, the.lia.person), await tie(the.ivo.person, the.lia.person)];
    }, 300_000);

    it("joins as a family with one payer, who is no member and allows the debit", async () => {
      const mia = { ...nobody("a", "Novak"), first: "Mia", born: "8.7.2018", departments: [String(co.at.swimming["id"])] };
      mia.photos = { photo_website: true, photo_press: false, photo_social: null };
      const ben = { ...nobody("b", "Novak"), first: "Ben", born: "1.2.2015" };
      let draft: Draft = { ...emptyDraft(), who: "several", people: [mia, ben], me: { first: "Jan", last: "Novak", street: "Bachweg 2", zip: "12345", town: "Ahornfeld", email: co.mailbox("jan"), phone: "" } };
      await co.inBrowser(async (page) => {
        const day = today(page);
        // Nothing is ticked for them: without the parent's own word there is no next step.
        expect(whoFaults(draft, day)).toEqual({ promise: "promise" });
        draft = { ...draft, promisedAt: co.iso(page.now()) };
        expect(whoFaults(draft, day)).toEqual({});
        const price = draftPrice(await readPrices(page), draft, day)!;
        expect(price.year).toBeGreaterThan(0);
        expect(Object.keys(payFaults({ ...draft, way: "debit", iban: IBANS[1], holder: "Jan Novak" }, day))).toEqual(["mandate"]);
        draft = { ...draft, way: "debit", iban: IBANS[1].replace(/(.{4})/g, "$1 ").toLowerCase(), holder: "Jan Novak", mandateAt: co.iso(page.now()) };
        expect(payFaults(draft, day)).toEqual({});
        // Pressed twice for one answer that got lost: one application.
        const key = newKey();
        const made = await apply(page, draft, "en-US", key);
        await apply(page, draft, "en-US", key);
        expect(JSON.stringify(made)).not.toContain(IBANS[1]);
        expect(await page.rows("join").catch(() => [])).toEqual([]);
      });
      const [application, ...more] = (await co.rows("applications")).filter((a) => a["email"] === co.mailbox("jan"));
      expect([more.length, application!["payer_is"], application!["iban"], yes(application!["mandate_wanted"])]).toEqual([0, "applicant", IBANS[1], true]);
      expect(application!["payer_promise_at"]).not.toBeNull();

      const office = await desk("secretary");
      const { people, members } = await accept(office, (await office.row("applications", String(application!["id"])))!, String(co.at.active["id"]));
      expect(people.map((p) => p["first_name"]).sort()).toEqual(["Ben", "Mia"]);
      const [mandate] = (await co.rows("mandates")).filter((m) => String(m["application_id"]) === String(application!["id"]));
      const jan = await co.row("people", mandate!["payer_id"]);
      expect((await co.rows("people")).filter((p) => p["last_name"] === "Novak" && p["first_name"] === "Jan"), "the parent once").toHaveLength(1);
      expect([jan["sign_in_email"], String(jan["mandate_id"]), mandate!["last4"]]).toEqual([co.mailbox("jan"), String(mandate!["id"]), IBANS[1].slice(-4)]);
      expect(members.map((m) => String(m["number_seq"])).every((n) => Number(n) > 0)).toBe(true);
      // Taking them in names the parent of each child; whether that is so the office still has to look.
      const children = (await co.rows("guardian_links")).filter((l) => String(l["guardian_id"]) === String(jan["id"]));
      expect(children.map((l) => [String(l["person_id"]), l["state"]]).sort()).toEqual(people.map((p) => [String(p["id"]), "waiting"]).sort());
      await as("jan", async (page) => {
        const before = await readFamily(page);
        expect([before!.self, before!.people.length, before!.waiting.length]).toEqual([null, 0, 2]);
        // The parent proves the mailbox, then the office checks the two: neither is enough alone.
        expect(isRefusal(await refused(page.prove(String(ties[0]!["id"]))))).toBe(true);
        for (const l of before!.waiting) await page.prove(l.id);
        expect((await readFamily(page))!.people).toEqual([]);
        for (const c of children) await checked(c);
        const family = await readFamily(page);
        expect(family!.people.map((p) => p.first).sort()).toEqual(["Ben", "Mia"]);
        expect(named(family, "Mia").departments.map((d) => d["name"])).toEqual(["Swimming"]);
        const owing = await readOwing(page);
        expect([owing.bills.length, owing.mandate?.["last4"]]).toEqual([0, IBANS[1].slice(-4)]);
      });
    });

    it("shows a bill by its link without a name, and is paid there", async () => {
      const [murat, petra] = [await desk("treasurer"), await desk("board")];
      await addHousehold(await desk("secretary"), "Falk", String(the.rosa.person["id"]), [{ id: String(the.rosa.person["id"]), as: "adult" }, { id: String(the.lia.person["id"]), as: "child" }]);
      const days = { title: "First half", term: "2027-H1", dueOn: dueAfterNotice(today(murat)) };
      const result = await preview(murat, days);
      expect(result.problems).toEqual([]);
      const run = await saveRun(murat, days, result);
      await readyForLook(murat, String(run["id"]));
      await announce(petra, String(run["id"]));
      expect(await co.find("bills", (b) => String(b["payer_id"]) === String(the.otto.person["id"]))).toMatchObject({ state: "announced", way: "transfer" });
      // Only a bill somebody made while they rehearse can be paid in test mode: one more, in a run of its own.
      const extra = await co.make("fee_runs", { title: "Club shirts", term: "2027", due_on: days.dueOn, file_from: days.dueOn, file_until: days.dueOn, payers_wanted: 1, wanted: "25.00" });
      const part = await co.make("fee_run_parts", { run_id: extra["id"], part_no: 1 });
      bill = await co.make("bills", { part_id: part["id"], payer_id: the.otto.person["id"], way: "transfer", due_on: days.dueOn }, { dues: [{ member_id: the.otto.member["id"], text: "Club shirt", amount: "25.00" }] });
      await co.set("fee_runs", extra["id"], { state: "checked" });
      await announce(petra, String(extra["id"]));
      const id = String(bill["id"]);
      const token = await link("bills", id);
      await rehearsed(async (page) => {
        expect(await page.open("bill", token)).toBe(true);
        const [seen] = await page.rows("bill");
        expect([String(seen!["id"]), num(seen!["balance"]), seen!["way"]]).toEqual([id, num(bill["balance"]), "transfer"]);
        expect(JSON.stringify([seen, await page.rows("bill_club")])).not.toMatch(/Otto|Kern/);
        // The link of a bill opens the bill, and nobody's own page.
        expect(page.holds("customer")).toBe(false);
        expect(isSignedOut(await refused(page.rows("me")))).toBe(true);
        expect([await page.canPay(), await payingOf(page, "bill", id)]).toEqual([true, "none"]);
        expect(await page.pay("bill", id)).toContain("/pay/");
        const at = await co.checkout("bill", refOf("bill"), id, token);
        ok(await at.finish("succeeds"));
        await co.until(async () => (yes((await page.rows("bill"))[0]!["is_paid"]) ? true : null), "the bill is paid", 60_000);
        expect(await payingOf(page, "bill", id)).toBe("paid");
      });
      await as("otto", async (page) => {
        const { bills } = await readOwing(page);
        expect(bills.map((b) => [b.standing, b.open, b.paidOn, b.lines.map((l) => l["text"])])).toEqual(expect.arrayContaining([["paid", 0, today(page), ["Club shirt"]], ["transfer", 60, null, ["Base fee: Otto"]]]));
        expect(first(bills)!.standing).toBe("transfer");
        expect(bills.every((b) => /^B-\d+$/.test(referenceOf(b.row)))).toBe(true);
      });
      await co.inBrowser(async (page) => expect(await page.open("bill", `${token.slice(0, -4)}AAAA`)).toBe(false));
    });

    it("says that a child can't come, as a checked parent; the other parent reads it, a stranger nothing", async () => {
      await as("rosa", async (page) => {
        const before = await readFamily(page);
        expect([before!.people.map((p) => p.first), before!.waiting.map((w) => [w.proved, w.checked])]).toEqual([["Rosa"], [[false, false]]]);
        const own = String(ties[0]!["id"]);
        await page.prove(own);
        expect((await readFamily(page))!.people).toHaveLength(1);
        await checked(ties[0]!);
        const family = await readFamily(page);
        const lia = named(family, "Lia");
        expect(lia.departments.map((d) => d["name"])).toEqual(["Swimming"]);
        // Only what Lia is in; the group next to it is nobody's here.
        const [training, ...more] = await readTrainings(page, family!.people);
        expect([training!.group, training!.who.first, cantCome(training!), more.length]).toEqual(["Dolphins", "Lia", false, 0]);
        await sayCantCome(page, training!);
        await sayCantCome(page, training!);
        expect(cantCome((await readTrainings(page, family!.people))[0]!)).toBe(true);
        // A yes for the club's website, and taken back.
        await answerPhoto(page, lia, "photo_website", true);
        expect(photosOf(named(await readFamily(page), "Lia"))).toEqual({ photo_website: true, photo_press: false, photo_social: false });
        await answerPhoto(page, lia, "photo_website", false);
        expect((await page.rows("consents", { child: lia.child })).map((c) => [c["purpose"], c["state"]])).toEqual([["photo_website", "withdrawn"]]);
      });
      const marks = await co.rows("attendance");
      expect(marks.map((m) => [m["mark"], String(m["guardian_id"])])).toEqual([["excused", String(the.rosa.person["id"])]]);
      await as("ivo", async (page) => {
        await page.prove(String(ties[1]!["id"]));
        await checked(ties[1]!);
        const family = await readFamily(page);
        expect(family!.people.map((p) => p.first)).toEqual(["Ivo", "Lia"]);
        expect(cantCome((await readTrainings(page, family!.people))[0]!)).toBe(true);
        // Parents who live apart: the child is there for both, the other parent's bills and address are not.
        expect((await readOwing(page)).bills.flatMap((b) => b.lines).filter((l) => String(l["member_id"]) === String(the.lia.member["id"]))).toEqual([]);
        expect(JSON.stringify([await page.rows("me"), await page.family()])).not.toMatch(/Rosa|rosa\./);
      });
      await as("otto", async (page) => {
        expect((await refused(page.rows("members", { child: String(the.lia.person["id"]) })))?.status ?? 0).toBeGreaterThanOrEqual(400);
        expect((await readFamily(page))!.people.map((p) => p.first)).toEqual(["Otto"]);
      });
      await co.inBrowser(async (page) => {
        for (const door of ["me", "members", "bills", "trainings", "marks", "notices"] as const) expect(isSignedOut(await refused(page.rows(door))), door).toBe(true);
      });
    });

    it("pays from another account, tells the old address, and stops it from there", async () => {
      let made = "";
      await as("rosa", async (page) => {
        const family = await readFamily(page);
        const before = await readOwing(page);
        const account = { iban: "at61 1904 3002 3457 3201", holder: "Greta Falk", tick: true };
        // The line broke between the two saves: the second press writes no second mandate.
        made = await useAccount(page, String(family!.me["id"]), account, null, (id) => (made = id));
        expect(await useAccount(page, String(family!.me["id"]), account, made, () => expect.fail("a second mandate"))).toBe(made);
        const after = await readOwing(page);
        expect([before.mandate!["last4"] !== "3201", after.mandate!["last4"], String(after.mandate!["id"])]).toEqual([true, "3201", made]);
        expect(JSON.stringify(await page.rows("mandates"))).not.toMatch(/AT61|Greta/);
        expect((await co.rows("mandates")).filter((m) => String(m["payer_id"]) === String(the.rosa.person["id"]) && m["state"] === "active")).toHaveLength(1);
      });
      // Held back for two minutes: whoever types twice is told once.
      await co.later(co.now() + 3 * MINUTE);
      const mail = await co.until(async () => (await co.mails(co.mailbox("rosa"))).find((m) => /3201/.test(m.text)), "the mail about the account", 90_000);
      expect(mail.text).toMatch(OF_A_ROW);
      await co.inBrowser(async (page) => {
        expect(await page.open("mandate", OF_A_ROW.exec(mail.text)![1]!)).toBe(true);
        const [seen] = await page.rows("mandate");
        expect([String(seen!["id"]), JSON.stringify(seen).includes("AT61")]).toEqual([made, false]);
        await page.change("mandate", made, { state: "ended" });
        expect(isRefusal(await refused(page.change("mandate", made, { state: "active" })))).toBe(true);
      });
      await as("rosa", async (page) => {
        const [me] = await page.rows("me");
        expect(activeMandate(me, await page.rows("mandates"))).toBeNull();
      });
    });

    it("helps at a feast and puts hours down, which count only once somebody has looked", async () => {
      await co.make("fee_rules", { code: "hour", name: "Hour not helped", for_what: "hours", every: "year", amount: "12.00", minutes_owed: 300, from_on: "2026-01-01" });
      const duty = await co.make("duties", { title: "Cake stand", day: "2027-01-30", people_wanted: 2, open: true });
      await as("otto", async (page) => {
        const { people } = (await readFamily(page))!;
        const before = await readHelping(page, people);
        expect([before.hour, before.duties.map((d) => [d.id, d.left])]).toEqual([1200, [[String(duty["id"]), 2]]]);
        await help(page, people[0]!, String(duty["id"]));
        await help(page, people[0]!, String(duty["id"]));
        await putDown(page, people[0]!, { what: "Cleaned the boats", day: today(page), minutes: 90, department: null });
        const after = await readHelping(page, people);
        expect(after.duties.map((d) => [d.left, d.coming])).toEqual([[1, [keyOf(people[0]!)]]]);
        expect(after.people.map((p) => [p.done, p.rows.map((r) => [r["state"], num(r["minutes"])])])).toEqual([[0, [["noted", 90]]]]);
      });
    });

    it("reads the invitation to a meeting", async () => {
      await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false });
      const office = await desk("secretary");
      const meeting = await call(office, { title: "General meeting 2027", starts_at: "2027-02-19T18:00:00Z", place: "Club house" }, [{ title: "Report of the board" }, { title: "Fees from 2028" }]);
      await invite(office, String(meeting["id"]));
      await as("otto", async (page) => {
        const [one] = await readInvitations(page, (await readFamily(page))!.people);
        expect([idOfMeeting(one!), one!.meeting["title"]]).toEqual([String(meeting["id"]), "General meeting 2027"]);
        expect([one!.agenda.map((a) => a["title"]), one!.invited.length]).toEqual([["Report of the board", "Fees from 2028"], 1]);
      });
      // A stranger to the club's lists is asked to sign in, and told of no meeting.
      await co.inBrowser(async (page) => expect(isSignedOut(await refused(page.rows("meetings")))).toBe(true));
    });

    it("gives notice and reads the last day, for oneself and for a child", async () => {
      await as("rosa", async (page) => {
        const family = await readFamily(page);
        const { day } = lastDay(today(page), noticeRule(page.company()));
        expect(day).toBe("2027-12-31");
        const [rosa, lia] = [named(family, "Rosa"), named(family, "Lia")];
        for (const one of [rosa, lia]) {
          expect(await noticeOf(page, one)).toBeNull();
          const given = await giveNotice(page, one, day);
          expect([lastDayOf(given), String((await giveNotice(page, one, day))["id"])]).toEqual([day, String(given["id"])]);
        }
      });
      const rows = await co.rows("notices");
      expect(rows.map((n) => [n["from_whom"], n["state"], String(n["last_day"]).slice(0, 10)]).sort()).toEqual([["guardian", "new", "2027-12-31"], ["member", "new", "2027-12-31"]]);
      const told = async () => new Set((await co.told("leaving_received")).map((m) => String(m["person_id"])));
      // Lia's notice is told to both parents, wherever they live.
      await co.until(async () => ((await told()).has(String(the.ivo.person["id"])) && (await told()).has(String(the.rosa.person["id"])) ? true : null), "the parents are told that it came in", 90_000, 1_000);
      // The office confirms; the membership goes on until its last day.
      const office = await desk("secretary");
      const hers = rows.find((n) => n["from_whom"] === "member")!;
      await office.update("notices", String(hers["id"]), { state: "confirmed" });
      await office.update("members", String(hers["member_id"]), { state: "leaving", leaves_on: String(hers["last_day"]).slice(0, 10) });
      await as("rosa", async (page) => {
        const family = await readFamily(page);
        const rosa = named(family, "Rosa");
        expect([(await noticeOf(page, rosa))!["state"], rosa.member["state"], String(rosa.member["leaves_on"]).slice(0, 10)]).toEqual(["confirmed", "leaving", "2027-12-31"]);
      });
    });

    it("keeps whoever signed in when the tab is loaded again, and forgets them when they sign out", async () => {
      await co.inBrowser(async (page) => {
        await signIn(page, "ivo");
        const load = async () => (await livePublic({ baseUrl: co.base, publishableKey: co.keys()["customer"]! }, { fetchImpl: (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), origin: co.base } }) }))!;
        const again = await load();
        expect([again.holds("customer"), (await readFamily(again))!.people.map((p) => p.first)]).toEqual([true, ["Ivo", "Lia"]]);
        await again.signOut();
        expect((await load()).holds("customer")).toBe(false);
      });
    });

    it("ends after half an hour and says so; what a stranger may read is still there", async () => {
      await co.inBrowser(async (page) => {
        await signIn(page, "otto");
        await co.later(co.now() + 31 * MINUTE);
        expect(isSignedOut(await refused(readFamily(page)))).toBe(true);
        expect(page.holds("customer")).toBe(false);
        expect((await readPrices(page)).departments.length).toBeGreaterThan(0);
      });
    });

    it("lets a parent's page end when the child comes of age and has not said that it may go on", async () => {
      const kim = await co.join("Kim", "Falk", "2009-01-13", { mail: "kim" });
      const nele = await co.join("Nele", "Falk", "2009-01-13", { mail: "nele" });
      const both = [await tie(the.ivo.person, kim.person), await tie(the.ivo.person, nele.person)];
      await as("ivo", async (page) => {
        for (const one of both) await page.prove(String(one["id"])).catch((error: unknown) => (asksForCode(error) ? expect.fail("a code, minutes after signing in") : Promise.reject(error as Error)));
        for (const one of both) await checked(one);
        expect((await readFamily(page))!.people.map((p) => p.first).sort()).toEqual(["Ivo", "Kim", "Lia", "Nele"]);
      });
      await co.later(Date.parse("2027-01-13T08:40:00Z"));
      await as("kim", async (page) => {
        const family = await readFamily(page);
        expect(cameOfAge(family!.me, today(page))).toBe("2027-01-13");
        const [parent] = family!.parents;
        expect(parent).toMatchObject({ ended: false, name: "Ivo Maier" });
        await page.accept(parent!.id);
      });
      // Adminium looks once an hour: it asks on the birthday, and a day later it ends what nobody said yes to.
      await co.later(Date.parse("2027-01-13T10:21:00Z"));
      await co.until(async () => ((await co.row("guardian_links", both[1]!["id"]))["of_age_asked_at"] !== null ? true : null), "Nele is asked", 90_000, 1_000);
      await co.later(Date.parse("2027-01-14T12:21:00Z"));
      await as("ivo", async (page) => {
        await co.until(async () => ((await page.family()).children.some((l) => l.name.startsWith("Nele") && l.reaches) ? null : true), "the link that ran out", 60_000, 2_000);
        expect((await readFamily(page))!.people.map((p) => p.first).sort()).toEqual(["Ivo", "Kim", "Lia"]);
      });
    });
  });
