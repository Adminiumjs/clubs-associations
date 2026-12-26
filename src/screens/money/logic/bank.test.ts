/** The bank's list on the made-up club: each line once, whoever saves it, and a debit that came back is nobody's fault yet. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { num, str, type Row } from "../../../data/rows.ts";
import type { World } from "../../../data/world.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { lastGift, lastNumber, noteGift, readBook, returnGift, writeDown } from "../../../staff/ports/book.ts";
import { cents, noteRefund, refundPaid } from "../../../staff/ports/money.ts";
import { pairUp } from "../../book/logic/missing.ts";
import { madeUpIban } from "../../../sepa/made-up.ts";
import { evening } from "../testing/evening.ts";
import { losing } from "../testing/slow.ts";
import { as, bankList, beforeList, billOf, nameOf, personOf } from "../testing/stories.ts";
import { answerOf, placeOf } from "./answers.ts";
import { bankAccounts, byItself, chargeOn, comesNext, keep, known, newAccount, place, read, readFor, readUntil, takeBackLine, usualNext, waiting, reasonFor, type Answer, type Found, type Keep } from "./bank.ts";
import { readyFor } from "./file.ts";

// A whole club is worked out many times over: slow on a busy machine, and no fault.
vi.setConfig({ testTimeout: 120_000 });

const fresh = evening((world) => { beforeList(world); return bankList(world); });
let world: World;
let murat: StaffPort;
let bytes: Uint8Array;
let club: Row;
let account: Row;
beforeEach(async () => {
  const made = await fresh();
  world = made.world;
  bytes = new TextEncoder().encode(made.it);
  murat = as(world, "murat");
  club = (await murat.rows("settings"))[0]!;
  account = (await bankAccounts(murat, club))[0]!;
});
const words: Keep["words"] = { returned: (on) => `The debit came back on ${on}`, tooMuch: "Paid too much" };
const list = async (port = murat): Promise<Found[]> => {
  const got = await read(port, bytes, account);
  if (!got.ok) throw new Error(JSON.stringify(got.list));
  return got.found;
};
const line = (found: readonly Found[], name: string): Found => found.find((f) => f.booking.name === name)!;
/** Every line with the answer that lies nearest. */
const answers = (found: readonly Found[]): { found: Found; answer: Answer }[] =>
  found.map((one) => {
    const p = one.proposal;
    const answer: Answer = answerOf(one, new Map()) ?? (p.kind === "returned" ? { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next: usualNext(p.reason) }
      : p.kind === "bills" ? { do: "pay", parts: p.parts.map((x, i) => (i === 0 ? { ...x, cents: x.cents + p.leftCents } : x)) }
      : p.kind === "choose" ? { do: "pay", parts: [{ billId: p.billIds[0]!, cents: p.leftCents }] } : { do: "entry" });
    return { found: one, answer };
  });
const balance = async (bill: Row): Promise<number> => cents((await murat.row("bills", String(bill["id"])))!["balance"]);
const counts = async () => Object.fromEntries(await Promise.all(["bank_lines", "payments", "dues"].map(async (t) => [t, (await murat.rows(t)).length] as const)));

describe("reading", () => {
  it("knows 11 lines by itself, asks about 6 and leaves 6 to the book", async () => {
    const found = await list();
    expect(found).toHaveLength(23);
    const places = found.map(placeOf);
    expect(["back", "look", "other", "fits"].map((k) => places.filter((p) => p === k).length)).toEqual([2, 4, 6, 11]);
    expect(line(found, "Eva Schäfer").proposal).toMatchObject({ kind: "bills", sure: false, leftCents: 0 });
    expect(line(found, "Walter").proposal.kind).toBe("choose");
    expect(byItself(line(found, "Ulla Haas")), "too much is never kept without a word").toBeNull();
  });
  it("puts a list of a strange account on none of the club's", async () => {
    const strange = new TextEncoder().encode(new TextDecoder().decode(bytes).replaceAll(madeUpIban(815), madeUpIban(4711)));
    expect(await readFor(murat, strange, [account])).toEqual({ stranger: "4711" });
    expect(await readFor(murat, bytes, [account])).toMatchObject({ account: { id: account["id"] } });
    expect(await readFor(murat, new TextEncoder().encode("hello"), [account])).toMatchObject({ read: { ok: false } });
  });
});

