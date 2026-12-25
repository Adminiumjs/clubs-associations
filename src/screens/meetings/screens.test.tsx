// @vitest-environment happy-dom
/** The meetings as the people who work there press them: what is said before anything goes out, the count, the correction, the sheet that is locked. */
import { afterEach, describe, expect, it } from "vitest";

import { yes, type Row } from "../../data/rows.ts";
import { sampleWorld } from "../../data/sample/index.ts";
import type { World } from "../../data/world.ts";
import { clean, control, dialog, field, has, openStaff, press, settle, textOf, type, type Opened } from "../../testing/render.tsx";

const FULL = "motion_days" in sampleWorld().rows.get("settings")![0]!;
const NAMES = ["Petra Winkler", "Lena Hoffmann", "Nils Roth", "Dirk Naumann", "Karim Haddad", "Selin Brandt", "Mila Brandt", "Ewald Thiel", "Hermann Stolz", "Rita Olsen", "Murat Aydin"];
function few(world: World): void {
  const people = new Map(world.rows.get("people")!.map((p) => [p["id"], String(p["name"])]));
  const all = world.rows.get("members")!;
  const named = all.filter((m) => NAMES.includes(people.get(m["person_id"])!));
  world.rows.set("members", [...named, ...all.filter((m) => !named.includes(m)).slice(0, 24 - named.length)]);
}
const settings = (world: World): Row => world.rows.get("settings")![0]!;
const planned = (world: World): Row => world.rows.get("meetings")!.find((m) => String(m["starts_at"]).startsWith("2027-03-19"))!;
const ID = String(planned(sampleWorld())["id"]);
const statutes = (world: World): Row => world.rows.get("agenda_items")!.find((i) => String(i["meeting_id"]) === ID && i["kind"] === "statutes")!;
const nextIn = (page: HTMLElement): HTMLElement => page.querySelector<HTMLElement>(".next")!;
const open = (rest: string, options: { view?: "meeting" | "meetings" | "meetingday" | "minutes"; as?: string; now?: string; prepare?: (w: World) => void } = {}): Promise<Opened> =>
  openStaff(options.view ?? "meeting", { as: options.as ?? "lena", rest, ...(options.now === undefined ? {} : { now: Date.parse(options.now) }), prepare: (w) => { few(w); options.prepare?.(w); } });
/** Everybody invited, and so many in the hall. */
const inside = (votes: number, more?: (w: World) => void) => (w: World): void => {
  few(w);
  const meeting = planned(w);
  const like = w.rows.get("meeting_people")![0]!;
  const kinds = new Map(w.rows.get("member_kinds")!.map((k) => [String(k["id"]), k]));
  let left = votes;
  w.rows.get("members")!.forEach((m, i) => {
    const vote = yes(kinds.get(String(m["kind_id"]))?.["votes"]) && i < votes + 4;
    const now = vote && left-- > 0;
    w.rows.get("meeting_people")!.push({ ...like, id: 90_000 + i, meeting_id: meeting["id"], member_id: m["id"], person_id: m["person_id"], member_no: m["number_seq"], invited_how: "mail", invited_on: "2027-03-02", has_vote: vote, votes_here: now, here: now ? "hall" : "no", votes_through_id: null, ...(FULL ? { told_id: m["person_id"], came_at: now ? "2027-03-19T17:50:00.000Z" : null, left_at: null, proxy_no: null, posted_on: null } : {}) });
  });
  Object.assign(meeting, { state: "invited", settings_id: settings(w)["id"] });
  more?.(w);
};
const EVENING = "2027-03-19T18:30:00Z";
const count = async (page: ParentNode, ...n: number[]): Promise<void> => {
  const all = [...page.querySelectorAll(".gm-digit")];
  for (const [i, x] of n.entries()) await type(all[i]!, String(x));
};
const itemNo = (w: World, kind: string): string => `${ID}_${String(w.rows.get("agenda_items")!.find((i) => String(i["meeting_id"]) === ID && i["kind"] === kind)!["position"])}`;
const AT = { decision: itemNo(sampleWorld(), "decision"), election: itemNo(sampleWorld(), "election"), statutes: itemNo(sampleWorld(), "statutes") };
const results = (w: World): Row[] => w.rows.get("results")!.filter((r) => String(r["meeting_id"]) === ID);
afterEach(clean);

