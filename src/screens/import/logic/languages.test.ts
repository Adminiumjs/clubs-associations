/** Lists as clubs have them, in the eight languages of the app and out of the German club programs. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LANGUAGES } from "../../../i18n/locale.ts";
import { wholeName } from "../../../lib/names.ts";
import { BY_HAND, PROGRAMS } from "../testing/languages.ts";
import { check, NOBODY, type Answers } from "./check.ts";
import { bareWords, FIELDS, fieldNamed, guess, ownHeadings, speaksOfHealth, yesNo, type FieldKey } from "./fields.ts";
import { HEADINGS } from "./headings.ts";
import { countsFrom1912, listIn, readCountry, readDay, readGender, readMoney, readNumber, readPhone, readProof, readSum, splitName, splitPlace } from "./read.ts";
import { readBytes, readText } from "./sheet.ts";

const MONEY: Record<string, string> = { "en-US": "USD", "de-DE": "EUR", "da-DK": "DKK", "fr-FR": "EUR", "cs-CZ": "CZK", "ar-EG": "EGP", "zh-CN": "CNY", "zh-TW": "TWD" };
/** The list read as the page reads it. `says`: what somebody answers where a heading can be two things, by the heading. */
function bring(text: string, { currency = "EUR", says = {}, answers = {} }: { currency?: string; says?: Record<string, FieldKey | null>; answers?: Answers } = {}) {
  const sheet = readText(text);
  const { map, asks, left } = guess(sheet.heads, sheet.rows);
  const asked = Object.fromEntries(Object.entries(asks).map(([c, fields]) => [sheet.heads[Number(c)]!, fields]));
  const done = check(sheet, { map: map.map((f, c) => says[sheet.heads[c]!] ?? f), edits: {}, ways: {}, answers }, NOBODY, { today: "2027-01-11", yearStart: "2027-01-01", currency, words: { credit: String, member: "Member" } });
  const by = (why: string) => left.filter((l) => l.why === why && !(sheet.heads[l.column]! in asked)).map((l) => sheet.heads[l.column]);
  return {
    asked, unknown: by("unknown"), health: by("health"), state: by("state"), fields: map, ...done,
    names: done.plan.people.map((p) => [p.last, p.first]), born: done.plan.people.map((p) => p.born ?? p.birthYear), joined: done.plan.members.map((m) => m.joined),
    gender: done.plan.people.map((p) => p.gender), sums: done.fees, said: done.faults.map((f) => f.id), departments: done.plan.members.map((m) => m.departments),
    open: done.questions.filter((q) => !q.answered).map((q) => q.kind),
  };
}

