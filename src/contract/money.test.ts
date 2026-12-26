/**
 * Fees and the bank on a real Adminium, through what the money pages call, as the treasurer and the board: a run from its first
 * look to the last cent, a save whose answer never comes, what came back, and one reminder a step.
 */
import { beforeAll, expect, it, describe } from "vitest";

import { num, yes, type Row } from "../data/rows.ts";
import { addDays } from "../sepa/index.ts";
import { answerOf } from "../screens/money/logic/answers.ts";
import { bankAccounts, keep, known, newAccount, place, readFor, readUntil, takeBackLine, waiting, type Answer, type Found } from "../screens/money/logic/bank.ts";
import { decide, remind, whoIsBehind } from "../screens/money/logic/behind.ts";
import { clubAccount, installOf, nameOfFile, readyFor } from "../screens/money/logic/file.ts";
import { losing } from "../screens/money/testing/slow.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";
import { announce, billedFor, cancelBill, cents, correct, finishRun, makeFiles, NoAnswer, noteRefund, openForFile, preview, readyForLook, refundPaid, saveRun, setPrice, takeBack, textOf, uploaded, withdrawFile } from "../staff/ports/money.ts";
import { clubOn, IBANS, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const german = (c: number): string => `${c < 0 ? "-" : ""}${String(Math.floor(Math.abs(c) / 100))},${String(Math.abs(c) % 100).padStart(2, "0")}`;
interface Booked { day: string; kind: string; text: string; name?: string; sum: number; mandate?: string; end?: string; batch?: string; of?: number; charge?: number }
const csv = (list: readonly Booked[]): Uint8Array =>
  new TextEncoder().encode([HEAD, ...list.map((b) => {
    const d = `${b.day.slice(8, 10)}.${b.day.slice(5, 7)}.${b.day.slice(2, 4)}`;
    return [IBANS[0], d, d, b.kind, b.text, "", b.mandate ?? "", b.end ?? "", b.batch ?? "", b.of === undefined ? "" : german(b.of), b.charge === undefined ? "" : german(b.charge), b.name ?? "", "", "", german(b.sum), "EUR", "Umsatz gebucht"];
  })].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "money", { staff: ["treasurer", "board"] });
    const days = { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" };
    const who: Record<string, { person: Row; member: Row }> = {};
    let murat: StaffPort;
    let petra: StaffPort;
    let run = "";
    const club = async (): Promise<Row> => (await murat.rows("settings"))[0]!;
    /** Signed in for half an hour of the server's clock at a time. */
    const on = async (day: string): Promise<void> => {
      if (day !== "") await co.later(Date.parse(`${day}T18:40:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    const billOf = async (name: string, port = murat): Promise<Row> => {
      const list = (await port.rows("bills", { where: [{ column: "payer_id", op: "eq", value: who[name]!.person["id"] }] })).filter((b) => b["state"] !== "cancelled");
      expect(list, `bills of ${name}`).toHaveLength(1);
      return list[0]!;
    };
    const open = async (name: string): Promise<number> => cents((await billOf(name))["balance"]);
    const mailsOf = async (name: string, kinds: readonly string[]): Promise<Row[]> => {
      const bill = String((await billOf(name))["id"]);
      return (await co.rows("messages")).filter((m) => String(m["bill_id"]) === bill && kinds.includes(String(m["kind"])));
    };

    beforeAll(async () => {
      for (const [first, last, born] of [["Ada", "Berg", "1984-03-01"], ["Ben", "Berg", "1983-05-01"], ["Carl", "Berg", "2018-05-01"], ["Bo", "Falk", "1990-01-01"], ["Cem", "Gul", "1991-01-01"], ["Dana", "Hoff", "1992-01-01"], ["Eli", "Iser", "1993-01-01"], ["Fay", "Jung", "1994-01-01"], ["Gus", "Jung", "1995-01-01"], ["Hugo", "Kern", "1996-01-01"], ["Ida", "Lenz", "1997-01-01"]] as const)
        who[first] = await co.join(first, last, born, { mail: first.toLowerCase() });
      const home = await co.make("households", { name: "Berg", payer_id: who["Ada"]!.person["id"] });
      for (const [name, as] of [["Ada", "adult"], ["Ben", "adult"], ["Carl", "child"]] as const) await co.make("household_people", { household_id: home["id"], person_id: who[name]!.person["id"], as_what: as });
      await co.make("department_members", { department_id: co.at.swimming["id"], member_id: who["Bo"]!.member["id"], from_on: "2024-01-01" });
      // Not the club's own account, which is the first of these numbers.
      for (const [i, name] of ["Ada", "Bo", "Dana", "Hugo"].entries()) await co.mandate(who[name]!.person, { typed_iban: IBANS[1 + (i % 3)], typed_last4: IBANS[1 + (i % 3)]!.slice(-4) });
      await co.set("settings", co.at.settings["id"], { charge_2: "5.00", return_charge: "bank" });
      await on("");
    }, 600_000);

    it("bills a half-year, and corrects one bill of it", async () => {
      // A price by hand for one family, for this half-year alone, with its reason.
      await setPrice(murat, { member: String(who["Ada"]!.member["id"]), rule: String(co.at.family["id"]), term: days.term, amount: 100_00, reason: "The board, 4 January" });
      const plan = await preview(murat, { term: days.term, dueOn: days.dueOn });
      expect(plan.problems).toEqual([]);
      const sums = Object.fromEntries(plan.bills.map((b) => [Object.keys(who).find((n) => String(who[n]!.person["id"]) === b.payerId), b.total]));
      expect(sums).toEqual({ Ada: 100_00, Bo: 84_00, Cem: 60_00, Dana: 60_00, Eli: 60_00, Fay: 60_00, Gus: 60_00, Hugo: 60_00, Ida: 60_00 });

      // The answer to its first part never comes. The run is there, and goes on where it stopped.
      await expect(saveRun(losing(murat, "fee_run_parts"), days, plan)).rejects.toThrow();
      const [saved] = await murat.rows("fee_runs");
      run = String(saved!["id"]);
      expect(await finishRun(murat, saved!, await preview(murat, { id: run, term: days.term, dueOn: days.dueOn }))).toBe(true);
      expect(await murat.rows("bills")).toHaveLength(9);
      expect((await murat.rows("dues")).map((d) => billedFor(d["charge_key"])?.term)).toEqual(expect.arrayContaining([days.term]));
      // A second press, and a run of its own for the same half-year: nobody is billed twice.
      const twice = await preview(murat, { term: days.term, dueOn: days.dueOn });
      expect(twice.bills).toEqual([]);

      // The board member who is named gets a mail at the address they sign in with, and says what is wrong; the word stays on the run.
      const asked = async () => (await co.mails(co.staff.board.email)).filter((m) => m.text.includes("You were asked to look at First half of 2027")).length;
      await readyForLook(murat, run, co.staff.board.id);
      await co.until(async () => (await asked()) === 1, "the mail to whoever was asked", 120_000, 500);
      await expect(announce(murat, run), "whoever made it").rejects.toThrow();
      expect((await murat.row("fee_runs", run))!["state"]).toBe("checked");
      await takeBack(petra, run, "Ask Bo Falk about the swimming.");
      const back = await co.until(async () => (await co.mails(co.mailbox("money"))).find((m) => m.text.includes("found something to change")), "the mail that it came back", 120_000, 500);
      expect(back.text, "what is wrong may name somebody: it stands on the page alone").not.toContain("Falk");
      expect(await murat.row("fee_runs", run)).toMatchObject({ state: "writing", sent_back_note: "Ask Bo Falk about the swimming.", sent_back_by: co.staff.board.id });
      await readyForLook(murat, run, co.staff.board.id);
      await co.until(async () => (await asked()) === 2, "asked again, told again", 120_000, 500);
      expect((await murat.row("fee_runs", run))!["sent_back_note"]).toBeNull();
      const told: number[] = [];
      await announce(petra, run, (n) => told.push(n));
      expect(told.at(-1)).toBe(9);
      await announce(petra, run).catch(() => undefined);
      expect([(await petra.row("fee_runs", run))!["state"], num((await petra.row("fee_runs", run))!["unsent"])]).toEqual(["announced", 0]);

      const bill = await billOf("Bo");
      const [line] = await murat.rows("dues", { where: [{ column: "bill_id", op: "eq", value: bill["id"] }] });
      await correct(murat, { bill: String(bill["id"]), member: String(line!["member_id"]), rule: null, amount: -12_00, text: "Swimming from April only" }, newKey());
      expect(await open("Bo")).toBe(72_00);
      const ida = await billOf("Ida");
      await cancelBill(murat, String(ida["id"]), "Left in December");
      expect((await murat.row("bills", String(ida["id"])))!["state"]).toBe("cancelled");
      await co.until(async () => ((await Promise.all(["Ada", "Bo", "Dana", "Eli"].map(async (n) => (await mailsOf(n, ["notice", "owe"])).length))).every((n) => n >= 1) ? true : null), "a mail for each payer", 120_000, 500);
      await co.left("notice", 4);
      expect(await mailsOf("Ada", ["notice", "owe"])).toHaveLength(1);
    });

    it("saves one bank file, though its answer is lost and two treasurers press", async () => {
      await on("2027-02-04");
      const ready = (await readyFor(murat, { run }))!;
      expect([ready.bills.length, ready.total, ready.apart.length, ready.unfit.length]).toEqual([4, 292_00, 0, 0]);
      expect(await clubAccount(murat, await club())).toMatchObject({ missing: [], last4: IBANS[0].slice(-4), before: null });
      const more = { lead: "Fees", run, install: installOf(await club()), pauses: [50, 200, 500] };
      // It did not arrive: nothing is there, and the page may not say more than that.
      await expect(makeFiles(losing(murat, "debit_files", { kept: false }), days.dueOn, ready.bills, more)).rejects.toBeInstanceOf(NoAnswer);
      expect(await murat.rows("debit_files")).toEqual([]);
      // It arrived and nobody heard of it: found by reading again.
      let silences = 0;
      const [mine] = await makeFiles(losing(murat, "debit_files"), days.dueOn, ready.bills, { ...more, onSilence: () => { silences += 1; } });
      expect([silences, num(mine!["count"]), cents(mine!["total"])]).toEqual([1, 4, 292_00]);
      const [theirs] = await makeFiles(await co.portOf("treasurer"), days.dueOn, ready.bills, more);
      expect(String(theirs!["id"])).toBe(String(mine!["id"]));
      expect(await openForFile(murat, days.dueOn)).toEqual([]);
      expect(Object.keys((await petra.rows("debit_files"))[0]!).sort(), "of a bank file the board reads the sum and the day").toEqual(["booked_total", "due_on", "id", "state"]);
      await expect(petra.rows("bank_lines"), "accounts are not the board's to read").rejects.toThrow();

      // Withdrawn before the bank had it, then pressed by two at the same moment.
      await withdrawFile(murat, String(mine!["id"]));
      const open = (await readyFor(murat, { run }))!.bills;
      expect(open).toHaveLength(4);
      const both = await Promise.allSettled([murat, await co.portOf("treasurer")].map((port) => makeFiles(port, days.dueOn, open, more)));
      const ids = both.flatMap((r) => (r.status === "fulfilled" ? r.value.map((f) => String(f["id"])) : []));
      expect(ids.length, JSON.stringify(both).slice(0, 600)).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(1);
      const files = await murat.rows("debit_files");
      expect(files.map((f) => f["state"]).sort()).toEqual(["made", "withdrawn"]);
      const file = files.find((f) => f["state"] === "made")!;
      expect(file["bank_ref"]).not.toBe(mine!["bank_ref"]);
      const [one, two] = [await textOf(murat, String(file["id"])), await textOf(await co.portOf("treasurer"), String(file["id"]))];
      if (!one.ok || !two.ok) throw new Error(JSON.stringify([one, two]).slice(0, 600));
      expect(two.xml).toBe(one.xml);
      expect([one.count, one.xml.includes("Ada Berg")]).toEqual([4, true]);
      expect(nameOfFile(await club(), file, files)).toMatch(/^SEPA-.+-2027-02-15(-2)?\.xml$/);
      await uploaded(murat, String(file["id"]), one.fingerprint);
      expect((await murat.row("debit_files", String(file["id"])))!["state"]).toBe("sent");
    });

    it("reads the bank's list and puts each line where it belongs", async () => {
      await on("2027-02-18");
      const file = (await murat.rows("debit_files", { where: [{ column: "state", op: "eq", value: "sent" }] }))[0]!;
      const debits = await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file["id"] }] });
      const debitOf = (name: string) => debits.find((l) => String(l["payer_id"]) === String(who[name]!.person["id"]))!;
      const back = (name: string, text: string): Booked => {
        const line = debitOf(name);
        return { day: "2027-02-18", kind: "RUECKLASTSCHRIFT", text, name: String(who[name]!.person["name"]), sum: -cents(line["amount"]) - 3_50, mandate: String(line["mandate_ref"]), end: String(line["end_to_end"]), of: cents(line["amount"]), charge: 3_50 };
      };
      const list = csv([
        { day: "2027-01-29", kind: "ENTGELTABSCHLUSS", text: "Entgelt Januar", sum: -7_00 },
        { day: "2027-02-09", kind: "GUTSCHR. UEBERWEISUNG", text: "Mitgliedsbeitrag", name: "Cem Gul", sum: 70_00 },
        { day: "2027-02-12", kind: "GUTSCHR. UEBERWEISUNG", text: "Beitrag Fay und Gus Jung", name: "Fay Jung", sum: 120_00 },
        { day: "2027-02-12", kind: "GUTSCHR. UEBERWEISUNG", text: "Danke", name: "Bakery Ahorn", sum: 25_00 },
        { day: "2027-02-15", kind: "SAMMEL-LS-EINZUG", text: `Sammler ${String(file["bank_ref"])}`, sum: cents(file["total"]), batch: String(file["bank_ref"]) },
        back("Dana", "AM04 RUECKGABE MANGELS DECKUNG"), back("Hugo", "AC04 KONTO AUFGELOEST"),
      ]);
      const read = async (port = murat): Promise<{ account: Row; found: Found[] }> => {
        const got = await readFor(port, list, await bankAccounts(port, await club()));
        if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
        return { account: got.account, found: got.read.found };
      };
      const { account, found } = await read();
      expect(found).toHaveLength(7);
      const of = (name: string): Found => found.find((f) => f.booking.name.startsWith(name))!;
      expect(of("Fay").proposal).toMatchObject({ kind: "bills", leftCents: 0 });
      const cem = String((await billOf("Cem"))["id"]);
      const answers = found.map((one): { found: Found; answer: Answer } => {
        const p = one.proposal;
        if (one === of("Cem")) return { found: one, answer: { do: "pay", parts: [{ billId: cem, cents: 70_00 }], back: { billId: cem, cents: 10_00 } } };
        if (one === of("Bakery")) return { found: one, answer: { do: "later" } };
        if (p.kind === "returned") return { found: one, answer: { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next: one.booking.name.startsWith("Dana") ? "again" : "new-mandate" } };
        if (p.kind === "bills") return { found: one, answer: { do: "pay", parts: p.parts } };
        return { found: one, answer: answerOf(one, new Map()) ?? { do: "entry" } };
      });
      expect(answers.map((a) => a.answer.do).sort()).toEqual(["entry", "file", "later", "pay", "pay", "returned", "returned"]);
      const save = async (port: StaffPort) => keep(port, answers, { club: await club(), account, words: { returned: (on) => `The debit came back on ${on}`, tooMuch: "Paid too much" } });
      // The line breaks in the middle; pressed again; and by a second treasurer with the same page open.
      await save(losing(murat, "payments")).catch(() => undefined);
      await save(murat);
      await save(await co.portOf("treasurer"));
      await readUntil(murat, account, "2027-02-18");
      expect((await read()).found).toEqual([]);
      const count = async (table: string) => (await murat.rows(table)).length;
      expect([await count("bank_lines"), (await murat.rows("dues", { where: [{ column: "kind", op: "eq", value: "returned" }] })).length, await count("refunds")]).toEqual([7, 2, 1]);
      expect(Object.fromEntries(await Promise.all(["Ada", "Bo", "Cem", "Fay", "Gus", "Dana", "Hugo", "Eli"].map(async (n) => [n, await open(n)] as const)))).toEqual({ Ada: 0, Bo: 0, Cem: -10_00, Fay: 0, Gus: 0, Dana: 63_50, Hugo: 63_50, Eli: 60_00 });
      expect((await murat.row("debit_files", String(file["id"])))!["state"]).toBe("booked");

      // Dana is debited once more, on a day a new mail names in time. A closed account is never asked again.
      const dana = await billOf("Dana");
      expect(String(dana["due_on"]).slice(0, 10) >= addDays(today(murat), 14)).toBe(true);
      await co.left("try_again", 1);
      expect((await readyFor(murat, { due: String(dana["due_on"]).slice(0, 10) }))!.bills.map((b) => String(b["id"]))).toEqual([String(dana["id"])]);
      expect((await murat.row("mandates", String(debitOf("Hugo")["mandate_id"])))!["state"]).toBe("ended");
      expect((await billOf("Hugo"))["way"]).toBe("transfer");
      await newAccount(murat, await club(), String(who["Hugo"]!.person["id"]), { holder: "Hugo Kern", iban: IBANS[3], signedOn: "2027-02-18" });
      const hugo = await billOf("Hugo");
      expect(hugo["way"]).toBe("debit");
      await co.left("try_again", 2);
      expect((await readyFor(murat, { due: String(hugo["due_on"]).slice(0, 10) }))!.bills.map((b) => String(b["id"]))).toContain(String(hugo["id"]));

      // The transfer for two was for somebody else after all, and then it was not.
      const fay = (await murat.rows("bank_lines")).find((l) => l["name"] === "Fay Jung")!;
      expect(await takeBackLine(murat, String(fay["id"]))).toBe(120_00);
      expect([await open("Fay"), await open("Gus")]).toEqual([60_00, 60_00]);
      expect((await waiting(murat, await known(murat))).map((f) => f.booking.name).sort()).toEqual(["Bakery Ahorn", "Fay Jung"]);
      const parts = [];
      for (const name of ["Fay", "Gus"]) parts.push({ billId: String((await billOf(name))["id"]), cents: 60_00 });
      for (let twice = 0; twice < 2; twice += 1) await place(murat, fay, parts, "2027-02-12", account);
      expect([await open("Fay"), await open("Gus")]).toEqual([0, 0]);

      const [refund] = await murat.rows("refunds", { where: [{ column: "state", op: "eq", value: "noted" }] });
      await refundPaid(murat, String(refund!["id"]), "2027-02-18");
      expect(await open("Cem")).toBe(0);
      const key = "refund-0000000000000000000000";
      await expect(noteRefund(petra, cem, 1_00, "No", key), "refunds are the treasurer's").rejects.toThrow();
    });

    it("reminds whoever is late, once a step", async () => {
      await on("2027-03-01");
      const names = (list: readonly { payer: Row }[]) => list.map((l) => l.payer["name"]);
      const now = await whoIsBehind(murat, await club());
      expect([names(now.remind), names(now.again).sort(), now.credits]).toEqual([["Eli Iser"], ["Dana Hoff", "Hugo Kern"], []]);
      const board = await whoIsBehind(petra, await club());
      expect([names(board.remind), names(board.again).sort(), board.open]).toEqual([names(now.remind), names(now.again).sort(), now.open]);
      const options = { charge: true, until: "2027-03-01", words: (level: 1 | 2) => `Charge for reminder ${String(level)}` };
      await expect(remind(petra, await club(), board.remind, options), "the treasurer reminds").rejects.toThrow();
      await expect(remind(losing(murat, "reminder_rounds"), await club(), now.remind, options)).rejects.toThrow();
      await remind(murat, await club(), now.remind, options);
      await remind(await co.portOf("treasurer"), await club(), now.remind, options);
      expect(await murat.rows("reminders")).toHaveLength(1);
      expect(await open("Eli")).toBe(60_00);
      await co.until(async () => ((await mailsOf("Eli", ["reminder"])).length > 0 ? true : null), "the reminder's mail", 120_000, 500);
      expect(await mailsOf("Eli", ["reminder"])).toHaveLength(1);

      await on("2027-03-30");
      const later = await whoIsBehind(murat, await club());
      expect(names(later.remind)).toContain("Eli Iser");
      const eli = later.remind.filter((l) => l.payer["name"] === "Eli Iser");
      for (let twice = 0; twice < 2; twice += 1) await remind(murat, await club(), eli, options);
      expect(await open("Eli"), "with the charge of the second one").toBe(65_00);
      await on("2027-04-14");
      for (const port of [murat, petra]) expect(names((await whoIsBehind(port, await club())).board)).toEqual(["Eli Iser"]);
      expect(yes((await billOf("Eli", petra))["is_paid"])).toBe(false);
      await decide(petra, (await whoIsBehind(petra, await club())).board[0]!, "parts", "2027-06-30", "20 euros a month");
      const word = await whoIsBehind(murat, await club());
      expect([names(word.board), names(word.waiting), word.waiting[0]!.decided!["note"]]).toEqual([[], ["Eli Iser"], "20 euros a month"]);
    });
  });
