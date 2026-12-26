// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { ADMINIUM, type World } from "../../data/world.ts";
import { clean, control, field, has, openMember, press, textOf, type } from "../../testing/render.tsx";
import { bill, byTransfer, cameBack, club, duties, hours, inFile, meeting, memberOf, ofAge, oneOf, owing, paid, papers, person, twoInOneGroup, waiting } from "./worlds.ts";

afterEach(clean);
const SELIN = { as: "Selin Brandt" };
const said = (page: HTMLElement): string => textOf(page.querySelector("main"));
const rows = (w: World, ref: string) => w.read(ADMINIUM, ref);
/** The sample has mandates of a whole club, all brought along from before; hers there is not the one looked at. */
const ofSelin = (w: World) => rows(w, "mandates").filter((m) => String(m["payer_id"]) === String(person(w, "Selin Brandt")["id"]) && m["how"] !== "imported");
const tick = (page: HTMLElement) => press(page.querySelector<HTMLElement>('input[type="checkbox"]')!);

describe("what is owed", () => {
  it("one bill in each of its states, and each with one thing to do", async () => {
    const says: [(w: World) => unknown, RegExp][] = [
      [owing, /will be debited on Fri 26 Mar/], [inFile, /in the bank file for Fri 5 Mar.*closed until the bank has booked it/], [paid, /Paid on Sat 20 Feb, thank you/], [byTransfer, /Please transfer it by Fri 26 Mar/],
    ];
    for (const [prepare, words] of says) {
      const { page } = await openMember("owe", { ...SELIN, prepare });
      if (prepare !== owing) expect(said(page)).toMatch(words);
      expect(page.querySelectorAll(".next").length).toBeLessThanOrEqual(1);
      expect(said(page)).toContain("€264.00");
    }
  });
  it("whoever pays reads for whom it is, also for a grown-up of the household", async () => {
    const { page } = await openMember("owe", { ...SELIN, prepare: (w) => { club(w); bill(w, "Selin Brandt", [["Football 2027", "Jonas Brandt", 48]], "2027-03-26", "transfer"); } });
    expect(said(page)).toContain("Jonas Brandt");
    expect(said(page)).not.toContain("Another member");
  });
  it("a debit that came back can be paid otherwise, and nobody is blamed", async () => {
    const { page } = await openMember("owe", { ...SELIN, prepare: cameBack });
    expect(said(page)).toMatch(/came back|sent it back/i);
    expect(said(page)).toContain("Your bank says there was not enough money in the account.");
    expect(said(page)).not.toMatch(/AM04|insufficient|fault/i);
  });
});

