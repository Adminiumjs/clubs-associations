/** The made-up club with more in it, for the tests of these pages: bills in every state, a mandate, help wanted, a meeting, gifts. */
import type { Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";

function make(w: World, ref: string, values: Row, children: Record<string, Row[]> = {}): Row {
  try {
    return w.save(ADMINIUM, ref, values, children);
  } catch (error) {
    throw new Error(`${ref}: ${JSON.stringify(error)}`, { cause: error });
  }
}
export const oneOf = (w: World, ref: string, where: Row): Row => {
  const hit = w.read(ADMINIUM, ref).find((r) => Object.entries(where).every(([k, v]) => String(r[k] ?? "") === String(v ?? "")));
  if (hit === undefined) throw new Error(`no ${ref} with ${JSON.stringify(where)}`);
  return hit;
};
export const person = (w: World, name: string): Row => oneOf(w, "people", { first_name: name.split(" ")[0], last_name: name.split(" ")[1] });
export const memberOf = (w: World, name: string): Row => oneOf(w, "members", { person_id: person(w, name)["id"] });

export const OLD_ACCOUNT = "DE89370400440532013000";
export function club(w: World): void {
  w.update(ADMINIUM, "settings", "1", { creditor_name: "TSV Ahornfeld 1921 e.V.", creditor_id: "DE98ZZZ09999999999", creditor_iban: "DE02120300000000202051", creditor_bic: "BYLADEM1001", bank_name: "Example Bank" });
}
export function mandate(w: World, name: string, iban = OLD_ACCOUNT): Row {
  const p = person(w, name);
  const made = make(w, "mandates", { payer_id: p["id"], old_reference: `TSV-${String(p["id"])}-1`, typed_holder: name, typed_iban: iban, typed_last4: iban.slice(-4), signed_on: "2027-01-04", how: "paper" });
  w.update(ADMINIUM, "people", String(p["id"]), { mandate_id: made["id"] });
  return made;
}
/** A bill as a run makes it, told to its payer. */
export function bill(w: World, name: string, lines: [string, string | null, number][], due: string, way: "debit" | "transfer" = "debit"): Row {
  const p = person(w, name);
  const total = lines.reduce((n, [, , amount]) => n + amount, 0);
  const n = w.read(ADMINIUM, "fee_runs").length + 1;
  const run = make(w, "fee_runs", { title: `Fees 2027, ${n}`, term: "2027", due_on: due, file_from: due, file_until: due, payers_wanted: 1, wanted: total }, { fee_run_parts: [{ part_no: 1 }] });
  const part = oneOf(w, "fee_run_parts", { run_id: run["id"] });
  const made = make(w, "bills", { part_id: part["id"], payer_id: p["id"], way, due_on: due }, { dues: lines.map(([text, whose, amount]) => ({ text, amount, kind: "fee", ...(whose === null ? {} : { member_id: memberOf(w, whose)["id"] }) })) });
  for (const patch of [{ state: "checked" }, { looked: 1 }, { state: "announced" }]) w.update(ADMINIUM, "fee_runs", String(run["id"]), patch);
  const asked = w.update(ADMINIUM, "bills", String(made["id"]), { state: "announced" });
  return asked;
}
const FAMILY: [string, string | null, number][] = [["Family 2027", "Selin Brandt", 204], ["Gymnastics", "Mila Brandt", 24], ["Swimming", "Emil Brandt", 36]];
export function owing(w: World, due = "2027-03-26"): Row {
  club(w);
  mandate(w, "Selin Brandt");
  return bill(w, "Selin Brandt", FAMILY, due);
}
export function inFile(w: World): Row {
  const b = owing(w, "2027-03-05");
  const file = make(w, "debit_files", { bank_ref: "TSV-2027-9", due_on: "2027-03-05" });
  make(w, "debit_lines", { file_id: file["id"], bill_id: b["id"], mandate_id: b["mandate_id"], attempt: 1, end_to_end: "TSV-1-1" });
  return b;
}
export function cameBack(w: World): Row {
  const b = inFile(w);
  const line = oneOf(w, "debit_lines", { bill_id: b["id"] });
  w.update(ADMINIUM, "debit_lines", String(line["id"]), { state: "booked" });
  w.update(ADMINIUM, "debit_lines", String(line["id"]), { state: "returned", reason: "AM04", returned_on: "2027-03-01" });
  return b;
}
export function paid(w: World): Row {
  const b = owing(w);
  make(w, "payments", { bill_id: b["id"], amount: 264, method: "bank", paid_on: "2027-02-20", paid_at: "2027-02-20T09:00:00.000Z" });
  return b;
}
export function byTransfer(w: World): Row {
  club(w);
  return bill(w, "Selin Brandt", FAMILY, "2027-03-26", "transfer");
}
export function helping(w: World): void {
  const kids = oneOf(w, "duties", { title: "Bake cakes" });
  make(w, "duty_people", { duty_id: kids["id"], person_id: person(w, "Jonas Brandt")["id"], member_id: memberOf(w, "Jonas Brandt")["id"], state: "coming" });
}
/** What the made-up club has of these is out of the way, so that a page shows what is made here. */
const without = (w: World, ...tables: string[]): void => tables.forEach((t) => w.rows.set(t, []));
export function duties(w: World): void {
  without(w, "duty_people", "duties");
  make(w, "duties", { title: "Bake cakes", day: "2027-03-13", people_wanted: 6, open: true });
  make(w, "duties", { title: "Run the grill", day: "2027-03-13", starts_at: "2027-03-13T10:00:00.000Z", ends_at: "2027-03-13T13:00:00.000Z", place: "Ahornfeld ground", people_wanted: 2, open: true });
  make(w, "duties", { title: "Mark the pitch", day: "2027-03-20", starts_at: "2027-03-20T08:00:00.000Z", ends_at: "2027-03-20T10:00:00.000Z", people_wanted: 1, open: true });
}
export function hours(w: World): void {
  without(w, "hours");
  // Two of ten hours are done; the children owe none.
  for (const [who, open] of [["Selin Brandt", 480], ["Mila Brandt", 0], ["Emil Brandt", 0]] as const) w.update(ADMINIUM, "members", String(memberOf(w, who)["id"]), { hours_open: open });
  const put = (who: string, what: string, day: string, minutes: number, state: string) => make(w, "hours", { person_id: person(w, who)["id"], member_id: memberOf(w, who)["id"], season: "2027", day, minutes, what, state });
  put("Selin Brandt", "Cleaned the hall", "2027-02-13", 120, "confirmed");
  put("Selin Brandt", "Drove the team to Birkenau", "2027-02-20", 90, "noted");
  put("Selin Brandt", "Watched the match", "2027-02-21", 60, "refused");
}
export function meeting(w: World, more: Row = {}): Row {
  const made = make(w, "meetings", { title: "General meeting 2027", starts_at: "2027-03-19T18:00:00.000Z", place: "Club house, big room", way: "both", how_to_join: "Open https://meet.example.com/tsv and type your name.\nThe room opens at 18:45." }, {
    agenda_items: [
      { position: 1, title: "Report of the board", text: "Petra Winkler tells what 2026 was like.", kind: "report" },
      { position: 2, title: "The books of 2026", text: "Murat Aydin shows what came in and what went out. The auditors say what they found.", kind: "report" },
      { position: 3, title: "Fees from 2028", text: "The board asks for 8.50 instead of 8.00 a month for adults.", kind: "decision" },
      { position: 4, title: "A new treasurer", text: "Murat Aydin stops after nine years.", kind: "election" },
      { position: 5, title: "Change of the statutes, § 8", text: "Today:\n> The board has four people.\nNew:\n> The board has five people.", kind: "statutes", question: "Shall § 8 be changed?", needs: "three_quarters" },
    ],
  });
  for (const [who, vote] of [["Selin Brandt", true], ["Mila Brandt", false], ["Emil Brandt", false]] as const) make(w, "meeting_people", { meeting_id: made["id"], member_id: memberOf(w, who)["id"], person_id: person(w, who)["id"], invited_how: "mail", invited_on: "2027-03-01", has_vote: vote });
  return w.update(ADMINIUM, "meetings", String(made["id"]), { state: "invited", settings_id: "1", ...more });
}
export function papers(w: World): void {
  make(w, "proofs", { member_id: memberOf(w, "Selin Brandt")["id"], what: "student", valid_until: "2027-09-30", remind_on: "2027-08-30" });
  make(w, "proofs", { member_id: memberOf(w, "Mila Brandt")["id"], what: "other", valid_until: "2027-02-10", remind_on: "2027-01-10" });
  const from = person(w, "Selin Brandt")["id"];
  const a = make(w, "donations", { person_id: from, day: "2027-01-20", amount: 50, purpose: "New mats" });
  const b = make(w, "donations", { person_id: from, day: "2027-02-12", amount: 25 });
  const r = make(w, "receipts", { person_id: from, name: "Selin Brandt", address: "Lindenweg 4, 99999 Ahornfeld", form: "letter" }, { receipt_lines: [{ donation_id: a["id"] }, { donation_id: b["id"] }] });
  w.update(ADMINIUM, "receipts", String(r["id"]), { state: "issued" });
}
/** Another family, whose two children are in one group. */
export function twoInOneGroup(w: World): void {
  without(w, "attendance");
  for (const child of ["Zofia Nowak", "Jan Nowak"]) w.update(ADMINIUM, "guardian_links", String(make(w, "guardian_links", { guardian_id: person(w, "Agnieszka Nowak")["id"], person_id: person(w, child)["id"] })["id"]), { state: "active" });
}
/** A child on a link that nobody has checked yet. */
export function waiting(w: World): void {
  make(w, "guardian_links", { guardian_id: person(w, "Agnieszka Nowak")["id"], person_id: person(w, "Zofia Nowak")["id"] });
}
/** Zofia came of age two weeks ago, and both parents still see her page. */
export function ofAge(w: World): void {
  twoInOneGroup(w);
  const zofia = person(w, "Zofia Nowak");
  make(w, "guardian_links", { guardian_id: person(w, "Piotr Nowak")["id"], person_id: zofia["id"] });
  w.update(ADMINIUM, "guardian_links", String(oneOf(w, "guardian_links", { guardian_id: person(w, "Piotr Nowak")["id"] })["id"]), { state: "active" });
  w.update(ADMINIUM, "people", String(zofia["id"]), { born_on: "2009-02-14", sign_in_email: "zofia@example.com" });
}
