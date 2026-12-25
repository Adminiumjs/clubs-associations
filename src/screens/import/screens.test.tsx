// @vitest-environment happy-dom
/** The page a club brings its members in on: read, put right, in, and back again. */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";

import { EN } from "../../i18n/en.ts";
import { LANGUAGES } from "../../i18n/languages.ts";
import { clean, control, dialog, draw, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { StaffApp } from "../../app/StaffApp.tsx";
import { staff } from "../../staff/state.ts";
import { clear, desk } from "./desk.ts";
import { fieldNamed, FIELDS, guess, ownHeadings } from "./logic/fields.ts";
import { emptyHeads } from "./Take.tsx";
import { madeUp } from "./testing/lists.ts";

const HEAD = "Nr;Vorname;Nachname;Geb.;E-Mail;Straße;Ort;Eintritt;Haushalt;Zahler;Beitrag;IBAN;Mandat vom;Letzte Lastschrift;Allergien";
const BAD = [
  HEAD,
  "9001;Selina;Brandtner;1.5.1985;s@new.dev;Weg 4;Ahornfeld;1.1.2015;77;ja;Familie;DE89370400440532013000;1.1.2015;15.2.2026;Nüsse",
  "9002;Milan;Brandtner;9.6.2015;s@new.dev;Weg 4;Ahornfeld;1.1.2020;77;;;;;;",
  "9003;Uwe;Simonsen;31.2.1970;;Weg 5;Ahornfeld;1.1.2020;;;;;;;",
  "9004;;;;;;;;;;;;;;",
  "9005;Tilda;Eberts;1.1.2016;;Weg 6;Ahornfeld;1.1.2020;;;;;;;",
].join("\n");
const paste = async (page: HTMLElement, text: string) => {
  await press(control(page, "Paste cells instead"));
  await type(page.querySelector("textarea"), text);
  await press(control(page, "Read them"));
};
const row = (page: HTMLElement, words: RegExp) => [...page.querySelectorAll<HTMLElement>(".im-faults > li")].find((li) => words.test(textOf(li)))!;
beforeEach(async () => { await clean(); sessionStorage.clear(); desk.set({ list: null, loose: false, work: { is: "none" } }); });
afterEach(async () => act(async () => clear()));

describe("bringing a list in", () => {
  it("shows what is wrong, takes it right, and brings the rest in without a mail", async () => {
    const { page, world } = await openStaff("import", { as: "nils" });
    const before = world.rows.get("members")!.length;
    const mails = world.rows.get("messages")!.length;
    await paste(page, BAD);
    expect(textOf(page.querySelector(".shirt .no"))).toBe("1");
    expect(textOf(page)).toContain("“Allergien” is left out.");
    expect(textOf(page)).not.toContain("Nüsse");
    expect(textOf(row(page, /Simonsen/))).toMatch(/31\.2\.1970.*There is no such day\. Left out\./);
    expect(textOf(row(page, /Familie/))).toContain("This should be a sum.");
    await press(control(row(page, /Familie/), "Use the fee sheet"));
    await press(control(row(page, /One mail address for 2 people\. Selina signs in/), "That is right"));
    await press(control(row(page, /Simonsen/), /^Type it/));
    await type(field(row(page, /Simonsen/), "Birthday"), "28.2.1970");
    await press(control(row(page, /Simonsen/), "Take this"));
    expect(row(page, /Simonsen/)).toBeUndefined();
    // A reload loses nothing.
    await act(async () => desk.set({ list: null, loose: false }));
    const again = await draw(<StaffApp />);
    expect(row(again, /Familie/).className).toBe("done");
    await press(control(again, /Import 4 people/));
    expect(textOf(again)).toContain("Nobody got a mail.");
    expect([world.rows.get("members")!.length - before, world.rows.get("messages")!.length - mails]).toEqual([4, 0]);
    expect(sessionStorage.length).toBe(0);
    // The same file once more changes nothing.
    await press(control(again, "Take another file"));
    await paste(again, BAD.replace("31.2.1970", "28.2.1970"));
    expect(textOf(again)).toContain("All 4 people are here already. Nothing was changed.");
    await press(control(again, "Show what is different"));
    expect(textOf(again)).toContain("Nothing is different.");
    // And back out.
    await press(control(again, "Take this import back"));
    await press(control(dialog(), "Throw 4 people away"));
    expect(textOf(again)).toContain("4 people were taken back.");
    expect(world.rows.get("members")!.length).toBe(before);
  });
  it("asks what only the club knows before it begins", async () => {
    const { page } = await openStaff("import", { as: "nils" });
    await paste(page, "Vorname;Nachname;Geb.;Straße;Ort;IBAN\nAnna;Neumannsen;1.1.1980;Weg 1;X;DE89370400440532013000\nBen;Neumannsen;1.1.2015;Weg 1;X;");
    expect(has(page, /questions left/)).toBe(true);
    await press(control(page, "Make households from the same address"));
    await type(field(page, "Last debited on"), "0002-02-01");
    expect(has(page, /2 questions left/)).toBe(true);
    await type(field(page, "Last debited on"), "2026-02-01");
    await type(field(page, "Signed on"), "2020-02-01");
    expect(has(page, /Import 2 people/)).toBe(true);
  });
  it("lets a column be put right, but never one that speaks of health", async () => {
    const { page } = await openStaff("import", { as: "nils" });
    await paste(page, "Rufzeichen;Nachname;Krankheiten\nAnna;Neumannsen;Asthma");
    await press(control(page, "Change “Rufzeichen”"));
    await type(page.querySelector(".im-cols select"), "first");
    expect(desk.get().list!.map).toEqual(["first", "last", null]);
    expect(has(page, "Change “Krankheiten”")).toBe(false);
    expect(textOf(page)).not.toContain("Asthma");
  });
  it("says so when it is no list, or when somebody else's is on its way", async () => {
    const { page, world } = await openStaff("import", { as: "nils" });
    await paste(page, "hello");
    expect(textOf(page.querySelector('[role="alert"]'))).not.toBe("");
    const boss = { id: "", name: "", roles: [] };
    await act(async () => { world.save(boss, "imports", { sheet: "a", plan: "b", people_wanted: 5, under_way: "1" }); });
    staff.set({ version: staff.get().version + 1 });
    await settle();
    expect(textOf(page)).toMatch(/A list of 5 people stopped halfway|bringing in 5 people right now/);
  });
  it("that broke off goes on the next day, with the same file and the same answers", async () => {
    const { page, world } = await openStaff("import", { as: "nils" });
    const list = "Vorname;Nachname;Geb.;Eintritt;IBAN;Mandat vom;Letzte Lastschrift;Ermäßigung;Ermäßigung bis\n" +
      "Selina;Brandtner;1.5.1985;1.1.2015;DE89370400440532013000;1.1.2015;15.2.2026;Studentin;1.3.2027";
    const save = world.save.bind(world);
    world.save = (who, table, values, ...rest) => { if (table === "import_parts" && values["what"] === "mandates") throw new TypeError("Failed to fetch"); return save(who, table, values, ...rest); };
    await paste(page, list);
    await press(control(page, /Import 1 person/));
    await settle();
    expect(textOf(page)).toContain("It stopped halfway");
    world.save = save;
    // The window was closed, and it is another day.
    await act(async () => { clear(); desk.set({ work: { is: "none" } }); world.setNow(world.now() + 26 * 3_600_000); });
    staff.set({ version: staff.get().version + 1 });
    await settle();
    expect(textOf(page)).toContain("Take the same file to go on");
    await paste(page, list);
    expect(textOf(page)).toContain("This is the same list.");
    await press(control(page, /Go on$/));
    await settle();
    expect(world.rows.get("people")!.filter((p) => p["last_name"] === "Brandtner").length).toBe(1);
    expect(world.rows.get("imports")!.at(-1)).toMatchObject({ state: "done" });
  });
  it("says before it starts how long it takes, and holds the window and the computer until it is over", async () => {
    const { page } = await openStaff("import", { as: "nils" });
    const held: string[] = [];
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async (what: string) => { held.push(what); return { release: async () => void held.push("released") }; } } });
    const asks = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    await paste(page, madeUp(400, { domain: "new.dev" }).text.replaceAll(/\n0*(\d+);/g, (_, n: string) => `\n${String(80_000 + Number(n))};`));
    expect(textOf(page)).toMatch(/This takes about 2 minutes\..*window open/);
    expect(asks()).toBe(false);
    let during = false;
    const off = desk.subscribe(() => { if (desk.get().work.is === "in") during ||= asks(); });
    await press([...page.querySelectorAll<HTMLElement>(".next")].at(-1)!);
    await settle();
    off();
    Reflect.deleteProperty(navigator, "wakeLock");
    expect([during, asks(), held]).toEqual([true, false, ["screen", "released"]]);
  });
  it("that was billed can't be taken back, and says why", async () => {
    const { page, world } = await openStaff("import", { as: "nils" });
    await paste(page, madeUp(6, { domain: "new.dev" }).text.replaceAll(/\n0*(\d+);/g, (_, n: string) => `\n${String(8_000 + Number(n))};`));
    await act(async () => undefined);
    const go = [...page.querySelectorAll<HTMLElement>(".next")].at(-1)!;
    await press(go);
    const member = world.rows.get("members")!.at(-1)!;
    world.save({ id: "", name: "", roles: [] }, "consents", { person_id: member["person_id"], purpose: "photo_website", given_at: String(member["created_at"]) });
    await press(control(page, "Take this import back"));
    expect(textOf(dialog())).toContain("This import can no longer be taken back.");
  });
  it("has an empty list whose headings it knows again", () => {
    const t = ((key: string) => EN[key as keyof typeof EN]) as never;
    const heads = emptyHeads(t);
    for (const f of FIELDS.filter((x) => !["name", "gender", "house", "country"].includes(x))) expect(heads.some((h) => fieldNamed(h.replace(/ \d$/, "")) === f), f).toBe(true);
    expect(heads.filter((h) => fieldNamed(h) === null)).toEqual([]);
  });
  it.each(LANGUAGES.filter((x) => x !== "en-US"))("reads the empty sheet it gives out in %s", async (tag) => {
    const words = JSON.parse(readFileSync(`translations/import/${tag}.json`, "utf8")) as Record<string, string>;
    const t = ((key: string) => words[key]) as never;
    const heads = emptyHeads(t);
    const own = ownHeadings((x) => words[`import.field.${x}`] ?? "");
    const kept = ["name", "gender", "house", "country"];
    expect(new Set(guess(heads, [], [], own).map)).toEqual(new Set(FIELDS.filter((x) => !kept.includes(x))));
    expect(heads.filter((_, c) => guess(heads, [], [], own).map[c] === null)).toEqual([]);
  });
});
