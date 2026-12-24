import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { all, first, readXml, type Node } from "../bank-list/xml.ts";
import { checkFile, endToEnd, freeze, inFiles, madeNow, messageId, statementText, writeFile, type DebitFile, type DebitLine } from "./file.ts";
import { madeUpFile, madeUpIban, madeUpLine } from "./made-up.ts";
import { centsOf, euros } from "./money.ts";
import { sha256 } from "./sha256.ts";

const many = (count: number, more: (n: number) => Partial<DebitLine> = () => ({})): DebitLine[] => Array.from({ length: count }, (_, n) => madeUpLine(n + 1, more(n + 1)));
function written(file: DebitFile): Extract<ReturnType<typeof writeFile>, { ok: true }> {
  const result = writeFile(file);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
}

const SAMPLES: Record<string, DebitFile> = {
  small: madeUpFile([
    madeUpLine(1),
    madeUpLine(2, { cents: 1, holder: "Ärzte & Söhne GmbH", text: "Beitrag 2027-H1 & Hallengeld 100%" }),
    madeUpLine(3, { cents: 99_999_999_999, holder: "O'Neill (Kasse) + Co." }),
  ]),
  long: madeUpFile(
    [madeUpLine(1, { endToEnd: "B".repeat(35), mandateRef: "M".repeat(35), holder: "Ä".repeat(70), text: "ß".repeat(140) })],
    { messageId: "C".repeat(33), creditorName: "Ü".repeat(70) },
  ),
  full: madeUpFile(many(1000, (n) => ({ cents: 1 + ((n * 7919) % 30_000) }))),
};

describe("money", () => {
  it("reads what databases give and writes two places", () => {
    expect(["120", "120.5", "120.00", "120.0000", "0.01", "-3.5"].map(centsOf)).toEqual([12_000, 12_050, 12_000, 12_000, 1, -350]);
    expect(["", "1,20", "1.005", "1e3", " ", "NaN", "0x10"].map(centsOf)).toEqual([null, null, null, null, null, null, null]);
    expect([0, 1, 12_050, 99_999_999_999, -350].map(euros)).toEqual(["0.00", "0.01", "120.50", "999999999.99", "-3.50"]);
    expect(() => euros(1.5)).toThrow(RangeError);
  });
});

describe("fingerprint", () => {
  it("is SHA-256, at every length around a block", () => {
    for (let n = 0; n < 200; n += 1) {
      const text = "ä€x".repeat(n).slice(0, n);
      expect(sha256(text)).toBe(createHash("sha256").update(text).digest("hex"));
    }
  });
});

