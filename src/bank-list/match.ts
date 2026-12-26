/**
 * Puts the bank's list and the club's bills together. It only proposes: `sure` means the screen may tick the line by
 * itself, everything else a person looks at. Nothing here changes anything.
 */
import { daysBetween } from "../sepa/days.ts";
import { write } from "../sepa/letters.ts";
import { sumOf } from "../sepa/money.ts";
import type { Booking } from "./booking.ts";
import { reasonOf, type Reason } from "./reasons.ts";

export interface OpenBill {
  id: string;
  /** "B-1042" */
  number: string;
  /** still open; a paid bill may be given too (0), then a second payment for it is recognised */
  openCents: number;
  payerId: string;
  payerName: string;
  /** accounts this payer is known by: mandates, earlier transfers */
  ibans: readonly string[];
  /** membership numbers on this bill */
  memberNumbers: readonly string[];
  /** whom the bill is for: a grandfather may pay for them */
  memberNames?: readonly string[];
  dueOn: string;
  /** it stands in a file the bank has or will get */
  inFile: boolean;
}

export type SentState = "made" | "sent" | "booked" | "refused" | "returned" | "withdrawn";

export interface SentLine {
  id: string;
  endToEnd: string;
  mandateRef: string;
  iban: string;
  holder: string;
  cents: number;
  state: SentState;
}
export interface SentFile {
  id: string;
  messageId: string;
  dueOn: string;
  state: SentState;
  lines: readonly SentLine[];
}

export type Why = "bill-number" | "member-number" | "account" | "name" | "reference" | "mandate" | "file-number" | "amount";

export interface Part {
  billId: string;
  cents: number;
}

export type Proposal =
  /**
   * a payment for one bill or several; the parts never exceed the booking. `leftCents`: nobody's yet. `payer`: account or name of
   * whoever paid is that of each bill's payer, and nobody else's
   */
  | { kind: "bills"; sure: boolean; why: Why[]; parts: Part[]; leftCents: number; alsoInFile: boolean; payer: boolean }
  /** the bill it names is paid already */
  | { kind: "paid-already"; sure: false; why: Why[]; billIds: string[]; leftCents: number }
  /** several bills fit, a person chooses */
  | { kind: "choose"; sure: false; why: Why[]; billIds: string[]; leftCents: number }
  /** the bank credited a whole file. `missingCents` above 0: it left something out, see `settle()` */
  | { kind: "file"; sure: boolean; why: Why[]; fileId: string; missingCents: number }
  /** the bank credited one debit on its own */
  | { kind: "debit"; sure: boolean; why: Why[]; fileId: string; lineId: string }
  /** a debit came back: `cents` goes back on the bill, `chargeCents` is what the banks took on top */
  | {
      kind: "returned";
      sure: boolean;
      why: Why[];
      fileId: string;
      lineId: string;
      cents: number;
      chargeCents: number;
      reason: Reason;
      /**
       * `ready`: mark it returned. `book-file-first`: the bank took the money back, so it had booked it; the club hasn't
       * said so yet. `already`: it is marked returned. `contradiction`: the club marked it refused or withdrawn.
       */
      state: "ready" | "book-file-first" | "already" | "contradiction";
    }
  /** the bank's charge for a return, booked on its own */
  | { kind: "return-charge"; sure: boolean; why: Why[]; fileId: string; lineId: string; chargeCents: number }
  /** no fee: rent, a referee, the bank's own charges, or a stranger */
  | { kind: "none" };

/** A return charge above this is not believed without a look: 50 euros. */
const MOST_CHARGE = 5000;
/** A file is credited on its due date or shortly after. */
const DAYS_TO_CREDIT = 7;

const tight = (text: string): string => text.replace(/\s+/g, "").toLowerCase();

/** The reference itself, and what is left of it up to each space: banks add words behind it or break it in two. */
function readings(text: string | null): string[] {
  if (text === null) return [];
  // Where words stand without a space ("会费B-1042"), a reference ends where the script changes.
  const words = text.split(/\s+|(?<=\p{sc=Han})(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=\p{sc=Han})/u).slice(0, 8);
  return words.map((_, i) => tight(words.slice(0, words.length - i).join("")));
}

