/**
 * Lists of bookings as CSV. There is no standard: every bank names its columns its own way and adds or moves some now
 * and then. So columns are found by their names, wherever they stand, and a file nobody knows can still be read when a
 * person points at its columns (`Columns`).
 */
import { bare, anyIban } from "../sepa/iban.ts";
import { marked, type AccountList, type RawBooking, type Unread } from "./booking.ts";
import { CsvFault, dayIn, moneyIn, readRows } from "./csv.ts";
import { kindOf } from "./kinds.ts";
import { reasonIn } from "./reasons.ts";
import { takeApart } from "./tags.ts";
import { plain, reference } from "./text.ts";

export type ColumnName =
  | "account"
  | "day"
  | "name"
  /** the other side when money came in, and when it went out: some banks have two columns */
  | "payer"
  | "payee"
  | "iban"
  /** the bank's word for the kind of booking */
  | "says"
  | "text"
  /** a second text, where one bank keeps the references */
  | "details"
  | "amount"
  | "out"
  | "in"
  | "currency"
  | "endToEnd"
  | "mandateRef"
  | "batchRef"
  | "original"
  | "charge"
  | "state";

/** Where each column stands, counted from 0. A person chooses at least the day, an amount and one text. */
export type Columns = Partial<Record<ColumnName, number>>;

/** Names in the form of `key()`; the first one that a file has wins. */
const NAMES: Record<ColumnName, string[]> = {
  account: ["auftragskonto", "ibanauftragskonto", "ibankontoinhaber", "ibanauftraggeberkonto"],
  day: ["buchungstag", "buchungsdatum", "buchung", "datum", "bookingdate"],
  name: [
    "beguenstigterzahlungspflichtiger",
    "namezahlungsbeteiligter",
    "auftraggeberempfaenger",
    "beguenstigterauftraggeber",
    "senderempfaenger",
    "empfaenger1",
    "partnername",
  ],
  payer: ["zahlungspflichtiger", "sender"],
  payee: ["zahlungsempfaengerin", "empfaenger"],
  iban: ["kontonummeriban", "ibanzahlungsbeteiligter", "ibankontonummer", "ibankontonr", "iban", "partneriban", "kontonummer"],
  says: ["umsatzart", "buchungstext", "vorgang", "umsatztyp", "transaktionstyp", "type"],
  text: ["verwendungszweck", "buchungstext", "paymentreference"],
  details: ["buchungstext"],
  amount: ["betrag", "betrageur", "umsatzineur", "betragineur", "umsatz", "amounteur"],
  out: ["soll"],
  in: ["haben"],
  currency: ["waehrung"],
  endToEnd: ["kundenreferenzendtoend", "kundenreferenz"],
  mandateRef: ["mandatsreferenz"],
  batchRef: ["sammlerreferenz"],
  original: ["lastschriftursprungsbetrag"],
  charge: ["auslagenersatzruecklastschrift"],
  state: ["info", "status"],
};

/** "Betrag (€)" as "betrageur", "Zahlungsempfänger*in" as "zahlungsempfaengerin". */
const key = (cell: string): string =>
  cell
    .slice(0, 80)
    .normalize("NFC")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/€/g, "eur")
    .replace(/[^a-z0-9]/g, "");

/** Finds the columns in a row of names; null when the row isn't one, or a needed column is missing. */
export function findColumns(row: readonly string[]): Columns | null {
  const keys = row.map(key);
  const columns: Columns = {};
  for (const name of Object.keys(NAMES) as ColumnName[]) {
    const hit = NAMES[name].find((one) => keys.includes(one));
    if (hit !== undefined) columns[name] = keys.indexOf(hit);
  }
  const both = columns.out !== undefined && columns.in !== undefined;
  if (columns.day === undefined || columns.text === undefined || (columns.amount === undefined && !both)) return null;
  // A list with a balance has two columns "Währung"; the one behind the amount belongs to it.
  const behind = keys.findIndex((one, i) => one === "waehrung" && i > (columns.amount ?? columns.in!));
  if (behind >= 0) columns.currency = behind;
  if (columns.says === columns.text) delete columns.says;
  if (columns.details === columns.says || columns.details === columns.text) delete columns.details;
  // The one bank that writes "Empfaenger 1" means the club's own account by "Kontonummer".
  if (keys.includes("empfaenger1") && columns.iban !== undefined && keys[columns.iban] === "kontonummer") {
    columns.account = columns.iban;
    delete columns.iban;
  }
  return columns;
}

