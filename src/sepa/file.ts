/**
 * The direct debit file for the bank: `pain.008.001.08`, SEPA Core, euro. Written after the German banks' Annex 3,
 * version 26.11, chapter 2.2.2, which follows the European Payments Council's guide.
 *
 * Every debit is written as recurring (`RCUR`), the first one too: banks make no difference since November 2016, and
 * the German ones recommend it. So a file has one block, and a first debit that came back needs no rule of its own.
 */

import { isBankDay, isDay } from "./days.ts";
import { checkCreditorId, checkIban } from "./iban.ts";
import { isReference, isWritten, write } from "./letters.ts";
import { MOST_CENTS, euros, sumOf } from "./money.ts";
import { sha256 } from "./sha256.ts";

/** One debit, as it is frozen in its row. */
export interface DebitLine {
  /** `endToEnd()`: comes back with the bank's answer */
  endToEnd: string;
  cents: number;
  mandateRef: string;
  /** the day the mandate was signed */
  signedOn: string;
  /** the account holder, already written with allowed letters */
  holder: string;
  iban: string;
  /** what the payer reads on the statement */
  text: string;
}

/** A file, as it is frozen in its row. The same rows always give the same bytes, in whatever order they are read. */
export interface DebitFile {
  messageId: string;
  /** when it was made; whole seconds count (`madeNow()`) */
  madeAt: string;
  /** The day of it where the club is, if that is another one than in Greenwich. */
  madeOn?: string;
  dueOn: string;
  creditorName: string;
  creditorIban: string;
  creditorId: string;
  lines: readonly DebitLine[];
}

/** One save of the app takes this many rows, and so does one file. */
export const LINES_IN_A_FILE = 1000;

export type FileField = "messageId" | "madeAt" | "dueOn" | "creditorName" | "creditorIban" | "creditorId" | "lines" | "count" | "total";
export type LineField = keyof DebitLine;

export type FileProblemCode =
  /** missing, too long, a letter that isn't allowed, a day that doesn't exist, check digits that don't fit */
  | "wrong"
  /** no line at all, or more than fit in one file */
  | "none"
  | "too-many"
  /** two lines carry the same end-to-end reference */
  | "twice"
  /** one mandate reference (capitals don't count) stands for two accounts, days or holders */
  | "two-mandates"
  /** the payer's account is the club's own */
  | "own-account"
  /** the banks don't work on that day */
  | "no-bank-day"
  /** the due date isn't after the day the file was made */
  | "too-soon"
  /** the mandate was signed after the file was made */
  | "in-future"
  /** the stored count or total isn't that of the lines */
  | "differs";

export interface FileProblem {
  code: FileProblemCode;
  field: FileField | LineField;
  /** the end-to-end reference of the line; missing when the fault is in the file itself */
  line?: string;
}

export type WrittenFile =
  | {
      ok: true;
      xml: string;
      /** a name to save it under */
      name: string;
      count: number;
      totalCents: number;
      /** SHA-256 of the bytes in UTF-8, 64 small hex letters */
      fingerprint: string;
    }
  | { ok: false; problems: FileProblem[] };

/** The time a new file is made at. Whole seconds, because not every database keeps the parts of one. */
export const madeNow = (now: Date): string => `${now.toISOString().slice(0, 19)}.000Z`;

/** Reads a time as a database gives it back ("2027-02-22 09:30:00", with or without parts and zone; no zone is UTC). */
function madeTime(text: string): string | null {
  const found = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}(?::?\d{2})?)?$/.exec(text.trim());
  if (!found || !isDay(found[1])) return null;
  const zone = found[3] && found[3] !== "Z" ? `${found[3].slice(0, 3)}:${found[3].slice(3).replace(":", "") || "00"}` : "Z";
  const at = new Date(`${found[1]}T${found[2]}${zone}`);
  return Number.isNaN(at.getTime()) ? null : madeNow(at);
}

/** `C<install>-<file number>`, never used twice. The block inside adds two letters, so 33 are left for it. */
export const messageId = (install: string, fileNumber: string | number): string => `C${install}-${fileNumber}`;
const ID_MOST = 33;

/** `B<bill>-<attempt>`: the second attempt after a return is another debit. */
export const endToEnd = (bill: string | number, attempt: number): string => `B${bill}-${attempt}`;