/** A name as a set of plain words, so "Müller, Jörg" is "Joerg MUELLER". */
function wordsOf(name: string): string[] {
  // A Chinese name has no letters a bank file takes: its characters are compared, in whatever order the two parts stand.
  if (/\p{sc=Han}/u.test(name)) return [...name].filter((c) => /[\p{L}\p{N}]/u.test(c)).sort();
  const plain = name.replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").replace(/ß/g, "ss");
  const words = write(plain, 140).text.toLowerCase().split(/[^a-z0-9]+/);
  return [...new Set(words.filter((word) => word.length > 1 && !/^(und|and|herr|frau|dr|prof|ed|od|oder)$/.test(word)))].sort();
}
function sameName(a: readonly string[], b: readonly string[]): boolean {
  const [few, many] = a.length < b.length ? [a, b] : [b, a];
  return few.length > 1 && few.every((word) => many.includes(word));
}

/** What the app calls a bill in the languages it writes, before its number. A bank drops accents: "Vyzva". */
export const BILL_WORDS = ["Bill", "Rechnung", "Facture", "Regning", "Výzva", "الفاتورة", "账单", "帳單"] as const;
const bare = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const WORDS = [...new Set(BILL_WORDS.flatMap((word) => [word.toLowerCase(), bare(word), word.toLowerCase().normalize("NFD")]))];

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

/**
 * What stands before a member's number, in the languages the app speaks and without their accents: "Mitglied Nr. 12",
 * "Mitgliedsnummer", "N° de membre", "členské číslo". The word "member" alone is none: "Mitgliedsbeitrag 1. Halbjahr" and
 * "Membership 1/2027" name no member.
 */
const NO = "(?:nummern?|numbers?|numeros?|nrn?|nos?|n|c)[\\s.:\u00b0\u00ba#-]{0,3}";
const MEMBER_NUMBER = [
  `(?:mitglied(?:s|er|schafts)?|mitgl|mgl|membership|members?|medlems?|membres?|adherente?s?|clen)[\\s.-]{0,3}(?:${NO}|id[\\s.:#-]{0,3}|#\\s?)`,
  "(?:numero|no|n[\u00b0\u00bao]?)[\\s.]{0,2}(?:de |d'|d\u2019)?(?:membre|adherente?)[\\s.:#-]{0,3}",
  "clenske cislo[\\s.:#-]{0,3}",
  "cislo clena[\\s.:#-]{0,3}",
].map((words) => `(?<![\\p{L}\\p{N}])${words}`).concat("(?:رقم العضويه|رقم العضوية|رقم العضو|عضو رقم|عضوية رقم)[\\s.:#-]{0,3}", "(?:会员|會員)(?:编号|編號|号码|號碼|号|號)[\\s.:：#-]{0,3}").join("|");
// "12, 13 und 14". With a stroke between them it may be a term as well: "12/2027".
const MEMBERS = new RegExp(`(?:${MEMBER_NUMBER})0*(\\d{1,9})(?![\\d]|[.,]\\d)((?:\\s?(?:,|;|&|\\+|und|and|et|og|a|و|和)\\s?\\d{1,9}(?!\\d)){0,12})`, "giu");
const YEAR = /^(?:19|20)\d\d$/;
/** The members' numbers somebody wrote as such. */
export function memberNumbersIn(text: string): string[] {
  const found = new Set<string>();
  for (const hit of bare(text).matchAll(MEMBERS)) {
    found.add(hit[1]!);
    for (const more of hit[2]!.match(/\d+/g) ?? []) if (!YEAR.test(more)) found.add(more.replace(/^0+/, ""));
  }
  return [...found];
}

/**
 * Finds bill numbers in what people type: "B-1042", "b 1042", "B1042", "Rechnung 1042", "Rechnung B-1042, 1043", "B–01042".
 * A figure without the letters or the word in front is never one: "Beitrag 1. Halbjahr 2027" names no bill.
 */