describe("a list kept by hand", () => {
  it("in English: the month first, and a column a sport", () => {
    const got = bring(BY_HAND["en-US"].text, { currency: MONEY["en-US"]!, says: { Football: "department", Tennis: "department" } });
    expect([got.asked, got.unknown, got.health]).toEqual([{ Football: ["department"], Tennis: ["department"] }, [], ["Allergies"]]);
    expect([got.born, got.joined, got.gender, got.sums]).toEqual([["1984-12-31", "2015-06-09"], ["2015-03-03", "2021-05-01"], ["female", "male"], [6_000, 0]]);
    expect([got.departments, got.plan.members[1]!.payer, got.open]).toEqual([[["football"], ["football", "tennis"]], 0, ["homes", "proofUntil"]]);
  });
  it("in German: the postcode and the town in one, and the day of a letter is asked about", () => {
    const got = bring(BY_HAND["de-DE"].text);
    expect([got.asked, got.unknown, got.health]).toEqual([{}, [], ["Krankenkasse"]]);
    expect(got.names).toEqual([["Brandt", "Selin"], ["Brandt", "Mila"], ["von der Heide", "Max"]]);
    expect([got.born, got.gender, got.sums]).toEqual([["1985-05-01", "2015-06-09", 1954], ["female", "female", "male"], [12_000, 6_000, 0]]);
    expect(got.plan.people.map((p) => [p.zip, p.town])).toEqual([["50667", "Köln"], ["50667", "Köln"], ["50668", "Köln"]]);
    expect([got.departments, got.plan.members[1]!.payer, got.plan.open]).toEqual([[["turnen", "schwimmen"], ["turnen"], []], 0, [{ payer: 0, lines: [{ member: 1, cents: 3_050 }] }]]);
    expect(got.plan.mandates).toMatchObject([{ reference: "M-101", signed: "2015-01-01", used: "2026-02-15" }]);
    expect(bring(BY_HAND["de-DE"].text.replace("1.1.2020;;", "1.1.2020;3.10.2027;")).asked).toEqual({ "gekündigt am": ["left"] });
  });
  it("in Danish: the number of the state stays out", () => {
    const got = bring(BY_HAND["da-DK"].text, { currency: MONEY["da-DK"]! });
    expect([got.asked, got.unknown, got.state]).toEqual([{}, [], ["CPR-nr."]]);
    expect([got.names, got.born, got.joined]).toEqual([[["Østergård", "Freja"], ["Østergård", "Aksel"]], ["1986-05-03", "2014-10-14"], ["2012-02-01", "2021-08-01"]]);
    expect([got.gender, got.sums, got.departments]).toEqual([["female", "male"], [120_000, 0], [["handbold"], ["handbold", "svømning"]]]);
    expect([got.plan.people[0]!.street, got.plan.members[1]!.payer, got.plan.open[0]!.lines]).toEqual(["Åvej 12", 0, [{ member: 1, cents: 12_000 }]]);
    expect(JSON.stringify([got.plan, got.faults])).not.toMatch(/0305860000|030586/);
  });
  it("in French: the postcode is `CP`, and nobody guesses what a `Solde` is", () => {
    const got = bring(BY_HAND["fr-FR"].text, { says: { Solde: "balance" } });
    expect([got.asked, got.unknown, got.health]).toEqual([{ Solde: ["balance"] }, [], ["Certificat médical"]]);
    expect([got.names[0], got.born, got.joined]).toEqual([["DUPRÉ", "Camille"], ["1983-02-01", "2013-07-12", "1999-08-24"], ["2014-09-15", "2020-09-03", "2022-06-01"]]);
    expect([got.gender, got.sums, got.plan.people[0]!.zip]).toEqual([["female", "male", "female"], [12_000, 0, 12_000], "69003"]);
    expect([got.plan.members.map((m) => m.payer), got.plan.open.length]).toEqual([[null, 0, null], 1]);
  });
  it("in Czech: an account that is no IBAN is said once, with what to do", () => {
    const got = bring(BY_HAND["cs-CZ"].text, { currency: MONEY["cs-CZ"]! });
    expect([got.asked, got.unknown, got.state]).toEqual([{}, [], ["Rodné číslo"]]);
    expect([got.names, got.born, got.joined]).toEqual([[["Dvorská", "Jana"], ["Dvorský", "Petr"]], ["1984-05-05", "2012-07-11"], ["2010-09-01", "2019-06-12"]]);
    expect([got.gender, got.sums, got.plan.people[0]!.street, got.plan.people[0]!.zip]).toEqual([["female", "male"], [120_000, 0], "Lipová 14", "602 00"]);
    expect([got.said.filter((x) => /iban/.test(x)), got.faults.find((f) => f.kind === "no_iban")!.cases[0]!.cell, got.plan.mandates]).toEqual([["no_iban"], "… 0800", []]);
    expect([got.plan.members[1]!.payer, got.plan.open[0]!.lines]).toEqual([0, [{ member: 1, cents: 30_000 }]]);
  });
  it("in Arabic: its figures, its commas and its names", () => {
    const got = bring(BY_HAND["ar-EG"].text, { currency: MONEY["ar-EG"]! });
    expect([got.asked, got.unknown, got.health]).toEqual([{}, [], ["الحالة الصحية"]]);
    expect([got.names, got.born, got.joined]).toEqual([[["عبد الرحمن", "منى"], ["عبد الرحمن", "يوسف"]], ["1984-04-05", "2013-07-21"], ["2015-03-01", "2020-09-20"]]);
    expect([got.gender, got.sums, got.plan.members.map((m) => m.number), got.plan.people[0]!.phone]).toEqual([["female", "male"], [12_000, 0], [21, 22], "01000000001"]);
    expect([got.departments, got.plan.members[1]!.payer, got.plan.open[0]!.lines]).toEqual([[["سباحة"], ["سباحة", "كرة اليد"]], 0, [{ member: 1, cents: 3_050 }]]);
  });
  it("in simplified Chinese: ticks, one cell for a name, and what is no tick is said", () => {
    const got = bring(BY_HAND["zh-CN"].text, { currency: MONEY["zh-CN"]!, says: { 乒乓球: "department", 围棋: "department", 余额: null } });
    expect([got.asked, got.unknown, got.health]).toEqual([{ 乒乓球: ["department"], 围棋: ["department"], 余额: ["balance"] }, [], ["过敏"]]);
    expect([got.names, got.born, got.joined]).toEqual([[["王", "小明"], ["王", "子涵"], ["欧阳", "娜娜"]], ["1984-04-05", "2014-06-09", 1990], ["2015-12-31", "2020-03-01", "2019-05-01"]]);
    expect([got.gender, got.sums, got.plan.members.map((m) => m.number)]).toEqual([["male", "female", "female"], [12_000, 0, 12_000], [1, 2, 3]]);
    expect([got.departments, got.plan.members.map((m) => m.payer)]).toEqual([[["乒乓球"], ["乒乓球", "围棋"], ["围棋"]], [null, 0, null]]);
    expect(got.faults.find((f) => f.kind === "bad_tick")).toMatchObject({ value: "乒乓球", cases: [{ lines: [4], name: "欧阳娜娜", cell: "？" }] });
  });
  it("in traditional Chinese: Taiwan's own years", () => {
    const got = bring(BY_HAND["zh-TW"].text, { currency: MONEY["zh-TW"]! });
    expect([got.asked, got.unknown, got.health, got.state]).toEqual([{}, [], ["用藥"], ["身分證字號"]]);
    expect([got.names, got.born, got.joined]).toEqual([[["陳", "美玲"], ["陳", "志豪"]], ["1984-04-05", "2014-06-09"], ["2015-12-31", "2020-03-01"]]);
    expect([got.gender, got.sums, got.departments]).toEqual([["female", "male"], [120_000, 0], [["桌球", "圍棋"], ["桌球"]]]);
    expect([got.plan.members[1]!.payer, got.plan.open[0]!.lines]).toEqual([0, [{ member: 1, cents: 30_000 }]]);
  });
});

