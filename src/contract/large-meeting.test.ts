/**
 * Two thousand four hundred members asked to one meeting, through the port the secretary's page uses: the list written down at
 * the pace Adminium takes, stopped in the middle, gone on with, and every mail counted in the post box. A quarter of an hour a
 * database, so it runs on a word (`CONTRACT_LARGE=1`) and not with every push.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { num, str, type Row } from "../data/rows.ts";
import type { StaffPort } from "../staff/port.ts";
import { agendaOf, call, invite, lettersOf, posted, proofsOf } from "../staff/ports/meetings.ts";
import { clubOn, PORT_BASE, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { INVITED, seedInvited } from "../testing/crowd.ts";
import { FILES } from "../testing/files.ts";

const asked = process.env["CONTRACT_LARGE"] === "1";
vi.setConfig({ testTimeout: 3_600_000, hookTimeout: 900_000 });

for (const [i, [engine, there]] of ENGINES.entries())
  describe.skipIf(!asked || why !== null || !there)(engine, () => {
    const co = clubOn(engine, "large-meeting", { staff: ["secretary", "board"] });
    const { MAILED, POSTED, CHILDREN } = INVITED;
    const ALL = MAILED + POSTED + CHILDREN;
    const PART = "§ 8 The board has five people, and each of them is elected for two years. ".repeat(60).trim();
    let lena: StaffPort;
    let meeting = "";
    const took: string[] = [];
    const timed = async <T>(what: string, work: () => Promise<T>): Promise<T> => {
      const from = Date.now();
      try {
        return await work();
      } finally {
        took.push(`${what} ${((Date.now() - from) / 1000).toFixed(0)} s`);
        if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: ${took.at(-1)!}\n`);
      }
    };
    const list = () => lena.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: meeting }] });
    const mails = async () => (await co.mails()).filter((m) => m.subject.includes("General meeting 2027"));
    const back = async () => { await co.again("secretary"); lena = await co.portOf("secretary"); };

    beforeAll(async () => {
      await seedInvited(engine, PORT_BASE + FILES.indexOf("large-meeting") * 12 + i * 4, `clb_large_meeting_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`, Number(co.at.active["id"]));
      await co.set("settings", co.at.settings["id"], { vote_from_age: 16, guardian_votes: false });
      await back();
      const made = await call(lena, { title: "General meeting 2027", starts_at: "2027-03-19T18:00:00.000Z", place: "Club house" }, [
        { title: "Report", kind: "report" }, { title: "Statutes, § 8", kind: "statutes", needs: "three_quarters", text: `Today:\n> ${PART}\nNew:\n> ${PART} The end.` },
      ]);
      meeting = String(made["id"]);
    });

    it("stops in the middle and has told nobody", async () => {
      // The line goes just after a row was written: its answer never comes.
      let saved = 0;
      const cut: StaffPort = { ...lena, save: async (...a) => { const row = await lena.save(...a); saved += 1; if (saved === 1_000) throw new TypeError("no line"); return row; } };
      await timed("the first thousand", () => expect(invite(cut, meeting)).rejects.toThrow("no line"));
      expect([(await list()).length, (await lena.row("meetings", meeting))!["state"]]).toEqual([1_000, "planned"]);
      expect(await mails()).toEqual([]);
      expect((await co.rows("messages")).filter((m) => m["kind"] === "invitation")).toEqual([]);
    });
    it("goes on where it stopped: everybody is on the list, once", async () => {
      await back();
      const steps: number[] = [];
      let written = 0;
      // The word that calls it makes two thousand mails: the page stops waiting for the answer and looks at the meeting.
      await timed("the rest", () => invite(lena, meeting, (p) => { steps.push(p.of); written = Date.now(); }));
      took.push(`called ${((Date.now() - written) / 1000).toFixed(0)} s after the last line`);
      if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: ${took.at(-1)!}\n`);
      expect(steps[0], "only what was missing").toBe(ALL - 1_000);
      const rows = await list();
      expect([rows.length, new Set(rows.map((r) => String(r["member_id"]))).size, num((await lena.row("meetings", meeting))!["invited"])]).toEqual([ALL, ALL, ALL]);
      const by = (how: string) => rows.filter((r) => r["invited_how"] === how).length;
      expect([by("mail"), by("post")]).toEqual([MAILED + CHILDREN, POSTED]);
      expect(new Set(rows.filter((r) => r["invited_how"] === "mail").map((r) => num(r["mail_block"])))).toEqual(new Set([1, 2]));
    });
    it("sends each of them one mail with every word that is decided on, and to nobody a second", async () => {
      await timed("every mail taken by the mail server", () => co.until(async () => { const n = (await mails()).length; if (process.env["CONTRACT_SHOW"] !== undefined) process.stderr.write(`${engine}: ${String(n)} mails\n`); return n >= MAILED ? n : null; }, "a mail for everybody", 3_000_000, 15_000));
      await back();
      // A second press, and time for a mail that would come twice.
      await invite(lena, meeting);
      await new Promise((done) => setTimeout(done, 30_000));
      const all = await mails();
      const to = all.map((m) => m.to.toLowerCase());
      expect([all.length, new Set(to).size]).toEqual([MAILED, MAILED]);
      expect(all.filter((m) => !m.text.includes(PART) || !m.text.includes(`${PART} The end.`))).toEqual([]);
      expect(all.filter((m) => /For Person \d/.test(m.text)).length).toBe(INVITED.PARENTS);
      const proofs = await proofsOf(lena, meeting);
      const told = new Set((await list()).filter((r) => r["invited_how"] === "mail").map((r) => String(r["told_id"])));
      expect([told.size, [...told].filter((who) => proofs.get(who)?.state !== "sent")]).toEqual([MAILED, []]);
      const people = new Map((await lena.rows("people")).map((p: Row) => [String(p["id"]), p]));
      const letters = lettersOf(await list(), people);
      expect(letters).toHaveLength(POSTED);
      await posted(lena, letters, "2027-01-12");
      expect((await list()).filter((r) => str(r["invited_on"]) === null)).toEqual([]);
      expect(await agendaOf(lena, meeting)).toHaveLength(2);
    });
  });
