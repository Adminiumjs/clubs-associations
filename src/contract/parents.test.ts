/** Parents: whom they reach, for how long, and what one of them says against the other. */
import { describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { accept, addGuardian, applicants, checkGuardian, endGuardian, savePerson } from "../staff/ports/office.ts";
import { clubOn, ok, until, why, type Mail, type Row } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "parents", { staff: ["secretary"] });
    const tied = async (guardian: { person: Row }, mail: string, child: { person: Row }) => {
      const s = await co.portOf("secretary");
      const tie = await addGuardian(s, String(guardian.person["id"]), child.person);
      const page = await co.member(co.mailbox(mail));
      ok(await page.ask("POST", `guardians/${String(tie["id"])}/prove`, {}));
      await checkGuardian(s, (await s.row("guardian_links", String(tie["id"])))!);
      return { tie, page, about: { "x-adminium-public-for": String(child.person["id"]) } };
    };
    const at = (door: Parameters<typeof refOf>[0]) => `records/${refOf(door)}`;

    it("a birthday put right that makes the child an adult ends the link: nothing is read or answered for them any more", async () => {
      const [dirk, sven] = [await co.join("Dirk", "Alt", "1980-01-01", { mail: "dirk" }), await co.join("Sven", "Alt", "2015-07-08")];
      const { page, about } = await tied(dirk, "dirk", sven);
      expect((await page.ask("GET", at("members"), undefined, about)).status).toBe(200);
      const s = await co.portOf("secretary");
      await savePerson(s, (await s.row("people", String(sven.person["id"])))!, { born_on: "2005-07-08" });
      const read = await page.ask("GET", at("members"), undefined, about);
      const wrote = await page.ask("PATCH", `${at("photo_social")}/${String(sven.member["id"])}`, { values: { photo_social: true } }, about);
      expect([read.status === 200, wrote.status === 200, Number((await co.row("members", sven.member["id"]))["photo_social"])]).toEqual([false, false, 0]);
    });
    it("so does the first birthday written down, when the link was made without one", async () => {
      const [dora, nora] = [await co.join("Dora", "Leer", "1980-01-01", { mail: "dora" }), await co.join("Nora", "Leer", "2015-07-08", { person: { born_on: null } })];
      const { page, about } = await tied(dora, "dora", nora);
      const s = await co.portOf("secretary");
      await savePerson(s, (await s.row("people", String(nora.person["id"])))!, { born_on: "2005-07-08" });
      expect((await page.ask("GET", at("members"), undefined, about)).status).not.toBe(200);
    });
    it("a parent the office has shut out stays out when they apply for another child and name this one, until the office opens it anew", async () => {
      const [udo, lea] = [await co.join("Udo", "Trenn", "1983-02-03", { mail: "udo" }), await co.join("Lea", "Trenn", "2016-07-08")];
      const { tie, page, about } = await tied(udo, "udo", lea);
      const s = await co.portOf("secretary");
      const state = async () => (await co.row("guardian_links", tie["id"]))["state"];
      await endGuardian(s, (await s.row("guardian_links", String(tie["id"])))!);
      expect((await page.ask("GET", at("members"), undefined, about)).status).toBe(403);
      const application = await co.make(
        "applications",
        { first_name: "Udo", last_name: "Trenn", email: co.mailbox("udo"), language: "en-US", payer_is: "applicant", typed_at: co.iso(co.now()) },
        { application_people: [{ first_name: "Lea", last_name: "Trenn", born_on: "2016-07-08" }, { first_name: "Max", last_name: "Trenn", born_on: "2019-07-08" }] },
      );
      const named = (await applicants(s, String(application["id"]))).find((p) => p["first_name"] === "Lea")!;
      await accept(s, (await s.row("applications", String(application["id"])))!, String(co.at.active["id"]), { applicant: { person: udo.person, member: udo.member }, [String(named["id"])]: { person: lea.person, member: lea.member } });
      expect(await state()).toBe("ended");
      await page.ask("POST", `guardians/${String(tie["id"])}/prove`, {});
      expect((await page.ask("GET", at("members"), undefined, about)).status).toBe(403);
      // By the office's own hand it is open again, and both looks are taken anew.
      await addGuardian(s, String(udo.person["id"]), lea.person);
      expect(await co.row("guardian_links", tie["id"])).toMatchObject({ state: "waiting", office_confirmed_at: null, guardian_proved_at: null });
      expect((await page.ask("GET", at("members"), undefined, about)).status).toBe(403);
    });
    it("a no to photos of one parent stands whatever the other says; the other and the office are told, and not by whom", async () => {
      const [eva, ole, ida] = [await co.join("Eva", "Foto", "1983-02-03", { mail: "eva" }), await co.join("Ole", "Foto", "1983-02-03", { mail: "ole" }), await co.join("Ida", "Foto", "2016-07-08")];
      const [mother, father] = [await tied(eva, "eva", ida), await tied(ole, "ole", ida)];
      const yes = (by: typeof mother) => by.page.ask("PATCH", `${at("photo_website")}/${String(ida.member["id"])}`, { values: { photo_website: true } }, by.about);
      const shown = async () => Number((await co.row("members", ida.member["id"]))["photo_website"]);
      ok(await yes(mother));
      expect(await shown()).toBe(1);
      const no = ok(await mother.page.ask("POST", at("say_no"), { values: { member_id: ida.member["id"], purpose: "photo_website" } }, { ...mother.about, ...(await mother.page.proof()) }), 201).data;
      ok(await mother.page.ask("PATCH", `${at("members")}/${String(ida.member["id"])}`, { values: { photo_website: false } }, mother.about));
      const refused = await yes(father);
      expect([refused.status, await shown()]).toEqual([404, 0]);
      // Nor does the father take back what is hers, or read whose it is.
      expect((await father.page.ask("PATCH", `${at("noes_for_child")}/${String(no["id"])}`, { values: { state: "taken_back" } })).status).toBeGreaterThanOrEqual(400);
      expect(await father.page.list(refOf("noes_for_child"))).toEqual([]);
      const about = (list: Mail[]) => list.filter((m) => /photo|picture/i.test(m.subject));
      const mail = await until(async () => about(await co.mails(co.mailbox("ole")))[0] ?? null, "the mail to the father", 60_000);
      await until(async () => about(await co.mails(co.mailbox("office")))[0] ?? null, "the mail to the office", 60_000);
      expect(mail.text).not.toMatch(/Eva/);
      expect(about(await co.mails(co.mailbox("eva")))).toEqual([]);
      ok(await mother.page.ask("PATCH", `${at("noes_for_child")}/${String(no["id"])}`, { values: { state: "taken_back" } }));
      ok(await yes(father));
      expect(await shown()).toBe(1);
    });
    it("a parent reads neither the child's address nor the other parent's, and nothing of the money", async () => {
      const [eva, ole, ben] = [await co.join("Eva", "Adresse", "1983-02-03", { mail: "eva2" }), await co.join("Ole", "Adresse", "1983-02-03", { mail: "ole2" }), await co.join("Ben", "Adresse", "2016-07-08", { person: { street: "Hidden Lane 9" } })];
      await tied(eva, "eva2", ben);
      const { page, about } = await tied(ole, "ole2", ben);
      for (const door of ["me", "bills", "lines", "mandates", "gifts", "receipts"] as const) expect((await page.ask("GET", at(door), undefined, about)).status, door).toBe(404);
      expect(JSON.stringify((await page.ask("GET", "guardians")).body)).not.toMatch(/Eva|Hidden/);
    });
  });
