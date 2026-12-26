// @vitest-environment happy-dom
/** The demo: its days, its stories, the bar, the website's card and a new start. Played with a real mouse in `e2e/visual`. */
import { demoJsonIssues } from "@adminiumjs/app-kit/demo";
import { demoTypesMatch } from "@adminiumjs/app-kit/testing";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { groupBy, idOf, num, str, yes, type Row } from "../data/rows.ts";
import { sampleRows, textsOf } from "../data/sample/index.ts";
import { TEAM } from "../data/sample/team.ts";
import { addDays, dayIn, timeIn } from "../i18n/format.ts";
import { LANGUAGES, languageStore } from "../i18n/locale.ts";
import { TABLES } from "../manifest/tables.ts";
import { staff } from "../staff/state.ts";
import { customer } from "../state/customer.ts";
import { clean, control, dialog, draw, press, settle, textOf } from "../testing/render.tsx";
import { DemoRoot } from "./boot.tsx";
import { answer, shownPersona, shownScreen } from "./bridge.ts";
import { dayNow, mondayFor, moveTo, rewriter } from "./calendar.ts";
import { CARD_MESSAGES, DEMO_CARD, DEMO_DIR, PERSONAS } from "./card.ts";
import { DemoClub, type Season } from "./company.ts";
import { isDone, lookAs, scene, stage, startOver, takeStep, tellStory, theClub } from "./stage.ts";
import { marksOf, STORIES, type Eyes, type Scene } from "./stories.ts";
import { DEMO_WORDS, demoWord, isClubWord, withoutWord, type DemoWord } from "./words.ts";

const TODAY = "2027-02-20";
/** The turns of the year, a leap day, the days the clocks change, and the days beside the one it plays on. */
const DAYS = ["2026-12-25", "2026-12-31", "2027-01-01", "2027-01-19", "2027-03-01", "2027-03-02", "2027-03-28", "2027-06-30", "2027-10-31", "2028-02-29", "2028-03-06", "2029-03-04", "2030-03-05"];
const SEASONS = ["march", "january"] as const satisfies readonly Season[];
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const out = vi.fn(() => Promise.reject(new Error("the demo asked another machine")));
const complained = vi.spyOn(console, "error");
beforeEach(async () => {
  vi.stubGlobal("fetch", out);
  sessionStorage.clear();
  localStorage.clear();
  complained.mockClear();
  languageStore.set({ language: "en-US" });
  await startOver(TODAY);
});
afterEach(async () => {
  await clean();
  vi.unstubAllGlobals();
  expect(out).not.toHaveBeenCalled();
  expect(complained).not.toHaveBeenCalled();
});

