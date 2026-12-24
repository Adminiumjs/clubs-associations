import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { madeUpIban } from "../sepa/made-up.ts";
import type { AccountList } from "./booking.ts";
import { readBankList } from "./read.ts";

const CLUB = madeUpIban(9_000_001);
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

interface Tx { amount: string; end?: string; mandate?: string; name?: string; iban?: string; text?: string; original?: string; charges?: string[]; reason?: string; info?: string }
interface Entry { amount: string; side: "CRDT" | "DBIT"; code: [string, string, string]; german: string; day?: string; state?: string; ccy?: string; info?: string; batch?: { id?: string; count: number }; tx?: Tx[] }

const code = ([domain, family, sub]: Entry["code"], german: string): string =>
  `<BkTxCd><Domn><Cd>${domain}</Cd><Fmly><Cd>${family}</Cd><SubFmlyCd>${sub}</SubFmlyCd></Fmly></Domn><Prtry><Cd>${german}</Cd><Issr>DK</Issr></Prtry></BkTxCd>`;

function tx(one: Tx, entry: Entry, old: boolean): string {
  const [our, their] = entry.side === "CRDT" || entry.code[2] === "UPDD" ? ["Cdtr", "Dbtr"] : ["Dbtr", "Cdtr"];
  const party = (side: string, name: string, iban: string): string =>
    `<${side}>${old ? `<Nm>${name}</Nm>` : `<Pty><Nm>${name}</Nm></Pty>`}</${side}><${side}Acct><Id><IBAN>${iban}</IBAN></Id></${side}Acct>`;
  const parties = { [our!]: party(our!, "Beispiel-Turnverein", CLUB), [their!]: one.name ? party(their!, one.name, one.iban ?? madeUpIban(77)) : "" };
  const amount = (name: string, value: string): string => `<${name}><Amt Ccy="EUR">${value}</Amt></${name}>`;
  return [
    "<TxDtls>",
    one.end || one.mandate ? `<Refs>${one.end ? `<EndToEndId>${one.end}</EndToEndId>` : ""}${one.mandate ? `<MndtId>${one.mandate}</MndtId>` : ""}</Refs>` : "",
    old ? "" : `<Amt Ccy="EUR">${one.amount}</Amt><CdtDbtInd>${entry.side}</CdtDbtInd>`,
    one.original || old ? `<AmtDtls>${one.original ? amount("InstdAmt", one.original) : ""}${old ? amount("TxAmt", one.amount) : ""}</AmtDtls>` : "",
    code(entry.code, `NRTI+${entry.german}${one.reason?.startsWith("9") ? `++${one.reason}` : ""}`),
    one.charges
      ? old
        ? one.charges.map((charge) => `<Chrgs><Amt Ccy="EUR">${charge}</Amt></Chrgs>`).join("")
        : `<Chrgs>${one.charges.map((charge) => `<Rcrd><Amt Ccy="EUR">${charge}</Amt><CdtDbtInd>DBIT</CdtDbtInd><ChrgInclInd>true</ChrgInclInd></Rcrd>`).join("")}</Chrgs>`
      : "",
    one.name ? `<RltdPties>${parties["Dbtr"]}${parties["Cdtr"]}</RltdPties>` : "",
    one.text ? `<RmtInf><Ustrd>${one.text}</Ustrd></RmtInf>` : "",
    one.reason && !one.reason.startsWith("9") ? `<RtrInf><Rsn><Cd>${one.reason}</Cd></Rsn>${one.info ? `<AddtlInf>${one.info}</AddtlInf>` : ""}</RtrInf>` : "",
    "</TxDtls>",
  ].join("");
}
const entryOf = (one: Entry, old: boolean): string =>
  `<Ntry><Amt Ccy="${one.ccy ?? "EUR"}">${one.amount}</Amt><CdtDbtInd>${one.side}</CdtDbtInd><Sts>${old ? (one.state ?? "BOOK") : `<Cd>${one.state ?? "BOOK"}</Cd>`}</Sts>` +
  `<BookgDt><Dt>${one.day ?? "2027-03-01"}</Dt></BookgDt><ValDt><Dt>2027-03-01</Dt></ValDt>${code(one.code, one.german)}<NtryDtls>` +
  `${one.batch ? `<Btch>${one.batch.id ? `<PmtInfId>${one.batch.id}</PmtInfId>` : ""}<NbOfTxs>${one.batch.count}</NbOfTxs></Btch>` : ""}${(one.tx ?? []).map((each) => tx(each, one, old)).join("")}</NtryDtls>` +
  `${one.info ? `<AddtlNtryInf>${one.info}</AddtlNtryInf>` : ""}</Ntry>`;