export interface CsvWish {
  /** columns a person pointed at, for a file whose names nobody knows */
  columns: Columns;
  /** the first row that holds a booking, counted from 0 */
  firstRow: number;
  /** the file writes 12/05/2027 for 5 December */
  monthFirst?: boolean;
}

export type CsvResult =
  | { ok: true; accounts: AccountList[] }
  /** the columns could not be found: show the first rows and let a person point at them */
  | { ok: false; fault: "columns"; rows: string[][] }
  | { ok: false; fault: "broken" };

const SEPARATORS = [";", ",", "\t"];
/** A heading above the list is at most this long. */
const HEADING_ROWS = 40;

export function readCsv(text: string, wish?: CsvWish): CsvResult {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let widest: string[][] = [];
  let broken = 0;
  for (const separator of SEPARATORS) {
    let rows: string[][];
    try {
      rows = readRows(source, separator);
    } catch (fault) {
      if (!(fault instanceof CsvFault)) throw fault;
      broken += 1;
      continue;
    }
    const width = (some: string[][]): number => Math.max(0, ...some.slice(0, HEADING_ROWS).map((row) => row.length));
    if (width(rows) > width(widest)) widest = rows;
    if (wish) continue;
    for (let at = 0; at < Math.min(rows.length, HEADING_ROWS); at += 1) {
      const columns = findColumns(rows[at]!);
      if (columns) return { ok: true, accounts: readList(rows, at + 1, columns, false) };
    }
  }
  if (broken === SEPARATORS.length) return { ok: false, fault: "broken" };
  if (wish && isUsable(wish)) return { ok: true, accounts: readList(widest, wish.firstRow, wish.columns, wish.monthFirst ?? false) };
  return { ok: false, fault: "columns", rows: widest.slice(0, 20).map((row) => row.slice(0, 30).map(shown)) };
}

function isUsable({ columns, firstRow }: CsvWish): boolean {
  const places = [firstRow, ...Object.values(columns)];
  const amount = columns.amount !== undefined || (columns.in !== undefined && columns.out !== undefined);
  return places.every((one) => Number.isSafeInteger(one) && one >= 0) && columns.day !== undefined && amount;
}

/** The club's own account often stands above the list. */
function accountAbove(rows: readonly string[][], before: number): string | null {
  for (const row of rows.slice(0, before))
    for (const cell of row) {
      const found = anyIban(cell);
      if (found) return found;
    }
  return null;
}

