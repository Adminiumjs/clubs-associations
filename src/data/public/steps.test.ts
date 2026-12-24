/** The steps the pages take over the port, on the made-up club and on the calendar. */
import { describe, expect, it } from "vitest";

import { ADMINIUM, type World } from "../world.ts";
import { sampleWorld } from "../sample/index.ts";
import type { Row } from "../rows.ts";
import { alone, applicationOf, apply, birthdayOf, draftPrice, emptyDraft, firstDebit, isMail, joining, nobody, payFaults, priceIn, speaksFor, startOf, whoFaults, withMe, type Draft, type JoiningPerson } from "./join.ts";
import { lastDay } from "../notice.ts";
import { giveNotice, noticeOf } from "./leave.ts";
import { calendarFile } from "./meeting.ts";
import { accountFaults, first, readOwing, referenceOf, standingOf, useAccount } from "./owe.ts";
import { cameOfAge, current, firstOf, readFamily } from "./people.ts";
import { answerPhoto, photosOf } from "./photos.ts";
import { nextYearStart, placeIn, readPrices, tell, withProof, yearName } from "./prices.ts";
import { isRefusal, isSignedOut, isTooOften, type PublicPort } from "./port.ts";
import { samplePublic } from "./sample.ts";
import { cantCome, readTrainings, sayCantCome } from "./training.ts";
import { costOf, help, putDown, readHelping, workFaults } from "./hours.ts";

const DAY = "2027-03-01";
const person = (key: string, first: string, born: string, more: Partial<JoiningPerson> = {}): JoiningPerson => ({ ...nobody(key, "Roth"), first, born, ...more });
const roths = (more: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(), who: "several", people: [person("a", "Ben", "14.5.2016"), person("b", "Lia", "3.9.2022")],
  me: { first: "Anna", last: "Roth", street: "Lindenweg 4", zip: "12345", town: "Ahornfeld", email: "anna.roth@example.com", phone: "" }, promisedAt: "2027-03-01T18:00:00.000Z", ...more,
});
const portOf = (world: World, name: string): PublicPort => samplePublic(world, { signedIn: String(world.rows.get("people")!.find((p) => `${String(p["first_name"])} ${String(p["last_name"])}` === name)!["id"]) });