describe("before anybody is told", () => {
  it("says by when, whom and how, and invites with one press", async () => {
    const { page, world } = await open(ID, { ...(FULL ? {} : { now: "2027-03-01T09:00:00Z" }) });
    expect(textOf(nextIn(page))).toMatch(/^By .* 14 days beforeInvite 24 people$/);
    expect(textOf(page)).toMatch(/Nobody has been invited yet/);
    expect(textOf(page)).toMatch(/no legal advice/);
    await press(nextIn(page));
    for (let i = 0; i < 40 && planned(world)["state"] !== "invited"; i += 1) await settle();
    await settle();
    expect(planned(world)["state"]).toBe("invited");
    expect(textOf(page)).toMatch(/24people were invited on/);
    expect(has(page, "Add an item")).toBe(false);
  }, 20_000);
  it("asks the two questions first; only the board answers them", async () => {
    const without = (w: World) => Object.assign(settings(w), { vote_from_age: null, guardian_votes: null });
    const seen = await open(ID, { prepare: without });
    expect([textOf(nextIn(seen.page)), has(seen.page, "14")]).toEqual(["Nobody can be invited before that2 questions left", false]);
    const { page, world } = await open(ID, { as: "petra", prepare: without });
    await press(control(page, "16"));
    expect(textOf(nextIn(page))).toMatch(/1 question left/);
    await press(control(page, "Yes"));
    expect([settings(world)["vote_from_age"], yes(settings(world)["guardian_votes"])]).toEqual([16, true]);
    expect(textOf(nextIn(page))).toMatch(/Invite/);
  });
  it("does not go out without the new wording, and says which item", async () => {
    const { page } = await open(ID, { prepare: (w) => (statutes(w)["text"] = null) });
    expect(textOf(nextIn(page))).toMatch(/1 text missing/);
    await press(control(page, "Add the wording"));
    await type(field(dialog(), "The new wording"), "§ 8 The board has five people.");
    await press(control(dialog(), "Save"));
    expect(textOf(nextIn(page))).toMatch(/Invite/);
  });
  it("is too late the day after, and offers the first day that keeps the time", async () => {
    const { page, world } = await open(ID, { now: "2027-03-06T09:00:00Z" });
    expect(textOf(page)).toMatch(/Too late for Fri 19 Mar\. ?Today is Sat 6 Mar, that is 13 days before/);
    await press(nextIn(page));
    expect(String(planned(world)?.["starts_at"] ?? "moved")).toBe("moved");
    expect(world.rows.get("meetings")!.find((m) => String(m["id"]) === ID)!["starts_at"]).toMatch(FULL ? /^2027-04-02/ : /^2027-04-\d\d/);
    expect(textOf(nextIn(page))).toMatch(/Invite/);
  });
  it("says that no mail would go out", async () => {
    const { page } = await open(ID, { as: "petra", prepare: (w) => (settings(w)["invitation_on"] = false) });
    expect([textOf(nextIn(page)), /No mail would go out/.test(textOf(page))]).toEqual(["Mails are switched offTo the settings", true]);
  });
  it("changes the order with the arrow keys", async () => {
    const { page, world } = await open(ID);
    const grip = page.querySelectorAll<HTMLElement>(".gm-grip")[1]!;
    grip.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await settle();
    await settle();
    expect(world.rows.get("agenda_items")!.filter((i) => String(i["meeting_id"]) === ID).sort((a, b) => Number(a["position"]) - Number(b["position"])).slice(0, 2).map((i) => i["title"])).toEqual(["Report of the auditors", "Reports of the board and the treasurer"]);
  });
  it("plans the next one from the last, with the years moved on", async () => {
    const { page, world } = await open("", { view: "meetings" });
    await press(control(page, "Plan a meeting"));
    await type(field(dialog(), "Day"), "2028-03-17");
    await type(field(dialog(), "Place"), "club house");
    expect(textOf(dialog())).toMatch(/Everybody has to be invited by/);
    await press(control(dialog(), "Put it down"));
    const made = world.rows.get("meetings")!.at(-1)!;
    expect(world.rows.get("agenda_items")!.filter((i) => i["meeting_id"] === made["id"]).map((i) => i["title"])).toContain("Discharge of the board for 2027");
  });
});