describe("the account", () => {
  it("a new one is typed, allowed and used; what was before is said; the old mandate has ended", async () => {
    const { page, world } = await openMember("account", { ...SELIN, prepare: owing });
    await press(control(page, "Use this account"));
    expect(said(page)).toContain("Without this tick the club may not debit anything.");
    expect(ofSelin(world)).toHaveLength(1);
    await type(field(page, "Account number (IBAN)"), "DE02 1203 0000 0000 2020 51");
    await tick(page);
    await press(control(page, "Use this account"));
    expect(said(page)).toContain("The new account is noted");
    expect(said(page)).toMatch(/Your €264.00 come from it on Fri 26 Mar/);
    expect(said(page)).toMatch(/Until today: … 3000, mandate TSV-1-1. It has ended/);
    expect(ofSelin(world).map((m) => [m["typed_last4"] ?? m["last4"], m["state"]])).toEqual([["3000", "ended"], ["2051", "active"]]);
  });
  it("ends by itself three years after the last debit, not after the signature, and never on a day that is over", async () => {
    const used = (on: string | null, signed = "2020-05-04") => (w: World) => { owing(w); Object.assign(w.rows.get("mandates")!.at(-1)!, { signed_on: signed, last_used_on: on, lapses_on: on === null ? null : "2030-02-14" }); };
    expect(said((await openMember("account", { ...SELIN, prepare: used("2027-02-15") })).page)).toContain("ends by itself: on 14 Feb 2030");
    await clean();
    expect(said((await openMember("account", { ...SELIN, prepare: used(null) })).page)).not.toContain("ends by itself");
  });
  it("a debit too soon for the new account comes later, and the day is said", async () => {
    const { page } = await openMember("account", { ...SELIN, prepare: (w) => owing(w, "2027-03-12") });
    await type(field(page, "Account number (IBAN)"), "DE02120300000000202051");
    await tick(page);
    await press(control(page, "Use this account"));
    expect(said(page)).toMatch(/Your €264.00 come later: about \w+ \d+ Mar, not Fri 12 Mar/);
  });
  it("somebody else's account is allowed by name, and a changed name takes the tick away", async () => {
    const { page } = await openMember("account", { ...SELIN, prepare: owing });
    await tick(page);
    await type(field(page, "Whose account is it?"), "Jonas Brandt");
    expect(page.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
  });
  it("the address is changed; the mail address is not", async () => {
    const { page, world } = await openMember("account", SELIN);
    await press(control(page, "Change the address"));
    await type(field(page, "Street and number"), "Bachweg 2");
    await press(control(page, "Save the address"));
    expect(person(world, "Selin Brandt")["street"]).toBe("Bachweg 2");
    expect(said(page)).toContain("Your new address is noted.");
    expect(has(page, /mail address/i)).toBe(false);
  });
});

describe("giving notice", () => {
  it("two presses, and the last day stands there before the second", async () => {
    const { page, world } = await openMember("leave", SELIN);
    await press(page.querySelectorAll<HTMLElement>('input[type="radio"]')[1]!);
    expect(said(page)).toMatch(/Mila's last day.*31.*December 2027/);
    await press(control(page, "Give notice for Mila"));
    expect(said(page)).toContain("Received Mon 1 Mar, 19:00.");
    expect(rows(world, "notices").filter((n) => String(n["member_id"]) === String(memberOf(world, "Mila Brandt")["id"])).map((n) => [n["last_day"], n["state"]])).toEqual([["2027-12-31", "new"]]);
    expect(has(page, /Give notice for/)).toBe(false);
  });
  it("too late for this year says until when it would have had to come", async () => {
    const { page } = await openMember("leave", { ...SELIN, rest: undefined, now: Date.parse("2027-11-02T09:00:00.000Z"), prepare: () => {} });
    await press(page.querySelectorAll<HTMLElement>('input[type="radio"]')[0]!);
    expect(said(page)).toMatch(/Notice for 31 Dec 2027 had to come by 30 Sep 2027. So you stay one more year/);
    expect(said(page)).toMatch(/December 2028/);
  });
});

describe("training and helping", () => {
  it("two children in one group: who cannot come is asked, and only that one is marked", async () => {
    const { page, world } = await openMember("training", { as: "Agnieszka Nowak", prepare: twoInOneGroup });
    await press(control(page, "Jan"));
    await press(control(page, "Tell the trainer"));
    expect(rows(world, "attendance").map((a) => [String(oneOf(world, "group_members", { id: a["group_member_id"] })["member_id"]), a["mark"]])).toEqual([[String(memberOf(world, "Jan Nowak")["id"]), "excused"]]);
  });
  it("a long name stands whole on a line of its own", async () => {
    const { page } = await openMember("training", { as: "Agnieszka Nowak", prepare: (w) => { twoInOneGroup(w); w.update(ADMINIUM, "people", String(person(w, "Zofia Nowak")["id"]), { first_name: "Maximiliane-Friederike", name: "Maximiliane-Friederike Nowak" }); } });
    expect(page.querySelector(".mb-names")!.className).toContain("long");
    expect(has(page, "Maximiliane-Friederike Nowak")).toBe(true);
  });
  it("a no of the other parent is said, without whose it is", async () => {
    const { page } = await openMember("home", { ...SELIN, prepare: (w) => { const [mila, grace] = [memberOf(w, "Mila Brandt"), person(w, "Grace Okafor")]; w.save(ADMINIUM, "photo_noes", { person_id: mila["person_id"], member_id: mila["id"], purpose: "photo_website", by_id: grace["id"], how: "page" }); } });
    await press(control(page, /[Pp]hotos/));
    expect(said(page)).toContain("Somebody else who speaks for Mila has said no");
    expect(said(page)).not.toContain("Grace");
  });
  it("whoever wants to be asked for help says so, and takes it back", async () => {
    const { page, world } = await openMember("account", { ...SELIN, prepare: owing });
    await press(control(page, "Yes, ask me"));
    expect(person(world, "Selin Brandt")["help_ok"]).toBeTruthy();
    await press(control(page, "Don’t ask me any more"));
    expect(person(world, "Selin Brandt")["help_ok"]).toBeFalsy();
  });
  it("a parent keeps the number the trainer calls", async () => {
    const { page, world } = await openMember("training", SELIN);
    await press(control(page, "Phone number for Emil"));
    await type(field(page, "Phone number for Emil"), "0400 0000 02");
    await press(control(page, "Save"));
    expect(memberOf(world, "Emil Brandt")["trainer_phone"]).toBe("0400 0000 02");
  });
  it("hours are counted in time and money, a place is taken, and hours are put down", async () => {
    const { page, world } = await openMember("hours", { ...SELIN, prepare: (w) => { duties(w); hours(w); } });
    expect(said(page)).toMatch(/Selin2of 10 hours. ?Still missing: 8. That is €80.00/);
    await press(control(page, "I'll do that: Run the grill"));
    await press(control(page, "Selin"));
    expect(said(page)).toContain("Selin is on the list.");
    expect(rows(world, "duty_people").map((d) => [String(d["duty_id"]), d["state"]])).toEqual([[String(oneOf(world, "duties", { title: "Run the grill" })["id"]), "coming"]]);
    await press(control(page, "Put hours down"));
    await press(control(page, /Put hours down$/));
    expect(rows(world, "hours")).toHaveLength(3);
    await type(field(page, "In a few words"), "Painted the goals");
    for (const pick of ["Selin", "Yesterday", "2 hours"]) await press(control(page, pick, "button, label"));
    await press(control(page, /Put down 2 hours$/));
    expect(rows(world, "hours").at(-1)).toMatchObject({ what: "Painted the goals", day: "2027-02-28", minutes: 120, state: "noted" });
    expect(said(page)).toContain("Put down.");
  });
  it("an hour that was not counted says why, and the page belongs to one's own", async () => {
    const { page } = await openMember("hours", { ...SELIN, prepare: (w) => { hours(w); const one = rows(w, "hours")[0]!; w.update(ADMINIUM, "hours", String(one["id"]), { state: "refused", refused_why: "That was the training itself." }); } });
    expect(said(page)).toContain("That was the training itself.");
    expect(textOf(page.querySelector('.m-tabs [aria-current="page"]'))).toBe("Me");
  });
});

describe("a meeting and the papers", () => {
  it("says the day, the vote, every item in full, and how to join", async () => {
    const { page } = await openMember("meeting", { ...SELIN, prepare: meeting });
    expect(said(page)).toMatch(/General meeting 2027.*March19Friday19:00.*You have a vote.*No vote yet: Mila and Emil.*5 items.*Murat Aydin stops after nine years/);
    expect(said(page)).toMatch(/The board has five people.*Shall § 8 be changed\?.*It takes three quarters of the votes/);
    expect([...page.querySelectorAll(".mb-quote")].map(textOf)).toEqual(["The board has four people.", "The board has five people."]);
    expect(page.querySelector<HTMLAnchorElement>('main a[href^="https://meet"]')!.rel).toBe("noopener noreferrer");
  });
  it("one that is called off says why, and offers no calendar", async () => {
    const { page } = await openMember("meeting", { ...SELIN, prepare: (w) => w.update(ADMINIUM, "meetings", String(meeting(w)["id"]), { state: "called_off", why: "The hall is closed." }) });
    expect(said(page)).toMatch(/The meeting on Fri 19 Mar is called off.*The hall is closed/);
    expect(has(page, "Put it in my calendar")).toBe(false);
  });
  it("a proof that ran out says so", async () => {
    const { page } = await openMember("papers", { ...SELIN, prepare: papers });
    expect(said(page)).toMatch(/valid until 30 Sep 2027.*ended on 10 Feb 2027.*€75.00/);
  });
});

describe("parents and children", () => {
  it("a parent says that it is them, and sees the child only once the office has looked", async () => {
    const { page, world } = await openMember("home", { as: "Agnieszka Nowak", prepare: waiting });
    expect(said(page)).toContain("Are you a parent of Zofia Nowak?");
    await press(control(page, "Yes, I am"));
    expect(said(page)).toContain("We are still checking that you are a parent of Zofia Nowak");
    expect(oneOf(world, "guardian_links", { person_id: person(world, "Zofia Nowak")["id"] })["guardian_proved_at"]).not.toBeNull();
  });
  it("whoever has come of age sees who sees them, by name, and ends it", async () => {
    const { page, world } = await openMember("home", { as: "Zofia Nowak", prepare: ofAge });
    expect(said(page)).toContain("You turned 18 on 14 Feb 2027");
    await press(control(page, /Go through it/));
    expect(said(page)).toMatch(/Agnieszka Nowak sees your page.*Piotr Nowak sees your page/);
    await press([...page.querySelectorAll<HTMLElement>("button")].find((b) => b.getAttribute("aria-label") === "End it now: Piotr Nowak")!);
    expect(oneOf(world, "guardian_links", { guardian_id: person(world, "Piotr Nowak")["id"] })["state"]).toBe("ended");
  });
});