describe("a birthday as people type it", () => {
  it.each([["14.5.2016", "2016-05-14"], ["14/05/2016", "2016-05-14"], [" 14 5 2016 ", "2016-05-14"], ["14052016", "2016-05-14"], ["2016-05-14", "2016-05-14"], ["١٤/٥/٢٠١٦", "2016-05-14"], ["31.2.2016", null], ["14.5.16", null], ["", null]])("%s", (typed, day) => expect(birthdayOf(typed)).toBe(day));
});
describe("joining", () => {
  it("begins on the first of a month, and the bank is asked two weeks later at the earliest", () => {
    expect([startOf("2027-03-01"), startOf("2027-03-02"), startOf("2027-12-24")]).toEqual(["2027-03-01", "2027-04-01", "2028-01-01"]);
    expect(firstDebit(DAY)).toBe("2027-03-15");
    expect(firstDebit("2027-01-11")).toBe("2027-02-01");
  });
  it("has nothing ticked and nothing answered before", () => {
    const d = emptyDraft();
    expect([d.who, d.promisedAt, d.mandateAt, d.way, d.meToo]).toEqual([null, null, null, null, null]);
    expect(Object.values(nobody("x").photos)).toEqual([null, null, null]);
    expect(whoFaults(d, DAY)).toEqual({ who: "missing" });
  });
  it("says what is missing, by its field", () => {
    expect(whoFaults(roths(), DAY)).toEqual({});
    expect(whoFaults(roths({ promisedAt: null }), DAY)).toEqual({ promise: "promise" });
    expect(whoFaults(roths({ people: [person("a", "B3n", "14.5.2027")], me: { ...roths().me, email: "anna@", zip: "" } }), DAY)).toEqual({ "people.a.first": "digits", "people.a.born": "future", "me.zip": "missing", "me.email": "mail" });
    expect(whoFaults(roths({ meToo: person("me", "", "1.1.2015") }), DAY)).toEqual({ "meToo.born": "adult" });
    expect(["a@b.de", "a b@c.de", "a@b"].map(isMail)).toEqual([true, false, false]);
  });
  it("sends a parent as the payer who is no member, and the first of the family as one who is", () => {
    const at = { day: DAY, now: "2027-03-01T18:05:00.000Z", language: "en-US" };
    const parent = applicationOf(roths({ way: "debit", iban: "DE89 3704 0044 0532 0130 00", holder: "Anna Roth", mandateAt: "2027-03-01T18:04:00.000Z" }), at);
    expect(parent.values).toMatchObject({ payer_is: "applicant", first_name: "Anna", last_name: "Roth", email: "anna.roth@example.com", payer_promise_at: "2027-03-01T18:00:00.000Z", mandate_wanted: true, iban: "DE89370400440532013000", last4: "3000", holder: "Anna Roth", wanted_from: DAY });
    expect(parent.people.map((p) => [p["first_name"], p["born_on"]])).toEqual([["Ben", "2016-05-14"], ["Lia", "2022-09-03"]]);
    const all = applicationOf(roths({ meToo: person("me", "", "2.2.1986"), way: "transfer", iban: "DE89370400440532013000" }), at);
    expect(all.values).toMatchObject({ payer_is: "applicant" });
    expect(all.values).not.toHaveProperty("payer_name");
    expect(all.values).not.toHaveProperty("iban");
    expect(all.people.map((p) => p["first_name"])).toEqual(["Anna", "Ben", "Lia"]);
  });
  it("asks somebody under age for a parent, and takes no account from them", () => {
    const d: Draft = { ...roths({ promisedAt: null }), who: "me", people: [person("a", "", "14.5.2012")] };
    expect(alone(d, DAY)).toBe(true);
    expect(whoFaults(d, DAY)).toEqual({ "parent.name": "missing", "parent.email": "missing" });
    expect(payFaults(d, DAY)).toEqual({});
    const sent = applicationOf({ ...d, parent: { name: "Ute Roth", email: "ute@example.com" }, way: "debit", iban: "DE89370400440532013000", holder: "Anna Roth", mandateAt: "x" }, { day: DAY, now: "x", language: "en-US" });
    expect(sent.values).toMatchObject({ payer_is: "other", payer_name: "Ute Roth", payer_email: "ute@example.com" });
    expect(sent.values).not.toHaveProperty("iban");
    expect(joining(d).map((p) => [p.first, p.last])).toEqual([["Anna", "Roth"]]);
  });
  it("names children and grown-ups apart in the promise", () => {
    const d = roths({ people: [person("a", "Ben", "14.5.2016"), person("b", "Ute", "3.9.1950")] });
    expect(speaksFor(d, DAY)).toMatchObject({ children: [{ first: "Ben" }], others: [{ first: "Ute" }] });
  });
  it("wants an account that can be debited, its holder and the tick", () => {
    const d = roths({ way: "debit", iban: "DE89 3704 0044 0532 0130 01" });
    expect(payFaults(roths(), DAY)).toEqual({ way: "way" });
    expect(payFaults(d, DAY)).toEqual({ iban: "iban.digits", holder: "missing", mandate: "mandate" });
    expect(payFaults(roths({ way: "transfer" }), DAY)).toEqual({});
    expect(accountFaults({ iban: "US12", holder: " ", tick: false })).toEqual([expect.stringMatching(/^iban\./), "holder", "tick"]);
  });
  it("shows the live price by the club's own sheet, and a family's when the parent joins too", async () => {
    const port = samplePublic(sampleWorld());
    const prices = await readPrices(port);
    const d = roths({ people: [person("a", "Ben", "14.5.2016", { departments: [prices.departments[0]!.id] }), person("b", "Lia", "3.9.2022")] });
    const price = draftPrice(prices, d, DAY)!;
    const told = tell(prices, price, 2);
    expect(price.now).toBe(price.fees + price.joining);
    expect(told.joining).toMatchObject({ count: 2, sum: price.joining });
    expect(told.lines.reduce((n, l) => n + l.amount, 0) + (told.family?.pays ?? 0)).toBe(price.fees);
    expect(told.part?.of === 12 || told.part === null).toBe(true);
    expect(priceIn(prices, d.people[0]!, prices.departments[0]!.id, DAY)).toBeGreaterThan(0);
    const more = withMe(prices, d, DAY);
    expect(more === null || (more.people === 3 && more.all > 0)).toBe(true);
    const family = draftPrice(prices, roths({ meToo: person("me", "", "2.2.1986") }), DAY)!;
    expect(tell(prices, family, 3).family).toMatchObject({ all: true });
    expect([yearName(prices, DAY), nextYearStart(prices, DAY)]).toEqual(["2027", "2028-01-01"]);
    expect(withProof(prices, { bornOn: "2005-01-01", kind: null, departments: [] }, DAY)).toEqual({ pays: 6000, instead: 9600 });
    // Billed by the half year, a person still reads one line for each fee, and the family's price for the whole year.
    const halves = { ...prices, sheet: prices.sheet.map((r) => (r.every === "year" ? { ...r, every: "half" as const } : r)) };
    const [whole, half] = [prices, halves].map((x) => tell(x, draftPrice(x, roths({ meToo: person("me", "", "2.2.1986", { departments: [prices.departments[0]!.id] }) }), "2027-01-01")!, 3));
    expect(half!.lines).toHaveLength(whole!.lines.length);
    expect([half!.family!.pays, half!.family!.singles, half!.lines[0]?.amount]).toEqual([whole!.family!.pays * 2, whole!.family!.singles * 2, (whole!.lines[0]?.amount ?? 0) * 2]);
    // A sheet that does not hold: the club tells the price.
    expect(draftPrice({ ...prices, sheet: [] }, d, DAY)).toBeNull();
  });
  it("knows who is too young for every group", async () => {
    const { departments } = await readPrices(samplePublic(sampleWorld()));
    const football = departments.find((x) => x.groups.length > 0)!;
    const youngest = Math.max(...football.groups.map((g) => g.to ?? 0));
    expect(placeIn(football, youngest).group).not.toBeNull();
    expect(placeIn(football, 2026)).toEqual({ group: null, young: youngest });
    expect(placeIn({ ...football, groups: [] }, 2026)).toEqual({ group: null, young: null });
  });
  it("is saved once however often it is sent", async () => {
    const world = sampleWorld();
    const before = world.read(ADMINIUM, "applications").length;
    const port = samplePublic(world);
    const row = await apply(port, roths({ way: "transfer" }), "en-US", "press-1");
    await apply(port, roths({ way: "transfer" }), "en-US", "press-1");
    expect(row["id"]).toBeTruthy();
    expect(world.read(ADMINIUM, "applications").length).toBe(before + 1);
  });
});