class Numbers {
  private readonly byNumber = new Map<string, OpenBill>();
  private readonly spaced: RegExp | null;
  private readonly joined: RegExp | null;
  /** The letters a bill's number has in front, for a number that has the word there instead. */
  private readonly starts: readonly string[];

  constructor(bills: readonly OpenBill[]) {
    const starts = new Set<string>();
    for (const bill of bills) {
      const parts = /^([A-Za-z]{0,10})[^A-Za-z0-9]*0*(\d{1,12})$/.exec(bill.number);
      if (!parts || parts[1] === "") continue;
      const start = parts[1]!.toLowerCase();
      starts.add(start);
      this.byNumber.set(`${start}${parts[2]!}`, bill);
    }
    this.starts = [...starts];
    const start = [...starts, ...(starts.size > 0 ? WORDS : [])].sort((a, b) => b.length - a.length).map(escaped).join("|");
    this.spaced = starts.size > 0 ? new RegExp(`(?<![\\p{sc=Latin}\\p{sc=Arabic}\\p{M}0-9])(${start})(?:\\s?(?:nr|no|nummer|number|č)(?![\\p{L}])\\.?)?[\\s.:#/\\u2010-\\u2015-]{0,3}0*(\\d{1,12})(?![0-9])`, "giu") : null;
    this.joined = starts.size > 0 ? new RegExp(`(${[...starts].sort((a, b) => b.length - a.length).map(escaped).join("|")})[-\\u2010-\\u2015]0*(\\d{1,12})(?![0-9])`, "gi") : null;
  }

  /** `named` carry the letters in front; `more` are bare numbers behind them, which may as well be a year. */
  private all(text: string, pattern: RegExp | null, unless = ""): { named: OpenBill[]; more: OpenBill[] } {
    const found = new Set<OpenBill>();
    const bare = new Set<OpenBill>();
    if (!pattern) return { named: [], more: [] };
    for (const hit of text.matchAll(pattern)) {
      // Whole in the first text, and refused there: part of another word.
      if (unless.includes(hit[0])) continue;
      const said = hit[1]!.toLowerCase();
      const start = this.starts.includes(said) ? said : (this.starts.find((one) => this.byNumber.has(`${one}${hit[2]!}`)) ?? "");
      const bill = this.byNumber.get(`${start}${hit[2]!}`);
      if (bill) found.add(bill);
      // "B-1042, 1043 und 1044"
      const more = /^(?:\s{0,2}(?:,|;|\/|&|\+|und|u\.|and)\s{0,2}\d{1,12}(?![0-9])){1,12}/i.exec(text.slice(hit.index + hit[0].length));
      for (const digits of more?.[0].match(/\d+/g) ?? []) {
        const next = this.byNumber.get(`${start}${digits.replace(/^0+/, "")}`);
        if (next) bare.add(next);
      }
      if (found.size > 40) break;
    }
    return { named: [...found], more: [...bare].filter((bill) => !found.has(bill)) };
  }

  in(text: string): { named: OpenBill[]; more: OpenBill[]; broken: boolean } {
    const hits = this.all(text, this.spaced);
    if (hits.named.length > 0) return { ...hits, broken: false };
    // Banks break long texts after a fixed number of letters: "B-10 42".
    return { ...this.all(text.replace(/\s+/g, ""), this.joined, text), broken: true };
  }
}

/** The one set of bills that makes exactly this amount; null when there is none or more than one. */
function onlySum(bills: readonly { bill: OpenBill; open: number }[], cents: number): OpenBill[] | null {
  if (bills.length > 12) return null;
  let found: OpenBill[] | null = null;
  for (let set = 1; set < 1 << bills.length; set += 1) {
    const chosen = bills.filter((_, i) => set & (1 << i));
    if (sumOf(chosen.map((one) => one.open)) !== cents) continue;
    if (found) return null;
    found = chosen.map((one) => one.bill);
  }
  return found;
}

/**
 * Proposes something for each booking, in the order of the list. Give the bookings that aren't matched yet; of one that
 * is matched in part, give what is left as its `cents`.
 */