describe("saving", () => {
  it("puts each line where it belongs, and a second time finds nothing new", async () => {
    await keep(murat, answers(await list()), { club, account, words });
    await readUntil(murat, account, "2027-02-18");
    const first = await counts();
    expect(first["bank_lines"]).toBe(23);
    const files = await murat.rows("debit_files");
    expect(files.map((f) => f["state"])).toContain("booked");
    for (const name of ["Eva Schäfer", "Claudia Möller", "Walter Novak", "Simon Seifert"]) expect(await balance(billOf(world, name)), name).toBe(0);
    expect(await balance(billOf(world, "Ulla Haas"))).toBe(-24_00);
    expect(await list()).toEqual([]);
    expect(await counts()).toEqual(first);
    expect(str((await murat.row("accounts", String(account["id"])))!["list_until"])).toBe("2027-02-18");
    await readUntil(murat, (await murat.row("accounts", String(account["id"])))!, "2027-01-31");
    expect(str((await murat.row("accounts", String(account["id"])))!["list_until"]), "an older list moves no day back").toBe("2027-02-18");
  });
  it.each([["bank_lines", 9, true], ["bank_lines", 9, false], ["payments", 4, true], ["payments", 4, false]])("goes on after a break at %s (%i, kept: %s), and doubles nothing", async (table, at, kept) => {
    const all = answers(await list());
    await keep(losing(murat, table, { at, kept }), all, { club, account, words }).catch(() => undefined);
    // Pressed again with the answers of before, and once more by another treasurer who had the page open.
    await keep(murat, all, { club, account, words });
    const once = await counts();
    await keep(as(world, "murat"), all, { club, account, words });
    expect(await counts()).toEqual(once);
    expect(once["bank_lines"]).toBe(23);
    expect(await balance(billOf(world, "Eva Schäfer"))).toBe(0);
    expect((await murat.rows("dues", { where: [{ column: "kind", op: "eq", value: "returned" }] })).length).toBe(2);
  });
  it("keeps a line that was left open, and matches it with what is open later", async () => {
    const eva = line(await list(), "Eva Schäfer");
    await keep(murat, [{ found: eva, answer: { do: "later" } }], { club, account, words });
    const [waits] = await waiting(murat, await known(murat));
    expect(waits!.row!["state"]).toBe("new");
    expect(waits!.proposal).toMatchObject({ kind: "bills", leftCents: 0 });
    await keep(murat, [{ found: waits!, answer: { do: "pay", parts: waits!.proposal.kind === "bills" ? waits!.proposal.parts : [] } }], { club, account, words });
    expect(await waiting(murat, await known(murat))).toEqual([]);
    expect(await balance(billOf(world, "Claudia Möller"))).toBe(0);
  });
  it("goes on with a transfer for two whose saving broke off after the first bill, and books no cent more than came", async () => {
    const eva = line(await list(), "Eva Schäfer");
    if (eva.proposal.kind !== "bills") throw new Error("two bills");
    const parts = eva.proposal.parts;
    await keep(murat, [{ found: eva, answer: { do: "later" } }], { club, account, words });
    const row = (await murat.rows("bank_lines"))[0]!;
    await place(murat, row, parts.slice(0, 1), "2027-02-15", account);
    const sum = async () => (await murat.rows("payments", { where: [{ column: "bank_line_id", op: "eq", value: row["id"] }] })).reduce((n, p) => n + cents(p["amount"]), 0);
    // The page that was open all the time presses again, as it was.
    const [rest] = await waiting(murat, await known(murat));
    expect(rest!.booking.cents).toBe(eva.booking.cents - parts[0]!.cents);
    expect(JSON.stringify(rest!.proposal)).not.toContain(`"${parts[0]!.billId}"`);
    await keep(murat, [{ found: eva, answer: { do: "pay", parts } }], { club, account, words });
    expect([await sum(), (await murat.row("bank_lines", String(row["id"])))!["state"]]).toEqual([eva.booking.cents, "matched"]);
  });
  it("puts the rest of a line on a bill it has paid a part of already", async () => {
    const walter = line(await list(), "Walter");
    const bill = String(billOf(world, "Walter Novak")["id"]);
    await keep(murat, [{ found: walter, answer: { do: "later" } }], { club, account, words });
    const row = (await murat.rows("bank_lines"))[0]!;
    await place(murat, row, [{ billId: bill, cents: 10_00 }], "2027-02-15", account);
    const [rest] = await waiting(murat, await known(murat));
    await keep(murat, [{ found: rest!, answer: { do: "pay", parts: [{ billId: bill, cents: rest!.booking.cents }] } }], { club, account, words });
    const sums = (await murat.rows("payments", { where: [{ column: "bank_line_id", op: "eq", value: row["id"] }] })).map((p) => cents(p["amount"]));
    expect(sums).toEqual([10_00, walter.booking.cents - 10_00]);
    await expect(place(murat, row, [{ billId: String(billOf(world, "Walter Pereira")["id"]), cents: walter.booking.cents }], "2027-02-15", account)).rejects.toMatchObject({ code: "ROW_CHANGED" });
  });
  it("takes a transfer back and gives it to somebody else", async () => {
    const [novak, pereira] = [billOf(world, "Walter Novak"), billOf(world, "Walter Pereira")];
    const owed = await balance(novak);
    const walter = line(await list(), "Walter");
    await keep(murat, [{ found: walter, answer: { do: "pay", parts: [{ billId: String(novak["id"]), cents: owed }] } }], { club, account, words });
    const row = (await murat.rows("bank_lines"))[0]!;
    expect([row["state"], await balance(novak)]).toEqual(["matched", 0]);
    expect(await takeBackLine(murat, String(row["id"]))).toBe(owed);
    expect([await balance(novak), (await waiting(murat, await known(murat))).length]).toEqual([owed, 1]);
    for (let twice = 0; twice < 2; twice += 1) await place(murat, row, [{ billId: String(pereira["id"]), cents: owed }], "2027-02-15", account);
    expect(await balance(pereira)).toBe(0);
    await takeBackLine(murat, String(row["id"]));
    await place(murat, row, [{ billId: String(novak["id"]), cents: owed }], "2027-02-15", account);
    expect([await balance(novak), await balance(pereira)]).toEqual([0, owed]);
  });
  it("notes what was too much to be paid back, and forgets it with the transfer", async () => {
    const ulla = line(await list(), "Ulla Haas");
    const bill = String(billOf(world, "Ulla Haas")["id"]);
    const answer: Answer = { do: "pay", parts: [{ billId: bill, cents: 120_00 }], back: { billId: bill, cents: 24_00 } };
    for (let twice = 0; twice < 2; twice += 1) await keep(murat, [{ found: ulla, answer }], { club, account, words });
    const refunds = async () => (await murat.rows("refunds", { where: [{ column: "bill_id", op: "eq", value: bill }] })).map((r) => [r["state"], cents(r["amount"])]);
    expect(await refunds()).toEqual([["noted", 24_00]]);
    await takeBackLine(murat, String((await murat.rows("bank_lines"))[0]!["id"]));
    expect(await refunds()).toEqual([["dropped", 24_00]]);
    await keep(murat, [{ found: (await waiting(murat, await known(murat)))[0]!, answer }], { club, account, words });
    expect(await refunds()).toEqual([["dropped", 24_00], ["noted", 24_00]]);
  });
  it("still notes what is to be paid back when the answer to the payment got lost", async () => {
    const ulla = line(await list(), "Ulla Haas");
    const bill = String(billOf(world, "Ulla Haas")["id"]);
    const all = [{ found: ulla, answer: { do: "pay", parts: [{ billId: bill, cents: 120_00 }], back: { billId: bill, cents: 24_00 } } satisfies Answer }];
    await expect(keep(losing(murat, "payments"), all, { club, account, words })).rejects.toThrow();
    await keep(murat, all, { club, account, words });
    expect((await murat.rows("refunds", { where: [{ column: "bill_id", op: "eq", value: bill }] })).map((r) => [r["state"], cents(r["amount"])])).toEqual([["noted", 24_00]]);
    expect((await murat.rows("payments", { where: [{ column: "bill_id", op: "eq", value: bill }] })).map((p) => cents(p["amount"]))).toEqual([120_00]);
    expect((await murat.rows("bank_lines"))[0]!["state"]).toBe("matched");
  });
});

