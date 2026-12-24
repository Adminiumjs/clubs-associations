/** The bank file: who is in it and who is not, and one save whose answer never comes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { num } from "../../../data/rows.ts";
import type { World } from "../../../data/world.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { booked, cents, makeFiles, moveDue, NoAnswer, openForFile, textOf, uploaded, withdrawFile } from "../../../staff/ports/money.ts";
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
    const next = (await readyFor(murat, { due: day }))!;
    expect(next.bills).toHaveLength(132);
    const [second] = await makeFiles(murat, day, next.bills, { lead: "Fees 2027", run, install });
    expect(second!["message_id"]).not.toBe(file!["message_id"]);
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
  });
});
