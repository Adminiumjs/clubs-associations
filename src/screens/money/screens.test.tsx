// @vitest-environment happy-dom
/** The money screens as the treasurer and the board press them: one next step, and nothing twice. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { World } from "../../data/world.ts";
import { goStaff, staff } from "../../staff/state.ts";
import { cents } from "../../staff/ports/money.ts";
import type { StaffPort } from "../../staff/port.ts";
import type { StaffView } from "../../surface-nav.ts";
import { clean, control, dialog, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { evening } from "./testing/evening.ts";
import { losing, lost } from "./testing/slow.ts";
import { bankList, beforeList, billOf, january, saved, told } from "./testing/stories.ts";

const evenings = { january: evening((w) => { january(w); return ""; }), saved: evening(saved), told: evening(told), list: evening((w) => { beforeList(w); return bankList(w); }), march: evening(() => "") };
vi.setConfig({ testTimeout: 60_000 });
afterEach(async () => { await clean(); localStorage.clear(); vi.useRealTimers(); });

async function at(story: keyof typeof evenings, as: string, view: StaffView, rest?: (it: string) => string, wrap?: (port: StaffPort) => StaffPort): Promise<{ page: HTMLElement; world: World; it: string }> {
  const made = await evenings[story]();
  const { page, world } = await openStaff(view, { as, now: made.world.now(), ...(rest === undefined ? {} : { rest: rest(made.it) }), prepare: (world) => { for (const [ref, rows] of made.world.rows) world.rows.set(ref, rows); } });
  if (wrap !== undefined) await act(async () => staff.set({ port: wrap(staff.get().port!) }));
  await act(async () => staff.set({ version: staff.get().version + 1 }));
  await settle();
  return { page, world, it: made.it };
}
const next = (page: ParentNode): HTMLElement => {
  const all = [...page.querySelectorAll<HTMLElement>(".next")];
  expect(all, "one next step a page").toHaveLength(1);
  return all[0]!;
};
const again = (page: HTMLElement) => press(control(page, /^That is right/));

describe("the yearly run", () => {
  it("asks its four questions, is saved, and stands with the second person", async () => {
    const { page, world } = await at("january", "murat", "run", () => "new-2027");
    expect(textOf(page)).toContain("150 payers owe");
    expect(textOf(next(page))).toContain("4 questions left");
    for (let i = 0; i < 4; i += 1) await again(page);
    expect(textOf(next(page))).toContain("Save 150 bills");
    // Closed and opened again: the answers are still there.
    await act(async () => goStaff("runs"));
    await settle();
    await act(async () => goStaff("run", "new-2027"));
    await settle();
    expect(textOf(next(page))).toContain("Save 150 bills");
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("150 bills are saved"), 20_000);
    expect(textOf(next(page))).toContain("Give it to a second person");
    expect(world.rows.get("bills")!.filter((b) => b["term"] !== "2026" && String(b["due_on"]).startsWith("2027")).length).toBe(150);
    expect(world.rows.get("messages")!.filter((m) => m["kind"] === "notice" && m["bill_id"] !== null && String(m["created_at"]) >= "2027-01-17")).toEqual([]);
  });
  it("leaves out whoever is billed later, and says so on the button", async () => {
    const { page } = await at("january", "murat", "run", () => "new-2027");
    await press(control(page, "Later"));
    for (let i = 0; i < 3; i += 1) await again(page);
    expect(textOf(next(page))).toContain("Save 149 bills");
  });
  it("goes on where it stopped", async () => {
    const { page, world } = await at("january", "murat", "run", () => "new-2027", (port) => losing(port, "fee_run_parts", { at: 2 }));
    for (let i = 0; i < 4; i += 1) await again(page);
    await press(next(page));
    await settle();
    await vi.waitFor(() => expect(textOf(next(page))).toContain("Go on"), 20_000);
    const half = world.rows.get("bills")!.filter((b) => b["way"] !== undefined && String(b["due_on"]).startsWith("2027")).length;
    expect(half).toBeGreaterThan(0);
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("150 bills are saved"), 20_000);
    const payers = world.rows.get("bills")!.filter((b) => String(b["due_on"]).startsWith("2027")).map((b) => String(b["payer_id"]));
    expect([payers.length, new Set(payers).size]).toEqual([150, 150]);
  });
  it("is announced by the board, after one question", async () => {
    const { page, world, it: run } = await at("saved", "petra", "run", (id) => id);
    expect(textOf(page)).toContain("What Murat Aydin decided");
    expect(textOf(next(page))).toContain("Announce to 150 payers");
    await press(next(page));
    expect(textOf(dialog())).toContain("145");
    await press(control(dialog(), /^Yes/));
    await vi.waitFor(() => expect(textOf(page)).toContain("150 payers have been told"), 30_000);
    expect(world.rows.get("fee_runs")!.find((r) => String(r["id"]) === run)!["state"]).toBe("announced");
  });
  it("is asked of one person, who sends it back with a word that stands on it", async () => {
    const { page, world, it: run } = await at("saved", "murat", "run", (id) => id);
    expect(textOf(page)).toContain("Copy the link to this page");
    await press(control(page, "Take it back"));
    await vi.waitFor(() => expect(textOf(next(page))).toContain("Give it to a second person"));
    await type(field(page, "Who looks at it?"), "petra");
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("Petra Winkler was asked by mail"));
    expect(has(page, /^Mail Petra Winkler once more/)).toBe(true);
    const row = () => world.rows.get("fee_runs")!.find((r) => String(r["id"]) === run)!;
    const petra = await openStaff("run", { as: "petra", now: world.now(), rest: run, prepare: (w) => { for (const [ref, rows] of world.rows) w.rows.set(ref, rows); } });
    await press(control(petra.page, "Something is wrong"));
    await press(control(dialog(), /Send it back$/));
    expect(textOf(dialog())).toContain("Write down what is wrong");
    await type(field(dialog(), "What should be changed"), "Nadia has left.");
    await press(control(dialog(), /Send it back$/));
    await vi.waitFor(() => expect(row()).toMatchObject({ state: "writing", sent_back_note: "Nadia has left." }));
    const again = await openStaff("run", { as: "murat", now: world.now(), rest: run, prepare: (w) => { for (const [ref, rows] of world.rows) w.rows.set(ref, rows); } });
    expect(textOf(again.page)).toContain("Petra Winkler sent it back: something is wrong.");
    expect(textOf(again.page)).toContain("Nadia has left.");
  });
  it("can't be announced by whoever made it", async () => {
    const { page } = await at("saved", "murat", "run", (id) => id);
    expect([...page.querySelectorAll(".next")].map(textOf).join()).not.toContain("Announce");
  });
});

describe("a bill that would be another sum by now", () => {
  it("stands on the page of the runs, and changes with one press and its reason", async () => {
    const made = await evenings.told();
    const { page, world } = await openStaff("runs", { as: "murat", now: made.world.now(), prepare: (w) => {
      for (const [ref, rows] of made.world.rows) w.rows.set(ref, rows.map((r) => ({ ...r })));
      const person = w.rows.get("people")!.find((p) => p["last_name"] === "Haas" && p["first_name"] === "Ulla")!;
      Object.assign(w.rows.get("members")!.find((m) => m["person_id"] === person["id"])!, { leaves_on: "2027-06-30", state: "leaving" });
    } });
    await vi.waitFor(() => expect(textOf(page)).toContain("Ulla Haas"), 20_000);
    const lines = () => world.rows.get("dues")!.filter((d) => d["kind"] === "correction").length;
    const before = lines();
    await press(control(page, "Decide"));
    await press(control(dialog(), "Put the bill right"));
    expect([has(dialog(), "Put the bill right"), lines()]).toEqual([true, before]);
    await type(field(dialog(), "Why"), "Left on 30 June");
    await press(control(dialog(), "Put the bill right"));
    await vi.waitFor(() => expect(lines()).toBe(before + 1), 20_000);
  });
});

describe("the bank file", () => {
  it("is made, downloaded, and said to be uploaded, in that order", async () => {
    const { page, world } = await at("told", "murat", "bankfile", (id) => `run-${id}`);
    expect(textOf(next(page))).toContain("Make the file");
    await press(next(page));
    await vi.waitFor(() => expect(textOf(next(page))).toContain("Download the bank file"), 20_000);
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    URL.createObjectURL = () => "blob:x";
    await press(next(page));
    await vi.waitFor(() => expect(textOf(next(page))).toContain("I have uploaded it"));
    expect(names).toEqual(["SEPA-TSV-Ahornfeld-2027-02-15.xml"]);
    vi.restoreAllMocks();
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("Come back on"));
    expect(world.rows.get("debit_files")!.map((f) => f["state"])).toEqual(["sent"]);
  });
  it("does not speak of a failure while the save may still be running", async () => {
    let release = () => undefined as void;
    const { page, world } = await at("told", "murat", "bankfile", (id) => `run-${id}`, (port) => ({ ...port, save: async (table, values, more) => {
      if (table !== "debit_files") return port.save(table, values, more);
      release = () => void port.save(table, values, more);
      throw lost();
    } }));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    await act(async () => next(page).click());
    await pass(3_000);
    expect(textOf(page)).toContain("looking");
    expect(textOf(page)).not.toMatch(/failed|went wrong|not saved/i);
    // A minute later it is there.
    await pass(60_000);
    release();
    await pass(60_000);
    vi.useRealTimers();
    await settle();
    await vi.waitFor(() => expect(textOf(next(page))).toContain("Download the bank file"));
    expect(world.rows.get("debit_files")).toHaveLength(1);
  });
  it("makes nothing for an account that was changed while the page stood open", async () => {
    const { page, world } = await at("told", "murat", "bankfile", (id) => `run-${id}`);
    world.rows.get("settings")![0]!["creditor_iban"] = "DE89370400440532013000";
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("The club's account has just been changed."));
    expect(world.rows.get("debit_files")).toEqual([]);
    expect(textOf(page)).toContain("3000");
    await press(next(page));
    await vi.waitFor(() => expect(world.rows.get("debit_files")).toHaveLength(1), 20_000);
  });
  it("asks for a second pair of eyes when the account is not the one of the last file", async () => {
    const { page, world } = await at("march", "murat", "bankfile", () => "due-2027-03-15");
    const back = world.rows.get("debit_lines")!.filter((l) => l["state"] === "returned").at(-1)!;
    world.rows.get("settings")![0]!["creditor_iban"] = "DE89370400440532013000";
    billOf(world, "Sven Lüders")["due_on"] = "2027-03-15";
    expect(String(back["bill_id"])).toBe(String(billOf(world, "Sven Lüders")["id"]));
    await act(async () => staff.set({ version: staff.get().version + 1 }));
    await settle();
    expect(textOf(page)).toMatch(/It was …0815, now it is …3000/);
    await press(next(page));
    expect(textOf(page)).toContain("Compare it first, then tick this.");
    expect(world.rows.get("debit_files")).toHaveLength(2);
    await act(async () => field(page, /^Another person and I/).click());
    await press(next(page));
    await vi.waitFor(() => expect(world.rows.get("debit_files")).toHaveLength(3), 20_000);
  });
  it("asks for the missing one when the bank credited less", async () => {
    const { page, world } = await at("list", "murat", "bankfile", () => "1");
    expect(textOf(next(page))).toContain("The bank booked");
    await press(control(page, /it is less/));
    await type(field(page, "The sum on the bank's list"), "20610.00");
    expect(textOf(page)).toMatch(/330\.00/);
    expect(world.rows.get("debit_files")!.find((f) => String(f["id"]) === "1")!["state"]).toBe("sent");
  });
});

describe("the bank's list", () => {
  const choose = async (page: HTMLElement, csv: string) => {
    const input = page.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { configurable: true, value: [new File([csv], "umsatz.csv", { type: "text/csv" })] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await vi.waitFor(() => expect(textOf(page)).toContain("Nothing is saved yet"), 10_000);
    await settle();
  };
  it("asks six questions and keeps 23 lines, once", async () => {
    const { page, world, it: csv } = await at("list", "murat", "bank");
    await choose(page, csv);
    expect(textOf(next(page))).toContain("6 answers left");
    expect(textOf(page)).toContain("There was not enough money in the account.");
    for (const name of [/^Try again on/, "Ask for a new account", /^Keep/, /^Split it/, "Walter Novak"]) await press(control(page, name));
    await press([...page.querySelectorAll<HTMLElement>(".mo-lines button")].find((b) => textOf(b) === "No fee, make an entry")!);
    expect(textOf(next(page))).toContain("Save all 23 lines");
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("All 23 lines are saved"), 30_000);
    expect(world.rows.get("bank_lines")).toHaveLength(23);
    await act(async () => { const input = page.querySelector<HTMLInputElement>("input[type=file]")!; Object.defineProperty(input, "files", { configurable: true, value: [new File([csv], "umsatz.csv", { type: "text/csv" })] }); input.dispatchEvent(new Event("change", { bubbles: true })); });
    await vi.waitFor(() => expect(textOf(page)).toContain("You have read this list before."), 10_000);
    expect(world.rows.get("bank_lines")).toHaveLength(23);
  });
});

describe("who is behind", () => {
  it("shows the text first, then sends one reminder each", async () => {
    const { page, world } = await at("march", "murat", "behind");
    expect(textOf(page)).toContain("5 payers owe €643.50 from 6 bills.");
    expect(textOf(next(page)), "the list is older than three days").toContain("Read a new one");
    await press(control(page, "Remind 4 payers"));
    expect(textOf(page)).toContain("Perhaps you only forgot.");
    await press(next(page));
    await vi.waitFor(() => expect(textOf(page)).toContain("4 payers were reminded today."));
    expect(has(page, /^Remind/)).toBe(false);
    expect(cents(billOf(world, "Anke Weiss")["balance"])).toBe(134_50);
  });
  it("sends whoever has died nothing, and leaves the open sum to the treasurer", async () => {
    let name = "";
    const { page, world } = await openStaff("behind", { as: "murat", prepare: (w) => { const late = w.rows.get("bills")!.find((b) => b["state"] === "announced" && b["way"] === "transfer" && Number(b["balance"]) > 0)!; const who = w.rows.get("people")!.find((p) => p["id"] === late["payer_id"])!; name = String(who["name"]); Object.assign(who, { no_mail_since: "2027-02-20", no_mail_reason: "died", gets_mail: false }); } });
    expect(textOf(page)).toContain("Open, and the payer has died");
    expect(textOf(page)).toContain(name);
    expect(world.rows.get("reminders")!.length).toBeGreaterThan(0);
  });
  it("gives the board its own part first, and no button to remind", async () => {
    const { page } = await at("march", "petra", "behind");
    const text = textOf(page);
    expect(text.indexOf("The board decides")).toBeLessThan(text.indexOf("The treasurer reminds"));
    expect(has(page, /^Remind/)).toBe(false);
  });
  it("lets the board write down what it decided, and tells the treasurer", async () => {
    const { page, world } = await at("march", "petra", "behind");
    await press(control(page, "Write down the decision"));
    await type(field(dialog(), "The board has decided to"), "parts");
    await type(field(dialog(), "All of it paid by"), "2027-02-01");
    await press(control(dialog(), "Save the decision"));
    expect(textOf(dialog())).toContain("Take a day that is still to come.");
    await type(field(dialog(), "All of it paid by"), "2027-06-30");
    await type(field(dialog(), "What was agreed"), "20 euros each month.");
    await press(control(dialog(), "Save the decision"));
    await vi.waitFor(() => expect(textOf(page)).toContain("In parts, all of it by Wed 30 Jun. 20 euros each month."));
    expect(textOf(page)).not.toContain("The board decides");
    const murat = await openStaff("behind", { as: "murat", now: world.now(), prepare: (w) => { for (const [ref, rows] of world.rows) w.rows.set(ref, rows); } });
    expect(textOf(murat.page)).toContain("Petra Winkler wrote it down on");
    expect(has(murat.page, /decision|Decide/)).toBe(false);
  });
  it("notes a credit that is paid back, and then that it was", async () => {
    const { page, world } = await at("march", "murat", "behind");
    await press(control(page, "Pay back"));
    await press(control(page, "It is paid back"));
    await press(control(dialog(), "Note it as paid back"));
    expect(world.rows.get("refunds")!.at(-1)!["state"]).toBe("paid");
    expect(textOf(page)).not.toContain("Has a credit");
  });
});

describe("a debit that came back", () => {
  it("says what the bank said, and takes one decision", async () => {
    const { page } = await at("march", "murat", "returned", () => "all");
    await press(control(page, "Sven Lüders"));
    expect(textOf(page)).toContain("There was not enough money in the account.");
    expect(textOf(page)).toContain("It need not mean anything.");
    await press(control(page, /^Try again on/));
    expect(has(page, /^Try again on/)).toBe(false);
    await act(async () => goStaff("returned", "all"));
    await settle();
    expect(textOf(page)).toContain("1 debit came back");
  });
  it("takes another account from the paper that was signed", async () => {
    const { page, world } = await at("march", "murat", "returned", () => "all");
    await press(control(page, "Irina Petrov"));
    await press(control(page, "Enter an account"));
    const sheet = dialog();
    await type(field(sheet, "IBAN"), "DE00 0000");
    await press(control(sheet, /^Save/));
    expect(document.querySelector('[role="dialog"]'), "a wrong number is not taken").not.toBeNull();
    await type(field(sheet, "IBAN"), "DE89 3704 0044 0532 0130 00");
    await type(sheet.querySelector('input[type="date"]'), "2027-02-28");
    await press(control(sheet, /^Save/));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(billOf(world, "Irina Petrov")["way"]).toBe("debit");
  });
});

describe("the fee sheet", () => {
  it("shows a household's bill before anybody is billed", async () => {
    const { page } = await at("march", "murat", "fees");
    await type(field(page, "A household or a member"), "Brandt");
    await press(control(page, "Selin Brandt"));
    expect(textOf(page)).toContain("€336.00");
  });
  it("is copied for next year, changed, and kept", async () => {
    const { page, world } = await at("march", "murat", "fees");
    const before = world.rows.get("fee_rules")!.length;
    await press(control(page, "Copy for 2028"));
    expect(textOf(page)).toContain("Nothing counts before");
    const input = page.querySelector<HTMLInputElement>(".mo-price input")!;
    await type(input, "100.00");
    await press(next(page));
    await vi.waitFor(() => expect(world.rows.get("fee_rules")!.length).toBeGreaterThan(before), 10_000);
    const base = world.rows.get("fee_rules")!.filter((r) => r["code"] === "base");
    expect(base.map((r) => cents(r["amount"]))).toEqual([96_00, 100_00]);
  });
  it("is the treasurer's page: the board has no way into it", async () => {
    const { page } = await at("march", "petra", "fees");
    expect(has(page, "Copy for 2028")).toBe(false);
  });
});
