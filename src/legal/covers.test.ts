/**
 * The privacy draft names everything the app keeps about people. A table that is new, and a period that changed, have to be
 * said there too: this test asks for the line. A language is held to the English, line by line and number by number.
 */
import { parse } from "@adminiumjs/legal-kit";
import { describe, expect, it } from "vitest";

import { RECORD_CLASSES } from "../manifest/record-classes.ts";
import { ROLES } from "../manifest/roles.ts";
import { TABLES } from "../manifest/tables.ts";
import type { Draft } from "./drafts.ts";
import { ARABIC } from "./drafts/ar.ts";
import { CZECH } from "./drafts/cs.ts";
import { DANISH } from "./drafts/da.ts";
import { GERMAN } from "./drafts/de.ts";
import { ENGLISH } from "./drafts/en.ts";
import { FRENCH } from "./drafts/fr.ts";
import { SIMPLIFIED_CHINESE } from "./drafts/zh-cn.ts";
import { TRADITIONAL_CHINESE } from "./drafts/zh-tw.ts";

const FOLLOWING: Record<string, readonly Draft[]> = { "de-DE": GERMAN, "da-DK": DANISH, "fr-FR": FRENCH, "cs-CZ": CZECH, "ar-EG": ARABIC, "zh-CN": SIMPLIFIED_CHINESE, "zh-TW": TRADITIONAL_CHINESE };