describe("after", () => {
  it("shows who was told, prints a letter for whoever has no address, and says when it was posted", async () => {
    const { page, world } = await open(ID, { now: "2027-03-02T09:00:00Z", prepare: (w) => { inside(0)(w); const row = w.rows.get("meeting_people")!.find((r) => r["id"] === 90_001)!; Object.assign(row, { invited_how: "post", invited_on: null }); } });
    expect(textOf(nextIn(page))).toMatch(/Print 1 letter/);
    await press(control(page, "Show all 24"));
    expect(textOf(page)).toMatch(/to be printed/);
    await press(control(page, "They are in the post"));
    expect(world.rows.get("meeting_people")!.find((r) => r["id"] === 90_001)!["invited_on"]).toBe("2027-03-02");
  });
  it("offers a letter where a mail did not go", async () => {
    const { page, world } = await open(ID, { now: "2027-03-02T09:00:00Z", prepare: (w) => { inside(0)(w); const like = w.rows.get("messages")![0] ?? {}; const row = w.rows.get("meeting_people")!.find((r) => r["id"] === 90_000)!; w.rows.get("messages")!.push({ ...like, id: 99_001, kind: "invitation", meeting_id: planned(w)["id"], person_id: row["person_id"], state: "failed", sent_at: null }); } });
    expect(textOf(page)).toMatch(/One mail did not go out/);
    await press(control(page, "Write letters instead"));
    expect(world.rows.get("meeting_people")!.find((r) => r["id"] === 90_000)!["invited_how"]).toBe("post");
  });
  it("calls it off, with a reason", async () => {
    const { page, world } = await open(ID, { now: "2027-03-02T09:00:00Z", prepare: inside(0) });
    await press(control(page, "Call it off or move it"));
    await press(control(dialog(), "Call it off"));
    await type(field(dialog(), "Why"), "The hall is under water.");
    await press([...dialog().querySelectorAll<HTMLElement>("button")].filter((b) => textOf(b) === "Call it off").at(-1)!);
    expect(world.rows.get("meetings")!.find((m) => String(m["id"]) === ID)).toMatchObject({ state: "called_off", why: "The hall is under water." });
  });
});