const balance = (kind: string, value: string, day: string): string =>
  `<Bal><Tp><CdOrPrtry><Cd>${kind}</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">${value}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${day}</Dt></Dt></Bal>`;
function statement(entries: Entry[], closing: string, { version = "08", opening = "1000.00", iban = CLUB, day = "2027-03-01" } = {}): string {
  return (
    `<Stmt><Id>S-1</Id><CreDtTm>${day}T19:00:00.000+01:00</CreDtTm><Acct><Id><IBAN>${iban}</IBAN></Id><Ccy>EUR</Ccy></Acct>${balance("OPBD", opening, day)}${balance("CLBD", closing, day)}` +
    `${entries.map((one) => entryOf(one, version === "02")).join("")}</Stmt>`
  );
}
const camt = (statements: string, version = "08", message = "camt.053.001", body = "BkToCstmrStmt"): string =>
  `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:${message}.${version}"><${body}><GrpHdr><MsgId>1</MsgId><CreDtTm>2027-03-01T19:00:00.000+01:00</CreDtTm></GrpHdr>${statements}</${body}></Document>`;

function read(xml: string): AccountList {
  const found = readBankList(bytes(xml));
  if (!found.ok) throw new Error(found.fault);
  expect(found.accounts).toHaveLength(1);
  return found.accounts[0]!;
}

const TRANSFER: Entry = { amount: "80.00", side: "CRDT", code: ["PMNT", "RCDT", "ESCT"], german: "166", tx: [{ amount: "80.00", end: "NOTPROVIDED", name: "Test Person 1", iban: madeUpIban(1), text: "B-1042 Beitrag" }] };
const WHOLE_FILE: Entry = { amount: "360.00", side: "CRDT", code: ["PMNT", "IDDT", "ESDD"], german: "192", batch: { id: "C7f3a-12-R", count: 3 }, tx: [1, 2, 3].map((n) => ({ amount: "120.00", end: `B100${n}-1`, name: `Test Person ${n}` })) };
const CAME_BACK: Entry = {
  amount: "247.50", side: "DBIT", code: ["PMNT", "IDDT", "UPDD"], german: "109", day: "2027-03-03", batch: { count: 2 },
  tx: [
    { amount: "123.50", end: "B1001-1", mandate: "M-1001", name: "Test Person 1", iban: madeUpIban(1), original: "120.00", charges: ["2.00", "1.50"], reason: "AM04", info: "REJECT mangels Deckung" },
    { amount: "124.00", end: "B1002-1", mandate: "M-1002", name: "Test Person 2", iban: madeUpIban(2), original: "120.00", charges: ["4.00"], reason: "AC04", info: "RETURN/REFUND" },
  ],
};
const CHARGE: Entry = { amount: "9.90", side: "DBIT", code: ["ACMT", "MDOP", "CHRG"], german: "808", info: "Entgelt Februar" };
const RENT: Entry = { amount: "300.00", side: "DBIT", code: ["PMNT", "ICDT", "ESCT"], german: "116", tx: [{ amount: "300.00", name: "Hallen GmbH", iban: madeUpIban(5), text: "Miete März" }] };
const DAY = [TRANSFER, WHOLE_FILE, CAME_BACK, CHARGE, RENT];

describe.each(["08", "02"])("camt.053 version %s", (version) => {
  const list = read(camt(statement(DAY, "882.60", { version }), version));

  it("reads every booking and proves the balance", () => {
    expect(list).toMatchObject({ iban: CLUB, from: "2027-03-01", to: "2027-03-01", openingCents: 100_000, closingCents: 88_260, adds: true, unread: [], pending: 0, foreign: 0 });
    expect(list.bookings.map((one) => [one.kind, one.cents, one.name])).toEqual([
      ["in", 8_000, "Test Person 1"], ["debits-in", 36_000, ""], ["back", -12_350, "Test Person 1"], ["back", -12_400, "Test Person 2"], ["charge", -990, ""], ["out", -30_000, "Hallen GmbH"],
    ]);
  });
  it("keeps the club's file one line, with its number", () => {
    expect(list.bookings[1]).toMatchObject({ batchRef: "C7f3a-12-R", payments: 3, back: null, endToEnd: null });
  });
  it("opens a collected return and finds reason, first amount and charge", () => {
    expect(list.bookings[2]).toMatchObject({ endToEnd: "B1001-1", mandateRef: "M-1001", iban: madeUpIban(1), back: { reason: "AM04", originalCents: 12_000, chargeCents: 350 } });
    expect(list.bookings[3]).toMatchObject({ endToEnd: "B1002-1", back: { reason: "AC04", originalCents: 12_000, chargeCents: 400 } });
  });
  it("takes NOTPROVIDED for no reference", () => {
    expect(list.bookings[0]).toMatchObject({ endToEnd: null, iban: madeUpIban(1), text: "B-1042 Beitrag" });
  });
});