describe("a list out of a club program", () => {
  it("Netxp-Verein: a column a department, and days without points", () => {
    const got = bring(PROGRAMS["Netxp-Verein"].text);
    expect([got.asked, got.unknown]).toEqual([{}, ["Email Arbeit", "Datum Sparte: Tischtennis"]]);
    expect([got.departments, got.joined, got.born]).toEqual([[["tischtennis"], ["turnen"]], ["2015-03-01", "1990-01-01"], ["2001-12-11", "1960-12-24"]]);
    expect([got.plan.kinds, got.count.left, got.plan.people[0]!.country, got.gender]).toEqual([["aktiv", "passiv"], 1, "DE", ["female", "male"]]);
    expect(got.plan.mandates).toMatchObject([{ reference: "N-1", signed: "2015-03-01", used: "2026-02-15" }]);
  });
  it("MeinVerein: the sum is the fee, not its name", () => {
    const got = bring(PROGRAMS.MeinVerein.text, { says: { "Übergeordnetes Mitglied": "payer" } });
    expect([got.asked, got.unknown]).toEqual([{ "Übergeordnetes Mitglied": ["payer"] }, ["Beitrag (Bezeichnung)", "Beitrag (Typ)", "Beitrag (Zeitraum)", "Beitrag (Fälligkeit)"]]);
    expect([got.sums, got.said, got.plan.members.map((m) => [m.payer, m.leaves])]).toEqual([[12_000, 6_000], ["new_department/judo"], [[null, null], [0, "2027-12-31"]]]);
    expect(got.plan.mandates).toMatchObject([{ reference: "MV-71", signed: "2012-01-01", used: "2026-02-15" }]);
  });
  it("DFBnet Verein: what a sum is for is asked, and who has left stays out", () => {
    const got = bring(PROGRAMS["DFBnet Verein"].text, { says: { Betrag: "fee" } });
    expect([got.asked, got.unknown]).toEqual([{ Beitragsbezeichnung_1: ["fee"], Betrag: ["fee", "balance"] }, ["Passnummer"]]);
    expect([got.departments, got.sums, got.count.left, got.plan.people[0]!.street]).toEqual([[["fussball"]], [6_000], 1, "Sportweg 3"]);
  });
});

