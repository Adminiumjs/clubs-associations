/**
 * The bank's statement in XML: `camt.053`, version 02 (until 2025) to the later ones, after chapter 7 of the German
 * banks' Annex 3, version 26.11.
 */
import { isDay } from "../sepa/days.ts";
import { anyIban } from "../sepa/iban.ts";
import { marked, type AccountList, type BookingKind, type CameBack, type RawBooking, type Unread } from "./booking.ts";
import { reasonIn, reasonOfExtension } from "./reasons.ts";
import { takeApart } from "./tags.ts";
import { plain, reference } from "./text.ts";
import { all, first, readXml, textAt, XmlFault, type Node } from "./xml.ts";

export type CamtResult =
  | { ok: true; version: string; accounts: AccountList[] }
  /** `other`: a file of this family, but not a statement (a day's preview, a notice, a payment file) */
  | { ok: false; fault: "broken" | "other"; version?: string };

const MOST_BOOKINGS = 50_000;

function centsAt(node: Node | undefined): number | null {
  const found = /^(\d{1,13})(?:\.(\d{1,2})0*)?$/.exec(node?.text.trim() ?? "");
  return found ? Number(found[1]) * 100 + Number((found[2] ?? "").padEnd(2, "0")) : null;
}
const signOf = (node: Node | undefined): 1 | -1 | null => {
  const side = textAt(node, "CdtDbtInd");
  return side === "CRDT" ? 1 : side === "DBIT" ? -1 : null;
};
function dayAt(node: Node | undefined): string | null {
  const day = (textAt(node, "Dt") ?? textAt(node, "DtTm"))?.slice(0, 10);
  return isDay(day) ? day : null;
}
const codeOf = (node: Node | undefined): string =>
  ["Fmly/Cd", "Fmly/SubFmlyCd"].map((path) => textAt(node, `BkTxCd/Domn/${path}`) ?? "").join("/");

/** "NRTI+109++906": the kind of booking and the reason, as German banks add them. */
const germanCode = (node: Node | undefined): { kind: string; more: string } => {
  const parts = (textAt(node, "BkTxCd/Prtry/Cd") ?? "").split("+");
  const kind = parts.find((part) => /^\d{3}$/.test(part)) ?? "";
  return { kind, more: parts.length > 2 ? (parts.at(-1) ?? "") : "" };
};

/**
 * IDDT is "issued direct debits": the club's own. Money that comes in under it is a file or a debit, money that goes out
 * is one that came back. The numbers are those of the German banks for the same things.
 */
