import { describe, expect, it } from "vitest";

import { madeUpIban } from "../sepa/made-up.ts";
import type { AccountList, Booking } from "./booking.ts";
import { compare } from "./booking.ts";
import { dayIn, moneyIn } from "./csv.ts";
import { readBankList } from "./read.ts";

const CLUB = madeUpIban(9_000_001);
const A = madeUpIban(1);
const latin = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

function read(bytes: Uint8Array): AccountList {
  const found = readBankList(bytes);
  if (!found.ok) throw new Error(JSON.stringify(found));
  expect(found.from).toBe("csv");
  expect(found.accounts).toHaveLength(1);
  expect(found.accounts[0]!.unread).toEqual([]);
  return found.accounts[0]!;
}
const brief = (one: Booking | undefined): unknown[] => [one?.day, one?.cents, one?.kind, one?.name, one?.iban];

const SPARKASSE = '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const VR = "Bezeichnung Auftragskonto;IBAN Auftragskonto;BIC Auftragskonto;Bankname Auftragskonto;Buchungstag;Valutadatum;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;BIC (SWIFT-Code) Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag;Waehrung;Saldo nach Buchung;Bemerkung;Gekennzeichneter Umsatz;Glaeubiger ID;Mandatsreferenz";
const DEUTSCHE = "Buchungstag;Wert;Umsatzart;Begünstigter / Auftraggeber;Verwendungszweck;IBAN / Kontonummer;BIC;Kundenreferenz;Mandatsreferenz;Gläubiger ID;Fremde Gebühren;Betrag;Abweichender Empfänger;Anzahl der Aufträge;Anzahl der Schecks;Soll;Haben;Währung";

