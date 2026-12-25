/**
 * A made-up club as a German club program writes it out: families under one payer, children alone with a parent who is no member,
 * people alone, some by debit and some by transfer. The fee column holds what the fee sheet of the tests makes of each payer:
 * 120 a member, 60 under 18, 240 a family with one adult and one child or more, 24 for swimming.
 */
export const HEADS = ["Mitgliedsnummer", "Vorname", "Nachname", "Geburtsdatum", "E-Mail", "Straße", "PLZ", "Ort", "Eintritt", "Familiennummer", "Zahler", "Abteilung 1", "Beitrag", "IBAN", "Kontoinhaber", "Mandatsreferenz", "Mandat vom", "Letzte Lastschrift", "Offener Betrag"] as const;
const IBANS = ["DE89370400440532013000", "DE02120300000000202051", "DE02500105170137075030", "AT611904300234573201"];
const FIRST = ["Mia", "Noah", "Emma", "Ben", "Lina", "Paul", "Ella", "Finn", "Ida", "Emil", "Lea", "Jonas", "Clara", "Theo", "Frieda", "Anton"];
const LAST = ["Brandt", "Vogt", "Ebert", "Kern", "Ohm", "Lindner", "Falk", "Reuter", "Sommer", "Winter", "Hahn", "Busch", "Krug", "Pohl", "Seidel", "Thoma"];
export interface MadeUp { text: string; numbers: number[]; cents: number; open: number; payers: number; members: number; mails: string[] }
export function madeUp(size: number, { domain = "club.dev", swimming = true, full = 120, half = 60, family = 240, swim = 24 } = {}): MadeUp {
  const rows: string[][] = [];
  let [cents, open, payers, home] = [0, 0, 0, 0];
  const mails: string[] = [];
  const add = (row: { first: string; last: string; born: string; mail?: string; home?: number; pays?: boolean; swims?: boolean; fee: number; account?: number; holder?: string; owes?: number }) => {
    const n = rows.length + 1;
    const fee = row.fee + (row.swims === true && swimming ? swim : 0);
    cents += fee * 100;
    open += (row.owes ?? 0) * 100;
    rows.push([
      String(n).padStart(4, "0"), row.first, row.last, row.born, row.mail ?? "", `Lindenweg ${String((row.home ?? n) + (row.home === undefined ? 1_000 : 0))}`, "12345", "Ahornfeld", `1.3.${String(2005 + (n % 20))}`, row.home === undefined ? "" : String(row.home), row.pays === true ? "ja" : "",
      row.swims === true ? "Swimming" : "", `${String(fee)},00`, row.account === undefined ? "" : IBANS[row.account % IBANS.length]!, row.holder ?? "", row.account === undefined ? "" : `ALT-${String(n)}`, row.account === undefined ? "" : "1.2.2020", row.account === undefined ? "" : "15.2.2026", row.owes === undefined ? "" : `${String(row.owes)},00`,
    ]);
  };
  const name = (n: number) => [`${FIRST[n % FIRST.length]!}${n >= 256 ? ` ${String.fromCharCode(65 + (Math.floor(n / 256) % 26))}` : ""}`, LAST[Math.floor(n / 16) % LAST.length]!] as const;
  for (let k = 0; rows.length < size; k += 1) {
    const [n, left] = [rows.length, size - rows.length];
    const [first, last] = name(n);
    const mail = `m${String(n)}@${domain}`;
    payers += 1;
    if (k % 3 === 0 && left >= 4) {
      home += 1;
      mails.push(mail);
      add({ first, last, born: "5.4.1984", mail, home, pays: true, fee: family, account: k });
      add({ first: name(n + 1)[0], last, born: "1.12.1982", mail, home, fee: 0 });
      add({ first: name(n + 2)[0], last, born: "9.6.2015", mail, home, swims: true, fee: 0 });
      add({ first: name(n + 3)[0], last, born: "2.2.2018", mail, home, fee: 0 });
    } else if (k % 3 === 1 && k % 2 === 1) add({ first, last, born: "3.3.2014", mail, swims: true, fee: half, account: k, holder: `Uta ${last}-${String(n)}` });
    else add({ first, last, born: `7.8.${String(1950 + (n % 50))}`, ...(k % 5 === 0 ? {} : { mail }), fee: full, ...(k % 2 === 0 ? { account: k } : {}), ...(k % 7 === 0 ? { owes: 15 } : {}) });
  }
  return { text: `${HEADS.join(";")}\n${rows.map((r) => r.join(";")).join("\n")}\n`, numbers: rows.map((_, i) => i + 1), cents, open, payers, members: rows.length, mails };
}