describe("the headings", () => {
  it("stand in one field each, in every language", () => {
    const seen = new Map<string, string>();
    for (const [field, lines] of Object.entries(HEADINGS)) for (const words of new Set(lines.flatMap((l) => l.split("|")).map(bareWords).filter((x) => x !== ""))) {
      expect(seen.get(words), words).toBeUndefined();
      seen.set(words, field);
      expect(speaksOfHealth(words), words).toBe(false);
    }
  });
  it.each(LANGUAGES)("of the empty list in %s are known on a page in any other", (tag) => {
    const words = JSON.parse(readFileSync(`translations/import/${tag}.json`, "utf8")) as Record<string, string>;
    expect(FIELDS.filter((f) => fieldNamed(words[`import.field.${f}`]!) !== f)).toEqual([]);
    expect(ownHeadings((f) => words[`import.field.${f}`]!).size).toBe(FIELDS.length);
  });
  it("`CP` is the postcode in France and the house in Bohemia, `Jméno` and `الاسم` what the columns beside them leave", () => {
    const map = (...rows: string[]) => { const sheet = readText(rows.join("\n")); const got = guess(sheet.heads, sheet.rows); return [got.map, got.asks]; };
    expect(map("Nom;Prénom;CP", "Roux;Luc;69003")).toEqual([["last", "first", "zip"], {}]);
    expect(map("Příjmení;Jméno;CP;PSČ", "Malý;Jan;14;602 00")).toEqual([["last", "first", "house", "zip"], {}]);
    expect(map("Nom;Prénom;CP", "Roux;Luc;1200")).toEqual([["last", "first", null], { 2: ["zip", "house"] }]);
    expect(map("Jméno;Obec", "Jan Malý;Brno")).toEqual([["name", "town"], {}]);
    expect(map("الاسم,اسم العائلة", "منى,سالم")).toEqual([["first", "last"], {}]);
    expect(map("م,رقم العضوية,الاسم", "1,77,منى سالم")).toEqual([[null, "number", "name"], {}]);
    expect(map("م,الاسم", "1,منى سالم")).toEqual([[null, "name"], { 0: ["number"] }]);
  });
});

