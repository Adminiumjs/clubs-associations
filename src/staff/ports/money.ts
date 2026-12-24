/**
 * Fees and the bank: what a run would bill, saving it in parts, telling it, the bank's file and what came back. The sums are
 * `src/fees`, the file is `src/sepa`; here they meet the rows. Its screens read and save through here.
 */
import { byId, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { fromCents, goOn, inParts, toCents, workOut, type Answers, type Bill, type FeeInput, type FeeResult, type FeeRule, type HouseholdPerson, type Part, type Run } from "../../fees/index.ts";
import { centsOf, endToEnd, fileDays, inFiles, messageId, statementText, write, writeFile, type WrittenFile } from "../../sepa/index.ts";
import { newKey, today, type StaffPort } from "../port.ts";

const cents = (v: unknown): number => (v === null || v === undefined || v === "" ? 0 : (centsOf(Number(v).toFixed(2)) ?? 0));
const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const id = (v: unknown): string => String(v);

/** The fee sheet as the sums want it. */
export async function sheetOf(port: StaffPort): Promise<FeeRule[]> {
  const [rules, bands] = await Promise.all([port.rows("fee_rules", { order: "position.asc" }), port.rows("fee_bands")]);
  return rules.map((r) => ({
    id: id(r["id"]), code: id(r["code"]), name: id(r["name"]), for: r["for_what"] as FeeRule["for"], replaces: str(r["replaces_code"]), departmentId: idOf(r["department_id"]), kindId: idOf(r["kind_id"]), every: r["every"] as FeeRule["every"],
    amount: cents(r["amount"]), minutesOwed: num(r["minutes_owed"]), partYear: r["part_year"] as FeeRule["partYear"], ageOn: r["age_on"] as FeeRule["ageOn"], from: day(r["from_on"])!, to: day(r["to_on"]), position: num(r["position"]),
    bands: bands.filter((b) => b["rule_id"] === r["id"]).map((b) => ({
      ageFrom: num(b["age_from"]), ageTo: num(b["age_to"]), withProof: str(b["with_proof"]) as "student" | null, peopleFrom: num(b["people_from"]), peopleTo: num(b["people_to"]), adultsFrom: num(b["adults_from"]), adultsTo: num(b["adults_to"]),
      childrenFrom: num(b["children_from"]), childrenTo: num(b["children_to"]), amount: cents(b["amount"]),
    })),
  }));
}
/** Everything a run is worked out from, read once. */
export async function feeInput(port: StaffPort, run: Run, answers?: Answers): Promise<FeeInput> {
  const read = (table: string) => port.rows(table);
  const [settings, sheet, kinds, people, members, departments, households, householdPeople, proofs, exceptions, hours, dues, mandates] = await Promise.all([
    read("settings"), sheetOf(port), read("member_kinds"), read("people"), read("members"), read("department_members"), read("households"), read("household_people"), read("proofs"), read("fee_exceptions"), port.has("hours") ? read("hours") : [], read("dues"), read("mandates"),
  ]);
  const rules = byId((await read("fee_rules")));
  const codeOf = (rule: unknown) => (idOf(rule) === null ? null : str(rules.get(id(rule))?.["code"]));
  const mandateOf = byId(mandates);
  // A bill's correction belongs to the line of the same fee; a line that was cancelled has let go of its key.
  return {
    club: { yearStartsMonth: num(settings[0]?.["year_starts_month"]) ?? 1, joiningFrom: day(settings[0]?.["joining_from"]) },
    sheet,
    kinds: kinds.map((k) => ({ id: id(k["id"]), pays: yes(k["pays"]) })),
    people: people.map((p) => ({ id: id(p["id"]), bornOn: day(p["born_on"]) })),
    members: members.filter((m) => !["struck", "excluded", "died"].includes(id(m["state"]))).map((m) => ({ id: id(m["id"]), personId: id(m["person_id"]), kindId: id(m["kind_id"]), payerId: idOf(m["payer_id"]), joinedOn: day(m["joined_on"])!, leavesOn: day(m["leaves_on"]) })),
    departments: departments.map((d) => ({ memberId: id(d["member_id"]), departmentId: id(d["department_id"]), from: day(d["from_on"])!, to: day(d["to_on"]) })),
    households: households.map((h) => ({ id: id(h["id"]), payerId: idOf(h["payer_id"]), priceCode: codeOf(h["price_rule_id"]), priceReason: str(h["price_reason"]), priceUntil: day(h["price_until"]) })),
    householdPeople: householdPeople.map((h) => ({ householdId: id(h["household_id"]), personId: id(h["person_id"]), as: h["as_what"] as HouseholdPerson["as"], to: day(h["to_on"]) })),
    proofs: proofs.map((p) => ({ memberId: id(p["member_id"]), what: p["what"] as "student", validUntil: day(p["valid_until"])! })),
    exceptions: exceptions.map((e) => ({ id: id(e["id"]), memberId: id(e["member_id"]), code: codeOf(e["rule_id"]), term: str(e["term"]), until: day(e["until"]), amount: e["amount"] === null ? null : cents(e["amount"]), reason: id(e["reason"]) })),
    hours: hours.filter((h) => h["state"] === "confirmed").map((h) => ({ memberId: id(h["member_id"]), day: day(h["day"])!, minutes: num(h["minutes"]) ?? 0, departmentId: idOf(h["department_id"]) })),
    charges: dues.filter((d) => str(d["charge_key"]) !== null).map((d) => ({ key: id(d["charge_key"]), amount: cents(d["amount"]), runId: idOf(d["run_id"]), payerId: idOf(d["payer_id"]) })),
    payers: people.map((p) => ({ personId: id(p["id"]), email: str(p["email"]) !== null, noMail: str(p["no_mail_reason"]), mandate: idOf(p["mandate_id"]) === null ? null : { lapsesOn: day(mandateOf.get(id(p["mandate_id"]))?.["lapses_on"]) } })),
    run,
    ...(answers === undefined ? {} : { answers }),
  };
}
/** What the run would bill. Nothing is kept: it is worked out anew each time it is looked at. */
export const preview = async (port: StaffPort, run: Run, answers?: Answers): Promise<FeeResult> => workOut(await feeInput(port, run, answers));

/** Rows a part: a hundred take Adminium some six seconds, well inside what a page waits for. */
const PART = { rows: 100 };
export interface RunDays { title: string; term: string; dueOn: string }
/** Rows of a run that is being saved: its bills with their lines, as one part holds them. */
const billsOf = (part: Part, dueOn: string, nameOf: (bill: Bill, at: number) => string) =>
  part.bills.map((bill) => ({
    payer_id: bill.payerId, way: bill.way, due_on: dueOn,
    children: { dues: bill.lines.map((line, i) => ({ member_id: line.memberId, rule_id: line.ruleId, charge_key: line.key, kind: line.kind, text: nameOf(bill, i), amount: fromCents(line.amount) })) },
  }));
/**
 * Saves a run, part after part. Each part carries its own key, so one that is sent again after a lost answer is the same part;
 * `onPart` hears what is in by now. Closed in the middle, `finishRun` goes on where it stopped.
 */
export async function saveRun(port: StaffPort, days: RunDays, result: FeeResult, onPart?: (saved: number, of: number) => void): Promise<Row> {
  const file = fileDays(days.dueOn);
  const run = await port.save("fee_runs", { title: days.title, term: days.term, due_on: days.dueOn, file_from: file.from, file_until: file.until, file_last_call: file.lastCall, payers_wanted: result.totals.payers, wanted: fromCents(result.totals.total) });
  await saveParts(port, run, inParts(id(run["id"]), result.bills, PART), result, onPart);
  return (await port.row("fee_runs", id(run["id"])))!;
}
async function saveParts(port: StaffPort, run: Row, parts: readonly Part[], result: FeeResult, onPart?: (saved: number, of: number) => void, before = 0): Promise<void> {
  const names = new Map((await port.rows("fee_rules")).map((r) => [id(r["id"]), id(r["name"])]));
  let saved = before;
  for (const part of parts) {
    // Adminium takes no key under 22 letters, and the sums do not know that.
    const bills = billsOf(part, day(run["due_on"])!, (bill, i) => names.get(bill.lines[i]!.ruleId)!);
    await port.save("fee_run_parts", { run_id: run["id"], part_no: part.no }, { children: { bills }, clientKey: `fee-run-part-${part.key}` });
    saved += part.bills.length;
    onPart?.(saved, result.bills.length);
  }
}
/** Goes on with a run that stopped halfway: true once it is whole, false when something has changed since and it has to be thrown away. */
export async function finishRun(port: StaffPort, run: Row, result: FeeResult, onPart?: (saved: number, of: number) => void): Promise<boolean> {
  const where = [{ column: "run_id", op: "eq" as const, value: run["id"] }];
  const [bills, parts] = await Promise.all([port.rows("bills", { where }), port.rows("fee_run_parts", { where })]);
  const next = goOn({ id: id(run["id"]), payersWanted: num(run["payers_wanted"]) ?? 0, wanted: cents(run["wanted"]) }, result.bills, bills.map((b) => ({ payerId: id(b["payer_id"]), total: cents(b["total"]) })), Math.max(0, ...parts.map((p) => num(p["part_no"]) ?? 0)), PART);
  if (next.state === "start_again") return false;
  await saveParts(port, run, next.parts, result, onPart, bills.length);
  return true;
}
/** Throws away a run nobody was told of, with its bills. */
export async function dropRun(port: StaffPort, run: string): Promise<void> {
  const where = [{ column: "run_id", op: "eq" as const, value: run }];
  for (const table of ["dues", "bills", "fee_run_parts"]) for (const row of await port.rows(table, { where })) await port.remove(table, id(row["id"]));
  await port.remove("fee_runs", run);
}
/** Ready for the second look: Adminium takes the word only when count and sum are the ones expected. */
export const readyForLook = (port: StaffPort, run: string): Promise<Row> => port.update("fee_runs", run, { state: "checked" });
/** "Yes, announce": one press by somebody who did not make the run. The run first, then its bills; pressed again it goes on. */
export async function announce(port: StaffPort, run: string, onPart?: (done: number, of: number) => void): Promise<void> {
  const row = (await port.row("fee_runs", run))!;
  if (row["state"] === "checked") await port.update("fee_runs", run, { looked: 1, state: "announced" });
  const open = await port.rows("bills", { where: [{ column: "run_id", op: "eq", value: run }, { column: "state", op: "eq", value: "draft" }] });
  await port.updateMany("bills", open.map((b) => id(b["id"])), { state: "announced" }, { from: { state: "draft" }, ...(onPart === undefined ? {} : { onPart }) });
}

/** The bills a bank file for this day would take: announced, by debit, with something open, told in time, on a mandate that is good. */
export async function openForFile(port: StaffPort, dueOn: string): Promise<Row[]> {
  const bills = await port.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }, { column: "state", op: "eq", value: "announced" }] });
  return bills.filter((b) => yes(b["can_pay"]) && idOf(b["mandate_id"]) !== null && day(b["due_on"])! <= dueOn);
}
/** Freezes the bills into files of at most a thousand. The numbers of the members stand in the text of each debit. */
export async function makeFiles(port: StaffPort, dueOn: string, bills: readonly Row[], options: { run?: string; install?: string; lead: string }): Promise<Row[]> {
  const under = (await port.rows("dues", { where: [{ column: "bill_id", op: "in", value: bills.map((b) => b["id"]) }] })).filter((d) => idOf(d["member_id"]) !== null);
  const numbers = new Map((await port.rows("members", { where: [{ column: "id", op: "in", value: [...new Set(under.map((d) => d["member_id"]))] }] })).map((m) => [id(m["id"]), id(m["number_seq"])]));
  const files: Row[] = [];
  const last = num((await port.rows("debit_files", { order: "id.desc", limit: 1 }))[0]?.["number_seq"]) ?? 0;
  for (const [i, part] of inFiles(bills).entries()) {
    const lines = part.map((b) => {
      const tried = (num(b["tries"]) ?? 0) + 1;
      const mine = [...new Set(under.filter((d) => d["bill_id"] === b["id"]).map((d) => numbers.get(id(d["member_id"]))!))];
      return { bill_id: b["id"], attempt: tried, mandate_id: b["mandate_id"], end_to_end: endToEnd(id(b["id"]), tried), text: statementText(options.lead, mine) };
    });
    files.push(await port.save("debit_files", { message_id: messageId(options.install ?? "1", last + i + 1), due_on: dueOn, ...(options.run === undefined ? {} : { run_id: options.run }) }, { children: { debit_lines: lines }, clientKey: newKey() }));
  }
  return files;
}
/** The file for the bank, always from the rows as they stand: written again another day it is the same to the last letter. */
export async function textOf(port: StaffPort, file: string): Promise<WrittenFile> {
  const row = (await port.row("debit_files", file))!;
  const lines = await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file }] });
  return writeFile({
    messageId: id(row["message_id"]), madeAt: id(row["created_at"]), dueOn: day(row["due_on"])!, creditorName: write(id(row["creditor_name"]), 70).text, creditorIban: id(row["creditor_iban"]), creditorId: id(row["creditor_id"]),
    lines: lines.map((l) => ({ endToEnd: id(l["end_to_end"]), cents: cents(l["amount"]), mandateRef: id(l["mandate_ref"]), signedOn: day(l["signed_on"])!, holder: write(id(l["holder"]), 70).text, iban: id(l["iban"]), text: write(str(l["text"]) ?? "-", 140).text })),
  }, { count: num(row["count"]) ?? 0, totalCents: cents(row["total"]) });
}
/** The file is with the bank: from now on nothing in it moves. Its fingerprint tells a later copy from another file. */
export const uploaded = (port: StaffPort, file: string, fingerprint: string): Promise<Row> => port.update("debit_files", file, { fingerprint, state: "sent" });
/** The bank credited the file. Whatever was missing from its sum is refused first; the rest is booked. */
export async function booked(port: StaffPort, file: string, refused: readonly string[] = [], on?: string): Promise<Row> {
  const lines = await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file }, { column: "state", op: "eq", value: "sent" }] });
  const out = lines.filter((l) => refused.includes(id(l["id"]))).map((l) => id(l["id"]));
  if (out.length > 0) await port.updateMany("debit_lines", out, { state: "refused", returned_on: on ?? today(port) }, { from: { state: "sent" } });
  await port.updateMany("debit_lines", lines.map((l) => id(l["id"])).filter((x) => !out.includes(x)), { state: "booked" }, { from: { state: "sent" } });
  return port.update("debit_files", file, { state: "booked" });
}
/** Money the bank took back, with its reason. */
export const cameBack = (port: StaffPort, line: string, reason: string, on: string, charge?: number): Promise<Row> => port.update("debit_lines", line, { state: "returned", reason, returned_on: on, ...(charge === undefined ? {} : { bank_charge: fromCents(charge) }) });
/** Money that came in some other way, on the bill it is for. `sum` as somebody typed it. */
export const pay = (port: StaffPort, bill: string, sum: string, method: "bank" | "till", account: string, clientKey: string): Promise<Row> =>
  port.save("payments", { bill_id: bill, amount: fromCents(toCents(sum)), method, paid_at: new Date(port.now()).toISOString(), account_id: account }, { clientKey });