describe("lists of German banks", () => {
  it("Sparkasse, CSV-CAMT, in Windows letters", () => {
    const list = read(
      latin(
        [
          SPARKASSE,
          `"${CLUB}";"01.03.27";"01.03.27";"GUTSCHR. UEBERWEISUNG";"B-1042 Beitrag";"";"";"";"";"";"";"M\u00fcller, J\u00f6rg";"${A}";"XXXXDEFFXXX";"1.080,00";"EUR";"Umsatz gebucht"`,
          `"${CLUB}";"03.03.27";"03.03.27";"RUECKLASTSCHRIFT";"AC04 KONTO AUFGELOEST Beitrag";"";"M-1001";"B1001-1";"";"120,00";"3,50";"Test Person 1";"${A}";"";"-123,50";"EUR";"Umsatz gebucht"`,
          `"${CLUB}";"04.03.27";"04.03.27";"GUTSCHR. UEBERWEISUNG";"kommt noch";"";"";"";"";"";"";"Wer";"";"";"5,00";"EUR";"Umsatz vorgemerkt"`,
          `"${CLUB}";"01.03.27";"01.03.27";"ENTGELTABSCHLUSS";"Entgelt";"";"";"";"";"0,00";"0,00";"";"";"";"-9,90";"EUR";"Umsatz gebucht"`,
        ].join("\r\n"),
      ),
    );
    expect(list).toMatchObject({ iban: CLUB, from: "2027-03-01", to: "2027-03-03", pending: 1, adds: null });
    expect(list.bookings.map(brief)).toEqual([
      ["2027-03-01", 108_000, "in", "Müller, Jörg", A], ["2027-03-03", -12_350, "back", "Test Person 1", A], ["2027-03-01", -990, "charge", "", null],
    ]);
    expect(list.bookings[1]).toMatchObject({ endToEnd: "B1001-1", mandateRef: "M-1001", back: { reason: "AC04", originalCents: 12_000, chargeCents: 350 } });
  });

  it("Sparkasse, CSV-MT940, with the fields inside the text", () => {
    const list = read(
      utf8(
        '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Beguenstigter/Zahlungspflichtiger";"Kontonummer";"BLZ";"Betrag";"Waehrung";"Info"\n' +
          `"${CLUB}";"03.03.27";"03.03.27";"RUECKLASTSCHRIFT";"EREF+B1001-1MREF+M-1001CRED+DE98ZZZ09999999999OAMT+120,00COAM+3,50SVWZ+RUECKGABE MANGELS DECKUNG Beitrag";"Test Person 1";"${A}";"XXXX";"-123,50";"EUR";"Umsatz gebucht"`,
      ),
    );
    expect(list.bookings[0]).toMatchObject({ kind: "back", endToEnd: "B1001-1", mandateRef: "M-1001", text: "RUECKGABE MANGELS DECKUNG Beitrag", back: { reason: "AM04", originalCents: 12_000, chargeCents: 350 } });
  });

  it("Volksbanken, GLS, Sparda", () => {
    const list = read(
      utf8(
        `\uFEFF${VR}\r\nVereinskonto;${CLUB};XXXXDEFFXXX;Beispielbank eG;01.03.2027;01.03.2027;Test Person 1;${A};XXXX;Überweisungsgutschr.;B-1042;80;EUR;1080,5;;;;\r\n` +
          `Vereinskonto;${CLUB};XXXXDEFFXXX;Beispielbank eG;01.03.2027;01.03.2027;;;;SEPA-Lastschr.Einzug;Sammler C7f3a-12;360,00;EUR;1440,5;;;;\r\n` +
          `Vereinskonto;${CLUB};XXXXDEFFXXX;Beispielbank eG;03.03.2027;03.03.2027;Test Person 1;${A};XXXX;Rücklastschrift;Konto aufgelöst EREF: B1001-1 MREF: M-1001;-123,5;EUR;1317;;;;M-1001\r\n`,
      ),
    );
    expect(list.bookings.map(brief)).toEqual([
      ["2027-03-01", 8_000, "in", "Test Person 1", A], ["2027-03-01", 36_000, "debits-in", "", null], ["2027-03-03", -12_350, "back", "Test Person 1", A],
    ]);
    expect(list.bookings[2]).toMatchObject({ endToEnd: "B1001-1", mandateRef: "M-1001", back: { reason: "AC04", originalCents: null, chargeCents: null } });
  });

  it("DKB, with its account above and two columns of names", () => {
    const list = read(
      utf8(
        `\uFEFF"Girokonto";"${CLUB}"\n""\n"Kontostand vom 03.03.2027:";"1.080,00 €"\n""\n"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)";"Gläubiger-ID";"Mandatsreferenz";"Kundenreferenz"\n` +
          `"01.03.27";"01.03.27";"Gebucht";"Test Person 1";"Turnverein";"B-1042";"Eingang";"${A}";"80";"";"";""\n"01.03.27";"01.03.27";"Gebucht";"Turnverein";"Hallen GmbH";"Miete";"Ausgang";"${A}";"-1.300,5";"";"";""\n"02.03.27";"";"Vorgemerkt";"X";"Y";"Z";"Eingang";"";"1,00";"";"";""\n`,
      ),
    );
    expect(list).toMatchObject({ iban: CLUB, pending: 1 });
    expect(list.bookings.map(brief)).toEqual([["2027-03-01", 8_000, "in", "Test Person 1", A], ["2027-03-01", -130_050, "out", "Hallen GmbH", A]]);
  });

  it("ING, with and without a balance", () => {
    const top = `Umsatzanzeige;Datei erstellt am: 03.03.2027 09:00\n\nIBAN;${CLUB}\nKontoname;Girokonto\nZeitraum;01.03.2027 - 03.03.2027\nSaldo;1.080,00;EUR\n\n`;
    for (const [names, cells] of [["", ""], ["Saldo;Währung;", "1.080,00;EUR;"]]) {
      const list = read(latin(`${top}Buchung;Wertstellungsdatum;Auftraggeber/Empf\u00e4nger;Buchungstext;Verwendungszweck;${names!.replace("\u00e4", "\u00e4")}Betrag;W\u00e4hrung\n01.03.2027;01.03.2027;Test Person 1;Gutschrift;B-1042;${cells}80,00;EUR\n`));
      expect(list.iban).toBe(CLUB);
      expect(list.bookings.map(brief)).toEqual([["2027-03-01", 8_000, "in", "Test Person 1", null]]);
    }
  });

  it("Deutsche Bank and Postbank, with a closing row, and the older form with two amounts", () => {
    const list = read(
      utf8(
        `\uFEFFUmsätze;;;\nKonto;Filial-/Kontonummer;IBAN;Währung\nGiro;123 4567890 00;${CLUB};EUR\n\n1.3.2027 - 3.3.2027\nLetzter Kontostand;;;;1.000,00;EUR\n\n${DEUTSCHE}\n1.3.2027;1.3.2027;SEPA-Gutschrift;Test Person 1;B-1042;${A};;;;;;80;;;;;80;EUR\nKontostand;3.3.2027;;;1.080,00;EUR\n`,
      ),
    );
    expect(list).toMatchObject({ iban: CLUB });
    expect(list.bookings.map(brief)).toEqual([["2027-03-01", 8_000, "in", "Test Person 1", A]]);
    const older = read(utf8("Buchungstag;Wert;Verwendungszweck;Soll;Haben;Währung\n01.03.2027;01.03.2027;Miete;-300,00;;EUR\n01.03.2027;01.03.2027;B-1042;;80,00;EUR\n"));
    expect(older.bookings.map((one) => one.cents)).toEqual([-30_000, 8_000]);
  });

  it("Commerzbank, with everything in one text or in columns of its own", () => {
    const row = `01.03.2027;01.03.2027;Gutschrift;"Test Person 1 B-1042 ${A} End-to-End-Ref.: NOTPROVIDED Kundenreferenz: XY";80;EUR;${CLUB};Sonstiges`;
    const one = read(utf8(`\uFEFFBuchungstag;Wertstellung;Umsatzart;Buchungstext;Betrag;Währung;IBAN Kontoinhaber;Kategorie\r\n${row}\r\n`));
    expect(one.bookings[0]).toMatchObject({ cents: 8_000, iban: A, endToEnd: null, text: `Test Person 1 B-1042 ${A}` });
    const two = read(
      utf8(
        `Buchungstag;Wertstellung;Umsatzart;Buchungstext;Betrag;Währung;IBAN Kontoinhaber;Kategorie;Sender;Empfänger;Verwendungszweck\n03.03.2027;03.03.2027;Rücklastschrift;"Test Person 1 End-to-End-Ref.: B1001-1 Mandatsref: M-1001 Gläubiger-ID: DE98ZZZ09999999999";-123,5;EUR;${CLUB};;Test Person 1;Turnverein;Konto erloschen\n`,
      ),
    );
    expect(two.bookings[0]).toMatchObject({ kind: "back", name: "Test Person 1", endToEnd: "B1001-1", mandateRef: "M-1001", back: { reason: "AC04" } });
  });

  it("comdirect, N26, Consorsbank, HypoVereinsbank", () => {
    const comdirect = read(
      latin(`;\n"Ums\u00e4tze Girokonto ";"Zeitraum: 30 Tage";\n"Neuer Kontostand";"1.080,00 EUR";\n\n"Buchungstag";"Wertstellung (Valuta)";"Vorgang";"Buchungstext";"Umsatz in EUR";\n"offen";"--";"Kartenverf\u00fcgung";"Buchungstext: X";"-15,99";\n"01.03.2027";"01.03.2027";"\u00dcbertrag / \u00dcberweisung";" Auftraggeber: Test Person 1Kto/IBAN: ${A} BLZ/BIC: XXXXDEB1XXX Buchungstext: B-1042 Beitrag Ref. H9219/2 ";"80,00";\n\n"Alter Kontostand";"1.000,00 EUR";`),
    );
    expect(comdirect.pending).toBe(1);
    expect(comdirect.bookings.map(brief)).toEqual([["2027-03-01", 8_000, "in", "Test Person 1", A]]);
    expect(comdirect.bookings[0]!.text).toBe("B-1042 Beitrag");
    const n26 = read(utf8(`"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)","Original Amount","Original Currency","Exchange Rate"\n2027-03-01,2027-03-01,"Person, Test",${A},"Credit Transfer","B-1042","Main Account",1080.5,"","",""\n`));
    expect(n26.bookings.map(brief)).toEqual([["2027-03-01", 108_050, "in", "Person, Test", A]]);
    const consors = read(utf8(`Buchung;Valuta;Sender / Empfänger;IBAN / Konto-Nr.;BIC / BLZ;Buchungstext;Verwendungszweck;Betrag in EUR\n01.03.2027;01.03.2027;Test Person 1;${A};X;GUTSCHRIFT;B-1042;80,00\n`));
    expect(consors.bookings.map(brief)).toEqual([["2027-03-01", 8_000, "in", "Test Person 1", A]]);
    const text = `Kontonummer;Buchungsdatum;Valuta;Empfaenger 1;Empfaenger 2;Verwendungszweck;Betrag;Waehrung\n${CLUB};01.03.2027;01.03.2027;Test Person 1;;B-1042;80,00;EUR\n`;
    const wide = new Uint8Array([0xff, 0xfe, ...new Uint8Array(Uint16Array.from(text, (letter) => letter.charCodeAt(0)).buffer)]);
    expect(read(wide)).toMatchObject({ iban: CLUB, bookings: [{ cents: 8_000, name: "Test Person 1", iban: null }] });
  });

  it("asks a person about a table it doesn't know, then reads it", () => {
    const file = utf8(`03.11.2027;Gutschrift Test Person 1 B-1042;;83.16;;;'${A}'\n04.11.2027;=1+1;;-10;;;''\n`);
    const first = readBankList(file);
    expect(first).toMatchObject({ ok: false, fault: "columns" });
    expect(!first.ok && first.rows?.[0]?.slice(0, 2)).toEqual(["03.11.2027", "Gutschrift Test Person 1 B-1042"]);
    expect(!first.ok && first.rows?.[1]?.[1]).toBe("1+1");
    expect(!first.ok && first.rows?.[1]?.[3], "a sum keeps its sign").toBe("-10");
    const second = readBankList(file, { columns: { day: 0, text: 1, amount: 3, iban: 6 }, firstRow: 0 });
    expect(second.ok && second.accounts[0]!.bookings.map((one) => [one.day, one.cents, one.iban])).toEqual([["2027-11-03", 8_316, A], ["2027-11-04", -1_000, null]]);
    expect(readBankList(file, { columns: { text: 1 }, firstRow: 0 })).toMatchObject({ ok: false, fault: "columns" });
  });

  it("tells of a row it can't read", () => {
    const found = readBankList(utf8("Buchungstag;Wert;Verwendungszweck;Betrag;Währung\n01.03.2027;;a;1.23.4;EUR\n31.02.2027;;b;5,00;EUR\n01.03.2027;;c;5,00;USD\n"));
    expect(found.ok && found.accounts[0]).toMatchObject({ unread: [{ place: 2, why: "amount" }, { place: 3, why: "day" }], foreign: 1, bookings: [] });
  });
});

