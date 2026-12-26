/** Signed in a while ago: what asks for a fresh proof gets it by the same mail again, and goes on. And one election, written down by two. */
import { describe, expect, it } from "vitest";

import { takeAlong } from "../data/public/my-data.ts";
import { asksForCode, type PublicPort } from "../data/public/port.ts";
import { addGuardian } from "../staff/ports/office.ts";
import { call, invite, rulesOf, writeElection } from "../staff/ports/meetings.ts";
import { clubOn, DAY, MINUTE, until, why, type Mail } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const LINK = /#([A-Za-z0-9_-]{20,})/;
const DIGITS = /\b(\d{3}) ?(\d{3})\b/;
for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "late", { staff: ["secretary", "board"] });
    const next = async (box: string, send: () => Promise<void>): Promise<Mail> => {
      const before = (await co.mails(box)).length;
      await send();
      return until(async () => (await co.mails(box)).slice(before).find((m) => LINK.test(m.text)) ?? null, "the sign-in mail", 60_000);
    };
    it("eleven minutes later, somebody's own data and a parent's yes ask for six digits from a new mail, and then go through", async () => {
      const [lars, kid] = [await co.join("Lars", "Spaet", "1983-02-03", { mail: "lars" }), await co.join("Pia", "Spaet", "2016-07-08")];
      const tie = await addGuardian(await co.portOf("secretary"), String(lars.person["id"]), kid.person);
      const box = co.mailbox("lars");
      await co.inBrowser(async (own: PublicPort) => {
        await own.openSignIn(LINK.exec((await next(box, () => own.sendLink(box, "en-US"))).text)![1]!);
        expect((await takeAlong(own)).name).toBe("my-data.zip");
        for (const work of [() => takeAlong(own), () => own.prove(String(tie["id"]))]) {
          await co.later(co.now() + 11 * MINUTE);
          expect((await own.rows("me")).length).toBe(1);
          expect(await work().then(() => false, asksForCode)).toBe(true);
          const digits = DIGITS.exec((await next(box, () => own.sendCode())).text)!.slice(1).join("");
          expect(await own.proveMailbox(digits === "123456" ? "654321" : "123456")).toBe(false);
          expect(await own.proveMailbox(digits)).toBe(true);
          await work();
        }
        expect((await own.family()).children.map((c) => c.proved)).toEqual([true]);
      });
    });
    it("two who write one election down with different numbers, each in an order of their own: one of the counts stands, whole", async () => {
      const [s, b] = [await co.portOf("secretary"), await co.portOf("board")];
      await b.update("settings", String(co.at.settings["id"]), { vote_from_age: 16, guardian_votes: false });
      const six = [];
      for (const n of ["Anna", "Bernd", "Carla", "Dieter", "Elke", "Fritz"]) six.push(await co.join(n, "Wahl", "1970-01-01"));
      const office = await co.make("offices", { name: "Treasurer", position: 1 });
      const m = await call(s, { title: "Elections", starts_at: co.iso(co.now() + 40 * DAY), place: "Club house" }, [{ title: "Treasurer", kind: "election", office_id: office["id"], until_on: "2029-03-05" }]);
      await invite(s, String(m["id"]));
      for (const r of await s.rows("meeting_people")) if (six.some((x) => String(x.person["id"]) === String(r["person_id"]))) await s.update("meeting_people", String(r["id"]), { here: "hall", votes_here: true, came_at: co.iso(co.now()) });
      const item = (await s.rows("agenda_items"))[0]!;
      const [anna, elke] = [String(six[0]!.person["id"]), String(six[4]!.person["id"])];
      const down = async (port: typeof s, per: [string, number][]) => writeElection(port, await rulesOf(port), per.map(([id, yes]) => ({ item, question: id, needs: "simple" as const, yes, no: 6 - yes, abstained: 0, elected: id, round: 1 })));
      const both = await Promise.allSettled([down(b, [[anna, 3], [elke, 3]]), down(s, [[elke, 4], [anna, 2]])]);
      expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
      const count = new Map((await co.rows("results")).map((r) => [String(r["elected_id"]), Number(r["yes"])]));
      expect([[3, 3], [2, 4]]).toContainEqual([count.get(anna), count.get(elke)]);
    });
  });