describe("camt.053", () => {
  it("says when the balance doesn't fit", () => {
    expect(read(camt(statement(DAY, "882.61"))).adds).toBe(false);
  });
  it("leaves out what is not booked or not in euro, and counts it", () => {
    const list = read(camt(statement([TRANSFER, { ...TRANSFER, state: "PDNG" }, { ...TRANSFER, ccy: "CHF" }], "1080.00")));
    expect(list).toMatchObject({ pending: 1, foreign: 1, adds: null });
    expect(list.bookings).toHaveLength(1);
  });
  it("tells of a booking it can't read instead of dropping it", () => {
    const list = read(camt(statement([{ ...TRANSFER, amount: "80.005" }, { ...TRANSFER, day: "2027-02-30" }, TRANSFER], "1240.00")).replace("<ValDt><Dt>2027-03-01</Dt></ValDt>", "").replaceAll("<ValDt><Dt>2027-03-01</Dt></ValDt>", "<ValDt><Dt>x</Dt></ValDt>"));
    expect(list.unread).toEqual([{ place: 1, why: "amount" }, { place: 2, why: "day" }]);
    expect(list).toMatchObject({ adds: null });
  });
  it("leaves a collected return whole when its parts don't add up", () => {
    const list = read(camt(statement([{ ...CAME_BACK, amount: "250.00" }], "750.00")));
    expect(list.bookings).toHaveLength(1);
    expect(list.bookings[0]).toMatchObject({ kind: "back", cents: -25_000, payments: 2, endToEnd: null, back: { reason: null, originalCents: null } });
  });
  it("puts the days of one account together and keeps accounts apart", () => {
    const other = madeUpIban(9_000_002);
    const found = readBankList(
      bytes(camt(statement([{ ...TRANSFER, day: "2027-03-02" }], "1160.00", { opening: "1080.00", day: "2027-03-02" }) + statement([TRANSFER], "1080.00") + statement([], "1000.00", { iban: other }))),
    );
    if (!found.ok) throw new Error(found.fault);
    expect(found.accounts.map((one) => [one.iban, one.from, one.to, one.openingCents, one.closingCents, one.adds, one.bookings.length])).toEqual([
      [CLUB, "2027-03-01", "2027-03-02", 100_000, 116_000, true, 2], [other, "2027-03-01", "2027-03-01", 100_000, 100_000, true, 0],
    ]);
    const gap = readBankList(bytes(camt(statement([TRANSFER], "1080.00") + statement([TRANSFER], "1161.00", { opening: "1081.00", day: "2027-03-03" }))));
    expect(gap.ok && gap.accounts[0]!.adds).toBe(false);
    expect(new Set(found.accounts[0]!.bookings.map((one) => one.mark)).size).toBe(2);
  });
  it("reads a file whose elements carry a prefix", () => {
    const xml = camt(statement([TRANSFER], "1080.00")).replace(/<(\/?)([A-Z])/g, "<$1ns2:$2").replace("xmlns=", "xmlns:ns2=");
    expect(read(xml).bookings).toHaveLength(1);
  });
  it("turns away its sisters and says what they are", () => {
    expect(readBankList(bytes(camt("", "08", "camt.052.001", "BkToCstmrAcctRpt")))).toEqual({ ok: false, fault: "other", version: "camt.052.001.08" });
    expect(readBankList(bytes("<html><body>Sign in</body></html>"))).toEqual({ ok: false, fault: "other" });
  });

  // CAMT_053_XSD=/path/camt.053.001.08.xsd npm test proves that the samples above are what a bank may send.
  const schema = process.env["CAMT_053_XSD"];
  it.skipIf(!schema)("is tested with samples that pass the official schema", () => {
    const folder = mkdtempSync(join(tmpdir(), "camt-"));
    try {
      writeFileSync(join(folder, "a.xml"), camt(statement(DAY, "882.60")));
      execFileSync("xmllint", ["--nonet", "--noout", "--schema", schema!, join(folder, "a.xml")], { stdio: "pipe" });
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});