describe("a cell in another language", () => {
  const day = (text: string, republic = false) => { const r = readDay(text, { monthFirst: false, republic }, 2027); return Object.values(r)[0]; };
  it("holds a day", () => {
    expect(["1er février 2015", "14 juillet 2015", "3 juin 2015", "1. července 2015", "1. června 2015", "3. maj 2015", "15 août 2015", "31 ديسمبر 2015", "٣١/١٢/٢٠١٥", "2015年12月31日", "11122001", "1122001", "20151231", "03-Dec-15"].map((t) => day(t)))
      .toEqual(["2015-02-01", "2015-07-14", "2015-06-03", "2015-07-01", "2015-06-01", "2015-05-03", "2015-08-15", "2015-12-31", "2015-12-31", "2015-12-31", "2001-12-11", "2001-12-01", "2015-12-31", "2015-12-03"]);
    expect(["104/12/31", "民國104年12月31日", "中華民國104年1月2日", "1041231", "2015年", "2015年3月", "prosinec 2015", "1437/03/19", "87/5/1"].map((t) => day(t))).toEqual(["2015-12-31", "2015-12-31", "2015-01-02", "2015-12-31", 2015, "2015-03", "2015-12", "day", "day"]);
    expect([day("87/5/1", true), countsFrom1912(["87/5/1", "104/12/31"]), countsFrom1912(["87/5/1", "2015/1/1"])]).toEqual(["1998-05-01", true, false]);
  });
  it("holds a sum with its mark, and says whose money it is", () => {
    expect(["1 200 Kč", "1200,- Kč", "120 kr.", "DKK 120", "120,- €", "¥120", "NT$1,200", "120元", "١٢٠٫٥٠ ج.م", "LE 120", "120 €/Jahr", "免费", "معفى", "osvobozen", "entfällt", "- 20 €"].map(readSum))
      .toEqual([120_000, 120_000, 12_000, 12_000, 12_000, 12_000, 120_000, 12_000, 12_050, 12_000, 12_000, 0, 0, 0, 0, -2_000]);
    expect(["10 €/Monat", "viel", "12 oder 24"].map(readSum)).toEqual([null, null, null]);
    expect([readMoney("1 200 Kč")!.marks, readMoney("120")!.marks]).toEqual([["CZK"], null]);
    const text = "Vorname;Nachname;Eintritt;Beitrag;Offen\nA;B;1.1.2020;1 200 Kč;300 Kč";
    const got = bring(text, { answers: { homes: "single" } });
    expect([got.said.sort(), got.sums, got.plan.open]).toEqual([["other_money/balance", "other_money/fee"], [null], []]);
  });
  it("holds a yes, a no, or neither", () => {
    expect(["√", "✓", "x", "X", "ja", "نعم", "是", "ano", "oui", "v"].map((x) => yesNo(x))).toEqual(Array(10).fill(true));
    expect(["", "–", "nej", "لا", "否", "無", "0"].map((x) => yesNo(x))).toEqual(Array(7).fill(false));
    expect(["?", "×", "seit 2019", "maybe", "○"].map((x) => yesNo(x))).toEqual(Array(5).fill(null));
    expect(yesNo("×", true)).toBe(false);
  });
  it("holds a gender, a country, a number, a reason, a town, several names", () => {
    expect(["kvinde", "Mme", "h", "žena", "muž", "ذكر", "أنثى", "男", "女", "Familie"].map(readGender)).toEqual(["female", "female", "male", "female", "male", "male", "female", "male", "female", null]);
    expect(["Allemagne", "Slovensko", "Německo", "مصر", "德国", "臺灣", "Østrig", "D", "sk", "Narnia", "XX"].map(readCountry)).toEqual(["DE", "SK", "DE", "EG", "DE", "TW", "AT", "DE", "SK", null, null]);
    expect(["第12号", "会员12", "12号", "Nr. 12", "n° 12", "رقم ١٢", "12/3"].map(readNumber)).toEqual([12, 12, 12, 12, 12, 12, null]);
    expect(["elev", "lærling", "FÖJ", "žákyně", "طالبة", "學生", "arbejdsløs", "sans emploi", "待业", "ne", "–"].map(readProof)).toEqual(["student", "student", "student", "student", "student", "student", "unemployed", "unemployed", "unemployed", null, null]);
    expect(["50667 Köln", "D-50667 Köln", "602 00 Brno", "10617 台北市", "Köln"].map(splitPlace)).toEqual([{ zip: "50667", town: "Köln" }, { zip: "D-50667", town: "Köln" }, { zip: "602 00", town: "Brno" }, { zip: "10617", town: "台北市" }, { zip: "", town: "Köln" }]);
    expect([listIn("桌球、圍棋；游泳，舞蹈"), listIn("سباحة، كرة اليد"), readPhone("٠١٠ ٠٠٠")]).toEqual([["桌球", "圍棋", "游泳", "舞蹈"], ["سباحة", "كرة اليد"], "010 000"]);
  });
  it("holds a name", () => {
    const split = (x: string) => { const { last, first } = splitName(x); return [last, first]; };
    expect(["王 小明", "欧阳 娜娜", "小明 王", "王，小明", "诸葛亮", "منى عبد الرحمن", "عبد الله سالم", "نور الدين", "سالم، منى", "DUPONT Marie", "Marie DUPONT", "Anna van der Berg"].map(split)).toEqual([
      ["王", "小明"], ["欧阳", "娜娜"], ["王", "小明"], ["王", "小明"], ["诸葛", "亮"], ["عبد الرحمن", "منى"], ["سالم", "عبد الله"], ["نور الدين", ""], ["سالم", "منى"], ["DUPONT", "Marie"], ["DUPONT", "Marie"], ["van der Berg", "Anna"],
    ]);
    expect([wholeName("小明", "王"), wholeName("Mila", "Brandt")]).toEqual(["王小明", "Mila Brandt"]);
    expect(bring("Nom et prénom;Date d'adhésion\nRoux Marie Claire;1/1/2020\nde la Tour Luc;13/1/2020").names).toEqual([["Roux", "Marie Claire"], ["de la Tour", "Luc"]]);
  });
  it("holds a name nobody can cut for sure: that is asked, and somebody new may pay", () => {
    const text = "姓名,入会日期,缴费人\n陈王美玉,2020-01-01,\n李雷,2020-01-01,韩梅梅";
    const got = bring(text);
    expect(got.faults.map((f) => [f.kind, f.ways])).toEqual([["name_long", ["one_sign", "two_signs"]], ["payer_unknown", ["make", "self"]]]);
    expect(got.names).toEqual([["陈", "王美玉"], ["李", "雷"], ["韩", "梅梅"]]);
    const sheet = readText(text);
    const two = check(sheet, { map: guess(sheet.heads, sheet.rows).map, edits: {}, ways: { name_long: "two_signs" }, answers: {} }, NOBODY, { today: "2027-01-11", yearStart: "2027-01-01", words: { credit: String, member: "M" } });
    expect(two.plan.people[0]).toMatchObject({ last: "陈王", first: "美玉" });
  });
  it("that is not understood says so and stays empty; one that says nothing is as good as empty", () => {
    const got = bring("Vorname;Nachname;Eintritt;Geschlecht;Land;Telefon;Austritt\nA;B;1.1.2020;Familie;Narnia;siehe Mutter;–\nC;D;unbekannt;k. A.;-;;");
    expect(got.said).toEqual(["no_joined", "not_read/gender", "not_read/country", "not_read/phone"]);
    expect(got.plan.people[0]).toMatchObject({ gender: null, country: null, phone: null });
  });
});

