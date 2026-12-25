/** Reading a list and looking at it, before anything is saved. */
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { check, NOBODY, type Checked, type Choices, type FaultKind, type There } from "./check.ts";
import { fieldNamed, guess, speaksOfHealth } from "./fields.ts";
import { planPrint } from "./plan.ts";
import { monthComesFirst, readDay, readNumber, readProof, readSum, splitName } from "./read.ts";
import { fingerprintOf, readBytes, readText, type Sheet } from "./sheet.ts";

const NOW = { today: "2027-01-11", yearStart: "2027-01-01", words: { credit: (c: number) => `credit ${String(c)}`, member: "Member" } };
const IBAN = "DE89370400440532013000";
const bytes = (text: string) => new TextEncoder().encode(text);
const listOf = (text: string): Sheet => readText(text);
interface More extends Partial<Omit<Choices, "map">> { there?: Partial<There> }
function look(text: string | Sheet, { there = {}, edits = {}, ways = {}, answers = {} }: More = {}): Checked & { of: (kind: FaultKind) => Checked["faults"][number] | undefined; ask: string[] } {
  const sheet = typeof text === "string" ? listOf(text) : text;
  const club = { ...NOBODY, ...there };
  const done = check(sheet, { map: guess(sheet.heads, sheet.rows, club.departments).map, edits, ways, answers }, club, NOW);
  return { ...done, of: (kind) => done.faults.find((f) => f.kind === kind), ask: done.questions.filter((q) => !q.answered).map((q) => q.kind) };
}