export function match(bookings: readonly Booking[], bills: readonly OpenBill[], files: readonly SentFile[]): Proposal[] {
  const sent = new Sent(files, bookings);
  const result: (Proposal | undefined)[] = bookings.map((booking) => sent.of(booking));
  const open = new Map(bills.map((bill) => [bill.id, bill.openCents]));
  const numbers = new Numbers(bills);
  const waiting = (): [Booking, number][] =>
    bookings.map((booking, i): [Booking, number] => [booking, i]).filter(([booking, i]) => result[i] === undefined && booking.kind === "in" && booking.cents > 0);

  const pay = (booking: Booking, chosen: readonly OpenBill[], why: Why[], sure: boolean): Proposal => {
    let left = booking.cents;
    const parts: Part[] = [];
    for (const bill of [...chosen].sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0))) {
      const part = Math.min(left, open.get(bill.id) ?? 0);
      if (part <= 0) continue;
      parts.push({ billId: bill.id, cents: part });
      open.set(bill.id, open.get(bill.id)! - part);
      left -= part;
    }
    const alsoInFile = chosen.some((bill) => bill.inFile);
    return { kind: "bills", sure: sure && left === 0 && !alsoInFile, why, parts, leftCents: left, alsoInFile, payer: chosen.every((bill) => isOnlyPayer(booking, bill)) };
  };
  const openOf = (some: readonly OpenBill[]): { bill: OpenBill; open: number }[] =>
    some.map((bill) => ({ bill, open: open.get(bill.id) ?? 0 })).filter((one) => one.open > 0);

  const names = new Map(bills.map((bill) => [bill.id, wordsOf(bill.payerName)]));
  const byMember = new Map<string, OpenBill[]>();
  const byAccount = new Map<string, OpenBill[]>();
  const byWord = new Map<string, OpenBill[]>();
  const put = (map: Map<string, OpenBill[]>, key: string, bill: OpenBill): void => {
    const some = map.get(key);
    if (some) some.push(bill);
    else map.set(key, [bill]);
  };
  for (const bill of bills) {
    for (const number of bill.memberNumbers) put(byMember, number.replace(/^0+/, ""), bill);
    for (const iban of new Set(bill.ibans)) put(byAccount, iban, bill);
    for (const word of names.get(bill.id)!) put(byWord, word, bill);
  }
  /** Bills of the members whose number stands in the words: "Mitglied Nr. 6042". */
  const membersIn = (text: string): Set<OpenBill> => {
    const mine = new Set<OpenBill>();
    for (const number of memberNumbersIn(text)) byMember.get(number)?.forEach((bill) => mine.add(bill));
    return mine;
  };
  const isPayer = (booking: Booking, bill: OpenBill): Why | null => {
    if (booking.iban !== null && bill.ibans.includes(booking.iban)) return "account";
    return sameName(wordsOf(booking.name), names.get(bill.id)!) ? "name" : null;
  };
  /** The account says it, or the name where it can be nobody else's: father and son may have one name, and one of them has a bill. */
  const isOnlyPayer = (booking: Booking, bill: OpenBill): boolean => {
    const by = isPayer(booking, bill);
    if (by !== "name") return by === "account";
    const others = [...(booking.iban === null ? [] : (byAccount.get(booking.iban) ?? [])), ...ofPayer(booking)];
    return others.every((one) => one.payerId === bill.payerId);
  };
  /** The payer, or whoever the bill is for: by the account, a name before or in the words, or the member's number. */
  const fits = (booking: Booking, bill: OpenBill): Why | null => {
    const payer = isPayer(booking, bill);
    if (payer !== null) return payer;
    if (membersIn(booking.text).has(bill)) return "member-number";
    const [from, said] = [wordsOf(booking.name), new Set(wordsOf(booking.text))];
    return [names.get(bill.id)!, ...(bill.memberNames ?? []).map(wordsOf)].some((words) => sameName(from, words) || (words.length > 1 && words.every((word) => said.has(word)))) ? "name" : null;
  };
  /** The open bills of whoever paid, as far as account or name tell. */
  const ofPayer = (booking: Booking): OpenBill[] => {
    const near = new Set([...(booking.iban === null ? [] : (byAccount.get(booking.iban) ?? [])), ...wordsOf(booking.name).flatMap((word) => byWord.get(word) ?? [])]);
    return [...near].filter((bill) => isPayer(booking, bill) !== null);
  };

  // 1. The payer wrote the number of the bill. It counts by itself only with payer or member and with the sum: a number has a slip
  //    of the pen in it as often as not, and money on a stranger's bill is found when somebody is reminded who has paid.
  for (const [booking, i] of waiting()) {
    const { named, more, broken } = numbers.in(`${booking.text} ${booking.endToEnd ?? ""}`);
    if (named.length === 0) continue;
    const why: Why[] = ["bill-number"];
    const wide = openOf([...named, ...more]);
    const still = openOf(named);
    const exact = [still, wide].find((some) => some.length > 0 && sumOf(some.map((one) => one.open)) === booking.cents);
    const known = exact?.map((one) => fits(booking, one.bill));
    if (exact && known!.every((one) => one !== null)) {
      result[i] = pay(booking, exact.map((one) => one.bill), [...why, "amount", known![0]!], !broken);
      continue;
    }
    // Somebody else's number, and a bill of their own with this very sum: a person says which of the two was meant.
    const own = openOf(ofPayer(booking)).filter((one) => one.open === booking.cents && !named.includes(one.bill));
    if (own.length > 0 && !named.some((bill) => fits(booking, bill) !== null)) {
      result[i] = { kind: "choose", sure: false, why, billIds: [...own, ...still].slice(0, 5).map((one) => one.bill.id), leftCents: booking.cents };
      continue;
    }
    if (exact) {
      result[i] = pay(booking, exact.map((one) => one.bill), [...why, "amount"], false);
      continue;
    }
    if (still.length === 0) {
      result[i] = { kind: "paid-already", sure: false, why, billIds: named.map((bill) => bill.id), leftCents: booking.cents };
      continue;
    }
    const mine = wide.filter((one) => fits(booking, one.bill) !== null);
    if (mine.length > 0) result[i] = pay(booking, mine.map((one) => one.bill), [...why, fits(booking, mine[0]!.bill)!], false);
    else result[i] = pay(booking, still.map((one) => one.bill), why, false);
  }

  // 2. The member's number, then the payer's account, then the name: a proposal, never more. Father and son may share a name, and
  //    the sum is the same for half the club.
  const byPayer = (booking: Booking, i: number, mine: readonly OpenBill[], reason: Why): void => {
    const still = openOf(mine);
    if (still.length === 0) return;
    const same = still.filter((one) => one.open === booking.cents);
    const total = sumOf(still.map((one) => one.open));
    const why: Why[] = [reason];
    const payers = new Set(still.map((one) => one.bill.payerId));
    if (same.length === 1) result[i] = pay(booking, [same[0]!.bill], [...why, "amount"], false);
    else if (same.length > 1) result[i] = { kind: "choose", sure: false, why: [...why, "amount"], billIds: same.map((one) => one.bill.id), leftCents: booking.cents };
    else if (still.length > 1 && total === booking.cents) result[i] = pay(booking, still.map((one) => one.bill), [...why, "amount"], false);
    else if (payers.size === 1) {
      const set = onlySum(still, booking.cents);
      if (set) result[i] = pay(booking, set, [...why, "amount"], false);
      else if (still.length === 1 || booking.cents >= total) result[i] = pay(booking, still.map((one) => one.bill), why, false);
      else result[i] = { kind: "choose", sure: false, why, billIds: still.map((one) => one.bill.id), leftCents: booking.cents };
    } else result[i] = { kind: "choose", sure: false, why, billIds: still.slice(0, 20).map((one) => one.bill.id), leftCents: booking.cents };
  };

  for (const [booking, i] of waiting()) {
    const mine = [...membersIn(booking.text)];
    // Somebody else's member number, and a bill of their own with this very sum: a person says which was meant.
    const own = mine.length === 0 || mine.some((bill) => isPayer(booking, bill) !== null) ? [] : openOf(ofPayer(booking)).filter((one) => one.open === booking.cents);
    const theirs = openOf(mine);
    if (own.length > 0 && theirs.length > 0) result[i] = { kind: "choose", sure: false, why: ["member-number"], billIds: [...own, ...theirs].slice(0, 5).map((one) => one.bill.id), leftCents: booking.cents };
    else byPayer(booking, i, mine, "member-number");
  }
  for (const [booking, i] of waiting()) if (booking.iban !== null) byPayer(booking, i, byAccount.get(booking.iban) ?? [], "account");
  for (const [booking, i] of waiting()) {
    const words = wordsOf(booking.name);
    if (words.length < 2) continue;
    const near = new Set(words.flatMap((word) => byWord.get(word) ?? []));
    byPayer(booking, i, [...near].filter((bill) => sameName(words, names.get(bill.id)!)), "name");
  }
  // One transfer for two, with both names in the text: "Beitrag Schäfer und Möller". Only when exactly one set of bills makes the sum.
  for (const [booking, i] of bookings.map((booking, i): [Booking, number] => [booking, i])) {
    const so = result[i];
    if (booking.kind !== "in" || booking.cents <= 0 || (so !== undefined && !(so.kind === "bills" && so.leftCents > 0 && so.why[0] === "name"))) continue;
    const said = [...new Set([...wordsOf(booking.text), ...wordsOf(booking.name)])].filter((word) => word.length > 3);
    const taken = new Map(so?.kind === "bills" ? so.parts.map((part) => [part.billId, part.cents]) : []);
    const near = [...new Set(said.flatMap((word) => byWord.get(word) ?? []))].map((bill) => ({ bill, open: (open.get(bill.id) ?? 0) + (taken.get(bill.id) ?? 0) })).filter((one) => one.open > 0)
      .sort((a, b) => Number(isPayer(booking, b.bill) !== null) - Number(isPayer(booking, a.bill) !== null));
    const set = onlySum(near, booking.cents);
    if (set === null || set.length < 2) continue;
    for (const [id, cents] of taken) open.set(id, open.get(id)! + cents);
    result[i] = pay(booking, set, ["name", "amount"], false);
  }
  // Half a name and the exact sum: "Walter". Whoever fits is shown, and a person says who it was.
  for (const [booking, i] of waiting()) {
    const words = wordsOf(booking.name).filter((word) => word.length > 2);
    const fits = openOf([...new Set(words.flatMap((word) => byWord.get(word) ?? []))]).filter((one) => one.open === booking.cents);
    if (fits.length > 0 && fits.length <= 6) result[i] = { kind: "choose", sure: false, why: ["name", "amount"], billIds: fits.map((one) => one.bill.id), leftCents: booking.cents };
  }
  return result.map((one) => one ?? { kind: "none" });
}