describe("the last day of a notice", () => {
  const rule = { months: 3, onlyAtYearEnd: true, yearStarts: 1 };
  it.each([["2027-03-01", "2027-12-31", null], ["2027-09-30", "2027-12-31", null], ["2027-10-01", "2028-12-31", { end: "2027-12-31", by: "2027-09-30" }]])("given on %s", (on, day, missed) => expect(lastDay(on, rule)).toEqual({ day, missed }));
  it("counts from the day itself, and by a year that begins in July", () => {
    expect(lastDay("2027-03-15", { ...rule, onlyAtYearEnd: false })).toEqual({ day: "2027-06-15", missed: null });
    expect(lastDay("2027-03-15", { ...rule, yearStarts: 7 }).day).toBe("2027-06-30");
    // Three months to 30 June: 31 March is in time, 1 April is not.
    expect(["2027-03-31", "2027-04-01"].map((on) => lastDay(on, { ...rule, yearStarts: 7 }).day)).toEqual(["2027-06-30", "2028-06-30"]);
    expect(lastDay("2027-12-31", { ...rule, months: 0 }).day).toBe("2027-12-31");
    // More months than a year has: never an end that has passed.
    expect(lastDay("2027-03-01", { ...rule, months: 12 }).day).toBe("2028-12-31");
  });
  it("is given once, for a child by its parent", async () => {
    const world = sampleWorld();
    const port = portOf(world, "Selin Brandt");
    const child = (await readFamily(port))!.people.find((p) => p.child !== null)!;
    const [one, again] = [await giveNotice(port, child, "2027-12-31"), await giveNotice(port, child, "2027-12-31")];
    expect(again["id"]).toEqual(one["id"]);
    expect(await noticeOf(port, child)).toMatchObject({ last_day: "2027-12-31" });
    expect(world.read(ADMINIUM, "notices").at(-1)).toMatchObject({ from_whom: "guardian" });
  });
});