/** "Beitrag 2027-H1, Mitglied 1023, 1024": numbers that don't fit are counted, never cut in half. */
export function statementText(lead: string, numbers: readonly string[]): string {
  const start = write(lead, 140).text;
  const parts = numbers.map((number) => write(number, 70).text);
  for (let shown = parts.length; shown > 0; shown -= 1) {
    const left = parts.length - shown;
    const text = `${start} ${parts.slice(0, shown).join(", ")}${left > 0 ? ` +${left}` : ""}`;
    if (text.length <= 140) return text;
  }
  return start;
}

/** What a person typed or a mandate holds, before it is frozen. */
export interface LineDraft extends Omit<DebitLine, "holder" | "text"> {
  holder: string;
  text: string;
}
export interface Change {
  field: "holder" | "text";
  from: string;
  to: string;
  lost: string[];
  cut: boolean;
}

/** Freezes one line: writes name and text with allowed letters and says what changed, so the screen can show it. */
export function freeze(draft: LineDraft): { line: DebitLine; changes: Change[] } {
  const holder = write(draft.holder, 70);
  const text = write(draft.text, 140);
  const account = checkIban(draft.iban);
  const changes: Change[] = [];
  if (holder.changed) changes.push({ field: "holder", from: draft.holder, to: holder.text, lost: holder.lost, cut: holder.cut });
  if (text.changed) changes.push({ field: "text", from: draft.text, to: text.text, lost: text.lost, cut: text.cut });
  return {
    line: {
      endToEnd: draft.endToEnd,
      cents: draft.cents,
      mandateRef: draft.mandateRef,
      signedOn: draft.signedOn,
      holder: holder.text,
      iban: account.ok ? account.iban : draft.iban,
      text: text.text,
    },
    changes,
  };
}

/** Cuts a long list into files, each of them one save. */
export function inFiles<T>(lines: readonly T[], most: number = LINES_IN_A_FILE): T[][] {
  const files: T[][] = [];
  for (let at = 0; at < lines.length; at += most) files.push(lines.slice(at, at + most));
  return files;
}

/** Only an account in its clean form goes into the file; a space in a row would change the bytes. */
const cleanIban = (iban: string): boolean => {
  const found = checkIban(iban);
  return found.ok && found.iban === iban;
};

/** Everything that would send the file, or a line of it, back. An empty list means it can be written. */
export function checkFile(file: DebitFile, stored?: { count: number; totalCents: number }): FileProblem[] {
  const problems: FileProblem[] = [];
  const wrong = (field: FileField): number => problems.push({ code: "wrong", field });

  if (!isReference(file.messageId, ID_MOST)) wrong("messageId");
  const madeAt = madeTime(file.madeAt);
  if (madeAt === null) wrong("madeAt");
  const madeOn = file.madeOn ?? madeAt?.slice(0, 10);
  if (!isDay(file.dueOn)) wrong("dueOn");
  else if (!isBankDay(file.dueOn)) problems.push({ code: "no-bank-day", field: "dueOn" });
  else if (madeOn !== undefined && file.dueOn <= madeOn) problems.push({ code: "too-soon", field: "dueOn" });
  if (!isWritten(file.creditorName, 70)) wrong("creditorName");
  if (!cleanIban(file.creditorIban)) wrong("creditorIban");
  const creditor = checkCreditorId(file.creditorId);
  if (!creditor.ok || creditor.id !== file.creditorId) wrong("creditorId");
  if (file.lines.length === 0) problems.push({ code: "none", field: "lines" });
  if (file.lines.length > LINES_IN_A_FILE) problems.push({ code: "too-many", field: "lines" });

  const seen = new Set<string>();
  const mandates = new Map<string, DebitLine>();
  let countable = true;
  for (const line of file.lines) {
    const say = (code: FileProblemCode, field: LineField): number => problems.push({ code, field, line: line.endToEnd });
    if (!isReference(line.endToEnd)) say("wrong", "endToEnd");
    if (seen.has(line.endToEnd.toLowerCase())) say("twice", "endToEnd");
    seen.add(line.endToEnd.toLowerCase());
    if (!Number.isSafeInteger(line.cents) || line.cents < 1 || line.cents > MOST_CENTS) {
      say("wrong", "cents");
      countable = false;
    }
    if (!isReference(line.mandateRef)) say("wrong", "mandateRef");
    const other = mandates.get(line.mandateRef.toLowerCase());
    if (other && (other.iban !== line.iban || other.signedOn !== line.signedOn || other.holder !== line.holder || other.mandateRef !== line.mandateRef))
      say("two-mandates", "mandateRef");
    mandates.set(line.mandateRef.toLowerCase(), line);
    if (!isDay(line.signedOn)) say("wrong", "signedOn");
    // The file's time is UTC; the club's own day may already be the next one.
    else if (madeOn !== undefined && Date.parse(line.signedOn) > Date.parse(madeOn) + 86_400_000) say("in-future", "signedOn");
    if (!isWritten(line.holder, 70)) say("wrong", "holder");
    if (!cleanIban(line.iban)) say("wrong", "iban");
    else if (line.iban === file.creditorIban) say("own-account", "iban");
    if (!isWritten(line.text, 140)) say("wrong", "text");
  }
  if (stored) {
    if (stored.count !== file.lines.length) problems.push({ code: "differs", field: "count" });
    if (countable && stored.totalCents !== sumOf(file.lines.map((line) => line.cents))) problems.push({ code: "differs", field: "total" });
  }
  return problems;
}