describe("amounts and days", () => {
  it("reads every way banks write an amount", () => {
    const values: [string, number | null][] = [
      ["-1.234,56", -123_456], ["1234,5", 123_450], ["12", 1_200], ["83.16", 8_316], ["1,234.56", 123_456], ["1.234", 123_400], ["12,00-", -1_200], ["12,00 S", -1_200], ["12,00 H", 1_200],
      ["\u221212,00 €", -1_200], ["EUR 5,00", 500], ["+3,50", 350], ["-0,00", 0], ["", null], ["1.23.4", null], ["1,2,3", null], ["1e5", null], ["=1+1", null], ["12,345", 1_234_500], ["--5", null], ["-5-", null],
    ];
    for (const [text, cents] of values) expect(moneyIn(text), text).toBe(cents);
  });
  it("reads days, and the month first only when told", () => {
    expect(["05.12.27", "5.12.2027", "2027-12-05", "05/12/2027"].map((day) => dayIn(day))).toEqual(Array(4).fill("2027-12-05"));
    expect(dayIn("12/05/2027", true)).toBe("2027-12-05");
    expect(["31.02.2027", "2027-13-01", "1.1", ""].map((day) => dayIn(day))).toEqual([null, null, null, null]);
  });
});

describe("the same list twice", () => {
  const row = (day: string, text: string): string => `${day};;${text};30,00;EUR\n`;
  const list = (rows: string): Booking[] => read(utf8(`Buchungstag;Wert;Verwendungszweck;Betrag;Währung\n${rows}`)).bookings;

  it("adds nothing, but keeps two equal bookings apart", () => {
    const first = list(row("01.03.2027", "Hallengeld") + row("01.03.2027", "Hallengeld"));
    expect(new Set(first.map((one) => one.mark)).size).toBe(2);
    const later = list(row("02.03.2027", "neu") + row("01.03.2027", "Hallengeld") + row("01.03.2027", "Hallengeld"));
    expect(compare(later, first)).toEqual(["new", "known", "known"]);
  });
  it("asks when the same day was read from another kind of file", () => {
    const now = list(row("01.03.2027", "Hallengeld") + row("01.03.2027", "Hallengeld"));
    expect(compare(now, [{ mark: "other", day: "2027-03-01", cents: 3_000, iban: A }])).toEqual(["maybe", "new"]);
  });
});