interface Hit {
  file: SentFile;
  line: SentLine;
}
/** What a file should still bring: lines withdrawn or refused are not part of it. */
const expectedOf = (file: SentFile): number => sumOf(file.lines.filter((line) => line.state !== "withdrawn" && line.state !== "refused").map((line) => line.cents));

/** What concerns the club's own debits: a file credited, a single one, one that came back, a charge for that. */
class Sent {
  private readonly byEnd = new Map<string, Hit[]>();
  private readonly byMandate = new Map<string, Hit[]>();
  private readonly alive: (Hit & { words: string[] })[] = [];
  private readonly live: { file: SentFile; id: string; inText: RegExp; cents: number }[] = [];
  /** the largest amount that came back under each reference */
  private readonly came = new Map<string, number>();

  constructor(files: readonly SentFile[], bookings: readonly Booking[]) {
    const add = (map: Map<string, Hit[]>, key: string, hit: Hit): void => {
      const some = map.get(key);
      if (some) some.push(hit);
      else map.set(key, [hit]);
    };
    // Newest first, so the first hit of a mandate is its latest debit. A file that was never uploaded can't be on the list.
    for (const file of [...files].filter((one) => one.state !== "made").sort((a, b) => (a.dueOn > b.dueOn ? -1 : a.dueOn < b.dueOn ? 1 : 0))) {
      for (const line of file.lines) {
        add(this.byEnd, tight(line.endToEnd), { file, line });
        add(this.byMandate, tight(line.mandateRef), { file, line });
        if (line.state === "booked" || line.state === "sent") this.alive.push({ file, line, words: wordsOf(line.holder) });
      }
      if (file.state === "sent" || file.state === "booked") {
        const id = tight(file.messageId);
        this.live.push({ file, id, inText: new RegExp(`${escaped(id)}(?![0-9])`), cents: expectedOf(file) });
      }
    }
    for (const one of bookings)
      if (one.kind === "back" && one.endToEnd !== null) {
        const key = tight(one.endToEnd);
        this.came.set(key, Math.max(this.came.get(key) ?? 0, -one.cents));
      }
  }