describe("a file", () => {
  it("is read with semicolons, commas or tabs, old Windows letters and a title above the headings", async () => {
    const semi = "Mitgliederliste 2026;;\n;;\nVorname;Nachname;Geb.\nÄnne;Groß;1.2.1980\n;;\nJoão;\"Silva; Neto\";3.4.1990\n";
    const latin = Uint8Array.from([...semi.replace("João", "Joao")].map((c) => c.charCodeAt(0)));
    const sheet = await readBytes(latin);
    expect(sheet.heads).toEqual(["Vorname", "Nachname", "Geb."]);
    expect(sheet.rows).toEqual([["Änne", "Groß", "1.2.1980"], ["Joao", "Silva; Neto", "3.4.1990"]]);
    expect(sheet.lines).toEqual([4, 6]);
    expect(readText("First name,Last name\nAnn,Lee\n").rows).toEqual([["Ann", "Lee"]]);
    expect(readText("First name\tLast name\nAnn\tLee").rows).toEqual([["Ann", "Lee"]]);
  });
  it("says why it can't be read", async () => {
    const why = (b: Uint8Array) => readBytes(b).then(() => "read", (e: { why?: string }) => e.why);
    expect(await why(bytes(""))).toBe("empty");
    expect(await why(bytes("Vorname;Nachname\n"))).toBe("empty");
    expect(await why(bytes("%PDF-1.7 …"))).toBe("not_a_list");
    expect(await why(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2]))).toBe("old_excel");
    expect(await why(Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]))).toBe("not_a_list");
    expect(await why(bytes("1;2\n3;4\n"))).toBe("no_heads");
    expect(await why(bytes(`Vorname;Nachname\n${"a;b\n".repeat(5_001)}`))).toBe("too_many");
    expect(await why(bytes('Vorname;Nachname\n"a;b\n'))).toBe("broken");
  });
  it("is the same list however it was saved", () => {
    expect(fingerprintOf(readText("Vorname;Nachname\r\nA;B\r\n\r\n"))).toBe(fingerprintOf(readText("Vorname,Nachname\nA,B")));
    expect(fingerprintOf(readText("Vorname,Nachname\nA,B"))).not.toBe(fingerprintOf(readText("Vorname,Nachname\nA,C")));
  });
  it("may be an Excel file: words, days, whole numbers and what a formula shows", async () => {
    const files: Record<string, string> = {
      "xl/workbook.xml": '<workbook xmlns:r="x"><sheets><sheet name="Old" sheetId="1" state="hidden" r:id="rId1"/><sheet name="List" sheetId="2" r:id="rId2"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
      "xl/sharedStrings.xml": "<sst><si><t>Vorname</t></si><si><r><t>Nach</t></r><r><t>name</t></r></si><si><t>Geb.</t></si><si><t xml:space=\"preserve\">M&#252;ller &amp; Co</t></si></sst>",
      "xl/styles.xml": '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="14"/></cellXfs></styleSheet>',
      "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>',
      "xl/worksheets/sheet2.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="inlineStr"><is><t>Beitrag</t></is></c></row><row r="2"/><row r="3" spans="1:4"><c r="A3" t="str"><f>A1</f><v>Kai</v></c><c r="B3" t="s"><v>3</v></c><c r="C3" s="1"><v>42164</v></c><c r="D3"><v>60.099999999999994</v></c></row><row r="4"><c r="B4" t="s"><v>3</v></c><c r="C4" s="2"><v>42164.5</v></c></row></sheetData></worksheet>',
    };
    const sheet = await readBytes(zip(files));
    expect(sheet.heads).toEqual(["Vorname", "Nachname", "Geb.", "Beitrag"]);
    expect(sheet.rows).toEqual([["Kai", "Müller & Co", "2015-06-09", "60.1"], ["", "Müller & Co", "2015-06-09", ""]]);
    expect(sheet.lines).toEqual([3, 4]);
  });
});
/** A zip as a spreadsheet program writes it, without its check sums: nobody here reads them. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const [packed, called] = [deflateRawSync(Buffer.from(text)), Buffer.from(name)];
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(8, 8);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt16LE(called.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt16LE(called.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(head, called, packed);
    list.push(entry, called);
    at += head.length + called.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}

describe("the columns", () => {
  it("are known by the headings of German and English lists", () => {
    const known = { "Mitglieds-Nr.": "number", Vorname: "first", Nachname: "last", "Geb.": "born", "E-Mail (privat)": "email", "Straße": "street", PLZ: "zip", Ort: "town", Eintrittsdatum: "joined", Austritt: "left", "Familien-Nr.": "household", Zahler: "payer", "Abteilung 2": "department", "Beitrag €": "fee", Mandatsreferenz: "reference", "Letzte Lastschrift": "used", Kontoinhaber: "holder", Saldo: "balance", "Date of birth": "born", Postcode: "zip", "Member since": "joined", "Account holder": "holder", "Membership type": "kind" };
    for (const [heading, field] of Object.entries(known)) expect(fieldNamed(heading), heading).toBe(field);
    for (const heading of ["Bemerkung", "BIC", "Notizen", ""]) expect(fieldNamed(heading), heading).toBeNull();
  });
  it("beside a street, a number is the house's; a department's name over crosses says who is in it", () => {
    const sheet = listOf("Nr.;Name;Straße;Nr.;Schwimmen;Konto\n1;Brandt, Mila;Lindenweg;4;x;DE89 3704 0044 0532 0130 00\n2;Vogt, Kai;Am Berg;7;;DE02 1203 0000 0000 2020 51");
    expect(guess(sheet.heads, sheet.rows, ["Schwimmen"]).map).toEqual(["number", "name", "street", "house", "department", "iban"]);
    const { plan } = look(sheet, { there: { departments: ["Schwimmen"], kinds: ["Member"] }, answers: { used: "2026-02-15", signed: "2020-01-01" } });
    expect(plan.people.map((p) => [p.first, p.last, p.street])).toEqual([["Mila", "Brandt", "Lindenweg 4"], ["Kai", "Vogt", "Am Berg 7"]]);
    expect(plan.members.map((m) => m.departments)).toEqual([["schwimmen"], []]);
  });
  it("leave out what speaks of health, by the heading and by what stands under it", () => {
    for (const text of ["Allergien", "Krankheiten", "GdB", "Health notes", "Medication", "Schwerbehinderung", "ärztl. Attest"]) expect(speaksOfHealth(text), text).toBe(true);
    for (const text of ["Vorname", "Herren", "Rehberg", "Gehalt", "Student", "Sparte"]) expect(speaksOfHealth(text), text).toBe(false);
    const sheet = listOf("Vorname;Nachname;Allergien;Bemerkung;Farbe\nA;B;Nüsse;Asthma;rot\nC;D;;;blau");
    expect(guess(sheet.heads, sheet.rows).left).toEqual([{ column: 2, why: "health" }, { column: 3, why: "health" }, { column: 4, why: "unknown" }]);
  });
});

describe("a cell", () => {
  it("holds a day in the ways lists write it", () => {
    const day = (text: string, monthFirst: boolean | null = false) => { const r = readDay(text, monthFirst, 2027); return "day" in r ? r.day : "year" in r ? r.year : r.fault; };
    expect(["9.6.2015", "09.06.15", "2015-06-09", "9 June 2015", "9. Juni 2015", "June 9, 2015", "42164", "9/6/2015", "2015-06-09 00:00:00"].map((t) => day(t))).toEqual(Array(9).fill("2015-06-09"));
    expect([day("6/9/2015", true), day("6/9/2015", null), day("6/6/2015", null), day("6/29/2015", null)]).toEqual(["2015-06-09", "any", "2015-06-06", "2015-06-29"]);
    expect([day("31.2.1970"), day("gestern"), day("1970"), day("1.1.45"), day("1.1.27")]).toEqual(["day", "day", 1970, "1945-01-01", "2027-01-01"]);
    expect([monthComesFirst(["3/4/2015", "3/14/2015"]), monthComesFirst(["3/4/2015", "14/3/2015"]), monthComesFirst(["3/4/2015"]), monthComesFirst(["3.4.2015"])]).toEqual([true, false, null, false]);
  });
  it("holds a sum, a number, a name, a reason", () => {
    expect(["60", "60,00 €", "1.234,50", "€ 12.50", "120,-", "frei", "0", "-20,00", "Familie", "60/Jahr"].map(readSum)).toEqual([6_000, 6_000, 123_450, 1_250, 12_000, 0, 0, -2_000, null, null]);
    expect(["0012", "M-0012", "12.0", "0", "A", "12a"].map(readNumber)).toEqual([12, 12, 12, null, null, null]);
    expect(["Brandt, Mila", "Mila Brandt", "Anna van der Berg", "Brandt"].map(splitName)).toEqual([{ first: "Mila", last: "Brandt" }, { first: "Mila", last: "Brandt" }, { first: "Anna", last: "van der Berg" }, { first: "", last: "Brandt" }]);
    expect(["陈伟", "歐陽小明", "王小明"].map(splitName)).toEqual([{ first: "伟", last: "陈" }, { first: "小明", last: "歐陽" }, { first: "小明", last: "王" }]);
    expect(readDay("2015年3月2日", null, 2027)).toEqual({ day: "2015-03-02" });
    expect(["étudiante", "طالبة", "學生", "chômage", "失业"].map(readProof)).toEqual(["student", "student", "student", "unemployed", "unemployed"]);
    expect(["Santé", "Zdravotní stav", "Helbred", "إعاقة", "身心障礙", "Allergies"].filter((x) => !speaksOfHealth(x))).toEqual([]);
    expect(["Schülerin", "Azubi", "arbeitslos", "ja", "nein", ""].map(readProof)).toEqual(["student", "student", "unemployed", "other", null, null]);
  });
});

const HEADS = "Nr;Vorname;Nachname;Geb.;E-Mail;Straße;PLZ;Ort;Eintritt;Haushalt;Zahler;Abteilung;Beitrag;IBAN;Kontoinhaber;Mandat;Mandat vom;Letzte Lastschrift;Offen";
const list = (...rows: string[]) => `${HEADS}\n${rows.join("\n")}`;
const SELIN = "23;Selin;Brandt;1.5.1985;selin@club.dev;Lindenweg 4;12345;Ahornfeld;1.1.2015;7;ja;Schwimmen;120;DE89370400440532013000;;M-23;1.1.2015;15.2.2026;";
const MILA = "25;Mila;Brandt;9.6.2015;selin@club.dev;Lindenweg 4;12345;Ahornfeld;1.1.2020;7;;Schwimmen;24;;;;;;";
const SURE = { there: { kinds: ["Active"], departments: ["Schwimmen"] } };

describe("a family", () => {
  it("is one household: one pays, signs in with the shared address and is debited", () => {
    const done = look(list(SELIN, MILA), SURE);
    expect(done.ask).toEqual([]);
    expect(done.faults.map((f) => f.kind)).toEqual(["mail_shared"]);
    expect(done.of("mail_shared")!.cases).toEqual([{ lines: [2, 3], name: "Selin Brandt", cell: "selin@club.dev", who: "Selin" }]);
    expect(done.plan.people.map((p) => [p.email, p.signIn])).toEqual([["selin@club.dev", "selin@club.dev"], ["selin@club.dev", null]]);
    expect(done.plan.homes).toEqual([{ name: "Brandt", there: null, payer: 0, people: [{ person: 0, as: "adult" }, { person: 1, as: "child" }] }]);
    expect(done.plan.members.map((m) => [m.number, m.payer, m.joined, m.departments])).toEqual([[23, null, "2015-01-01", ["schwimmen"]], [25, null, "2020-01-01", ["schwimmen"]]]);
    expect(done.plan.mandates).toEqual([{ payer: 0, holder: "Selin Brandt", iban: IBAN, last4: "3000", reference: "M-23", signed: "2015-01-01", used: "2026-02-15" }]);
    expect(done.count).toMatchObject({ rows: 2, fine: 1, look: 1, out: 0, members: 2, payers: 0 });
    expect(look(list(SELIN, MILA), { ...SURE, ways: { mail_shared: "right" } }).count).toMatchObject({ fine: 2, look: 0 });
  });
  it("whose payer nobody named gets the first adult, or everybody pays alone", () => {
    const nobody = (row: string) => row.replace(";7;ja;", ";7;;").replace(IBAN, "");
    const done = look(list(MILA, nobody(SELIN), nobody(SELIN).replace("23;Selin", "24;Kaan").replace("1985", "1983")), SURE);
    expect(done.of("home_no_payer")).toMatchObject({ way: "adult", cases: [{ name: "Mila Brandt", who: "Selin Brandt" }] });
    expect(done.plan.homes[0]!.payer).toBe(1);
    const own = look(list(MILA, nobody(SELIN), nobody(SELIN).replace("23;Selin", "24;Kaan").replace("1985", "1983")), { ...SURE, ways: { home_no_payer: "own" } });
    expect(own.plan.members.map((m) => m.payer)).toEqual([null, null, 2]);
  });
  it("of a child alone is paid by the holder of the account, who is no member; without one, nobody pays yet", () => {
    const alone = MILA.replace(";7;;", ";;;");
    const paid = look(list(alone.replace("24;;;;;;", `24;${IBAN};Anna Berg;;1.1.2020;1.2.2026;`)), SURE);
    expect(paid.plan.people[1]).toMatchObject({ first: "Anna", last: "Berg", email: "selin@club.dev", signIn: "selin@club.dev", street: "Lindenweg 4" });
    expect(paid.plan.people[0]).toMatchObject({ signIn: null });
    expect([paid.plan.members[0]!.payer, paid.plan.mandates[0]!.payer, paid.count.payers]).toEqual([1, 1, 1]);
    const none = look(list(alone), SURE);
    expect([none.of("child_alone")!.way, none.plan.members[0]!.payer]).toEqual(["later", null]);
    const typed = look(list(alone, SELIN), { ...SURE, edits: { "2/payer": "Selin Brandt" } });
    expect([typed.of("child_alone"), typed.plan.members[0]!.payer]).toEqual([undefined, 1]);
  });
  it("called like another one is two households when they live at two addresses", () => {
    const rows = [SELIN, MILA, SELIN.replace("23;Selin", "40;Uwe").replaceAll("Lindenweg 4", "Am Berg 1").replace("selin@", "uwe@").replace("M-23", "M-40"), MILA.replace("25;Mila", "41;Ole").replace("Lindenweg 4", "Am Berg 1").replace("selin@", "uwe@")].map((r) => r.replace(";7;", ";Brandt;"));
    expect(look(list(...rows), SURE).plan.homes).toHaveLength(2);
    expect(look(list(...rows), { ...SURE, ways: { split_home: "one", two_payers: "first" } }).plan.homes).toHaveLength(1);
  });
  it("that no column names is asked about, and made from the address when somebody says so", () => {
    const text = "Vorname;Nachname;Geb.;Straße;Ort\nA;Berg;1.1.1980;Weg 1;X\nB;Berg;1.1.2015;Weg 1;X\nC;Kern;1.1.1980;Weg 1;X\nD;Berg;1.1.1980;Weg 2;X";
    expect(look(text).ask).toEqual(["homes"]);
    expect(look(text, { answers: { homes: "single" } }).plan.homes).toEqual([]);
    expect(look(text, { answers: { homes: "address" } }).plan.homes).toMatchObject([{ name: "Berg", payer: 0, people: [{ person: 0 }, { person: 1 }] }]);
  });
});

describe("what is wrong", () => {
  it("in forty rows is said once", () => {
    const rows = Array.from({ length: 40 }, (_, i) => `${String(i + 1)};P${String(i)};Q${String(i)};1.1.1980;;;;;1.1.2020;;;Schwimen;Familie;;;;;;`);
    const done = look(list(...rows), SURE);
    expect(done.faults.map((f) => [f.kind, f.cases.length, f.way])).toEqual([["bad_fee", 40, "sheet"], ["new_department", 40, "is:schwimmen"]]);
    expect(done.of("new_department")!.ways).toEqual(["is:schwimmen", "make", "leave"]);
    const right = look(list(...rows), { ...SURE, ways: { "new_department/schwimen": "make" } });
    expect([right.plan.departments, right.plan.members[0]!.departments]).toEqual([["Schwimen"], ["schwimen"]]);
    expect([done.plan.departments, done.plan.members[0]!.departments]).toEqual([[], ["schwimmen"]]);
  });
  it("is not a department the club has yet to make, but one with a slip in its name is", () => {
    const text = `Vorname;Nachname;Eintritt;Sparte\n${["Turnen", "Turnen", "Turnen", "Tunren", "Judo", "Schach"].map((d, i) => `A${String(i)};B${String(i)};1.1.2020;${d}`).join("\n")}`;
    const done = look(text);
    expect(done.plan.departments).toEqual(["Turnen", "Judo", "Schach"]);
    expect(done.plan.members[3]!.departments).toEqual(["turnen"]);
    expect(done.count).toMatchObject({ fine: 5, look: 1 });
  });
  it("keeps out who cannot be read, until the cell is put right", () => {
    const text = list(SELIN, ";;;1.1.1980;;;;;;;;;;;;;;;", "30;Jan;Ohm;31.2.1970;;;;;1.1.2020;;;;;;;;;;");
    expect(look(text, SURE).count).toMatchObject({ out: 2, members: 1 });
    expect(look(text, { ...SURE, edits: { "4/born": "28.2.1970" } }).plan.people.map((p) => p.born)).toEqual(["1985-05-01", "1970-02-28"]);
    expect(look(text, { ...SURE, ways: { bad_born: "without" } }).plan.people[1]).toMatchObject({ last: "Ohm", born: null });
  });
  it("with an account leaves the payer without one: wrong digits, a mandate too old, no day", () => {
    const odd = (row: string, from: string, to: string) => row.replace(from, to);
    expect(look(list(odd(SELIN, IBAN, "DE88370400440532013000")), SURE)).toMatchObject({ plan: { mandates: [] } });
    expect(look(list(odd(SELIN, IBAN, "DE88370400440532013000")), SURE).of("bad_iban")!.cases[0]!.who).toBe("digits");
    expect(look(list(odd(SELIN, IBAN, "CH9300762011623852957")), SURE).of("iban_country")!.cases[0]!.cell).toBe("CH … 2957");
    const old = look(list(odd(SELIN, "15.2.2026", "15.12.2023")), SURE);
    expect([old.of("mandate_old")!.cases[0]!.cell, old.plan.mandates]).toEqual(["2023-12-15", []]);
    const silent = odd(odd(SELIN, "15.2.2026", ""), ";1.1.2015;;", ";;;");
    expect(look(list(silent), SURE).ask).toEqual(["used", "signed"]);
    expect(look(list(silent), { ...SURE, answers: { used: "2026-02-15", signed: "2014-02-01" } }).plan.mandates[0]).toMatchObject({ used: "2026-02-15", signed: "2014-02-01" });
    expect(look(list(silent), { ...SURE, answers: { used: "none", signed: "2025-02-01" } }).plan.mandates[0]).toMatchObject({ used: null });
  });
  it("is the same person twice, on the list and in the club", () => {
    const twice = look(list(SELIN, SELIN.replace("Schwimmen", "Fußball").replace(";120;", ";;")), SURE);
    expect(twice.plan.members.map((m) => m.departments)).toEqual([["schwimmen", "fussball"]]);
    expect(twice.count).toMatchObject({ members: 1, merged: 1 });
    const selin = { id: "9", first: "Selin", last: "Brandt", born: "1985-05-01", birthYear: 1985, number: 23, mandate: true, home: "4" };
    const here = look(list(SELIN, MILA), { there: { ...SURE.there, people: [selin], homes: new Map([["4", "9"]]), signIns: new Set(["selin@club.dev"]), highest: 23 } });
    expect(here.here).toEqual([{ line: 2, id: "9", says: { email: "selin@club.dev", street: "Lindenweg 4", zip: "12345", town: "Ahornfeld", number: "23" } }]);
    expect(here.plan.homes).toEqual([{ name: "Brandt", there: "4", payer: "9", people: [{ person: 0, as: "child" }] }]);
    expect([here.plan.people[0]!.signIn, here.plan.mandates, here.count.members]).toEqual([null, [], 1]);
    const maybe = { there: { ...SURE.there, people: [{ ...selin, born: null, birthYear: null, number: null }] } };
    expect(look(list(SELIN), maybe).count.members).toBe(0);
    expect(look(list(SELIN), { ...maybe, ways: { maybe_here: "new" } }).count.members).toBe(1);
  });
  it("with numbers gives new ones, after the highest there is", () => {
    const done = look(list(SELIN, MILA.replace("25;", "23;"), MILA.replace("25;Mila", ";Ole"), MILA.replace("25;Mila", "7b;Pia")), { there: { ...SURE.there, highest: 90 } });
    expect(done.plan.members.map((m) => m.number)).toEqual([23, 91, 92, 93]);
    expect([done.of("number_twice")!.cases.length, done.of("bad_number")!.cases.length]).toEqual([1, 1]);
  });
  it("with what was open: a word is none, and a minus is asked about", () => {
    const with_ = (sum: string) => `${SELIN}${sum}`;
    expect(look(list(with_("30,50")), SURE).plan.open).toEqual([{ payer: 0, lines: [{ member: 0, cents: 3_050 }] }]);
    expect(look(list(with_("viel")), SURE).of("bad_balance")!.cases[0]!.cell).toBe("viel");
    expect(look(list(with_("-20")), SURE).ask).toEqual(["minus"]);
    expect(look(list(with_("-20")), { ...SURE, answers: { minus: "owes" } }).plan.open[0]!.lines[0]!.cents).toBe(2_000);
    const credit = look(list(with_("-20")), { ...SURE, answers: { minus: "credit" } });
    expect([credit.plan.open, credit.plan.people[0]!.note]).toEqual([[], "credit 2000"]);
  });
  it("a sum of nothing is free, but not where the family's sum stands on another row", () => {
    const honorary = look(list(SELIN, MILA.replace(";24;", ";0;"), SELIN.replace("23;Selin", "50;Gerd").replace("selin@", "gerd@").replace(";7;ja;", ";;;").replace(";120;", ";frei;").replace(IBAN, "")), SURE);
    expect(honorary.plan.members.map((m) => m.free)).toEqual([false, false, true]);
    expect(honorary.of("free")!.cases.map((c) => c.name)).toEqual(["Gerd Brandt"]);
  });
  it("whoever has left stays out, whoever leaves later comes with the last day", () => {
    const text = "Vorname;Nachname;Eintritt;Austritt\nA;B;1.1.2020;31.12.2025\nC;D;1.1.2020;31.12.2027";
    expect(look(text).count).toMatchObject({ left: 1, members: 1, out: 0 });
    expect(look(text).plan.members[0]!.leaves).toBe("2027-12-31");
  });
  it("a lower fee: the proof's day, asked for once; no word about health is kept", () => {
    const text = (why: string, until: string) => `Vorname;Nachname;Eintritt;Ermäßigung;Ermäßigt bis\nA;B;1.1.2020;${why};${until}`;
    expect(look(text("Schüler", "31.12.2027")).plan.members[0]!.proof).toEqual({ what: "student", until: "2027-12-31", remind: "2027-12-01" });
    expect(look(text("Schüler", "15.1.2027")).plan.members[0]!.proof!.remind).toBe("2027-01-15");
    expect(look(text("Schüler", "")).ask).toEqual(["proofUntil"]);
    const health = look(text("schwerbehindert", "31.12.2027"));
    expect(health.plan.members[0]!.proof!.what).toBe("other");
    expect(JSON.stringify([health.faults, health.plan])).not.toMatch(/behindert/);
    expect(look(text("Schüler", "1.1.2026")).of("proof_ended")!.way).toBe("none");
  });
  it("slashes that can be read both ways are asked about", () => {
    const text = "First name,Last name,Birthday\nA,B,3/4/2015";
    expect(look(text).ask).toEqual(["month"]);
    expect([true, false].map((monthFirst) => look(text, { answers: { monthFirst } }).plan.people[0]!.born)).toEqual(["2015-03-04", "2015-04-03"]);
  });
});
it("the same list with the same answers is the same plan", () => {
  expect(planPrint(look(list(SELIN, MILA), SURE).plan)).toBe(planPrint(look(list(SELIN, MILA), { ...SURE, ways: { mail_shared: "right" } }).plan));
  expect(planPrint(look(list(SELIN, MILA), SURE).plan)).not.toBe(planPrint(look(list(SELIN), SURE).plan));
});
