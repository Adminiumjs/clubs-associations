/**
 * A CLUB'S FIRST DAYS, FROM AN EMPTY APP: set up, the fee sheet, a family and an application taken in, fees told to
 * everybody, the bank's file and its answer, a training and a meeting. Each step is taken by whoever does it in a club,
 * through the ports their screens use. Played in memory by `src/staff/ports/ports.test.ts` and on three databases by
 * `src/contract/first-day.test.ts`: a step that only works for one of them fails there.
 */
import { expect } from "vitest";

import type { PublicPort } from "../data/public/port.ts";
import { num, yes, type Row } from "../data/rows.ts";
import { addDays } from "../i18n/format.ts";
import { dueAfterNotice, fileDays, isBankDay } from "../sepa/index.ts";
import { sort, toSort } from "../staff/ports/book.ts";
import { call, invite } from "../staff/ports/meetings.ts";
import { monthRows } from "../screens/book/logic/entries.ts";
import { announce, booked, makeFiles, openForFile, pay, preview, readyForLook, saveRun, textOf, uploaded } from "../staff/ports/money.ts";
import { accept, addHousehold, addMember, saveClub } from "../staff/ports/office.ts";
import { listOf, mark, myGroups, trainingsFrom } from "../staff/ports/sport.ts";
import { newKey, today, type StaffPort } from "../staff/port.ts";

export type Somebody = "setup" | "board" | "treasurer" | "secretary" | "trainer";
export interface Stage {
  /** The port of somebody who works in the club, signed in as they are at this moment. */
  as: (who: Somebody) => Promise<StaffPort>;
  /** Their id in Adminium. */
  idOf: (who: Somebody) => string;
  /** A stranger's browser on the members' page. */
  stranger: (run: (page: PublicPort) => Promise<void>) => Promise<void>;
  /** The morning of a later day. */
  goTo: (day: string) => Promise<void>;
  /** Waits for what Adminium does by itself. */
  until: <T>(look: () => Promise<T | null | undefined>, what: string) => Promise<T>;
  mailbox: (name: string) => string;
}
const refusal = (work: Promise<unknown>) => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));
const sum = (v: unknown) => Number(v).toFixed(2);
/** Made for examples: right check digits, and no bank has them. */
const CLUBS = "DE02500105170137075030";
const ANNAS = "DE89370400440532013000";
const NEWCOMERS = "DE02120300000000202051";