function kindOf(cents: number, nodes: (Node | undefined)[]): BookingKind {
  const codes = nodes.map(codeOf);
  const numbers = nodes.map((node) => germanCode(node).kind);
  const is = (code: RegExp, number: RegExp): boolean => codes.some((one) => code.test(one)) || numbers.some((one) => number.test(one));
  if (cents > 0) return is(/^IDDT\//, /^(171|174|192|196)$/) ? "debits-in" : "in";
  if (is(/^IDDT\//, /^(108|109|193)$/)) return "back";
  return is(/\/(CHRG|FEES|COMM|INTR)$/, /^8(0[1-9]|1[0-4])$/) ? "charge" : "out";
}

function cameBack(details: Node | undefined, cents: number): CameBack {
  const said = all(first(details, "RtrInf"), "AddtlInf").map((one) => one.text).join(" ");
  const code = textAt(details, "RtrInf/Rsn/Cd") ?? textAt(details, "RtrInf/Rsn/Prtry");
  const originalCents = centsAt(first(details, "AmtDtls/InstdAmt/Amt"));
  // Version 02 repeats the whole element for each charge, later ones hold a record for each.
  const inside = all(details, "Chrgs").flatMap((one) => (first(one, "Amt") ? [one] : all(one, "Rcrd"))).filter((one) => textAt(one, "ChrgInclInd") !== "false");
  const listed = inside.map((one) => centsAt(first(one, "Amt")));
  let chargeCents: number | null = listed.length > 0 && listed.every((one) => one !== null) ? listed.reduce<number>((sum, one) => sum + one!, 0) : null;
  if (chargeCents === null && originalCents !== null && -cents >= originalCents) chargeCents = -cents - originalCents;
  return {
    reason: code !== null && /^[A-Z0-9]{4}$/i.test(code) ? code.toUpperCase() : (reasonOfExtension(germanCode(details).more) ?? reasonIn(said)),
    originalCents,
    chargeCents,
  };
}

function bookingOf(entry: Node, details: Node | undefined, day: string, cents: number, payments: number | null): RawBooking {
  const kind = kindOf(cents, [entry, details]);
  // In a returned debit the two sides stay as they were: the payer is still the debtor.
  const side = cents > 0 || kind === "back" ? "Dbtr" : "Cdtr";
  const parties = first(details, "RltdPties");
  const remittance = first(details, "RmtInf");
  const structured = all(remittance, "Strd").map((one) => textAt(one, "CdtrRefInf/Ref") ?? "");
  const written = [...all(remittance, "Ustrd").map((one) => one.text), ...structured].join(" ").trim();
  const tagged = takeApart(written);
  const says = textAt(entry, "AddtlNtryInf") ?? "";
  return {
    day,
    cents,
    kind,
    name: plain(textAt(parties, `${side}/Pty/Nm`) ?? textAt(parties, `${side}/Nm`) ?? ""),
    iban: anyIban(textAt(parties, `${side}Acct/Id/IBAN`) ?? ""),
    text: plain(tagged.text || textAt(details, "AddtlTxInf") || says, 500),
    endToEnd: reference(textAt(details, "Refs/EndToEndId")) ?? tagged.endToEnd,
    mandateRef: reference(textAt(details, "Refs/MndtId")) ?? tagged.mandateRef,
    batchRef:
      reference(textAt(entry, "NtryDtls/Btch/PmtInfId")) ??
      reference(textAt(entry, "NtryDtls/Btch/MsgId")) ??
      reference(textAt(details, "Refs/PmtInfId")) ??
      reference(textAt(details, "Refs/MsgId")),
    back: kind === "back" ? cameBack(details, cents) : null,
    payments,
  };
}

/** One booking, or one for each returned debit when the bank booked several as one and lists them. */
function readEntry(entry: Node, day: string, cents: number): RawBooking[] {
  const details = all(entry, "NtryDtls").flatMap((one) => all(one, "TxDtls"));
  const counted = Number(textAt(entry, "NtryDtls/Btch/NbOfTxs") ?? "0");
  const payments = Math.max(details.length, Number.isSafeInteger(counted) && counted < 1_000_000 ? counted : 0);
  const [only] = details;
  if (payments <= 1 || !only) return [bookingOf(entry, only, day, cents, payments > 1 ? payments : null)];

  const sign = cents < 0 ? -1 : 1;
  const amounts = details.map((one) => {
    const amount = centsAt(first(one, "Amt")) ?? centsAt(first(one, "AmtDtls/TxAmt/Amt")) ?? centsAt(first(one, "AmtDtls/InstdAmt/Amt"));
    return amount === null ? null : amount * (signOf(one) ?? sign);
  });
  const whole = bookingOf(entry, undefined, day, cents, payments);
  // Without every amount, or when they don't add up, the booking stays whole and a person takes it apart.
  const opens = details.length > 1 && amounts.every((one) => one !== null) && amounts.reduce<number>((sum, one) => sum + one!, 0) === cents;
  // The club's own debits stay one line, as on the paper statement: the file they came from says what is in it.
  const kind = kindOf(cents, [entry, only]);
  if (!opens || kind === "debits-in") return [{ ...whole, kind, back: kind === "back" ? cameBack(undefined, cents) : null }];
  return details.map((one, i) => bookingOf(entry, one, day, amounts[i]!, null));
}

interface Found extends Omit<AccountList, "bookings"> {
  raw: RawBooking[];
}

function readStatement(statement: Node, places: { next: number }): Found {
  const raw: RawBooking[] = [];
  const unread: Unread[] = [];
  let pending = 0;
  let foreign = 0;
  let sum = 0;
  for (const entry of all(statement, "Ntry")) {
    places.next += 1;
    if (places.next > MOST_BOOKINGS) throw new XmlFault("too much");
    const state = textAt(entry, "Sts/Cd") ?? textAt(entry, "Sts") ?? "BOOK";
    const amount = first(entry, "Amt");
    const size = centsAt(amount);
    const sign = signOf(entry);
    const day = dayAt(first(entry, "BookgDt")) ?? dayAt(first(entry, "ValDt"));
    if (state !== "BOOK") pending += 1;
    else if ((amount?.attributes["Ccy"] ?? "EUR") !== "EUR") foreign += 1;
    else if (size === null || sign === null) unread.push({ place: places.next, why: "amount" });
    else if (day === null) unread.push({ place: places.next, why: "day" });
    else if (size > 0) {
      sum += size * sign;
      raw.push(...readEntry(entry, day, size * sign));
    }
  }
  const balance = (...codes: string[]): { cents: number; day: string | null } | null => {
    const found = codes.map((code) => all(statement, "Bal").find((one) => textAt(one, "Tp/CdOrPrtry/Cd") === code)).find((one) => one !== undefined);
    const size = centsAt(first(found, "Amt"));
    const sign = signOf(found);
    const inEuro = (first(found, "Amt")?.attributes["Ccy"] ?? "EUR") === "EUR";
    return size === null || sign === null || !inEuro ? null : { cents: size * sign, day: dayAt(first(found, "Dt")) };
  };
  const opening = balance("OPBD", "PRCD");
  const closing = balance("CLBD");
  const days = raw.map((one) => one.day).sort();
  const spoken = (path: string): string | null => {
    const day = textAt(statement, path)?.slice(0, 10);
    return isDay(day) ? day : null;
  };
  return {
    iban: anyIban(textAt(statement, "Acct/Id/IBAN") ?? ""),
    from: spoken("FrToDt/FrDtTm") ?? days[0] ?? closing?.day ?? null,
    to: spoken("FrToDt/ToDtTm") ?? closing?.day ?? days.at(-1) ?? null,
    openingCents: opening?.cents ?? null,
    closingCents: closing?.cents ?? null,
    adds: opening && closing && unread.length === 0 && foreign === 0 ? opening.cents + sum === closing.cents : null,
    raw,
    unread,
    pending,
    foreign,
  };
}

export function readCamt(text: string): CamtResult {
  let root: Node;
  let vocabulary: string;
  try {
    ({ root, vocabulary } = readXml(text));
  } catch (fault) {
    if (fault instanceof XmlFault) return { ok: false, fault: "broken" };
    throw fault;
  }
  const version = /^urn:iso:std:iso:20022:tech:xsd:([a-z]{4}\.\d{3}\.\d{3}\.\d{2})$/.exec(vocabulary)?.[1];
  const body = first(root, "BkToCstmrStmt");
  if (!version?.startsWith("camt.053.001.") || root.name !== "Document" || !body)
    return { ok: false, fault: "other", ...(version === undefined ? {} : { version }) };

  const accounts = new Map<string, Found[]>();
  const places = { next: 0 };
  try {
    for (const statement of all(body, "Stmt")) {
      const one = readStatement(statement, places);
      const some = accounts.get(one.iban ?? "");
      if (some) some.push(one);
      else accounts.set(one.iban ?? "", [one]);
    }
  } catch (fault) {
    if (fault instanceof XmlFault) return { ok: false, fault: "broken" };
    throw fault;
  }
  return { ok: true, version, accounts: [...accounts.values()].map(together) };
}

/** One file may hold a statement for each day. They add up only when none is missing in between. */
function together(statements: Found[]): AccountList {
  const order = [...statements].sort((a, b) => {
    const [left, right] = [`${a.to} ${a.from}`, `${b.to} ${b.from}`];
    return left < right ? -1 : left > right ? 1 : 0;
  });
  const days = (pick: (one: Found) => string | null): string[] => order.flatMap((one) => pick(one) ?? []).sort();
  const raw = order.flatMap((one) => one.raw);
  const joined = order.every((one, i) => i === 0 || order[i - 1]!.closingCents === one.openingCents);
  return {
    iban: order[0]!.iban,
    from: days((one) => one.from)[0] ?? null,
    to: days((one) => one.to).at(-1) ?? null,
    openingCents: order[0]!.openingCents,
    closingCents: order.at(-1)!.closingCents,
    adds: order.some((one) => one.adds === false) ? false : order.some((one) => one.adds === null) ? null : joined,
    bookings: marked(order[0]!.iban, raw),
    unread: order.flatMap((one) => one.unread),
    pending: order.reduce((sum, one) => sum + one.pending, 0),
    foreign: order.reduce((sum, one) => sum + one.foreign, 0),
  };
}