describe("the evening", () => {
  it("opens the door a day before, no earlier", async () => {
    const { page } = await open(ID, { view: "meetingday", now: "2027-03-10T09:00:00Z", prepare: inside(0) });
    expect([/The door opens on/.test(textOf(page)), page.querySelector(".gm-find"), has(page, "Print the list to sign")]).toEqual([true, null, true]);
  });
  it("finds by the beginning of a name, counts with one press, and takes away who leaves", async () => {
    const { page, world } = await open(ID, { view: "meetingday", now: EVENING, prepare: inside(5) });
    const big = () => textOf(page.querySelector(".shirt .no span"));
    expect(big()).toBe("5");
    const guest = world.rows.get("meeting_people")!.find((r) => Number(r["id"]) >= 90_000 && yes(r["has_vote"]) && !yes(r["votes_here"]))!;
    await type(page.querySelector(".gm-find input"), String(guest["member_no"]));
    expect(textOf(page)).toMatch(/One person found/);
    await press(page.querySelector<HTMLElement>(".gm-seats .next")!);
    expect(big()).toBe("6");
    if (!FULL) return;
    await press(control(page, "Leaves"));
    expect(big()).toBe("5");
    expect(textOf(page)).toMatch(/From the next item on 5 votes count\. What was decided before stays/);
    await press(control(page, "Is back"));
    expect(big()).toBe("6");
  });
  it("counts a parent and the child they vote for with one press, and shows the parent first", async () => {
    const who = (w: World, name: string): Row => { const p = w.rows.get("people")!.find((x) => x["name"] === name)!; return w.rows.get("meeting_people")!.find((r) => Number(r["id"]) >= 90_000 && r["person_id"] === p["id"])!; };
    const { page, world } = await open(ID, { view: "meetingday", now: EVENING, prepare: inside(0, (w) => { Object.assign(settings(w), { guardian_votes: true }); for (const n of ["Selin Brandt", "Mila Brandt"]) Object.assign(who(w, n), { has_vote: true }); }) });
    await type(page.querySelector(".gm-find input"), "Selin");
    expect([...page.querySelectorAll(".gm-seats .who b")].map(textOf)[0]).toBe("Selin Brandt");
    await press(control(page, "Selin Brandt is here"));
    expect(textOf(page.querySelector(".shirt .no span"))).toBe("2");
    expect([who(world, "Selin Brandt")["votes_here"], who(world, "Mila Brandt")["votes_here"], who(world, "Mila Brandt")["votes_through_id"]]).toEqual([true, true, who(world, "Selin Brandt")["person_id"]]);
  });
  it("says what a count makes, refuses more votes than people, and writes it down once", async () => {
    const { page, world } = await open(AT.statutes, { view: "meetingday", now: EVENING, prepare: inside(12) });
    await count(page, 9, 3, 1);
    expect(textOf(page)).toMatch(/That is 13\. Only 12 people with a vote are here\. Count again\./);
    await press(nextIn(page));
    expect(results(world)).toHaveLength(0);
    await count(page, 9, 3, 0);
    expect(textOf(page)).toMatch(/9 of 12 said yes\. 9 are needed\./);
    await count(page, 8, 3, 1);
    expect([textOf(page).match(/8 of 11 said yes\. 9 are needed\. Whoever abstains does not count, so it is 11, not 12\./) !== null, textOf(nextIn(page))]).toEqual([true, "It is not passedWrite it down"]);
    await count(page, 9, 2, 1);
    await press(nextIn(page));
    expect(results(world)).toHaveLength(1);
    expect(textOf(page)).toMatch(/It counts once the register court has entered it/);
  });
  it("puts a wrong count right and leaves the wrong one to read", async () => {
    const { page, world } = await open(AT.decision, { view: "meetingday", now: EVENING, prepare: inside(12) });
    await count(page, 9, 2, 1);
    await press(nextIn(page));
    await press(control(page, "Correct this"));
    await count(dialog(), 5, 6, 1);
    expect(textOf(dialog())).toMatch(/It is not passed/);
    if (FULL) await type(field(dialog(), "What was wrong"), "One row was counted twice.");
    await press(control(dialog(), "Write down the right count"));
    expect(results(world)).toHaveLength(2);
    expect(textOf(page)).toMatch(/Not passed/);
    if (FULL) expect(textOf(page)).toMatch(/Before: 9 yes, 2 no, 1 abstained\. One row was counted twice\./);
  });
  it("elects with more than half, or lets the two in front stand again", async () => {
    const { page, world } = await open(AT.election, { view: "meetingday", now: EVENING, prepare: inside(12) });
    const stand = async (name: string) => {
      await type(page.querySelector(".gm-who input"), name);
      await press(control(page.querySelector(".gm-who")!, new RegExp(`^Take ${name}`)));
    };
    await stand("Nils Roth");
    expect(textOf(page)).toMatch(FULL ? /Shall Nils Roth become/ : /Election of a treasurer: Nils Roth\?/);
    await stand("Karim Haddad");
    await stand("Dirk Naumann");
    await count(page, 5, 4, 2, 0, 1);
    expect(textOf(page)).toMatch(/Nobody has more than half: 6 of 11 are needed\. These stand again: Nils Roth, Karim Haddad/);
    await press(nextIn(page));
    expect(results(world).map((r) => [r["yes"], r["no"], r["abstained"]])).toEqual([[5, 6, 1], [4, 7, 1], [2, 9, 1]]);
    if (!FULL) return;
    await press(control(page, /Vote again$/));
    expect(page.querySelectorAll(".gm-cands li")).toHaveLength(4);
    await count(page, 7, 4, 0, 1);
    await press(nextIn(page));
    expect(textOf(page)).toMatch(/Elected.*7.*of 11 votes/);
    await press(control(page, "Accepts"));
    expect(textOf(page)).toMatch(/Nils Roth accepts\./);
  });
  it("asks nobody how anybody voted, in a secret vote or any other", async () => {
    const { page, world } = await open(AT.decision, { view: "meetingday", now: EVENING, prepare: inside(12) });
    if (FULL) await press(page.querySelector<HTMLElement>(".tick input")!);
    await count(page, 9, 2, 1);
    await press(nextIn(page));
    expect(Object.keys(results(world)[0]!).filter((c) => /person|member|voter|people/.test(c))).toEqual([]);
  });
});

