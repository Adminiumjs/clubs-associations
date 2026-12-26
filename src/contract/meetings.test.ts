/**
 * The general meeting on a real Adminium, through the ports the pages use: the board answers who votes, the secretary calls,
 * two phones stand at the door, the hall counts, and the minutes are locked. A member reads what is theirs, and no more.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { idOfMeeting, readInvitations } from "../data/public/meeting.ts";
import { readFamily } from "../data/public/people.ts";
import type { PublicPort } from "../data/public/port.ts";
import { num, str, yes } from "../data/rows.ts";
import { formatFor } from "../i18n/format.ts";
import { deskOf, type Desk } from "../screens/meetings/desk.ts";
import { comes, freeProxy, gives, leaves, parentComes, votesHere, type Seat } from "../screens/meetings/logic/door.ts";
import { toText, withNote, wordingText } from "../screens/meetings/logic/sheet.ts";
import { write, writeNext, type Written } from "../screens/meetings/logic/write.ts";
import type { StaffPort } from "../staff/port.ts";
import {
  agendaOf, Already, begin, bringUpToDate, call, changedSince, close, correct, evening, everybody, inForce, invite, keepDraft, lettersOf, lock, minutesOf, missingIn, motionsOf, move, nextSheet, planOf, posted, proofsOf, rulesOf, saveItem, startMinutes,
  takeMotion, takesOffice, toldId, TooMany, traceOf, voteByHand, writeResult, type Typed,
} from "../staff/ports/meetings.ts";
import { checkGuardian, addGuardian } from "../staff/ports/office.ts";
import { clubOn, DAY, HOUR, MINUTE, ok, why, ZONE, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const said = (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: { code?: string; why?: string }) => e.why ?? e.code ?? String(e));
const is = (column: string, value: unknown) => ({ where: [{ column, op: "eq" as const, value }] });
/** The words of the pages are their own business: here a key and its values say enough. */
const words = { t: ((key: string, v: Row = {}) => [key, ...Object.values(v)].join(" ")) as never, list: (x: readonly string[]) => x.join(", "), gap: " " };

