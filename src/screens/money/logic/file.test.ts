/** The bank file: who is in it and who is not, and one save whose answer never comes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { num } from "../../../data/rows.ts";
import type { World } from "../../../data/world.ts";
import { newKey, type StaffPort } from "../../../staff/port.ts";
import { booked, cents, correct, lettersPosted, makeFiles, moveDue, NoAnswer, openForFile, tellAnew, textOf, uploaded, withdrawFile } from "../../../staff/ports/money.ts";
import { evening } from "../testing/evening.ts";
import { losing, lost } from "../testing/slow.ts";
import { as, billOf, nameOf, personOf, told } from "../testing/stories.ts";
import { newAccount } from "./bank.ts";
import { clubAccount, installOf, nameOfFile, newDay, readyFor, waitsFor } from "./file.ts";
import { settleBy } from "./settle.ts";

// A whole club is worked out many times over: slow on a busy machine, and no fault.
vi.setConfig({ testTimeout: 120_000 });

const DUE = "2027-02-15";
const fresh = evening(told);
let world: World;
let murat: StaffPort;
let run: string;
beforeEach(async () => {
  ({ world, it: run } = await fresh());
  murat = as(world, "murat");
}, 60_000);
const club = async () => (await murat.rows("settings"))[0]!;
const files = () => murat.rows("debit_files");

describe("who is in the file", () => {
  it("takes all that were told in time, of the run and by the day alone", async () => {
    const ready = (await readyFor(murat, { run }))!;
    expect([ready.bills.length, ready.apart.length, ready.unfit.length]).toEqual([132, 0, 0]);
    expect(ready.total).toBe(ready.bills.reduce((n, b) => n + cents(b["balance"]), 0));
    expect(ready.written.map((w) => w.to)).toEqual(["Lukasz Wilk"]);
    const byDay = (await readyFor(murat, { due: DUE }))!;
    expect([byDay.run?.["id"], byDay.bills.length]).toEqual([ready.run!["id"], 132]);
    expect((await waitsFor(murat)).days.map((d) => [d.due, d.count])).toEqual([[DUE, 132]]);
    expect(await readyFor(murat, { due: "nonsense" })).toBeNull();
  });
  it("leaves out an account that is newer than the mail, and one that is no good", async () => {
    const nadia = personOf(world, "Nadia Haddad");
    await newAccount(murat, await club(), String(nadia["id"]), { holder: "Nadia Haddad", iban: "DE89370400440532013000", signedOn: "2027-02-03" });
    // The payer is told of a day of their own at once; the others stay.
    expect((await readyFor(murat, { run }))!.bills).toHaveLength(131);
    const [mine] = (await waitsFor(murat)).days.filter((d) => d.due !== DUE);
    expect(mine!.count).toBe(1);
    const jan = personOf(world, "Jan Uhland");
    await murat.update("mandates", String(jan["mandate_id"]), { state: "ended" });
    const ready = (await readyFor(murat, { run }))!;
    expect([ready.bills.length, ready.others.reduce((n, o) => n + o.count, 0)]).toEqual([130, 1]);
  });
  it("finds the one line that would send all the others back, before anything is saved", async () => {
    const mandateOf = (name: string) => world.rows.get("mandates")!.find((m) => String(m["id"]) === String(personOf(world, name)["mandate_id"]))!;
    mandateOf("Jan Uhland")["iban"] = (await club())["creditor_iban"];
    mandateOf("Selin Brandt")["reference"] = "MÜLLER #1";
    mandateOf("Nadia Haddad")["iban"] = String(mandateOf("Nadia Haddad")["iban"]).replace(/(.{4})/g, "$1 ");
    const ready = (await readyFor(murat, { run }))!;
    expect(ready.unfit.map((u) => [nameOf(world, u.bill["payer_id"]), u.why]).sort()).toEqual([["Jan Uhland", "own"], ["Selin Brandt", "reference"]]);
    const [file] = await makeFiles(murat, DUE, ready.bills, { lead: "Fees 2027", run });
    expect(await textOf(murat, String(file!["id"]))).toMatchObject({ ok: true, count: 130 });
  });
  it("puts a bill whose mail is not two weeks old into a second file", async () => {
    const jan = billOf(world, "Jan Uhland");
    jan["noticed_on"] = "2027-02-05";
    const ready = (await readyFor(murat, { run }))!;
    expect(ready.apart.map((a) => [nameOf(world, a.bill["payer_id"]), a.why])).toEqual([["Jan Uhland", "notice"]]);
    expect(ready.apart[0]!.due > "2027-02-18").toBe(true);
    expect(ready.bills).toHaveLength(131);
  });
});

describe("what the payers were told", () => {
  it("is what the file takes: a bill that grew since is debited with the sum of the mail, until the payer hears the new one", async () => {
    const jan = billOf(world, "Jan Uhland");
    const was = cents(jan["balance"]);
    await correct(murat, { bill: String(jan["id"]), text: "Swimming", amount: 60_00 }, newKey());
    const ready = (await readyFor(murat, { run }))!;
    expect(ready.raised).toMatchObject([{ told: was, now: was + 60_00 }]);
    const [file] = await makeFiles(murat, DUE, ready.bills, { lead: "Fees 2027", run });
    const line = (await murat.rows("debit_lines")).find((l) => l["bill_id"] === jan["id"])!;
    expect([cents(line["amount"]), cents(file!["total"])]).toEqual([was, ready.total]);
    await uploaded(murat, String(file!["id"]), "x");
    world.setNow(Date.parse("2027-02-16T18:00:00Z"));
    await booked(murat, String(file!["id"]), []);
    const rest = (await murat.row("bills", String(jan["id"])))!;
    expect(cents(rest["balance"])).toBe(60_00);
    // Nobody was told of the rest: it is debited only on a day of its own.
    expect((await openForFile(murat, "2027-12-31")).map((b) => b["id"])).not.toContain(jan["id"]);
    await tellAnew(murat, rest, "2027-03-15");
    const after = (await readyFor(murat, { due: "2027-03-15" }))!;
    expect(after.bills.map((b) => [b["id"], cents(b["to_debit"])])).toEqual([[jan["id"], 60_00]]);
  });
  it("is nothing for a letter nobody posted, and what a posted letter says for the others", async () => {
    const post = world.rows.get("bills")!.filter((b) => b["posted_on"] !== null && b["posted_on"] !== undefined && String(b["run_id"]) === run);
    expect(post).toHaveLength(5);
    Object.assign(post[0]!, { posted_on: null });
    Object.assign(post[1]!, { posted_on: "2027-02-05" });
    const ready = (await readyFor(murat, { run }))!;
    expect(ready.apart.map((a) => [a.bill["id"], a.why]).sort()).toEqual([[post[0]!["id"], "letter"], [post[1]!["id"], "notice"]].sort());
  });
});

describe("one save, however long it takes", () => {
  const options = { lead: "Fees 2027", pauses: [1, 1, 1] };
  it("looks for the file before it speaks of a failure", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    const heard: string[] = [];
    const [file] = await makeFiles(losing(murat, "debit_files"), DUE, bills, { ...options, run, onSilence: () => heard.push("silence"), onFile: (n, of) => heard.push(`${String(n)}/${String(of)}`) });
    expect(heard).toEqual(["silence", "1/1"]);
    expect([num(file!["count"]), (await files()).length]).toEqual([132, 1]);
  });
  it("finds it when the save is still running while it looks", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    const slow: StaffPort = { ...murat, save: async (table, values, more) => {
      if (table !== "debit_files") return murat.save(table, values, more);
      setTimeout(() => void murat.save(table, values, more), 60);
      throw lost();
    } };
    const [file] = await makeFiles(slow, DUE, bills, { ...options, pauses: [10, 20, 100, 200] });
    expect(num(file!["count"])).toBe(132);
    expect(await files()).toHaveLength(1);
  });
  it("says that it can't know when nothing is there, and a second press makes one file and not two", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    await expect(makeFiles(losing(murat, "debit_files", { kept: false }), DUE, bills, options)).rejects.toBeInstanceOf(NoAnswer);
    // Offline while it looks: that is no answer either.
    const off: StaffPort = { ...losing(murat, "debit_files"), rows: async (table, query) => { if (table === "debit_lines") throw lost(); return murat.rows(table, query); } };
    await expect(makeFiles(off, DUE, bills, options)).rejects.toBeInstanceOf(NoAnswer);
    expect(await files()).toHaveLength(1);
    const [again] = await makeFiles(murat, DUE, bills, options);
    // Another treasurer, with the page open from before.
    const [other] = await makeFiles(as(world, "murat"), DUE, bills, options);
    expect(other!["id"]).toBe(again!["id"]);
    expect(await files()).toHaveLength(1);
    expect(await murat.rows("debit_lines")).toHaveLength(132);
    expect(await openForFile(murat, DUE)).toEqual([]);
    expect((await readyFor(murat, { run }))!.bills).toEqual([]);
  });
  it("lets a refusal be one", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    await makeFiles(murat, DUE, bills.slice(0, 5), options);
    await expect(makeFiles(murat, DUE, bills.slice(3, 8), options), "two of them are in a file already").rejects.not.toBeInstanceOf(NoAnswer);
    expect(await files()).toHaveLength(1);
  });
});

describe("from the file to the money", () => {
  it("is written to the last letter the same, withdrawn, and made anew for another day", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    const install = installOf(await club());
    const [file] = await makeFiles(murat, DUE, bills, { lead: "Fees 2027", run, install });
    const id = String(file!["id"]);
    const [one, two] = [await textOf(murat, id), await textOf(murat, id)];
    if (!one.ok || !two.ok) throw new Error("can't be written");
    expect(one.xml).toBe(two.xml);
    expect(one.xml).toContain("Lukasz Wilk");
    expect(nameOfFile(await club(), file!, [file!])).toBe("SEPA-TSV-Ahornfeld-2027-02-15.xml");
    await uploaded(murat, id, one.fingerprint);
    await withdrawFile(murat, id);
    expect((await murat.row("debit_files", id))!["state"]).toBe("withdrawn");
    const day = newDay(murat);
    expect(day >= "2027-02-22").toBe(true);
    await moveDue(murat, bills, day);
    // The mails go again by themselves. Whoever gets a letter waits until somebody says that the new one is in the post.
    const early = (await readyFor(murat, { due: day }))!;
    expect([early.bills.length, early.apart.map((a) => a.why)]).toEqual([127, Array(5).fill("letter")]);
    await lettersPosted(murat, early.apart.map((a) => a.bill), "2027-02-08");
    const next = (await readyFor(murat, { due: day }))!;
    expect(next.bills).toHaveLength(132);
    const [second] = await makeFiles(murat, day, next.bills, { lead: "Fees 2027", run, install });
    expect(second!["bank_ref"]).not.toBe(file!["bank_ref"]);
    const text = await textOf(murat, String(second!["id"]));
    expect(text.ok && text.xml !== one.xml).toBe(true);
  });
  it("is booked with less than it asked for: whoever is missing stays open and comes into no new file by itself", async () => {
    const bills = (await readyFor(murat, { run }))!.bills;
    const [file] = await makeFiles(murat, DUE, bills, { lead: "Fees 2027", run });
    const lines = await murat.rows("debit_lines");
    const jan = lines.find((l) => nameOf(world, l["payer_id"]) === "Jan Uhland")!;
    const total = lines.reduce((n, l) => n + cents(l["amount"]), 0);
    expect(settleBy(lines, total).state).toBe("whole");
    expect(settleBy(lines, total - cents(jan["amount"]))).toMatchObject({ state: "short", missingCents: cents(jan["amount"]) });
    await uploaded(murat, String(file!["id"]), "x");
    world.setNow(Date.parse("2027-02-16T18:00:00Z"));
    await booked(murat, String(file!["id"]), [String(jan["id"])]);
    await booked(murat, String(file!["id"]), [String(jan["id"])]).catch(() => undefined);
    const bill = (await murat.row("bills", String(jan["bill_id"])))!;
    expect(cents(bill["balance"])).toBe(cents(jan["amount"]));
    expect(await murat.rows("debit_files", { where: [{ column: "state", op: "eq", value: "booked" }] })).toHaveLength(1);
    const waits = await waitsFor(murat);
    expect([waits.days, waits.back]).toEqual([[], 1]);
    await moveDue(murat, [bill], "2027-03-15");
    expect((await waitsFor(murat)).days.map((d) => [d.due, d.count])).toEqual([["2027-03-15", 1]]);
  });
  it("names an account of the club that has changed since the last file", async () => {
    expect(await clubAccount(murat, await club())).toMatchObject({ missing: [], last4: "0815", before: null });
    const [file] = await makeFiles(murat, DUE, (await readyFor(murat, { run }))!.bills, { lead: "Fees 2027" });
    await uploaded(murat, String(file!["id"]), "x");
    expect(await clubAccount(murat, { ...(await club()), creditor_iban: "DE89370400440532013000" })).toMatchObject({ before: "0815", last4: "3000" });
    expect((await clubAccount(murat, { ...(await club()), creditor_iban: "DE00", creditor_id: null, creditor_name: "" })).missing).toEqual(["name", "iban", "creditor"]);
    await murat.setCurrency("CHF");
    expect((await clubAccount(murat, await club())).missing).toEqual(["euro"]);
    await murat.setCurrency("EUR");
  });
});