describe("the minutes", () => {
  const over = (w: World): void => { inside(12)(w); planned(w)["state"] = "held"; };
  it("write themselves, miss nothing silently, and never change once locked", async () => {
    const { page, world } = await open(ID, { view: "minutes", now: "2027-03-20T09:00:00Z", prepare: over });
    expect(textOf(nextIn(page))).toMatch(/4 results missing/);
    for (let i = 0; i < 4; i += 1) await press(control(page, "There was no vote"));
    expect(textOf(page)).toMatch(/Of \d+ with a vote 12 were there/);
    await press(control(page, "Add something to item 1"));
    await type(page.querySelector(".gm-note textarea"), "# Petra Winkler reports on 2026.");
    await press(control(page.querySelector(".gm-note:has(textarea)")!, "Save"));
    expect(textOf(nextIn(page))).toMatch(/Print/);
    await press(control(page, "Both have signed: lock it"));
    await press(control(dialog(), "Lock it"));
    const sheet = world.rows.get("minutes")!.find((m) => String(m["meeting_id"]) === ID)!;
    expect([sheet["state"], sheet["signed_on"], planned(world)["state"]]).toEqual(["signed", "2027-03-20", "signed"]);
    expect(textOf(page)).toMatch(/# Petra Winkler reports on 2026\./);
    expect([has(page, /Add something/), has(page, "Write a second sheet")]).toEqual([false, true]);
    // What is changed in the rows later changes no word of it.
    world.rows.get("people")!.find((p) => p["name"] === "Petra Winkler")!["name"] = "Somebody Else";
    const signed = await openStaff("minutes", { as: "lena", rest: ID, prepare: (w) => { for (const [k, v] of world.rows) w.rows.set(k, v); } });
    expect(textOf(signed.page.querySelector(".paper"))).toMatch(/In the chair: Petra Winkler/);
  });
  it("shows last year's sheets, and a member of the board without a hand in it reads them too", async () => {
    const last = String(sampleWorld().rows.get("meetings")!.find((m) => m["state"] === "signed")!["id"]);
    const { page } = await open(last, { view: "minutes", as: "petra" });
    expect(textOf(page)).toMatch(/2 sheets.*signed on Fri 27 Mar 2026/);
    const second = await open(`${last}_2`, { view: "minutes" });
    expect(textOf(second.page.querySelector(".paper"))).toMatch(/Second sheet/);
  });
});