export async function playFirstDays({ as, idOf, stranger, goTo, until, mailbox }: Stage): Promise<void> {
  // ── set-up: who the club is, what it is made of, its book ──
  const nils = await as("setup");
  await saveClub(nils, { club_name: "SV Example", street: "Am Platz 1", zip: "99999", town: "Exampletown", country: "DE", email: mailbox("club"), vote_from_age: 16, guardian_votes: false, creditor_name: "SV Example", creditor_id: "DE98ZZZ09999999999", creditor_iban: CLUBS });
  const [kind, swimming] = [await nils.save("member_kinds", { name: "Member" }), await nils.save("departments", { name: "Swimming", strip: "steps" })];
  const dolphins = await nils.save("groups", { department_id: swimming["id"], name: "Dolphins", born_from: 2014, born_to: 2020 });
  const morning = today(nils);
  await nils.save("training_slots", { group_id: dolphins["id"], weekday: "wed", starts: "17:00", minutes: 60, place: "Pool", from_on: morning });
  await nils.save("group_staff", { group_id: dolphins["id"], user_id: idOf("trainer"), from_on: morning });
  const [bank, fees] = [await nils.save("accounts", { name: "Bank", kind: "bank" }), await nils.save("categories", { name: "Fees", area: "purpose", way: "in" })];
  const year = await nils.save("book_years", { name: morning.slice(0, 4), from_on: `${morning.slice(0, 4)}-01-01`, to_on: `${morning.slice(0, 4)}-12-31` }, { children: { book_months: monthRows(`${morning.slice(0, 4)}-01-01`, `${morning.slice(0, 4)}-12-31`) } });
  await saveClub(nils, { open_year_id: year["id"], dues_category_id: fees["id"], main_account_id: bank["id"] });

  // ── the treasurer: a fee, less for the young, one price for a family, and swimming ──
  const from = `${morning.slice(0, 4)}-01-01`;
  let murat = await as("treasurer");
  await murat.save("fee_rules", { code: "base", name: "Member", for_what: "club", amount: "96.00", from_on: from, position: 1 }, { children: { fee_bands: [{ age_to: 17, amount: "48.00" }] } });
  await murat.save("fee_rules", { code: "family", name: "Family", for_what: "household", replaces_code: "base", amount: "180.00", from_on: from, position: 2 }, { children: { fee_bands: [{ adults_from: 1, children_from: 1, amount: "180.00" }] } });
  await murat.save("fee_rules", { code: "swim", name: "Swimming", for_what: "department", department_id: swimming["id"], amount: "24.00", from_on: from, position: 3 });

  // ── the office: a family from the old list, somebody who pays by transfer, and an application from the page ──
  let lena = await as("secretary");
  const home = { street: "Lindenweg 1", zip: "99999", town: "Exampletown" };
  const member = { kind_id: kind["id"], joined_on: "2020-01-01" };
  const anna = await addMember(lena, { person: { first_name: "Anna", last_name: "Berg", born_on: "1986-02-03", email: mailbox("anna"), sign_in_email: mailbox("anna"), ...home }, member });
  const ben = await addMember(lena, { person: { first_name: "Ben", last_name: "Berg", born_on: "1984-05-06", ...home }, member });
  const mia = await addMember(lena, { person: { first_name: "Mia", last_name: "Berg", born_on: "2016-07-08", ...home }, member: { ...member, trainer_phone: "0400 0000 01" }, departments: [String(swimming["id"])] });
  await addHousehold(lena, "Berg", String(anna.person["id"]), [{ id: String(anna.person["id"]), as: "adult" }, { id: String(ben.person["id"]), as: "adult" }, { id: String(mia.person["id"]), as: "child" }]);
  const [place] = await lena.rows("department_members", { where: [{ column: "member_id", op: "eq", value: mia.member["id"] }] });
  await lena.save("group_members", { group_id: dolphins["id"], department_member_id: place!["id"] });
  const paper = await lena.save("mandates", { payer_id: anna.person["id"], reference: "SV-1", typed_holder: "Anna Berg", typed_iban: ANNAS, typed_last4: ANNAS.slice(-4), signed_on: morning, how: "paper" });
  await lena.update("people", String(anna.person["id"]), { mandate_id: paper["id"] });
  const otto = await addMember(lena, { person: { first_name: "Otto", last_name: "Kern", born_on: "1950-09-10", email: mailbox("otto"), ...home }, member });

  await stranger(async (page) => {
    expect(page.company()["club_name"]).toBe("SV Example");
    const [department] = await page.rows("departments");
    await page.make("join", {
      first_name: "Nora", last_name: "Neu", email: mailbox("nora"), street: "Bachweg 2", zip: "99999", town: "Exampletown", language: "en-US", payer_is: "applicant", mandate_wanted: true, iban: NEWCOMERS, last4: NEWCOMERS.slice(-4), holder: "Nora Neu",
      typed_at: new Date(page.now()).toISOString(), wanted_from: morning,
    }, { children: { application_people: [{ first_name: "Nora", last_name: "Neu", born_on: "1995-03-04", departments_wanted: [String(department!["id"])] }] }, clientKey: newKey() });
  });
  const [application] = await lena.rows("applications", { where: [{ column: "state", op: "eq", value: "new" }] });
  expect([application!["first_name"], "iban" in application!]).toEqual(["Nora", false]);
  const { members: [nora] } = await accept(lena, application!, String(kind["id"]));
  expect((await lena.row("applications", String(application!["id"])))!).toMatchObject({ state: "accepted", member_numbers: String(nora!["number_seq"]) });

  // ── the first fees: looked at, saved, looked at by a second person, told ──
  const term = morning.slice(0, 4);
  const dueOn = dueAfterNotice(morning);
  const result = await preview(murat, { term, dueOn });
  expect(result.problems).toEqual([]);
  // The family has one price and swimming on top; Nora joined this month; Otto pays alone.
  const totals = new Map(result.bills.map((b) => [b.payerId, [b.way, b.total]]));
  expect(totals.get(String(anna.person["id"]))).toEqual(["debit", 20_400]);
  expect(totals.get(String(otto.person["id"]))).toEqual(["transfer", 9_600]);
  expect(result.bills).toHaveLength(3);
  const seen: number[] = [];
  const run = await saveRun(murat, { title: `Fees ${term}`, term, dueOn }, result, (saved) => seen.push(saved));
  expect([seen.at(-1), yes(run["complete"])]).toEqual([3, true]);
  await readyForLook(murat, String(run["id"]));
  // Whoever made it does not wave it through.
  expect(await refusal(announce(murat, String(run["id"])))).not.toBe("taken");
  const petra = await as("board");
  await announce(petra, String(run["id"]));
  expect((await petra.row("fee_runs", String(run["id"])))!).toMatchObject({ state: "announced" });
  expect(num((await petra.row("fee_runs", String(run["id"])))!["unsent"])).toBe(0);

  // ── training in the first week ──
  const wednesday = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(morning, n)).find((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 3)!;
  const tobias = await as("trainer");
  const [mine] = await myGroups(tobias);
  const [child] = await listOf(tobias, String(mine!["id"]));
  expect([child!["name"], child!["trainer_phone"], "email" in child!]).toEqual(["Mia Berg", "0400 0000 01", false]);
  const training = await until(async () => (await trainingsFrom(tobias, tobias.now(), String(mine!["id"])))[0], "the trainings of the weeks ahead");
  expect(String(training["starts_at"]).slice(0, 10)).toBe(wednesday);
  await mark(tobias, String(training["id"]), child!, "here");
  await mark(tobias, String(training["id"]), child!, "excused");
  expect(await tobias.rows("attendance")).toHaveLength(1);

  // ── the bank's file, in its days ──
  let fileDay = fileDays(dueOn).from;
  while (!isBankDay(fileDay)) fileDay = addDays(fileDay, 1);
  await goTo(fileDay);
  murat = await as("treasurer");
  const ready = await openForFile(murat, dueOn);
  expect(ready).toHaveLength(2);
  const [file] = await makeFiles(murat, dueOn, ready, { run: String(run["id"]), lead: `Fees ${term}, member` });
  const text = await textOf(murat, String(file!["id"]));
  if (!text.ok) throw new Error(`the bank would not take it: ${JSON.stringify(text.problems)}`);
  expect([text.count, text.xml.includes("<SeqTp>RCUR</SeqTp>")]).toEqual([2, true]);
  expect(await textOf(murat, String(file!["id"]))).toEqual(text);
  await uploaded(murat, String(file!["id"]), text.fingerprint);
  expect(await openForFile(murat, dueOn)).toEqual([]);

  // ── the bank's answer: one of them was missing from what it credited; Otto has paid by himself ──
  await goTo(addDays(dueOn, 1));
  murat = await as("treasurer");
  const lines = await murat.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file!["id"] }] });
  const missing = lines.find((l) => l["payer_id"] === nora!["person_id"])!;
  expect((await booked(murat, String(file!["id"]), [String(missing["id"])]))["state"]).toBe("booked");
  const bills = await murat.rows("bills");
  const ottos = bills.find((b) => b["payer_id"] === otto.person["id"])!;
  await pay(murat, String(ottos["id"]), "96.00", "bank", String(bank["id"]), newKey());
  const open = (await murat.rows("bills")).filter((b) => !yes(b["is_paid"]));
  expect(open.map((b) => b["payer_id"])).toEqual([nora!["person_id"]]);
  const inBook = await until(async () => {
    const list = await toSort(murat, String(year["id"]));
    return list.length === 2 ? list : null;
  }, "two lines in the book");
  expect(inBook.map((e) => sum(e["amount"])).sort()).toEqual(["204.00", "96.00"]);
  for (const line of inBook) await sort(murat, String(line["id"]));
  expect(await toSort(murat, String(year["id"]))).toEqual([]);

  // ── the first meeting is called ──
  lena = await as("secretary");
  const meeting = await call(lena, { title: "General meeting", starts_at: new Date(lena.now() + 30 * 86_400_000).toISOString(), place: "School hall" }, [{ title: "Report of the board" }, { title: "Election of the treasurer", kind: "election" }]);
  await invite(lena, String(meeting["id"]));
  const asked = await lena.rows("meeting_people", { where: [{ column: "meeting_id", op: "eq", value: meeting["id"] }] });
  const how = (m: Row) => asked.filter((a) => a["member_id"] === m["id"]).map((a) => [a["invited_how"], yes(a["has_vote"])]);
  expect([how(anna.member), how(ben.member), how(mia.member), how(nora!)]).toEqual([[["mail", true]], [["post", true]], [["mail", false]], [["mail", true]]]);
}