/** A cell as a person is shown it: a sum keeps its sign, for that is what they are asked about. */
const shown = (cell: string): string => (/^\s*[-+\u2212]?\s?\d[\d.,' ]*[-+]?\s*$/.test(cell) ? cell.trim().slice(0, 80) : plain(cell, 80));
function readList(rows: readonly string[][], from: number, columns: Columns, monthFirst: boolean): AccountList[] {
  const above = accountAbove(rows, from);
  const accounts = new Map<string, { iban: string | null; raw: RawBooking[]; unread: Unread[]; pending: number; foreign: number }>();

  for (let at = from; at < rows.length; at += 1) {
    const row = rows[at]!;
    const cell = (name: ColumnName): string => {
      const place = columns[name];
      return place === undefined ? "" : (row[place] ?? "").trim();
    };
    const day = dayIn(cell("day"), monthFirst);
    const one = moneyIn(cell("amount"));
    const wentOut = moneyIn(cell("out"));
    const cameIn = moneyIn(cell("in"));
    const cents = one ?? (cameIn ? Math.abs(cameIn) : wentOut ? -Math.abs(wentOut) : null);
    const hasAmount = cell("amount") !== "" || cell("out") !== "" || cell("in") !== "";
    // Balances, notes and empty rows around the list hold no day or no amount.
    if (day === null && !hasAmount) continue;
    if (day !== null && !hasAmount && row.filter((other) => other.trim() !== "").length < 4) continue;

    const iban = anyIban(cell("account")) ?? above;
    const account = accounts.get(iban ?? "") ?? { iban, raw: [], unread: [], pending: 0, foreign: 0 };
    accounts.set(iban ?? "", account);
    if (/vorgemerkt|pending|^offen$/i.test(`${cell("state")} ${cell("day")}`.trim())) account.pending += 1;
    else if (!/^(eur|€)?$/i.test(cell("currency"))) account.foreign += 1;
    else if (day === null) account.unread.push({ place: at + 1, why: "day" });
    else if (cents === null) account.unread.push({ place: at + 1, why: "amount" });
    else if (cents !== 0) account.raw.push(bookingOf(day, cents, cell, iban));
  }
  return [...accounts.values()].map(({ iban, raw, unread, pending, foreign }) => {
    const days = raw.map((booking) => booking.day).sort();
    return {
      iban,
      from: days[0] ?? null,
      to: days.at(-1) ?? null,
      openingCents: null,
      closingCents: null,
      adds: null,
      bookings: marked(iban, raw),
      unread,
      pending,
      foreign,
    };
  });
}

function bookingOf(day: string, cents: number, cell: (name: ColumnName) => string, own: string | null): RawBooking {
  const says = plain(cell("says"));
  const tagged = takeApart(cell("text"));
  const more = takeApart(cell("details"));
  // A bank may fill these with 0,00 on every row.
  const original = moneyIn(cell("original")) || tagged.originalCents || more.originalCents || null;
  const charge = moneyIn(cell("charge")) || tagged.chargeCents || more.chargeCents || null;
  const guess = kindOf(cents, says, tagged.text);
  const kind = cents < 0 && (original !== null || charge !== null) ? "back" : guess;
  const theirs = cents > 0 || kind === "back" ? cell("payer") || cell("payee") : cell("payee") || cell("payer");
  const iban = anyIban(cell("iban").replace(/['"]/g, "")) ?? (tagged.iban ? anyIban(tagged.iban) : null) ?? ibanIn(`${tagged.text} ${more.text}`, own);
  return {
    day,
    cents,
    kind,
    name: plain(cell("name") || theirs || tagged.name || ""),
    iban: iban === own ? null : iban,
    text: plain(tagged.text || cell("text") || says, 500),
    endToEnd: reference(cell("endToEnd")) ?? tagged.endToEnd ?? more.endToEnd,
    mandateRef: reference(cell("mandateRef")) ?? tagged.mandateRef ?? more.mandateRef,
    batchRef: reference(cell("batchRef")),
    back:
      kind === "back"
        ? {
            reason: reasonIn(`${says} ${cell("text")} ${cell("details")}`),
            originalCents: original === null ? null : Math.abs(original),
            chargeCents: charge === null ? null : Math.abs(charge),
          }
        : null,
    payments: null,
  };
}

/** Some banks write the other side's account only into the text. */
function ibanIn(text: string, own: string | null): string | null {
  for (const word of text.split(/[\s,;]+/)) {
    if (word.length < 15 || word.length > 34 || !/^[A-Z]{2}\d{2}/i.test(word)) continue;
    const found = anyIban(word);
    if (found && found !== own && !bare(word).startsWith("RF")) return found;
  }
  return null;
}