describe("a family", () => {
  it("is oneself and the children on a checked link, by their first names", async () => {
    const family = (await readFamily(portOf(sampleWorld(), "Selin Brandt")))!;
    expect(family.people.map((p) => p.first)).toEqual(["Selin", "Mila", "Emil"]);
    expect(family.people[1]!.departments).toHaveLength(2);
    expect([firstOf("Mila Brandt", "Brandt"), firstOf("Mila Sofie Kaya", "Brandt"), firstOf("Mila", "Brandt")]).toEqual(["Mila", "Mila Sofie", "Mila"]);
  });
  it("knows for three months that somebody has come of age, and which membership counts", () => {
    expect(["2027-02-01", "2027-03-01", "2027-06-30", "2027-07-01"].map((day) => cameOfAge({ born_on: "2009-03-01" }, day))).toEqual([null, "2027-03-01", "2027-03-01", null]);
    expect(current([{ id: 1, state: "left", joined_on: "2026-01-01" }, { id: 2, state: "active", joined_on: "2020-01-01" }])!["id"]).toBe(2);
    expect(current([])).toBeNull();
  });
  it("keeps each yes and no about photos with its day", async () => {
    const world = sampleWorld();
    const port = portOf(world, "Selin Brandt");
    const child = async () => (await readFamily(port))!.people[1]!;
    const was = photosOf(await child()).photo_press;
    await answerPhoto(port, await child(), "photo_press", !was);
    expect(photosOf(await child()).photo_press).toBe(!was);
    await answerPhoto(port, await child(), "photo_press", was);
    expect(photosOf(await child()).photo_press).toBe(was);
    const notes = (await port.rows("consents", { child: (await child()).child })).filter((c) => c["purpose"] === "photo_press");
    expect(notes).toHaveLength(1);
    expect(notes[0]!["state"]).toBe(was ? "given" : "withdrawn");
  });
  it("tells a trainer once that a child can't come", async () => {
    const port = portOf(sampleWorld(), "Selin Brandt");
    const people = (await readFamily(port))!.people;
    const read = () => readTrainings(port, people);
    const [next] = (await read()).filter((t) => t.who.child !== null && !t.cancelled && !cantCome(t));
    await sayCantCome(port, next!);
    await sayCantCome(port, next!);
    expect((await read()).filter((t) => t.id === next!.id && t.spot === next!.spot).map(cantCome)).toEqual([true]);
  });
});