describe("money that was put down by hand before the list came", () => {
  const out = (name: string, day: string, sum: number, n = ""): { found: Found; answer: Answer } => ({
    found: { booking: { kind: sum < 0 ? "out" : "in", iban: null, endToEnd: null, mandateRef: null, batchRef: null, back: null, payments: null, day, cents: sum, name, text: "", mark: `${name}${n}` }, proposal: { kind: "none" }, row: null, maybe: false }, answer: { do: "entry" },
  });
  const onBank = async () => (await murat.rows("entries")).filter((e) => String(e["account_id"]) === String(account["id"]));
  it("is not written a second time: a referee, a refund, a gift, a gift sent back", async () => {
    const book = async () => (await readBook(murat, String(club["open_year_id"])))!;
    const category = String((await murat.rows("categories", { where: [{ column: "way", op: "eq", value: "out" }] }))[0]!["id"]);
    await writeDown(murat, await book(), { day: "2027-02-12", cents: -31_70, accountId: String(account["id"]), categoryId: category, text: "Referee" }, await lastNumber(murat));
    const eva = billOf(world, "Eva Schäfer");
    const refund = await noteRefund(murat, String(eva["id"]), 11_10, "Paid twice", "refund-by-hand-000000000001");
    await refundPaid(murat, String(refund["id"]), "2027-02-12", String(account["id"]));
    const gift = await noteGift(murat, { person: String(personOf(world, "Eva Schäfer")["id"]), day: "2027-02-11", cents: 77_70, way: "bank", purpose: "Youth" }, await lastGift(murat));
    await returnGift(murat, String(gift["id"]), "2027-02-13", null);
    const before = await onBank();
    const lines = [out("Referee", "2027-02-13", -31_70), out("Another referee", "2027-02-13", -31_70), out("Eva", "2027-02-12", -11_10), out("Eva", "2027-02-11", 77_70, "gift"), out("Eva", "2027-02-15", -77_70, "back"), out("Hall", "2027-02-15", -48_00)];
    for (let twice = 0; twice < 2; twice += 1) await keep(murat, lines, { club, account, words });
    const now = await book();
    // The second referee and the hall are new; the four others stand there already, or come by themselves.
    expect((await onBank()).filter((e) => !before.some((b) => b["id"] === e["id"])).map((e) => cents(e["amount"])).sort((a, b) => a - b)).toEqual([-48_00, -31_70]);
    const held = pairUp([...now.bank!.values()], [...now.entries, ...now.missing.map((m) => ({ ...now.entries[0]!, id: `m${m.id}`, day: m.day, cents: m.cents, accountId: String(account["id"]), bankLineId: null, correctsId: null, from: { link: m.link, id: m.id } }))], { payments: [], gifts: [], returned: [] }, String(account["id"]));
    expect(held.open).toEqual([]);
    expect((await murat.rows("bank_lines")).every((l) => l["state"] === "matched")).toBe(true);
  });
  it("finds its place when somebody says it is there, and pays no bill twice", async () => {
    const eva = billOf(world, "Eva Schäfer");
    const line = out("Eva", "2027-02-12", 60_00);
    const paid = (await murat.rows("payments")).length;
    await keep(murat, [{ ...line, answer: { do: "noted" } }], { club, account, words });
    expect([(await murat.rows("bank_lines"))[0]!["state"], (await murat.rows("payments")).length, await balance(eva)]).toEqual(["matched", paid, cents(eva["balance"])]);
  });
});