describe("its days", () => {
  it("plays on the first Monday of March to come, whichever day it is opened", () => {
    for (let day = "2026-12-01", i = 0; i < 1500; i += 1, day = addDays(day, 1)) {
      const monday = mondayFor(day);
      expect([weekday(monday), monday.slice(5, 7), Number(monday.slice(8)) <= 7, monday >= day, monday <= addDays(day, 371)], day).toEqual([1, "03", true, true, true]);
    }
  });
  it("is not over yet for a visitor on the other side of the date line, on either side of it", () => {
    const now = Date.parse("2027-06-11T11:00:00Z");
    expect([dayNow("Europe/Berlin", now, "Pacific/Kiritimati"), dayNow("Europe/Berlin", now, "Pacific/Pago_Pago"), dayNow("Europe/Berlin", now, "Europe/Berlin")]).toEqual(["2027-06-12", "2027-06-11", "2027-06-11"]);
  });
  it("moves what hangs on the year by years and a day of the season by weeks, in a row as in a text", () => {
    const on = moveTo("2028-03-06");
    expect([on("2027-03-02", "trainings.starts_at"), on("2026-12-31", "book_years.to_on"), on("1986-05-04", "people.born_on"), on("2027-01-01", "")]).toEqual(["2028-03-07", "2027-12-31", "1987-05-04", "2028-01-01"]);
    expect(rewriter(on)("Fees 2027, on Fri 19 Mar 2027 and am 19. März 2027")).toBe("Fees 2028, on Fri 24 Mar 2028 and am 24. März 2028");
    expect(weekday("2028-03-24")).toBe(5);
  });
  it.each(DAYS.flatMap((day) => SEASONS.map((season) => [day, season] as const)))("adds up, with nothing that has happened still to come and nothing to come in the past: %s, %s", (today, season) => {
    const c = new DemoClub("en-US", { today, season });
    const rows = (ref: string) => c.rows.get(ref)!;
    const now = c.now();
    const day = dayIn(new Date(now).toISOString(), c.zone);
    expect([day >= today, timeIn(new Date(now).toISOString(), c.zone)]).toEqual([true, "19:00"]);
    // What is written down has happened.
    for (const t of TABLES) for (const r of rows(t.ref)) for (const column of ["created_at", "noticed_on", "paid_at", "returned_on", "issued_on", "invited_on", "came_at", "signed_on", "joined_on", "uploaded_at"]) {
      const v = str(r[column] ?? null);
      if (v !== null) expect(v.length === 10 ? v <= day : Date.parse(v) <= now, `${t.ref}.${column} ${String(r["id"])}: ${v}`).toBe(true);
    }
    // What is planned is still to come.
    // One list of the last week nobody has ticked yet: the trainer is asked for it.
    expect(rows("trainings").filter((t) => t["state"] === "planned" && Date.parse(String(t["starts_at"])) < now)).toHaveLength(season === "march" ? 1 : 0);
    for (const m of rows("meetings")) if (["planned", "invited"].includes(String(m["state"]))) expect(Date.parse(String(m["starts_at"])), "a meeting").toBeGreaterThan(now);
    for (const g of rows("training_slots")) expect(rows("trainings").filter((t) => idOf(t["slot_id"]) === String(g["id"])).every((t) => weekday(dayIn(String(t["starts_at"]), c.zone)) === ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(String(g["weekday"]))), "a training on its weekday").toBe(true);
    // Each bill is the sum of its lines, and each part of a run the sum of its bills.
    const dues = groupBy(rows("dues"), "bill_id");
    const cents = (v: unknown) => Math.round((num(v) ?? 0) * 100);
    for (const b of rows("bills")) expect(cents(b["total"]), `bill ${String(b["number_seq"])}`).toBe((dues.get(String(b["id"])) ?? []).reduce((n, d) => n + cents(d["amount"]), 0));
    for (const r of rows("fee_runs")) expect(rows("bills").filter((b) => idOf(b["run_id"]) === String(r["id"])).length).toBe(num(r["payers_wanted"]));
    // Every slip in the book is dated in the year it stands in.
    const years = new Map(rows("book_years").map((y) => [String(y["id"]), y]));
    for (const e of rows("entries")) { const y = years.get(idOf(e["year_id"])!)!; expect(String(e["day"]).slice(0, 10) >= String(y["from_on"]).slice(0, 10) && String(e["day"]).slice(0, 10) <= String(y["to_on"]).slice(0, 10), `entry ${String(e["number_seq"])}`).toBe(true); }
    // Each step of the season's stories has a page to open, and nothing in it is done before anybody pressed.
    const s: Scene = { c, marks: marksOf(c) };
    for (const story of STORIES.filter((x) => (x.season ?? "march") === season)) for (const [n, step] of story.steps.entries()) if (step.done !== undefined) expect(step.done(s), `${story.id} ${String(n + 1)}`).toBe(false);
  }, 60_000);
  it("has legal texts that were published before today, whichever day that is", async () => {
    for (const today of ["2026-12-25", "2027-06-11", "2028-02-29"]) {
      await startOver(today);
      const { port } = customer.get();
      expect(Date.parse((await port!.legal()).publishedAt!), today).toBeLessThan(port!.now());
    }
  });
  it("stands still after a quarter of an hour, however long the page stays open", () => {
    vi.useFakeTimers({ now: Date.parse("2027-02-20T08:00:00Z"), toFake: ["Date"] });
    try {
      const c = new DemoClub("en-US");
      vi.setSystemTime(Date.parse("2027-02-22T20:00:00Z"));
      const now = new Date(c.now()).toISOString();
      expect([dayIn(now, c.zone), timeIn(now, c.zone)]).toEqual(["2027-03-01", "19:15"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

const page = () => document.querySelector<HTMLElement>(".demo")!;
const main = () => textOf(document.querySelector(".demo main"));
const bar = () => textOf(document.querySelector(".dm-bar"));
const strip = () => textOf(document.querySelector(".dm-strip"));
const BROKEN = /[Dd]id not load|went wrong|not here any ?more|is not here|undefined|NaN|Invalid Date|\{\w+\}/;
const word = (key: string, values?: Record<string, string>) => demoWord("en-US", key as DemoWord, values);

describe("the stories", () => {
  for (const day of [TODAY, "2028-02-29"])
    for (const story of STORIES)
      it(`${story.id}, on ${day}: whoever skips every step still finds a page with something on it, and a way on`, async () => {
        await startOver(day);
        await draw(<DemoRoot />);
        await act(() => tellStory(story.id));
        for (let n = 0; n < story.steps.length; n += 1) {
          await act(() => takeStep(n));
          await settle();
          const { eyes } = story.steps[n]!.at(scene());
          expect(stage.get().eyes).toEqual(eyes);
          expect(main().length, `step ${String(n + 1)}: ${main()}`).toBeGreaterThan(60);
          expect(main()).not.toMatch(BROKEN);
          expect(strip()).not.toMatch(BROKEN);
          const last = n === story.steps.length - 1;
          if (isDone(n)) expect(textOf(control(page(), last ? word("demo.other") : word("demo.next")))).not.toBe("");
          else if (!last) expect(textOf(control(page(), word("demo.skip")))).not.toBe("");
        }
        await press(control(page(), word("demo.all")));
        expect(document.querySelectorAll(".dm-all button")).toHaveLength(story.steps.length);
      }, 30_000);
  it("the round opens with who the club is and what to press", async () => {
    await draw(<DemoRoot />);
    expect(strip()).toMatch(/TSV Ahornfeld, a made-up club with 240 members\. Try it in five steps.*Press “Can't come” beside Mila/);
    expect(main()).toContain("Dolphins");
  });
  it("begin again with the club as it was, whatever the last one left behind", async () => {
    await draw(<DemoRoot />);
    await act(() => tellStory("month"));
    await act(() => takeStep(2));
    expect(theClub().rows.get("entries")!.some((e) => !yes(e["sorted"]) && String(e["day"]) < theClub().on("2027-02-01", ""))).toBe(false);
    await act(() => tellStory("month"));
    expect([isDone(0), theClub().rows.get("entries")!.filter((e) => !yes(e["sorted"])).length]).toEqual([false, 9]);
  });
  it("a phone without a signal keeps what was ticked, and sends it once it has one", async () => {
    await draw(<DemoRoot />);
    await act(() => tellStory("marks"));
    await act(() => takeStep(1));
    await settle();
    const before = theClub().rows.get("attendance")!.length;
    await press([...document.querySelectorAll<HTMLElement>("main button, .demo button")].find((b) => /^Done: \d+ are here/.test(textOf(b)))!);
    await settle();
    expect([isDone(1), theClub().rows.get("attendance")!.length]).toEqual([true, before]);
    await act(() => takeStep(2));
    await vi.waitFor(async () => { await settle(); expect(isDone(2)).toBe(true); });
    expect(theClub().rows.get("attendance")!.length).toBeGreaterThan(before + 10);
  });
});

describe("the bar", () => {
  it("opens the first page of everybody it names, and says whose it is", async () => {
    await draw(<DemoRoot />);
    await press(document.querySelector<HTMLElement>(".dm-who")!);
    const names = [...dialog().querySelectorAll(".dm-people button b")].map(textOf);
    expect(names).toEqual(["Selin Brandt", "Irina Petrov", "Dirk Naumann", "Not a member yet", ...TEAM.map((p) => p.name)]);
    for (const [i, name] of names.entries()) {
      if (i > 0) await press(document.querySelector<HTMLElement>(".dm-who")!);
      await press(dialog().querySelectorAll<HTMLElement>(".dm-people button")[i]!);
      await settle();
      expect(bar()).toContain(name === "Not a member yet" ? "You" : name);
      expect(main().length, name).toBeGreaterThan(40);
      expect(main(), name).not.toMatch(BROKEN);
    }
  }, 60_000);
  it("whoever signs out picks whose eyes come next", async () => {
    await draw(<DemoRoot />);
    await act(() => lookAs({ side: "staff", id: "tobias" }));
    await act(async () => { await staff.get().port!.signOut(); });
    expect(textOf(dialog())).toContain(word("demo.pick.title"));
  });
  it("a new start keeps nothing that was typed or done, but the language and the light", async () => {
    await draw(<DemoRoot />);
    const counts = () => JSON.stringify([...theClub().rows].map(([ref, rows]) => [ref, rows.length]));
    const before = counts();
    for (const key of ["clubs-somebody", "clubs-join", "app-luggage"]) sessionStorage.setItem(key, "Robin Test");
    localStorage.setItem("clubs-hall-tobias-1", "x");
    localStorage.setItem("clubs-language", "en-US");
    await act(() => tellStory("join"));
    await act(() => takeStep(1));
    expect(counts()).not.toBe(before);
    await act(() => answer({ type: "adminium:demo:set", dv: 1, theme: "dark" }));
    await press(control(page(), word("demo.again")));
    await settle();
    expect([counts(), Object.keys(sessionStorage).join(), Object.keys(localStorage).filter((k) => k !== "clubs-language"), staff.get().theme, stage.get().story, stage.get().at]).toEqual([before, "", [], "dark", "round", 0]);
  });
});

describe("its words", () => {
  const keys = Object.keys(DEMO_WORDS["en-US"]!);
  const written = (tag: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "translations", "demo", `${tag}.json`), "utf8")) as Record<string, string>;
  const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  it.each([...LANGUAGES])("have the same marks as the English ones, and none that nobody says: %s", (tag) => {
    const words = written(tag);
    for (const [key, text] of Object.entries(words)) expect([key, keys.includes(key), marks(text), text.trim() !== ""]).toEqual([key, true, marks(written("en-US")[key] ?? ""), true]);
  });
  it.each([...LANGUAGES])("name no two things of the club alike, or a change of the language mixes them up: %s", (tag) => {
    const club = Object.entries(written(tag)).flatMap(([key, text]) => (key.startsWith("club.") ? [text] : []));
    expect(club.filter((text, i) => club.indexOf(text) !== i)).toEqual([]);
  });
  it("are all said somewhere, and every step has its own", () => {
    const sources = readdirSync(import.meta.dirname).filter((f) => /^(Bar|card)\.tsx?$/.test(f)).map((f) => readFileSync(join(import.meta.dirname, f), "utf8")).join("\n");
    const said = new Set([
      ...STORIES.flatMap((s) => ["title", "sub", ...s.steps.map((_, i) => String(i + 1))].map((k) => `demo.${s.id}.${k}`)),
      ...TEAM.map((p) => `demo.do.${p.key}`), ...["jersey", "soft", "poster", "pennant"].flatMap((l) => [`demo.look.${l}`, `demo.look.${l}Sub`]),
      ...Object.keys(PERSONAS).flatMap((p) => [`demo.persona.${p}`, `demo.persona.${p}.who`]), ...DEMO_CARD.screens.map((s) => s.labelKey),
    ]);
    for (const key of said) expect(keys).toContain(key);
    expect(keys.filter((key) => !key.startsWith("club.") && !said.has(key) && !sources.includes(`"${key}"`))).toEqual([]);
  });
  it("the club's own have one each, and follow the page's language; what a visitor typed stays", () => {
    const texts = textsOf(sampleRows());
    expect(withoutWord(texts)).toEqual([]);
    expect(isClubWord("Swimming")).toBe(true);
    const c = theClub();
    const petra = { id: "petra", name: "Petra Winkler", roles: ["board"] };
    const [first] = c.rows.get("departments")!;
    (first as Row)["note_typed"] = "Typed by a visitor.";
    expect(petra.name).toBe(c.person("Petra Winkler")["name"]);
    c.speak("de-DE");
    expect(c.rows.get("departments")!.map((d) => d["name"])).toEqual(["Fußball", "Turnen", "Schwimmen", "Blaskapelle"]);
    expect(first!["note_typed"]).toBe("Typed by a visitor.");
    c.speak("en-US");
    expect(c.rows.get("departments")!.map((d) => d["name"])).toEqual(["Football", "Gymnastics", "Swimming", "Brass band"]);
  });
});

describe("the website's card", () => {
  const document_ = () => {
    const labels = (key: string) => Object.fromEntries(Object.entries(CARD_MESSAGES).map(([tag, words]) => [tag, words[key]]));
    const { screens, personas, clock } = DEMO_CARD;
    return {
      v: 1, appKey: DEMO_CARD.appKey, base: `/demo/${DEMO_DIR}/app/`, frames: DEMO_CARD.frames,
      screens: screens.map(({ labelKey, shortcuts, ...s }) => ({ ...s, labels: labels(labelKey), ...(shortcuts === undefined ? {} : { shortcuts: shortcuts.map((c) => ({ id: c.id, icon: c.icon, labels: labels(c.labelKey) })) }) })),
      personas: personas.map((p) => ({ id: p.id, icon: p.icon, labels: labels(p.labelKey) })), clock: { advance: [], reset: { labels: labels(clock.reset.labelKey) } },
    };
  };
  it("is one the website can show, and every shortcut is a story", () => {
    expect(demoJsonIssues(document_(), { appKey: "clubs", dir: DEMO_DIR })).toEqual([]);
    // The website holds this file against its own before it shows the demo.
    expect(demoTypesMatch(pathToFileURL(resolve("src/demo-types.ts")))).toBe(true);
    const all = DEMO_CARD.screens.flatMap((s) => (s.shortcuts ?? []).map((c) => c.id));
    expect([...all].sort()).toEqual(STORIES.map((s) => s.id).filter((id) => id !== "round").sort());
  });
  it("opens each of its screens and stories, and says what is on show", async () => {
    await draw(<DemoRoot />);
    for (const screen of DEMO_CARD.screens) {
      await act(() => answer({ type: "adminium:demo:go", dv: 1, screen: screen.id }));
      await settle();
      expect([shownScreen(), shownPersona(), stage.get().story]).toEqual([screen.id, screen.persona, null]);
      for (const shortcut of screen.shortcuts ?? []) {
        await act(() => answer({ type: "adminium:demo:do", dv: 1, shortcut: shortcut.id }));
        expect(stage.get().story).toBe(shortcut.id);
      }
    }
    for (const persona of Object.keys(PERSONAS)) {
      await act(() => answer({ type: "adminium:demo:set", dv: 1, persona }));
      expect(shownPersona()).toBe(persona);
    }
    await act(() => answer({ type: "adminium:demo:reset", dv: 1 }));
    expect([shownScreen(), stage.get().story, (stage.get().eyes as Eyes).side]).toEqual(["home", "round", "member"]);
  }, 60_000);
});