describe("a bill", () => {
  const bill = (more: Row = {}): Row => ({ state: "announced", way: "transfer", balance: "120.00", due_on: "2027-03-20", is_paid: false, in_file: 0, ...more });
  const as = (more: Row, how: Partial<Parameters<typeof standingOf>[1]> = {}) => standingOf(bill(more), { back: false, mandate: true, day: DAY, ...how });
  it("stands as its row says", () => {
    expect([as({}), as({ due_on: "2027-02-01" }), as({ way: "debit" }), as({ way: "debit", due_on: "2027-02-01" }), as({ way: "debit" }, { mandate: false }), as({ way: "debit" }, { back: true })]).toEqual(["transfer", "late", "debit", "debit", "no_account", "back"]);
    expect([as({ in_file: 1 }, { back: true }), as({ is_paid: true, balance: "0.00" }, { back: true }), as({ balance: "-5.00" }), as({ state: "cancelled", balance: "5.00" })]).toEqual(["in_file", "paid", "credit", "cancelled"]);
    expect(referenceOf({ number_seq: 1042 })).toBe("B-1042");
  });
  it("shows what came back before what is still to come, and else the last one paid", () => {
    const of = (id: string, standing: "back" | "transfer" | "paid", due: string) => ({ id, standing, due, row: {}, open: 1, lines: [], paidOn: null, back: null });
    expect(first([of("1", "transfer", "2027-01-01"), of("2", "back", "2027-05-01")])!.id).toBe("2");
    expect(first([of("4", "paid", "2027-05-01"), of("3", "paid", "2027-01-01")])!.id).toBe("4");
    expect(first([])).toBeNull();
  });
  it("is paid from a new account once it is written, with one mandate however often it is tried", async () => {
    const world = sampleWorld();
    const port = portOf(world, "Selin Brandt");
    const [me] = await port.rows("me");
    let made: string | null = null;
    const broken: PublicPort = { ...port, change: async () => Promise.reject(new Error("line")) };
    const account = { iban: "DE89370400440532013000", holder: "Selin Brandt", tick: true };
    await expect(useAccount(broken, String(me!["id"]), account, null, (id) => (made = id))).rejects.toThrow("line");
    const count = world.read(ADMINIUM, "mandates").length;
    await useAccount(port, String(me!["id"]), account, made, () => undefined);
    expect(world.read(ADMINIUM, "mandates")).toHaveLength(count);
    expect((await readOwing(port)).mandate).toMatchObject({ last4: "3000", state: "active" });
  });
});

describe("helping", () => {
  it("adds up what counts, takes a place once and puts hours down", async () => {
    const world = sampleWorld();
    const port = portOf(world, "Selin Brandt");
    const people = (await readFamily(port))!.people.slice(0, 1);
    world.save(ADMINIUM, "duties", { title: "Kitchen", day: "2027-03-20", starts_at: "2027-03-20T13:00:00.000Z", people_wanted: 2, open: true });
    const wanted = (await readHelping(port, people)).duties.find((d) => d.row["title"] === "Kitchen")!;
    await help(port, people[0]!, wanted.id);
    await help(port, people[0]!, wanted.id);
    await putDown(port, people[0]!, { what: " Line marking ", day: "2027-02-27", minutes: 120, department: null });
    const after = await readHelping(port, people);
    expect(after.duties.find((d) => d.id === wanted.id)!.coming).toHaveLength(1);
    expect(after.people[0]!.rows[0]).toMatchObject({ what: "Line marking", minutes: 120, state: "noted" });
    expect(after.season.name).toBe("2027");
  });
  it("wants a text, a day that has been and a length", () => {
    expect(workFaults({ what: "", day: "2027-03-02", minutes: 0, department: null }, DAY)).toEqual(["what", "day", "minutes"]);
    expect(costOf(480, 1000)).toBe(8000);
    expect(costOf(-60, 1000)).toBe(0);
  });
});
it("puts a meeting into a calendar, with its lines folded", () => {
  const file = calendarFile({ id: "7", title: "General meeting; 2027", starts: "2027-03-19T18:30:00.000Z", place: "Hall, Ahornfeld", words: "ä".repeat(80), host: "example.com" }, Date.parse("2027-03-01T18:00:00Z"));
  expect(file).toContain("DTSTART:20270319T183000Z\r\nDTEND:20270319T203000Z\r\nSUMMARY:General meeting\\; 2027\r\nLOCATION:Hall\\, Ahornfeld");
  expect(file.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
});
it("tells being signed out, a refusal and a broken line apart", () => {
  expect([isSignedOut({ code: "PUBLIC_SIGNED_OUT" }), isSignedOut({ code: "PUBLIC_CLAIM_REQUIRED" }), isSignedOut(new Error("x"))]).toEqual([true, true, false]);
  expect([isRefusal({ status: 409 }), isRefusal({ status: 0 }), isRefusal(null), isTooOften({ status: 429 })]).toEqual([true, false, false, true]);
});