  of(booking: Booking): Proposal | undefined {
    const references = [...readings(booking.endToEnd), ...readings(booking.batchRef)];
    const byReference = references.map((one) => this.byEnd.get(one)).find((hits) => hits !== undefined);
    if (booking.cents > 0) return this.credit(booking, references, byReference);
    return booking.kind === "back" || booking.kind === "charge" ? this.back(booking, byReference) : undefined;
  }

  private credit(booking: Booking, references: readonly string[], byReference: Hit[] | undefined): Proposal | undefined {
    if (byReference?.length === 1) {
      const { file, line } = byReference[0]!;
      const exact = line.cents === booking.cents;
      if (booking.kind === "debits-in" || exact)
        return { kind: "debit", sure: exact && booking.kind === "debits-in", why: exact ? ["reference", "amount"] : ["reference"], fileId: file.id, lineId: line.id };
    }
    const text = tight(booking.text);
    const named = this.live.filter(({ id, inText }) => references.some((one) => one === id || one === `${id}-r`) || inText.test(text));
    if (named.length === 1 && named[0]!.cents >= booking.cents) {
      const missingCents = named[0]!.cents - booking.cents;
      return { kind: "file", sure: missingCents === 0, why: missingCents === 0 ? ["file-number", "amount"] : ["file-number"], fileId: named[0]!.file.id, missingCents };
    }
    if (booking.kind !== "debits-in" && !/lastschrift/i.test(booking.text)) return undefined;
    const near = this.live.filter(({ file }) => {
      const days = daysBetween(file.dueOn, booking.day);
      return file.state === "sent" && days >= 0 && days <= DAYS_TO_CREDIT;
    });
    const exact = near.filter((one) => one.cents === booking.cents);
    if (exact.length === 1) return { kind: "file", sure: booking.kind === "debits-in", why: ["amount"], fileId: exact[0]!.file.id, missingCents: 0 };
    // Less than the file, but most of it: the bank left lines out.
    const short = near.filter((one) => one.cents > booking.cents && one.cents < 2 * booking.cents);
    if (exact.length === 0 && short.length === 1 && booking.kind === "debits-in")
      return { kind: "file", sure: false, why: [], fileId: short[0]!.file.id, missingCents: short[0]!.cents - booking.cents };
    return undefined;
  }