describe("the bank file", () => {
  it("has a total that is the sum of its lines, in the file and in the block", () => {
    for (const file of Object.values(SAMPLES)) {
      const made = written(file);
      const amounts = [...made.xml.matchAll(/<InstdAmt Ccy="EUR">(\d+)\.(\d\d)<\/InstdAmt>/g)].map((hit) => BigInt(hit[1]! + hit[2]!));
      const sum = amounts.reduce((a, b) => a + b, 0n);
      expect(BigInt(made.totalCents)).toBe(sum);
      expect([...made.xml.matchAll(/<CtrlSum>([\d.]+)<\/CtrlSum>/g)].map((hit) => hit[1])).toEqual([euros(Number(sum)), euros(Number(sum))]);
      expect([...made.xml.matchAll(/<NbOfTxs>(\d+)<\/NbOfTxs>/g)].map((hit) => Number(hit[1]))).toEqual([file.lines.length, file.lines.length]);
      expect(made.count).toBe(amounts.length);
    }
  });

  it("gives the same bytes again, whatever order and form of time the database gives", () => {
    const file = SAMPLES["full"]!;
    const one = written(file);
    const again = written({ ...structuredClone(file), lines: [...file.lines].reverse() });
    expect(again.xml).toBe(one.xml);
    expect(again.fingerprint).toBe(one.fingerprint);
    expect(one.fingerprint).toBe(createHash("sha256").update(one.xml, "utf8").digest("hex"));
    for (const madeAt of ["2027-02-22 18:30:00", "2027-02-22T18:30:00.4Z", "2027-02-22T19:30:00+01:00", "2027-02-22 18:30:00+00", "2027-02-22T18:30:00.000000+0000"])
      expect(written({ ...file, madeAt }).fingerprint, madeAt).toBe(one.fingerprint);
    expect(written({ ...file, messageId: "C7f3a-13" }).fingerprint).not.toBe(one.fingerprint);
  });

  it("still writes exactly what it wrote before", () => {
    // Clubs hold fingerprints of files they have sent. If this one changes, their second download no longer agrees.
    expect(written(SAMPLES["small"]!).fingerprint).toMatchInlineSnapshot(`"3bdaf998f5ed456b43ebd67ae4a17e86613c76f4f5f3a5b3d225b9b734f2ef43"`);
    expect(written(SAMPLES["small"]!).xml).toMatchInlineSnapshot(`
      "<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08">
      <CstmrDrctDbtInitn>
      <GrpHdr><MsgId>C7f3a-12</MsgId><CreDtTm>2027-02-22T18:30:00.000Z</CreDtTm><NbOfTxs>3</NbOfTxs><CtrlSum>1000000120.00</CtrlSum><InitgPty><Nm>Beispiel-Turnverein 1901 e.V.</Nm></InitgPty></GrpHdr>
      <PmtInf>
      <PmtInfId>C7f3a-12-R</PmtInfId><PmtMtd>DD</PmtMtd><BtchBookg>true</BtchBookg><NbOfTxs>3</NbOfTxs><CtrlSum>1000000120.00</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>RCUR</SeqTp></PmtTpInf>
      <ReqdColltnDt>2027-03-01</ReqdColltnDt>
      <Cdtr><Nm>Beispiel-Turnverein 1901 e.V.</Nm></Cdtr>
      <CdtrAcct><Id><IBAN>DE31999999990009000001</IBAN></Id></CdtrAcct>
      <CdtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></CdtrAgt>
      <ChrgBr>SLEV</ChrgBr>
      <CdtrSchmeId><Id><PrvtId><Othr><Id>DE98ZZZ09999999999</Id><SchmeNm><Prtry>SEPA</Prtry></SchmeNm></Othr></PrvtId></Id></CdtrSchmeId>
      <DrctDbtTxInf><PmtId><EndToEndId>B1001-1</EndToEndId></PmtId><InstdAmt Ccy="EUR">120.00</InstdAmt><DrctDbtTx><MndtRltdInf><MndtId>M-1001</MndtId><DtOfSgntr>2024-05-17</DtOfSgntr></MndtRltdInf></DrctDbtTx><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><Dbtr><Nm>Test Person 1</Nm></Dbtr><DbtrAcct><Id><IBAN>DE93999999990000000001</IBAN></Id></DbtrAcct><RmtInf><Ustrd>Beitrag 2027-H1, Mitglied 1001</Ustrd></RmtInf></DrctDbtTxInf>
      <DrctDbtTxInf><PmtId><EndToEndId>B1002-1</EndToEndId></PmtId><InstdAmt Ccy="EUR">0.01</InstdAmt><DrctDbtTx><MndtRltdInf><MndtId>M-1002</MndtId><DtOfSgntr>2024-05-17</DtOfSgntr></MndtRltdInf></DrctDbtTx><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><Dbtr><Nm>Ärzte &amp; Söhne GmbH</Nm></Dbtr><DbtrAcct><Id><IBAN>DE66999999990000000002</IBAN></Id></DbtrAcct><RmtInf><Ustrd>Beitrag 2027-H1 &amp; Hallengeld 100%</Ustrd></RmtInf></DrctDbtTxInf>
      <DrctDbtTxInf><PmtId><EndToEndId>B1003-1</EndToEndId></PmtId><InstdAmt Ccy="EUR">999999999.99</InstdAmt><DrctDbtTx><MndtRltdInf><MndtId>M-1003</MndtId><DtOfSgntr>2024-05-17</DtOfSgntr></MndtRltdInf></DrctDbtTx><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><Dbtr><Nm>O'Neill (Kasse) + Co.</Nm></Dbtr><DbtrAcct><Id><IBAN>DE39999999990000000003</IBAN></Id></DbtrAcct><RmtInf><Ustrd>Beitrag 2027-H1, Mitglied 1003</Ustrd></RmtInf></DrctDbtTxInf>
      </PmtInf>
      </CstmrDrctDbtInitn>
      </Document>
      "
    `);
  });

  it("refuses what a bank would send back, and says where", () => {
    const codes = (more: Partial<DebitFile>, lines = [madeUpLine(1)]): string[] =>
      checkFile(madeUpFile(lines, more)).map((one) => `${one.line ?? "file"}: ${one.field} ${one.code}`);
    expect(codes({})).toEqual([]);
    expect(codes({ messageId: "C".repeat(34) })).toEqual(["file: messageId wrong"]);
    expect(codes({ madeAt: "yesterday" })).toEqual(["file: madeAt wrong"]);
    expect(codes({ dueOn: "2027-03-29" })).toEqual(["file: dueOn no-bank-day"]);
    expect(codes({ dueOn: "2027-02-22" })).toEqual(["file: dueOn too-soon"]);
    expect(codes({ creditorName: "Klub Łódź" })).toEqual(["file: creditorName wrong"]);
    expect(codes({ creditorId: "DE97ZZZ09999999999" })).toEqual(["file: creditorId wrong"]);
    expect(codes({ creditorIban: "DE89 3704 0044 0532 0130 00" })).toEqual(["file: creditorIban wrong"]);
    expect(codes({}, [])).toEqual(["file: lines none"]);
    expect(codes({}, many(1001))).toEqual(["file: lines too-many"]);
    const line = (more: Partial<DebitLine>): string[] => codes({}, [madeUpLine(1, more)]);
    for (const cents of [0, -1, 1.5, 100_000_000_000, Number.NaN]) expect(line({ cents })).toEqual(["B1001-1: cents wrong"]);
    expect(line({ iban: "CH9300762011623852957" })).toEqual(["B1001-1: iban wrong"]);
    expect(line({ iban: madeUpIban(9_000_001) })).toEqual(["B1001-1: iban own-account"]);
    expect(line({ signedOn: "2027-02-24" })).toEqual(["B1001-1: signedOn in-future"]);
    expect(line({ signedOn: "2027-02-23" })).toEqual([]);
    expect(line({ holder: "<Nm>" })).toEqual(["B1001-1: holder wrong"]);
    expect(line({ text: "" })).toEqual(["B1001-1: text wrong"]);
    expect(line({ mandateRef: "/M" })).toEqual(["B1001-1: mandateRef wrong"]);
    expect(codes({}, [madeUpLine(1), madeUpLine(2, { endToEnd: "b1001-1" })])).toEqual(["b1001-1: endToEnd twice"]);
    expect(codes({}, [madeUpLine(1), madeUpLine(2, { mandateRef: "m-1001" })])).toEqual(["B1002-1: mandateRef two-mandates"]);
    expect(codes({}, [madeUpLine(1), madeUpLine(1, { endToEnd: "B2-1" })])).toEqual([]);
  });

  it("refuses a file that differs from the count and sum the club keeps", () => {
    const file = madeUpFile(many(3));
    expect(checkFile(file, { count: 3, totalCents: 36_000 })).toEqual([]);
    expect(checkFile(file, { count: 2, totalCents: 36_001 }).map((one) => one.field)).toEqual(["count", "total"]);
  });

  it("freezes a line and shows what it changed", () => {
    const { line, changes } = freeze({ ...madeUpLine(1), holder: "Łukasz  Wójcik", iban: "de89 3704 0044 0532 0130 00", text: "Beitrag" });
    expect(line).toMatchObject({ holder: "Lukasz Wojcik", iban: "DE89370400440532013000" });
    expect(changes).toEqual([{ field: "holder", from: "Łukasz  Wójcik", to: "Lukasz Wojcik", lost: [], cut: false }]);
    expect(checkFile(madeUpFile([line]))).toEqual([]);
  });

  it("makes its numbers and texts", () => {
    expect([messageId("7f3a", 12), endToEnd(1042, 2)]).toEqual(["C7f3a-12", "B1042-2"]);
    expect(statementText("Beitrag 2027-H1, Mitglied", ["1023", "1024"])).toBe("Beitrag 2027-H1, Mitglied 1023, 1024");
    const long = statementText("Beitrag 2027-H1, Mitglied", Array.from({ length: 40 }, (_, i) => String(1000 + i)));
    expect(long.length).toBeLessThanOrEqual(140);
    expect(long).toMatch(/ 1\d{3} \+\d+$/);
    expect(inFiles(many(2000)).map((part) => part.length)).toEqual([1000, 1000]);
    expect(madeNow(new Date("2027-02-22T18:30:00.987Z"))).toBe("2027-02-22T18:30:00.000Z");
  });
});