describe("what no club's list holds", () => {
  it("is known by its heading in every language", () => {
    for (const text of ["Allergien", "Sygdom", "Asthme", "Lékařská prohlídka", "ZTP", "حساسية", "فصيلة الدم", "过敏", "病歷", "身心障礙手冊", "Traitement"]) expect(speaksOfHealth(text), text).toBe(true);
    for (const text of ["صحيح", "الخدمة العسكرية", "صاحب الحساب", "التربوي", "Attestation", "Zdravice", "Lektor", "健美操"]) expect(speaksOfHealth(text), text).toBe(false);
  });
  it("is known by what stands under it, whatever it is called", () => {
    const left = (...rows: string[]) => { const sheet = readText(rows.join("\n")); return guess(sheet.heads, sheet.rows).left.map((l) => l.why); };
    expect(left("Vorname;Nachname;Info", "A;B;160890-0000", "C;D;")).toEqual(["state"]);
    expect(left("Fornavn;Efternavn;Fødselsdag", "A;B;160890-0000")).toEqual(["state"]);
    expect(left("姓名,备注", "王小明,有哮喘")).toEqual(["health"]);
    // A department is taken as one where the heading says it is one.
    expect([left("Vorname;Nachname;Reha-Sport", "A;B;x"), left("Vorname;Nachname;Abteilung: Reha-Sport", "A;B;x"), left("Vorname;Nachname;Abteilung", "A;B;Reha-Sport")]).toEqual([["health"], [], []]);
  });
});

describe("old letters", () => {
  const hex = (text: string) => Uint8Array.from(text.match(/../g)!.map((x) => Number.parseInt(x, 16)));
  it("are read as the spreadsheet of each country writes them", async () => {
    // "姓名,生日\n王小明,1984-04-05" in simplified, "姓名,生日\n陳志豪,1984-04-05" in traditional letters.
    expect((await readBytes(hex("d0d5c3fb2cc9fac8d50acdf5d0a1c3f72c313938342d30342d3035"))).rows).toEqual([["王小明", "1984-04-05"]]);
    expect((await readBytes(hex("a96da6572ca5cda4e90ab3afa7d3bba82c313938342d30342d3035"))).rows).toEqual([["陳志豪", "1984-04-05"]]);
    // "Jméno;Příjmení\nJiří;Dvořák" and "الاسم;المدينة\nمنى;القاهرة".
    expect((await readBytes(hex("4a6de96e6f3b50f8ed6a6d656eed0a4a69f8ed3b44766ff8e16b"))).rows).toEqual([["Jiří", "Dvořák"]]);
    expect((await readBytes(hex("c7e1c7d3e33bc7e1e3cfede4c90ae3e4ec3bc7e1dec7e5d1c9"))).rows).toEqual([["منى", "القاهرة"]]);
  });
});