const privacyOf = (drafts: readonly Draft[]) => drafts.find((d) => d.kind === "privacy")!.body;
const sectionsOf = (body: string) => new Map(body.split(/^## /m).slice(1).map((s) => [s.slice(0, s.indexOf("\n")), s.slice(s.indexOf("\n") + 1)] as const));
const SECTIONS = sectionsOf(privacyOf(ENGLISH));

const JOINING = "When you ask to join";
const MEMBERS = "What we keep about members";
const LATER = "What comes later";
const GIVING = "When you give something";
const CALLING = "Whom to call for a child";
const WORKING = "When you work for the club";
/** Where the draft says it: the heading, and words of the line. */
const SAID: Record<string, [string, string]> = {
  applications: [JOINING, "What you fill in, for yourself"],
  application_people: [JOINING, "for the others you sign up"],
  people: [MEMBERS, "Name, birthday, address"],
  members: [MEMBERS, "Your number, the kind of membership"],
  department_members: [MEMBERS, "your departments and groups"],
  group_members: [MEMBERS, "your departments and groups"],
  households: [MEMBERS, "Who belongs to your household, and who pays"],
  household_people: [MEMBERS, "Who belongs to your household"],
  guardian_links: [MEMBERS, "For a child: who its parents are"],
  mandates: [MEMBERS, "how you allowed the debit"],
  proofs: [MEMBERS, "which kind of proof we saw"],
  fee_exceptions: [MEMBERS, "A price set for you alone"],
  bills: [LATER, "Bills, payments"],
  dues: [LATER, "Bills, payments"],
  payments: [LATER, "Bills, payments"],
  refunds: [LATER, "money given back"],
  debit_lines: [LATER, "the debits sent to the bank"],
  bank_lines: [LATER, "The lists of our bank"],
  entries: [LATER, "The cash book"],
  entry_slips: [LATER, "photos of the slips"],
  reminders: [LATER, "Reminders"],
  arrears: [LATER, "what the board decided about money"],
  attendance: [LATER, "Who was at a training"],
  training_guests: [LATER, "The first name of a guest"],
  duty_people: [LATER, "What you signed up to help with"],
  hours: [LATER, "your hours"],
  meeting_people: [LATER, "For a meeting"],
  motions: [LATER, "Motions"],
  minutes: [LATER, "the minutes"],
  results: [LATER, "who was elected"],
  office_terms: [LATER, "to which office"],
  notices: [LATER, "Your notice to leave"],
  messages: [LATER, "Which mails and text messages"],
  donations: [GIVING, "the sum or the thing"],
  receipts: [GIVING, "The receipt we wrote"],
  pickups: [CALLING, "whom to call and their phone number"],
  certificate_notes: [WORKING, "your certificate of good conduct"],
  consents: ["Photos", "We keep each answer with its day"],
  photo_noes: ["Photos", "If anybody who speaks for a child says no"],
  department_staff: [WORKING, "Which tasks, departments and groups"],
  group_staff: [WORKING, "Which tasks, departments and groups"],
  auditors: [WORKING, "Which tasks"],
  lookers: [WORKING, "Which tasks"],
  fee_runs: [WORKING, "checked, confirmed or announced"],
  settings: [WORKING, "What you entered"],
  imports: [WORKING, "What you entered"],
  book_years: [WORKING, "What you entered, checked"],
  book_months: [WORKING, "What you entered, checked"],
};

/** The line of "How long" each class of the manifest has, by its first words. */
const LASTS: Record<string, string> = {
  bills: "Bills, reminders, payments",
  "bill-lines": "Bills, reminders, payments",
  reminders: "Bills, reminders",
  payments: "Bills, reminders, payments",
  refunds: "Bills, reminders, payments",
  debits: "Bills, reminders, payments, debits",
  gifts: "Bills, reminders, payments, debits with the account number, gifts",
  receipts: "Bills, reminders, payments, debits with the account number, gifts, receipts",
  "bank-lists": "Bills, reminders, payments, debits with the account number, gifts, receipts, the lists of the bank",
  book: "Bills, reminders, payments, debits with the account number, gifts, receipts, the lists of the bank and the cash book",
  "late-slips": "Bills, reminders, payments, debits with the account number, gifts, receipts, the lists of the bank and the cash book with its slips",
  mandates: "What allows us to debit",
  "membership-papers": "Why a membership ended",
  arrears: "What the board decided",
  members: "Why a membership ended",
  contact: "Address, birthday",
  "application-people": "What you filled in to join",
  applications: "What you filled in to join",
  pickups: "Whom to call for a child",
  "training-guests": "Who came to a training: 1 year. The first name of a guest",
  attendance: "Who came to a training",
  hours: "Who signed up to help: 1 year. Hours",
  helpers: "Who signed up to help",
  certificates: "Notes on certificates",
  consents: "Answers about photos",
  "photo-noes": "Answers about photos",
  guardians: "Who is whose parent",
  "household-people": "Who is whose parent",
  "meeting-lists": "Who was invited to a meeting",
  "mail-log": "Which mails and text messages",
};
const WHO: Record<string, string> = {
  board: "The board sees",
  treasurer: "The treasurer sees",
  secretary: "The office sees",
  head: "Heads of department see",
  trainer: "Trainers see",
  "child-protection": "Whoever looks after child protection sees",
  auditor: "The auditors see",
  "set-up": 'with the role "Set-up"',
};

const classed = new Set(RECORD_CLASSES.flatMap((c) => c.tables));
/** Something marked as personal, a link to a person or a member, a sign-in of the staff, or a period of its own. */
const aboutPeople = TABLES.filter((t) => classed.has(t.ref) || t.columns.some((c) => c.rules?.["personal"] === true || c.rules?.["staff"] === true || ["people", "members"].includes(String(c.references)))).map((t) => t.ref);

describe("the privacy draft and what the app keeps", () => {
  it("finds the tables about people by their columns", () => {
    expect(aboutPeople).toEqual(expect.arrayContaining(["people", "reminders", "pickups", "bank_lines", "group_staff", "entry_slips"]));
    expect(aboutPeople).not.toContain("closures");
  });
  it("has a line for every table about people, and none for a table that is gone", () => {
    expect(aboutPeople.filter((ref) => SAID[ref] === undefined)).toEqual([]);
    expect(Object.keys(SAID).filter((ref) => !aboutPeople.includes(ref))).toEqual([]);
    for (const [ref, [heading, words]] of Object.entries(SAID)) expect(SECTIONS.get(heading), ref).toContain(words);
  });
  it("names the period of every class, as the manifest has it", () => {
    const lines = SECTIONS.get("How long")!.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    expect(RECORD_CLASSES.map((c) => c.key).filter((key) => LASTS[key] === undefined)).toEqual([]);
    for (const { key, keep } of RECORD_CLASSES) {
      const start = LASTS[key]!;
      const line = lines.find((l) => l.startsWith(start));
      expect(line, key).toBeDefined();
      const said = /(\d+) (day|month|year)s?/.exec(line!.slice(start.length));
      expect([Number(said?.[1]), `${said?.[2]}s`], key).toEqual([keep.n, keep.unit]);
    }
  });
  it("says of every role what it sees", () => {
    expect(ROLES.map((r) => r.key).sort()).toEqual(Object.keys(WHO).sort());
    for (const words of Object.values(WHO)) expect(SECTIONS.get("Who sees what")).toContain(words);
  });
});

describe.each(Object.entries(FOLLOWING))("%s follows the English", (_language, drafts) => {
  const shape = (body: string) => parse(body).map((b) => (b.kind === "list" ? `list of ${String(b.items.length)}` : b.kind));
  it.each(ENGLISH.map((d) => [d.kind, d] as const))("%s: the same parts, lists and holes", (kind, english) => {
    const own = drafts.find((d) => d.kind === kind)!;
    expect(shape(own.body)).toEqual(shape(english.body));
    expect(own.body.match(/\{\w+\}/g)).toEqual(english.body.match(/\{\w+\}/g));
  });
  it("the same periods, line by line", () => {
    // The sections stand in the same order, under headings of their own.
    const at = [...SECTIONS.keys()].indexOf("How long");
    const numbers = (body: string) => [...sectionsOf(body).values()][at]!.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.match(/\d+/g)?.join(" ") ?? "");
    expect(numbers(privacyOf(drafts))).toEqual(numbers(privacyOf(ENGLISH)));
  });
});