/**
 * The rules of the format in our own words: order, "?" for may be missing, "+" for one or more, and what a value must
 * look like. It is stricter than the banks' schema, because it knows only the elements this app writes.
 */
type Rule = RegExp | { [element: string]: Rule };
const ID = /^[A-Za-z0-9+?/\-:().,' ]{1,35}$/;
const NAME = /^[^<>]{1,70}$/;
const COUNT = /^\d{1,15}$/;
const AMOUNT = /^\d{1,16}\.\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const IBAN = /^[A-Z]{2}\d{2}[A-Za-z0-9]{1,30}$/;
const NO_BIC: Rule = { FinInstnId: { Othr: { Id: /^NOTPROVIDED$/ } } };
const RULES: Rule = {
  CstmrDrctDbtInitn: {
    GrpHdr: { MsgId: ID, CreDtTm: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, NbOfTxs: COUNT, CtrlSum: AMOUNT, InitgPty: { Nm: NAME } },
    PmtInf: {
      PmtInfId: ID,
      PmtMtd: /^DD$/,
      BtchBookg: /^true$/,
      NbOfTxs: COUNT,
      CtrlSum: AMOUNT,
      PmtTpInf: { SvcLvl: { Cd: /^SEPA$/ }, LclInstrm: { Cd: /^CORE$/ }, SeqTp: /^RCUR$/ },
      ReqdColltnDt: DAY,
      Cdtr: { Nm: NAME },
      CdtrAcct: { Id: { IBAN } },
      CdtrAgt: NO_BIC,
      ChrgBr: /^SLEV$/,
      CdtrSchmeId: { Id: { PrvtId: { Othr: { Id: /^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/, SchmeNm: { Prtry: /^SEPA$/ } } } } },
      "DrctDbtTxInf+": {
        PmtId: { EndToEndId: ID },
        InstdAmt: /^\d{1,9}\.\d{2}$/,
        DrctDbtTx: { MndtRltdInf: { MndtId: ID, DtOfSgntr: DAY } },
        DbtrAgt: NO_BIC,
        Dbtr: { Nm: NAME },
        DbtrAcct: { Id: { IBAN } },
        RmtInf: { Ustrd: /^[^<>]{1,140}$/ },
      },
    },
  },
};
function follows(node: Node, rule: Rule, path: string): void {
  if (rule instanceof RegExp) {
    if (node.children.length > 0 || !rule.test(node.text)) throw new Error(`${path}: ${node.text}`);
    return;
  }
  if (node.text.trim() !== "") throw new Error(`${path} holds text`);
  let at = 0;
  for (const [name, inner] of Object.entries(rule)) {
    const more = name.endsWith("+");
    const plain = name.replace("+", "");
    let count = 0;
    while (node.children[at]?.name === plain && (more || count === 0)) {
      follows(node.children[at]!, inner, `${path}/${plain}`);
      at += 1;
      count += 1;
    }
    if (count === 0) throw new Error(`${path}/${plain} is missing or in the wrong place`);
  }
  if (at !== node.children.length) throw new Error(`${path} holds more than it may: ${node.children[at]?.name}`);
}

describe("the format", () => {
  it.each(Object.keys(SAMPLES))("follows its rules: %s", (name) => {
    const { root, vocabulary } = readXml(written(SAMPLES[name]!).xml);
    expect(vocabulary).toBe("urn:iso:std:iso:20022:tech:xsd:pain.008.001.08");
    follows(root, RULES, "Document");
    const block = first(root, "CstmrDrctDbtInitn/PmtInf");
    expect(all(block, "DrctDbtTxInf").every((one) => first(one, "InstdAmt")?.attributes["Ccy"] === "EUR")).toBe(true);
  });

  // The banks' own schema may not be handed on, so it isn't here. Get it from ebics.de and name its place:
  // PAIN_008_XSD=/path/pain.008.001.08_GBIC_5.xsd npm test
  const schema = process.env["PAIN_008_XSD"];
  it.skipIf(!schema)("passes the German banks' schema, which finds a spoiled file", () => {
    const folder = mkdtempSync(join(tmpdir(), "sepa-"));
    const passes = (xml: string): boolean => {
      const path = join(folder, "file.xml");
      writeFileSync(path, xml);
      try {
        execFileSync("xmllint", ["--nonet", "--noout", "--schema", schema!, path], { stdio: "pipe" });
        return true;
      } catch {
        return false;
      }
    };
    try {
      for (const [name, file] of Object.entries(SAMPLES)) expect(passes(written(file).xml), name).toBe(true);
      const { xml } = written(SAMPLES["small"]!);
      const spoiled: [string, string][] = [
        ["<SeqTp>RCUR</SeqTp>", "<SeqTp>NEXT</SeqTp>"], ["<PmtMtd>DD</PmtMtd>", ""], ['Ccy="EUR"', 'Ccy="CHF"'], ["B1001-1", "B1001_1"], ["<Cd>CORE</Cd>", "<Cd>COR1</Cd>"],
        ["<Nm>Test Person 1</Nm>", `<Nm>${"x".repeat(71)}</Nm>`],
      ];
      for (const [from, to] of spoiled) {
        expect(xml).toContain(from);
        expect(passes(xml.replace(from, to)), to).toBe(false);
      }
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});