  private back(booking: Booking, byReference: Hit[] | undefined): Proposal | undefined {
    const size = -booking.cents;
    const why: Why[] = [];
    let hit: Hit | undefined;
    if (byReference?.length === 1) {
      hit = byReference[0];
      why.push("reference");
    }
    if (!hit) {
      const same = readings(booking.mandateRef)
        .map((one) => this.byMandate.get(one)?.filter(({ file }) => file.dueOn <= booking.day) ?? [])
        .find((hits) => hits.length > 0);
      hit = same?.find(({ line }) => line.state === "booked" || line.state === "sent") ?? same?.[0];
      if (hit) why.push("mandate");
    }
    if (!hit && booking.kind === "back") {
      const original = booking.back?.originalCents ?? null;
      const fits = this.alive.filter(
        ({ file, line }) => file.dueOn <= booking.day && (original !== null ? line.cents === original : line.cents <= size && size - line.cents <= MOST_CHARGE),
      );
      const theirs = wordsOf(booking.name);
      const byAccount = fits.filter(({ line }) => line.iban === booking.iban);
      const best = byAccount.length > 0 ? byAccount : fits.filter(({ words }) => sameName(theirs, words));
      if (best.length === 1) {
        hit = best[0];
        why.push(byAccount.length > 0 ? "account" : "name");
      }
    }
    if (!hit) return undefined;

    const { file, line } = hit;
    const here = { fileId: file.id, lineId: line.id };
    const strong = why[0] === "reference" || why[0] === "mandate";
    // Some banks book the charge on its own, with the reference of the debit: it is smaller than the debit.
    const larger = booking.endToEnd === null ? 0 : (this.came.get(tight(booking.endToEnd)) ?? 0);
    if (booking.kind === "charge" || (size < line.cents && larger >= line.cents))
      return { kind: "return-charge", sure: strong && size <= MOST_CHARGE, why, ...here, chargeCents: size };

    const chargeCents = Math.max(0, size - line.cents);
    const said = booking.back?.originalCents ?? null;
    const fits = size >= line.cents && chargeCents <= MOST_CHARGE && (said === null || said === line.cents);
    if (size === line.cents || said === line.cents) why.push("amount");
    const state = STATE[line.state];
    return {
      kind: "returned",
      sure: strong && fits && (state === "ready" || state === "book-file-first"),
      why,
      ...here,
      cents: line.cents,
      chargeCents,
      reason: reasonOf(booking.back?.reason ?? null),
      state,
    };
  }
}

