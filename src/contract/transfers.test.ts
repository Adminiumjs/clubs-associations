/** Transfers on the bank's list on a real Adminium, each answered as the page answers it by itself: a figure in the words is no bill number. */
import { beforeAll, describe, expect, it } from "vitest";

import type { Row } from "../data/rows.ts";
import { answerOf } from "../screens/money/logic/answers.ts";
import { bankAccounts, keep, readFor, readUntil, type Answer, type Found } from "../screens/money/logic/bank.ts";
import { whoIsBehind } from "../screens/money/logic/behind.ts";
import { readyFor } from "../screens/money/logic/file.ts";
import { announce, booked, cents, makeFiles, preview, readyForLook, saveRun, textOf, uploaded, withdrawFile } from "../staff/ports/money.ts";
import type { StaffPort } from "../staff/port.ts";
import { clubOn, IBANS, until, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const HEAD = ["Auftragskonto", "Buchungstag", "Valutadatum", "Buchungstext", "Verwendungszweck", "Glaeubiger ID", "Mandatsreferenz", "Kundenreferenz (End-to-End)", "Sammlerreferenz", "Lastschrift Ursprungsbetrag", "Auslagenersatz Ruecklastschrift", "Beguenstigter/Zahlungspflichtiger", "Kontonummer/IBAN", "BIC (SWIFT-Code)", "Betrag", "Waehrung", "Info"];
const short = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`;
/** A German savings bank's own list. */
const csv = (list: readonly { text: string; name: string; iban: string; day?: string }[]): Uint8Array =>
  new TextEncoder().encode([HEAD, ...list.map(({ day = "2027-02-12", ...b }) => [IBANS[0], short(day), short(day), "GUTSCHR. UEBERWEISUNG", b.text, "", "", "", "", "", "", b.name, b.iban, "", "60,00", "EUR", "Umsatz gebucht"])].map((l) => l.map((x) => `"${x}"`).join(";")).join("\r\n"));

/** What the treasurer answers where nothing is sure: this money is for that bill. */
const PAID = (found: Found, bill: Row): Answer => ({ do: "pay", parts: [{ billId: String(bill["id"]), cents: found.booking.cents }] });

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "transfers", { staff: ["treasurer", "board"] });
    const who: Record<string, Row> = {};
    let murat: StaffPort;
    let petra: StaffPort;
    const on = async (d: string): Promise<void> => {
      if (d !== "") await co.later(Date.parse(`${d}T18:40:00Z`));
      for (const key of ["treasurer", "board"] as const) await co.again(key);
      [murat, petra] = [await co.portOf("treasurer"), await co.portOf("board")];
    };
    const paid = async (): Promise<Record<string, number>> => {
      const bills = await murat.rows("bills");
      return Object.fromEntries(Object.entries(who).map(([name, p]) => [name, cents(bills.find((b) => String(b["payer_id"]) === String(p["id"]))!["paid"])]));
    };
    beforeAll(async () => {
      for (const [first, last] of [["Ada", "Berg"], ["Bo", "Falk"], ["Cem", "Gul"], ["Dana", "Hoff"]] as const) ({ person: who[first] } = await co.join(first, last, "1984-03-01", { mail: first.toLowerCase() }));
      await on("");
      const run = String((await saveRun(murat, { title: "First half of 2027", term: "2027-H1", dueOn: "2027-02-15" }, await preview(murat, { term: "2027-H1", dueOn: "2027-02-15" })))["id"]);
      await readyForLook(murat, run);
      await announce(petra, run);
      await on("2027-02-13");
    }, 600_000);

    it("60.00 from Cem, \"Beitrag 1. Halbjahr 2027\", is paid on Cem's bill, or somebody is asked", async () => {
      const bills = await murat.rows("bills");
      const first = Object.keys(who).find((n) => String(who[n]!["id"]) === String(bills.find((b) => String(b["number_seq"]) === "1")!["payer_id"]))!;
      // Whoever does not hold bill number 1.
      const payer = first === "Cem" ? "Dana" : "Cem";
      const club = (await murat.rows("settings"))[0]!;
      const got = await readFor(murat, csv([{ text: "Beitrag 1. Halbjahr 2027", name: String(who[payer]!["name"]), iban: IBANS[2] }]), await bankAccounts(murat, club));
      if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
      const [found] = got.read.found;
      const answer = answerOf(found!, new Map());
      if (answer !== null) await keep(murat, [{ found: found!, answer: answer as Answer }], { club, account: got.account, words: { returned: (d) => d, tooMuch: "Paid too much" } });
      await readUntil(murat, got.account, "2027-03-05");
      const now = await paid();
      await on("2027-03-05");
      expect(now[first], `${first}, who has paid nothing`).toBe(0);
      expect(answer === null || now[payer] === 60_00).toBe(true);
    });

    /** Every mail about a debit is out, before the clock goes on. */
    const told = (n: number) => until(async () => ((await co.rows("messages")).filter((m) => m["kind"] === "notice" && m["accepted_at"] != null).length >= n ? true : null), `${n} notices`, 60_000, 500);

    it("whoever pays by transfer what is in the bank's file has paid twice, and the club sees whose money it is", async () => {
      const reads = async (day: string, payer: string, bill: Row) => {
        const club = (await murat.rows("settings"))[0]!;
        const got = await readFor(murat, csv([{ text: `Rechnung B-${String(bill["number_seq"])}`, name: String(who[payer]!["name"]), iban: IBANS[2], day }]), await bankAccounts(murat, club));
        if (!("account" in got) || !got.read.ok) throw new Error(JSON.stringify(got).slice(0, 500));
        const answers = got.read.found.map((found) => ({ found, answer: answerOf(found, new Map()) }));
        await keep(murat, answers.map(({ found, answer }) => ({ found, answer: answer ?? PAID(found, bill) })), { club, account: got.account, words: { returned: (d) => d, tooMuch: "Paid too much" } });
        await readUntil(murat, got.account, day);
        return answers.map((a) => a.answer);
      };
      for (const name of ["Bo", "Dana"]) await co.mandate(who[name]!, { typed_iban: IBANS[1], typed_last4: IBANS[1].slice(-4) });
      // Bo and Dana are debited from the next run on. Bo pays before the file is made, Dana after it went to the bank.
      const next = String((await saveRun(murat, { title: "Second half of 2027", term: "2027-H2", dueOn: "2027-08-16" }, await preview(murat, { term: "2027-H2", dueOn: "2027-08-16" })))["id"]);
      await readyForLook(murat, next);
      await announce(petra, next);
      await told(2);
      await on("2027-07-20");
      const now = (await murat.rows("bills", { where: [{ column: "run_id", op: "eq", value: next }] })).filter((b) => b["way"] === "debit");
      expect(now.map((b) => String(b["payer_id"])).sort()).toEqual([who["Bo"]!, who["Dana"]!].map((p) => String(p["id"])).sort());
      const [bo, dana] = ["Bo", "Dana"].map((n) => now.find((b) => String(b["payer_id"]) === String(who[n]!["id"]))!) as [Row, Row];
      expect(await reads("2027-07-20", "Bo", bo)).toMatchObject([{ do: "pay" }]);
      const ready = (await readyFor(murat, { run: next }))!;
      expect(ready.bills.map((b) => String(b["id"]))).toEqual([String(dana["id"])]);
      const [file] = await makeFiles(murat, "2027-08-16", ready.bills, { lead: "Fees", run: next });
      const text = await textOf(murat, String(file!["id"]));
      if (!text.ok) throw new Error("unwritable");
      await uploaded(murat, String(file!["id"]), text.fingerprint);
      await on("2027-08-10");
      await reads("2027-08-10", "Dana", dana);
      const debited = async () => { const b = (await murat.row("bills", String(dana["id"])))!; return [cents(b["paid"]), cents(b["debited"]), cents(b["balance"])]; };
      await on("2027-08-16");
      await booked(murat, String(file!["id"]));
      await on("2027-08-20");
      const money = (await murat.rows("payments")).filter((p) => String(p["payer_id"]) === String(who["Dana"]!["id"])).reduce((n, p) => n + cents(p["amount"]), 0);
      const { credits, behind } = await whoIsBehind(murat, (await murat.rows("settings"))[0]!).then((x) => ({ credits: x.credits.map((c) => [c.payer["name"], c.sum]), behind: JSON.stringify(Object.keys(x)) }));
      expect({ money, debited: await debited(), credits }, behind).toEqual({ money: 60_00, debited: [60_00, 60_00, -60_00], credits: [["Dana Hoff", 60_00]] });
    });

    it("a file the bank refuses whole leaves every bill open, and the next one has a number and references of its own", async () => {
      const third = String((await saveRun(murat, { title: "First half of 2028", term: "2028-H1", dueOn: "2028-02-15" }, await preview(murat, { term: "2028-H1", dueOn: "2028-02-15" })))["id"]);
      await readyForLook(murat, third);
      await announce(petra, third);
      await told(4);
      await on("2028-01-31");
      const make = async (due: string) => {
        const ready = (await readyFor(murat, { run: third }))!;
        const [file] = await makeFiles(murat, due, ready.bills, { lead: "Fees", run: third });
        const text = await textOf(murat, String(file!["id"]));
        if (!text.ok) throw new Error("unwritable");
        await uploaded(murat, String(file!["id"]), text.fingerprint);
        return { file: file!, bills: ready.bills, lines: await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file!["id"] }] }) };
      };
      const first = await make("2028-02-15");
      expect(first.bills).toHaveLength(2);
      const entries = (await murat.rows("entries")).length;
      // Stopped after the first line, and pressed again.
      let stop = true;
      const breaks: StaffPort = { ...murat, updateMany: async (...a) => { if (stop) { stop = false; throw new TypeError("Failed to fetch"); } return murat.updateMany(...a); }, update: async (...a) => { if (stop) { stop = false; throw new TypeError("Failed to fetch"); } return murat.update(...a); } };
      await withdrawFile(breaks, String(first.file["id"])).catch(() => undefined);
      await withdrawFile(murat, String(first.file["id"]));
      const open = async () => (await murat.rows("bills", { where: [{ column: "id", op: "in", value: first.bills.map((b) => b["id"]) }] })).map((b) => [cents(b["balance"]), cents(b["debited"]), Number(b["in_file"])]);
      expect([await open(), (await murat.rows("entries")).length]).toEqual([[[60_00, 0, 0], [60_00, 0, 0]], entries]);
      const second = await make("2028-02-15");
      expect(second.bills.map((b) => String(b["id"])).sort()).toEqual(first.bills.map((b) => String(b["id"])).sort());
      expect(second.file["bank_ref"]).not.toBe(first.file["bank_ref"]);
      const names = [...first.lines, ...second.lines].map((l) => String(l["end_to_end"]));
      expect(new Set(names).size).toBe(4);
      await on("2028-02-15");
      await booked(murat, String(second.file["id"]));
      expect(await open()).toEqual([[0, 60_00, 0], [0, 60_00, 0]]);
    });
  });