/** As long as a whole part of the statutes: nothing of it is cut on its way. */
const [OLD, NEW] = ["four", "five"].map((n) => Array.from({ length: 60 }, (_, i) => `(${String(i + 1)}) The board has ${n} people, elected by the meeting for two years; "until" & <after> that they stay.`).join("\n")) as [string, string];
/** What a mail says, without the marks and breaks of its lines. */
const wordsOf = (text: string): string => text.replace(/^\s*>\s?/gm, "").replace(/\s+/g, " ");

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "meetings", { staff: ["board", "secretary", "trainer"] });
    const w = { ...words, f: formatFor("en-US", ZONE, "EUR") };
    /** Signed in again after a move of the clock, as anybody is who comes back the next day. */
    const as = async (who: "board" | "secretary" | "trainer"): Promise<StaffPort> => {
      await co.again(who);
      return co.portOf(who);
    };
    const m: Record<string, { person: Row; member: Row }> = {};
    let [lena, petra]: StaffPort[] = [];
    let meeting = "";
    let office: Row = {};
    /** The mails about the meeting in the post box of one of them. */
    const told = async (who: string) => (await co.mails(co.mailbox(who))).filter((x) => x.subject.includes("General meeting 2027"));
    const items = () => agendaOf(lena!, meeting);
    const item = async (title: string): Promise<Row> => (await items()).find((i) => i["title"] === title)!;
    const list = () => lena!.rows("meeting_people", is("meeting_id", meeting));
    const rowOf = async (who: string): Promise<Row> => (await list()).find((r) => String(r["member_id"]) === String(m[who]!.member["id"]))!;
    const typed = async (title: string, yes_: number, no: number, abstained: number, more: Partial<Typed> = {}): Promise<Typed> => { const i = await item(title); return { item: i, question: String(i["question"] ?? title), yes: yes_, no, abstained, needs: (str(i["needs"]) ?? "simple") as Typed["needs"], ...more }; };

    beforeAll(async () => {
      m["petra"] = await co.join("Petra", "Winkler", "1980-03-01", { mail: "petra" });
      m["lena"] = await co.join("Lena", "Hoffmann", "1985-03-01", { mail: "lena" });
      m["nils"] = await co.join("Nils", "Roth", "1990-03-01", { mail: "nils" });
      m["karim"] = await co.join("Karim", "Haddad", "1988-03-01", { mail: "karim" });
      m["dirk"] = await co.join("Dirk", "Naumann", "1950-03-01");
      m["selin"] = await co.join("Selin", "Brandt", "1984-03-01", { mail: "selin" });
      m["mila"] = await co.join("Mila", "Brandt", "2016-03-01");
      m["emil"] = await co.join("Emil", "Brandt", "2018-03-01");
      m["otis"] = await co.join("Otis", "Allein", "2015-03-01");
      const honorary = await co.make("member_kinds", { name: "Honorary", pays: false });
      const friend = await co.make("member_kinds", { name: "Friend", votes: false });
      m["hermann"] = await co.join("Hermann", "Stolz", "1940-03-01", { mail: "hermann", member: { kind_id: honorary["id"] } });
      m["sara"] = await co.join("Sara", "Lind", "1979-03-01", { mail: "sara", member: { kind_id: friend["id"] } });
      // Sixteen between the invitation and the meeting; and somebody who will be gone by then.
      m["jonas"] = await co.join("Jonas", "Klee", "2011-02-15", { mail: "jonas" });
      m["gone"] = await co.join("Greta", "Fort", "1970-03-01", { mail: "greta" });
      await co.set("members", m["gone"]!.member["id"], { state: "leaving", leaves_on: "2027-01-31" });
      office = await co.make("offices", { name: "Treasurer" });
      await co.make("office_terms", { office_id: office["id"], person_id: m["dirk"]!.person["id"], from_on: "2024-01-01" });
      await co.set("settings", co.at.settings["id"], { motion_days: 7, proxies_most: 1 });
      [lena, petra] = [await co.portOf("secretary"), await co.portOf("board")];
      // The mother says so herself, and the office has checked it.
      const ties = [await addGuardian(lena, String(m["selin"]!.person["id"]), m["mila"]!.person), await addGuardian(lena, String(m["selin"]!.person["id"]), m["emil"]!.person)];
      const mother = await co.member(co.mailbox("selin"));
      for (const tie of ties) {
        ok(await mother.ask("POST", `guardians/${String(tie["id"])}/prove`, {}));
        await checkGuardian(lena, (await lena.row("guardian_links", String(tie["id"])))!);
      }
    });

    it("calls nobody before the board has said who votes, and never too late", async () => {
      const made = await call(lena!, { title: "General meeting 2027", starts_at: "2027-02-19T18:00:00.000Z", place: "Club house", way: "both", how_to_join: "Ask at the desk" }, [
        { title: "Report", kind: "report" },
        { title: "Discharge", kind: "decision", question: "Shall the board be discharged?" },
        { title: "Treasurer", kind: "election", office_id: office["id"], until_on: "2029-03-31" },
        { title: "Statutes", kind: "statutes", needs: "three_quarters" },
      ]);
      meeting = String(made["id"]);
      expect(await said(invite(lena!, meeting))).toBe("voting");
      // The secretary reads the rules; the board makes them.
      const club = (await lena!.rows("settings"))[0]!;
      expect(await said(lena!.update("settings", String(club["id"]), { vote_from_age: 14 }))).not.toBe("taken");
      await petra!.update("settings", String(club["id"]), { vote_from_age: 16, guardian_votes: true });
      expect(await said(invite(lena!, meeting))).toBe("missing");
      const [open] = missingIn(await items());
      // The new wording alone is not enough: whoever is asked reads what stands there today as well.
      await saveItem(lena!, meeting, open!, { text: `New:\n> ${NEW}` });
      expect(await said(invite(lena!, meeting))).toBe("missing");
      await saveItem(lena!, meeting, open!, { text: wordingText({ old: OLD, new: NEW }, { today: "Today:", proposed: "New:" }) });
      const rules = await rulesOf(lena!);
      const plan = planOf(await everybody(lena!, rules), rules, "2027-02-19", "2027-01-11", lena!);
      // Whole days, and a letter three days on its way: 19 Feb less 14 clear days is 4 Feb; a letter goes out on 1 Feb.
      expect([plan.last.mail, plan.last.post, plan.last.last, plan.motions, plan.move]).toEqual(["2027-02-04", "2027-02-01", "2027-02-01", "2027-02-11", null]);
      expect([plan.list.length, plan.votes]).toEqual([12, 11]);
      expect(await said(move(lena!, rules, (await lena!.row("meetings", meeting))!, { starts_at: "2027-01-15T18:00:00.000Z" }))).toBe("taken");
      expect(await said(invite(lena!, meeting))).toBe("late");
      expect(await list()).toEqual([]);
      await move(lena!, rules, (await lena!.row("meetings", meeting))!, { starts_at: "2027-02-19T18:00:00.000Z" });
    });

    it("tells everybody who belongs there, each in the way they can be told, and keeps the proof", async () => {
      // Two press it at once: one list, one mail each.
      await Promise.all([invite(lena!, meeting), invite(petra!, meeting)]);
      expect(await lena!.row("meetings", meeting)).toMatchObject({ state: "invited", invited: 12 });
      expect(String((await lena!.row("meetings", meeting))!["invite_by"]).slice(0, 10)).toBe("2027-02-01");
      const how = async (who: string) => { const r = await rowOf(who); return [r["invited_how"], toldId(r) === String(m[who]!.person["id"]) ? "self" : toldId(r) === String(m["selin"]!.person["id"]) ? "selin" : "?", yes(r["has_vote"]), r["no_vote_why"] ?? null]; };
      expect(Object.fromEntries(await Promise.all(["petra", "dirk", "mila", "otis", "hermann", "sara", "jonas"].map(async (who) => [who, await how(who)] as const)))).toEqual({
        petra: ["mail", "self", true, null], dirk: ["post", "self", true, null], mila: ["mail", "selin", true, null], otis: ["post", "self", true, null], hermann: ["mail", "self", true, null], sara: ["mail", "self", false, "kind"], jonas: ["mail", "self", true, null],
      });
      expect((await list()).some((r) => String(r["member_id"]) === String(m["gone"]!.member["id"]))).toBe(false);
      // One mail to a mother of two, none to somebody who is gone by then.
      const mailed = await co.until(async () => { const p = await proofsOf(lena!, meeting); return p.size === 8 && [...p.values()].every((x) => x.state === "sent" && x.at !== null) ? p : null; }, "eight invitations are sent", 120_000, 1_000);
      expect([...mailed.keys()].sort()).toEqual(["petra", "lena", "nils", "karim", "selin", "hermann", "sara", "jonas"].map((k) => String(m[k]!.person["id"])).sort());
      // What the list says is so: whoever reads "sent" there finds the mail in the post box.
      expect([(await told("selin")).length, (await told("greta")).length]).toEqual([1, 0]);
      // Every word that is decided on stands in the mail itself, whoever it goes to; a parent's says for whom it is.
      const invitations = Object.fromEntries(await Promise.all(["petra", "selin", "sara"].map(async (who) => [who, (await told(who))[0]!] as const)));
      for (const [who, mail] of Object.entries(invitations)) for (const part of [OLD, NEW, "Shall the board be discharged?"]) expect(wordsOf(mail.text).includes(wordsOf(part)), `${who}: ${part.slice(0, 40)}`).toBe(true);
      expect(invitations["selin"]!.html ?? "").toContain("&lt;after&gt;");
      expect(["petra", "selin"].map((who) => [...invitations[who]!.text.matchAll(/For (Mila|Emil) Brandt/g)].map((x) => x[1]))).toEqual([[], ["Mila", "Emil"]]);
      // Two letters; the day they are posted stands in the list.
      const people = new Map((await lena!.rows("people")).map((p) => [String(p["id"]), p]));
      const letters = lettersOf(await list(), people);
      expect(letters.map((l) => String(l.person!["last_name"])).sort()).toEqual(["Allein", "Naumann"]);
      expect((await rowOf("dirk"))["invited_on"] ?? null).toBeNull();
      await posted(lena!, letters, "2027-01-12");
      expect(String((await rowOf("dirk"))["invited_on"]).slice(0, 10)).toBe("2027-01-12");
      expect(String((await rowOf("petra"))["invited_on"]).slice(0, 10)).toBe("2027-01-11");
      // Pressed again a day later, it changes nothing.
      await invite(petra!, meeting);
      expect(String((await rowOf("dirk"))["invited_on"]).slice(0, 10)).toBe("2027-01-12");
    });

    it("tells them again when the place moves, and prints the letters once more", async () => {
      await move(lena!, await rulesOf(lena!), (await lena!.row("meetings", meeting))!, { place: "School hall" });
      await co.until(async () => (await told("selin")).length === 2 || null, "the mother is told of the new place", 120_000, 1_000);
      expect(wordsOf((await told("selin"))[1]!.text)).toContain(wordsOf(NEW));
      const dirk = await rowOf("dirk");
      expect([str(dirk["posted_on"]), String(dirk["invited_on"]).slice(0, 10)]).toEqual([null, "2027-01-12"]);
    });

    it("leaves the agenda as it was sent; a motion comes in by the meeting itself", async () => {
      const [first] = await items();
      expect([await said(lena!.update("agenda_items", String(first!["id"]), { title: "Something else" })), await said(petra!.remove("agenda_items", String(first!["id"])))].includes("taken")).toBe(false);
      const motion = await lena!.save("motions", { meeting_id: meeting, person_id: m["dirk"]!.person["id"], title: "Two benches", text: "For up to 600 euros.", received_on: "2027-02-15", state: "urgent" });
      const take = (port: StaffPort) => takeMotion(port, motion, { title: "Two benches", text: "For up to 600 euros.", kind: "decision", question: "Shall the club buy two benches?" });
      const got = await take(lena!);
      expect((await take(petra!))["id"]).toBe(got["id"]);
      expect((await items()).map((i) => [num(i["position"]), i["title"]]).at(-1)).toEqual([5, "Two benches"]);
      expect(await motionsOf(lena!, meeting)).toMatchObject([{ state: "on_agenda" }]);
      expect((await items()).map((i) => Boolean(num(i["late"])))).toEqual([false, false, false, false, true]);
    });

    it("shows a member the invitation, and neither the list, nor a result, nor the minutes", async () => {
      await co.inBrowser(async (page: PublicPort) => {
        const there = (await co.mails(co.mailbox("selin"))).length;
        await page.sendLink(co.mailbox("selin"), "en-US");
        const mail = await co.until(async () => (await co.mails(co.mailbox("selin"))).slice(there).find((x) => /#[A-Za-z0-9_-]{20,}/.test(x.text)), "the sign-in mail", 60_000, 250);
        await page.openSignIn(/#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]!);
        const [one] = await readInvitations(page, (await readFamily(page))!.people);
        expect([idOfMeeting(one!), one!.agenda.length, one!.invited.length]).toEqual([meeting, 5, 3]);
      });
      const selin = await co.member(co.mailbox("selin"));
      for (const table of ["results", "minutes", "motions", "votes"]) expect((await selin.ask("GET", `records/${table}?limit=5`)).status, table).toBeGreaterThanOrEqual(400);
      const mine = await selin.list("meeting_people");
      expect(mine.every((r) => String(r["member_id"]) === String(m["selin"]!.member["id"]))).toBe(true);
      expect(Object.keys(mine[0] ?? {}).filter((c) => /here|through|note|came|left/.test(c))).toEqual([]);
      // Nor does a trainer, who works here too.
      const trainer = await co.portOf("trainer");
      for (const table of ["meeting_people", "results", "minutes"]) expect(await said(trainer.rows(table, is("meeting_id", meeting)).then((r) => { if (r.length > 0) return; throw Object.assign(new Error("none"), { code: "none" }); })), table).not.toBe("taken");
    });

    const at = (minutes: number) => co.iso(Date.parse("2027-02-19T17:40:00Z") + minutes * MINUTE);
    const seat = (d: Desk, who: string): Seat => d.seats(d.store.get()).find((s) => s.member === String(m[who]!.member["id"]))!;
    const here = (d: Desk): number => votesHere(d.seats(d.store.get()));
    const saved = async () => (await list()).filter((r) => yes(r["votes_here"])).length;
    let [a, b]: Desk[] = [];

    it("puts whoever joined since on the list, and takes the vote of nobody quietly", async () => {
      await co.later(Date.parse("2027-02-19T17:40:00Z"));
      [lena, petra] = [await as("secretary"), await as("board")];
      m["neu"] = await co.join("Nora", "Neu", "1995-03-04", { member: { joined_on: "2027-02-01" } });
      const rules = await rulesOf(lena);
      const fresh = changedSince(await everybody(lena, rules), rules, await list(), "2027-02-19");
      expect(fresh.map((x) => x.what)).toEqual(["joined"]);
      // Both at the door press it.
      await Promise.all([bringUpToDate(lena, meeting, fresh), bringUpToDate(petra, meeting, fresh)]);
      expect((await list()).filter((r) => String(r["member_id"]) === String(m["neu"]!.member["id"]))).toHaveLength(1);
      await voteByHand(lena, String((await rowOf("sara"))["id"]), true, "Changed to active, the paper was here.");
      expect(changedSince(await everybody(lena, rules), rules, await list(), "2027-02-19")).toEqual([]);
    });

    it("counts one member once, with two phones at the door at the same moment", async () => {
      [a, b] = [deskOf(lena!, meeting), deskOf(petra!, meeting)];
      await Promise.all([a.refresh(), b.refresh()]);
      const come = (d: Desk, who: string, min: number) => d.press(comes(d.seats(d.store.get()), seat(d, who), "hall", at(min)));
      come(a, "petra", 1); come(b, "petra", 1);
      come(a, "lena", 2); come(b, "nils", 2);
      come(a, "karim", 3); come(b, "karim", 4);
      a.press([parentComes(seat(a, "mila"), String(m["selin"]!.person["id"]), "hall", at(4))]);
      b.press([parentComes(seat(b, "emil"), String(m["selin"]!.person["id"]), "hall", at(4))]);
      come(b, "selin", 4);
      expect(await Promise.all([a.settled(), b.settled()])).toEqual([true, true]);
      await Promise.all([a.refresh(), b.refresh()]);
      expect([here(a), here(b), await saved()]).toEqual([7, 7, 7]);
      expect(await lena!.row("meetings", meeting)).toMatchObject({ votes_present: 7 });
    });

    it("puts one more vote into a hand and no second one, also when two write at once", async () => {
      const give = (d: Desk, who: string) => d.press([gives(seat(d, who), seat(d, "petra"), freeProxy(d.seats(d.store.get()), seat(d, "petra").person, 1)!, at(10))]);
      give(a!, "dirk"); give(b!, "hermann");
      await Promise.all([a!.settled(), b!.settled()]);
      await Promise.all([a!.refresh(), b!.refresh()]);
      expect([await saved(), [...a!.store.get().lost, ...b!.store.get().lost].map((l) => l.why)]).toEqual([8, ["taken"]]);
      expect((await list()).filter((r) => num(r["proxy_no"]) !== null)).toHaveLength(1);
      // Whoever holds the vote leaves, and takes it along.
      a!.press(leaves(a!.seats(a!.store.get()), seat(a!, "petra"), at(20)));
      await a!.settled();
      expect(await saved()).toBe(6);
      a!.press(comes(a!.seats(a!.store.get()), seat(a!, "petra"), "hall", at(22)));
      await a!.settled();
      expect(await saved()).toBeGreaterThanOrEqual(7);
    });

    it("writes a count down once, judges it by the statutes, and keeps a wrong one under the right one", async () => {
      const rules = await rulesOf(lena!);
      const n = await saved();
      await begin(lena!, (await lena!.row("meetings", meeting))!);
      const discharge = await typed("Discharge", n - 2, 1, 1);
      const [one, two] = await Promise.all([writeResult(lena!, rules, discharge), writeResult(petra!, rules, discharge)]);
      expect(one["id"]).toBe(two["id"]);
      expect([yes((await lena!.row("results", String(one["id"])))!["passed"]), num(one["votes_here"])]).toEqual([true, n]);
      expect(await writeResult(petra!, rules, { ...discharge, yes: 1 }).then(() => "taken", (e: unknown) => e instanceof Already)).toBe(true);
      expect(await writeResult(lena!, rules, await typed("Two benches", n, 1, 0)).then(() => "taken", (e: unknown) => e instanceof TooMany && e.here)).toBe(n);
      // Three quarters: with one abstained, five of six pass and four of six do not.
      const five = await writeResult(lena!, rules, await typed("Statutes", 4, 2, 0, { secret: true }));
      expect(yes((await lena!.row("results", String(five["id"])))!["passed"])).toBe(false);
      const right = await correct(lena!, rules, five, await typed("Statutes", 5, 1, 1, { secret: true }), "One hand was on the wrong side.");
      expect(yes((await lena!.row("results", String(right["id"])))!["passed"])).toBe(true);
      // Two correct the same count at once: one of them stands.
      const others = await Promise.all([correct(petra!, rules, five, await typed("Statutes", 6, 0, 0, { secret: true }), "No, six.").then(() => "taken", (e: unknown) => (e instanceof Already ? "already" : (e as { code: string }).code))]);
      expect(others).toEqual(["already"]);
      const all = await lena!.rows("results", is("meeting_id", meeting));
      expect([all.length, inForce(all).length, traceOf(all, right).map((r) => num(r["yes"]))]).toEqual([3, 2, [4]]);
      // Nothing in the row of a secret vote names anybody.
      expect(Object.entries(right).filter(([c, v]) => /person|people|member|voter/.test(c) && v !== null)).toEqual([]);
    });

    it("elects in a second ballot, and asks whoever is elected", async () => {
      const rules = await rulesOf(lena!);
      const stand = (who: string, yes_: number, no: number, abstained: number, round: number) => typed("Treasurer", yes_, no, abstained, { elected: String(m[who]!.person["id"]), round, question: `Shall ${who} become treasurer?` });
      for (const [who, y] of [["nils", 3], ["karim", 3]] as const) await writeResult(lena!, rules, await stand(who, y, 3, 1, 1));
      const won = await writeResult(lena!, rules, await stand("nils", 4, 2, 1, 2));
      await writeResult(lena!, rules, await stand("karim", 2, 4, 1, 2));
      expect(yes((await takesOffice(lena!, String(won["id"]), true))["accepted"])).toBe(true);
      // Of all four rows only one is elected: nobody else can be put into the office by mistake.
      expect((await lena!.rows("results", is("meeting_id", meeting))).filter((r) => yes(r["passed"]) && idStr(r["elected_id"]) !== null).map((r) => idStr(r["elected_id"]))).toEqual([String(m["nils"]!.person["id"])]);
    });

    it("closes the door, writes the minutes, and nobody changes them after they are locked", async () => {
      await close(lena!, (await lena!.row("meetings", meeting))!);
      const late = await rowOf("jonas");
      const who = { leader: String(m["petra"]!.person["id"]), writer: String(m["lena"]!.person["id"]) };
      const sheet = await startMinutes(lena!, meeting, who);
      expect((await startMinutes(petra!, meeting, who))["id"]).toBe(sheet["id"]);
      const e = (await evening(lena!, meeting))!;
      const written: Written = write(w, e, null, who, inForce, traceOf);
      expect(written.parts.map((p) => p.missing)).toEqual([false, false, false, false, true]);
      const draft = await keepDraft(lena!, sheet, { text: withNote(null, "5", "The motion was taken back.") });
      // Somebody else has the older draft open.
      expect(await said(keepDraft(petra!, sheet, { text: "older" }))).toBe("ROW_CHANGED");
      const full = write(w, e, String(draft["text"]), who, inForce, traceOf);
      expect(full.parts.map((p) => p.missing)).not.toContain(true);
      const text = toText([...full.head, ...full.parts.flatMap((p) => p.blocks), ...full.signs]);
      expect(await said(lock(lena!, draft, text, "2027-02-19"))).toBe("taken");
      expect(await lena!.row("meetings", meeting)).toMatchObject({ state: "signed" });
      const [signed] = await minutesOf(petra!, meeting);
      expect([signed!["state"], signed!["text"]]).toEqual(["signed", text]);
      // Not the board, not the secretary, not the Super Admin's own hand.
      const result = (await lena!.rows("results", is("meeting_id", meeting)))[0]!;
      for (const port of [lena!, petra!])
        expect([
          await said(port.update("minutes", String(sheet["id"]), { text: "Other words" })), await said(port.remove("minutes", String(sheet["id"]))), await said(port.update("results", String(result["id"]), { yes: 0 })), await said(port.remove("results", String(result["id"]))),
          await said(port.update("meeting_people", String(late["id"]), { votes_here: true })), await said(port.update("meetings", meeting, { title: "Another" })), await said(port.save("results", { agenda_item_id: result["agenda_item_id"], question: "More?", yes: 1 })),
        ].includes("taken")).toBe(false);
      expect((await co.change(co.root, "minutes", sheet["id"], { text: "Other words" })).status).toBeGreaterThanOrEqual(400);
      expect((await minutesOf(lena!, meeting))[0]!["text"]).toBe(text);
      // The new treasurer holds the office from the day of the meeting, the old one until the day before.
      const terms = await lena!.rows("office_terms", is("office_id", office["id"]));
      expect(terms.map((x) => [String(x["person_id"]), String(x["from_on"]).slice(0, 10), str(x["to_on"])?.slice(0, 10) ?? null]).sort((x, y) => String(x[1]).localeCompare(String(y[1])))).toEqual([
        [String(m["dirk"]!.person["id"]), "2024-01-01", "2027-02-18"], [String(m["nils"]!.person["id"]), "2027-02-19", "2029-03-31"],
      ]);
    });

    it("puts a mistake right on a second sheet, days later, and the first stays", async () => {
      await co.later(co.now() + 3 * DAY + HOUR);
      lena = await as("secretary");
      petra = await as("board");
      const [first] = await minutesOf(lena, meeting);
      const [x, y] = await Promise.all([nextSheet(lena, first!), nextSheet(petra, first!)]);
      expect(x["id"]).toBe(y["id"]);
      const who = { leader: idStr(first!["leader_id"]), writer: idStr(first!["writer_id"]) };
      const next = writeNext(w, (await evening(lena, meeting))!, withNote(null, "0", "Item 2: one abstained, not two."), 1, who, "2027-02-22");
      await lock(lena, x, toText([...next.head, ...next.parts.flatMap((p) => p.blocks), ...next.signs]), "2027-02-22");
      const sheets = await minutesOf(lena, meeting);
      expect([sheets.map((s) => s["state"]), sheets[0]!["text"]]).toEqual([["signed", "signed"], first!["text"]]);
    });
  });
const idStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