const safe = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const NO_BIC = "<FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId>";

/**
 * Checks and writes a file. Give `stored` the count and total the database keeps, so the file and the club's own sum
 * can't differ. A second download is a second call with the same rows; compare its fingerprint with the stored one.
 */
export function writeFile(file: DebitFile, stored?: { count: number; totalCents: number }): WrittenFile {
  const problems = checkFile(file, stored);
  if (problems.length > 0) return { ok: false, problems };

  const lines = [...file.lines].sort((a, b) => (a.endToEnd < b.endToEnd ? -1 : 1));
  const totalCents = sumOf(lines.map((line) => line.cents));
  const sums = `<NbOfTxs>${lines.length}</NbOfTxs><CtrlSum>${euros(totalCents)}</CtrlSum>`;
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08">',
    "<CstmrDrctDbtInitn>",
    `<GrpHdr><MsgId>${file.messageId}</MsgId><CreDtTm>${madeTime(file.madeAt)}</CreDtTm>${sums}<InitgPty><Nm>${safe(file.creditorName)}</Nm></InitgPty></GrpHdr>`,
    "<PmtInf>",
    `<PmtInfId>${file.messageId}-R</PmtInfId><PmtMtd>DD</PmtMtd><BtchBookg>true</BtchBookg>${sums}`,
    "<PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>RCUR</SeqTp></PmtTpInf>",
    `<ReqdColltnDt>${file.dueOn}</ReqdColltnDt>`,
    `<Cdtr><Nm>${safe(file.creditorName)}</Nm></Cdtr>`,
    `<CdtrAcct><Id><IBAN>${file.creditorIban}</IBAN></Id></CdtrAcct>`,
    `<CdtrAgt>${NO_BIC}</CdtrAgt>`,
    "<ChrgBr>SLEV</ChrgBr>",
    `<CdtrSchmeId><Id><PrvtId><Othr><Id>${file.creditorId}</Id><SchmeNm><Prtry>SEPA</Prtry></SchmeNm></Othr></PrvtId></Id></CdtrSchmeId>`,
    ...lines.map(
      (line) =>
        `<DrctDbtTxInf><PmtId><EndToEndId>${line.endToEnd}</EndToEndId></PmtId>` +
        `<InstdAmt Ccy="EUR">${euros(line.cents)}</InstdAmt>` +
        `<DrctDbtTx><MndtRltdInf><MndtId>${line.mandateRef}</MndtId><DtOfSgntr>${line.signedOn}</DtOfSgntr></MndtRltdInf></DrctDbtTx>` +
        `<DbtrAgt>${NO_BIC}</DbtrAgt><Dbtr><Nm>${safe(line.holder)}</Nm></Dbtr>` +
        `<DbtrAcct><Id><IBAN>${line.iban}</IBAN></Id></DbtrAcct>` +
        `<RmtInf><Ustrd>${safe(line.text)}</Ustrd></RmtInf></DrctDbtTxInf>`,
    ),
    "</PmtInf>",
    "</CstmrDrctDbtInitn>",
    "</Document>",
    "",
  ].join("\n");
  return {
    ok: true,
    xml,
    name: `sepa-${file.messageId.replace(/[^A-Za-z0-9-]/g, "_")}.xml`,
    count: lines.length,
    totalCents,
    fingerprint: sha256(xml),
  };
}