describe("a debit that came back", () => {
  const cameBack = async (next: "again" | "transfer" | "new-mandate" | "stop" | "later", name = "Sven Lüders") => {
    const found = await list();
    const file = found.find((f) => f.proposal.kind === "file")!;
    const back = found.find((f) => f.proposal.kind === "returned" && nameOf(world, world.rows.get("debit_lines")!.find((l) => f.proposal.kind === "returned" && String(l["id"]) === f.proposal.lineId)!["payer_id"]) === name)!;
    if (back.proposal.kind !== "returned") throw new Error("not a debit");
    const p = back.proposal;
    await keep(murat, [{ found: back, answer: { do: "returned", lineId: p.lineId, fileId: p.fileId, reason: p.reason.code, charge: p.chargeCents, next } }, { found: file, answer: byItself(file)! }], { club, account, words });
    return { line: (await murat.row("debit_lines", p.lineId))!, bill: (await murat.row("bills", String(billOf(world, name)["id"])))!, person: personOf(world, name) };
  };
  it("asks for the bank's charge once and debits again only on a day the payer hears of in time", async () => {
    const { line: debit, bill } = await cameBack("again");
    expect([debit["state"], debit["reason"], cents(debit["bank_charge"])]).toEqual(["returned", "AM04", 3_50]);
    expect([cents(bill["balance"]), bill["way"]]).toEqual([147_50, "debit"]);
    expect(String(bill["due_on"]).slice(0, 10) >= "2027-03-04").toBe(true);
    await comesNext(murat, club, debit, "again", "2027-02-18");
    expect((await readyFor(murat, { due: String(bill["due_on"]).slice(0, 10) }))!.bills.map((b) => String(b["id"]))).toEqual([String(bill["id"])]);
  });
  it("goes into no file while nobody has decided", async () => {
    const { bill } = await cameBack("later");
    expect(cents(bill["balance"])).toBe(147_50);
    expect((await readyFor(murat, { due: String(bill["due_on"]).slice(0, 10) }))!.bills).toEqual([]);
  });
  it.each(["new-mandate", "transfer", "later"] as const)("never debits a closed account again (%s), and takes the new one", async (next) => {
    const { line: debit, person } = await cameBack(next, "Irina Petrov");
    expect((await murat.row("mandates", String(debit["mandate_id"])))!["state"]).toBe("ended");
    expect(person["mandate_id"]).toBeNull();
    const bill = async () => (await murat.row("bills", String(billOf(world, "Irina Petrov")["id"])))!;
    expect((await bill())["way"]).toBe(next === "later" ? "debit" : "transfer");
    const mandate = await newAccount(murat, club, String(person["id"]), { holder: "Irina Petrov", iban: "DE89370400440532013000", signedOn: "2027-02-18" });
    const now = await bill();
    expect([now["way"], String(now["mandate_id"])]).toEqual(["debit", String(mandate["id"])]);
    expect((await readyFor(murat, { due: String(now["due_on"]).slice(0, 10) }))!.bills).toHaveLength(1);
  });
  it("writes no more mails to somebody who has died", async () => {
    const { bill, person } = await cameBack("stop");
    expect([bill["way"], person["no_mail_reason"]]).toEqual(["transfer", "died"]);
  });
  it("asks for what the club's rules say", () => {
    expect([chargeOn({ return_charge: "bank" }, 3_50), chargeOn({ return_charge: "fixed", return_charge_amount: "5.00" }, 3_50), chargeOn({ return_charge: "none" }, 3_50)]).toEqual([3_50, 5_00, 0]);
    expect(["AM04", "AC04", "MD07", "MS03", null].map((code) => usualNext(reasonFor(code)))).toEqual(["again", "new-mandate", "stop", "later", "later"]);
  });
  it("counts the file as booked when each debit was credited on its own", async () => {
    const lines = await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: "2" }] });
    const found: Found = { ...line(await list(), "Walter"), booking: { ...line(await list(), "Walter").booking, mark: "one-debit", cents: cents(lines[0]!["amount"]) } };
    for (const l of lines) await keep(murat, [{ found, answer: { do: "debit", lineId: String(l["id"]) } }], { club, account, words });
    const file = (await murat.row("debit_files", "2"))!;
    expect([file["state"], num(file["still_sent"])]).toEqual(["booked", 0]);
  });
});