const STATE = {
  made: "book-file-first",
  sent: "book-file-first",
  booked: "ready",
  returned: "already",
  refused: "contradiction",
  withdrawn: "contradiction",
} as const;

export type Settled =
  /** the bank credited everything: every line is booked, and what comes back later is "returned" */
  | { state: "whole" }
  /**
   * The bank credited less. The missing lines were refused: they were never booked and nothing goes into the book for
   * them. `refused` names them when only one line can explain the gap; else `maybe` holds those that could.
   */
  | { state: "short"; missingCents: number; refused: string | null; maybe: string[] }
  /** more than the file asked for: another file, or a mistake */
  | { state: "over"; tooMuchCents: number };

/**
 * Refused or returned? Only the money tells. A debit that takes money away on the list came back, even when the bank
 * calls it "REJECT", for the bank had credited it before. A line the credit never held was refused.
 */
export function settle(file: SentFile, creditedCents: number): Settled {
  const lines = file.lines.filter((line) => line.state === "sent" || line.state === "booked" || line.state === "returned");
  const missingCents = sumOf(lines.map((line) => line.cents)) - creditedCents;
  if (missingCents === 0) return { state: "whole" };
  if (missingCents < 0) return { state: "over", tooMuchCents: -missingCents };
  const alone = lines.filter((line) => line.state === "sent" && line.cents === missingCents);
  const smaller = lines.filter((line) => line.state === "sent" && line.cents < missingCents).map((line) => line.cents);
  // One line explains it only when no smaller ones together can: two of 50 are as good as one of 100.
  const sure = alone.length === 1 && !canMake(smaller, missingCents);
  return { state: "short", missingCents, refused: sure ? alone[0]!.id : null, maybe: sure ? [] : alone.slice(0, 50).map((line) => line.id) };
}

/** Whether some of these amounts add up to exactly this one. Gives up, and says yes, when it would take too long. */
function canMake(amounts: readonly number[], goal: number): boolean {
  let sums = new Set<number>([0]);
  for (const amount of amounts) {
    const next = new Set(sums);
    for (const sum of sums) if (sum + amount <= goal) next.add(sum + amount);
    if (next.has(goal)) return true;
    if (next.size > 20_000) return true;
    sums = next;
  }
  return false;
}
