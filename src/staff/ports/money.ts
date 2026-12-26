/**
 * Fees and the bank: what a run would bill, saving it in parts, telling it, the bank's file and what came back. The sums are
 * `src/fees`, the file is `src/sepa`; here they meet the rows. Its screens read and save through here.
 */
import { byId, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { chargeKey, checkSheet, fromCents, goOn, inParts, nextSheet, readChargeKey, spanOf, textsOf, toCents, workOut, type Answers, type Bill, type Charge, type FeeInput, type FeeResult, type FeeRule, type HouseholdPerson, type Line, type Part, type Raise, type Run, type SheetProblem } from "../../fees/index.ts";
import { addDays, centsOf, checkIban, endToEnd, fileDays, inFiles, messageId, sha256, statementText, write, writeFile, type WrittenFile } from "../../sepa/index.ts";
import { dayAt, refusalOf, today, type StaffPort } from "../port.ts";
import { accountOfRefund, clubAccounts } from "./accounts.ts";
import { needAgain } from "./office.ts";

export const cents = (v: unknown): number => (v === null || v === undefined || v === "" ? 0 : (centsOf(Number(v).toFixed(2)) ?? 0));
export const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const id = (v: unknown): string => String(v);
/** A key for a press that is the same press whenever it is made of the same things: sent again, even from another window, it finds the first one's row. */
export const keyOf = (what: string, ...of: readonly unknown[]): string => `${what}-${sha256(JSON.stringify(of)).slice(0, 40)}`;

/** The fee sheet as the sums want it. */
export async function sheetOf(port: StaffPort): Promise<FeeRule[]> {
  const [rules, bands] = await Promise.all([port.rows("fee_rules", { order: "position.asc" }), port.rows("fee_bands")]);
  return rules.map((r) => ({
    id: id(r["id"]), code: id(r["code"]), name: id(r["name"]), for: r["for_what"] as FeeRule["for"], replaces: str(r["replaces_code"]), departmentId: idOf(r["department_id"]), kindId: idOf(r["kind_id"]), every: r["every"] as FeeRule["every"],
    amount: cents(r["amount"]), minutesOwed: num(r["minutes_owed"]), partYear: r["part_year"] as FeeRule["partYear"], ageOn: r["age_on"] as FeeRule["ageOn"], from: day(r["from_on"])!, to: day(r["to_on"]), position: num(r["position"]),
    bands: bands.filter((b) => b["rule_id"] === r["id"]).map((b) => ({
      ageFrom: num(b["age_from"]), ageTo: num(b["age_to"]), withProof: str(b["with_proof"]) as "student" | null, name: str(b["name"]), peopleFrom: num(b["people_from"]), peopleTo: num(b["people_to"]), adultsFrom: num(b["adults_from"]), adultsTo: num(b["adults_to"]),
      childrenFrom: num(b["children_from"]), childrenTo: num(b["children_to"]), amount: cents(b["amount"]),
    })),
  }));
}
/** The kinds of line a run makes; a reminder or a returned debit is none of them. */
const BILLED = ["fee", "joining", "hours"];
/** The same time a year before: `2027-H1` → `2026-H1`. */
const yearBefore = (term: string): string => term.replace(/^\d{4}/, (y) => String(Number(y) - 1));
/** What each payer was billed for the same time a year ago, or in the last run there was; nothing in the first year. */
async function lastBills(port: StaffPort, run: Run, dues: readonly Row[]): Promise<Map<string, number> | undefined> {
  const told = (await port.rows("fee_runs", { where: [{ column: "state", op: "in", value: ["announced", "closed"] }], order: "due_on.desc" })).filter((r) => idOf(r["import_id"]) === null && id(r["id"]) !== run.id && r["term"] !== run.term && day(r["due_on"])! < run.dueOn);
  const term = told.some((r) => r["term"] === yearBefore(run.term)) ? yearBefore(run.term) : str(told[0]?.["term"]);
  const runs = told.filter((r) => r["term"] === term).map((r) => id(r["id"]));
  if (runs.length === 0) return undefined;
  const off = new Set((await port.rows("bills", { where: [{ column: "run_id", op: "in", value: runs }, { column: "state", op: "eq", value: "cancelled" }] })).map((b) => id(b["id"])));
  const last = new Map<string, number>();
  for (const d of dues) {
    const payer = idOf(d["payer_id"]);
    if (payer === null || !runs.includes(id(d["run_id"])) || off.has(id(d["bill_id"])) || ![...BILLED, "correction"].includes(id(d["kind"]))) continue;
    last.set(payer, (last.get(payer) ?? 0) + cents(d["amount"]));
  }
  return last;
}
/** Whose line it is says its row: the key of a sample's line names a member of the sample's own list. */
export function chargeOf(due: Row): string {
  const [key, member] = [readChargeKey(id(due["charge_key"])), idOf(due["member_id"])];
  return key === null || member === null ? id(due["charge_key"]) : chargeKey(member, key.code, key.term);
}
/** The lines that hold their key, each with what was put right on the same bill for the same member and fee. */
function chargesOf(dues: readonly Row[]): Charge[] {
  const place = (d: Row) => [d["bill_id"], d["member_id"], d["rule_id"]].map(String).join("/");
  const right = new Map<string, number>();
  for (const d of dues) if (d["kind"] === "correction") right.set(place(d), (right.get(place(d)) ?? 0) + cents(d["amount"]));
  return dues.filter((d) => str(d["charge_key"]) !== null).map((d) => {
    const corrected = right.get(place(d)) ?? 0;
    right.delete(place(d));
    return { key: chargeOf(d), amount: cents(d["amount"]), corrected, runId: idOf(d["run_id"]), payerId: idOf(d["payer_id"]) };
  });
}
/** The lines of bills that were cancelled: nobody owes them, whether their keys are free yet or not. */
async function linesOff(port: StaffPort, dues: readonly Row[]): Promise<{ lines: Set<string>; held: Row[] }> {
  const off = new Set((await port.rows("bills", { where: [{ column: "state", op: "eq", value: "cancelled" }] })).map((b) => id(b["id"])));
  const lines = dues.filter((d) => off.has(id(d["bill_id"])));
  return { lines: new Set(lines.map((d) => id(d["id"]))), held: lines.filter((d) => str(d["charge_key"]) !== null) };
}
/** A cancelling that broke off between the bill and its lines is finished here, before the same fees are saved anew. */
async function freeKeys(port: StaffPort): Promise<void> {
  const dues = await port.rows("dues", { where: [{ column: "charge_key", op: "not_null" }] });
  for (const d of (await linesOff(port, dues)).held) await port.update("dues", id(d["id"]), { charge_key: null });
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
  const good = (p: Row): Row | null => {
    const mandate = mandateOf.get(id(p["mandate_id"]));
    return mandate?.["state"] === "active" ? mandate : null;
  };
  const [last, off] = await Promise.all([lastBills(port, run, dues), linesOff(port, dues)]);
  return {
    club: { yearStartsMonth: num(settings[0]?.["year_starts_month"]) ?? 1, joiningFrom: day(settings[0]?.["joining_from"]) },
    sheet,
    kinds: kinds.map((k) => ({ id: id(k["id"]), pays: yes(k["pays"]) })),
    people: people.map((p) => ({ id: id(p["id"]), bornOn: day(p["born_on"]) })),
    // Whoever was struck off or excluded owes the months before, as somebody who left does. Nobody writes a bill to the dead: the run names them.
    members: members.filter((m) => m["state"] !== "died").map((m) => ({ id: id(m["id"]), personId: id(m["person_id"]), kindId: id(m["kind_id"]), payerId: idOf(m["payer_id"]), joinedOn: day(m["joined_on"])!, leavesOn: day(m["leaves_on"]) })),
    departments: departments.map((d) => ({ memberId: id(d["member_id"]), departmentId: id(d["department_id"]), from: day(d["from_on"])!, to: day(d["to_on"]) })),
    households: households.map((h) => ({ id: id(h["id"]), payerId: idOf(h["payer_id"]), priceCode: codeOf(h["price_rule_id"]), priceReason: str(h["price_reason"]), priceUntil: day(h["price_until"]) })),
    householdPeople: householdPeople.map((h) => ({ householdId: id(h["household_id"]), personId: id(h["person_id"]), as: h["as_what"] as HouseholdPerson["as"], to: day(h["to_on"]) })),
    proofs: proofs.map((p) => ({ memberId: id(p["member_id"]), what: p["what"] as "student", validUntil: day(p["valid_until"])! })),
    exceptions: exceptions.map((e) => ({ id: id(e["id"]), memberId: id(e["member_id"]), code: codeOf(e["rule_id"]), term: str(e["term"]), until: day(e["until"]), amount: e["amount"] === null ? null : cents(e["amount"]), reason: id(e["reason"]) })),
    hours: hours.filter((h) => h["state"] === "confirmed").map((h) => ({ memberId: id(h["member_id"]), day: day(h["day"])!, minutes: num(h["minutes"]) ?? 0, departmentId: idOf(h["department_id"]) })),
    died: members.filter((m) => m["state"] === "died").map((m) => ({ memberId: id(m["id"]), day: day(m["leaves_on"]) })),
    charges: chargesOf(dues.filter((d) => !off.lines.has(id(d["id"])))),
    payers: people.map((p) => ({ personId: id(p["id"]), email: str(p["email"]) !== null, noMail: str(p["no_mail_reason"]), mandate: good(p) === null ? null : { lapsesOn: day(good(p)!["lapses_on"]) } })),
    run,
    ...(last === undefined ? {} : { last }),
    ...(answers === undefined ? {} : { answers }),
  };
}
/** What the run would bill. Nothing is kept: it is worked out anew each time it is looked at. */
export const preview = async (port: StaffPort, run: Run, answers?: Answers): Promise<FeeResult> => workOut(await feeInput(port, run, answers));

/** Rows a part: a hundred take Adminium some six seconds, well inside what a page waits for. */
const PART = { rows: 100 };
export interface RunDays { title: string; term: string; dueOn: string; /** What was answered: kept with the run, so that it goes on with the same bills on any device. */ answers?: Answers }
/** Rows of a run that is being saved: its bills with their lines, as one part holds them. */
const billsOf = (part: Part, dueOn: string, nameOf: (bill: Bill, at: number) => string) =>
  part.bills.map((bill) => ({
    payer_id: bill.payerId, way: bill.way, due_on: dueOn,
    children: { dues: bill.lines.map((line, i) => ({ member_id: line.memberId, rule_id: line.ruleId, charge_key: line.key, kind: line.kind, text: nameOf(bill, i), amount: fromCents(line.amount) })) },
  }));
async function lineTexts(port: StaffPort, result: FeeResult): Promise<(line: Line) => string> {
  const [rules, people] = await Promise.all([port.rows("fee_rules"), port.rows("people", { where: [{ column: "id", op: "in", value: [...new Set(result.bills.flatMap((b) => b.lines.map((l) => l.personId)))] }] })]);
  const fee = new Map(rules.map((r) => [id(r["id"]), id(r["name"])]));
  const first = new Map(people.map((p) => [id(p["id"]), str(p["first_name"]) ?? str(p["name"]) ?? ""]));
  return textsOf(result, (rule) => fee.get(rule) ?? "", (person) => first.get(person) ?? "");
}
/** How many bills each save of this run will hold: what the page draws while it saves. */
export const partSizes = (result: FeeResult): number[] => inParts("run", result.bills, PART).map((p) => p.bills.length);
/**
 * Saves a run, part after part. Each part carries its own key, so one that is sent again after a lost answer is the same part;
 * `onPart` hears what is in by now. Closed in the middle, `finishRun` goes on where it stopped.
 */
export async function saveRun(port: StaffPort, days: RunDays, result: FeeResult, onPart?: (saved: number, of: number) => void): Promise<Row> {
  const file = fileDays(days.dueOn);
  const run = await port.save("fee_runs", { title: days.title, term: days.term, due_on: days.dueOn, file_from: file.from, file_until: file.until, file_last_call: file.lastCall, payers_wanted: result.totals.payers, wanted: fromCents(result.totals.total), ...(days.answers === undefined ? {} : { answers: days.answers }) });
  await saveParts(port, run, inParts(id(run["id"]), result.bills, PART), result, onPart);
  return (await port.row("fee_runs", id(run["id"])))!;
}
async function saveParts(port: StaffPort, run: Row, parts: readonly Part[], result: FeeResult, onPart?: (saved: number, of: number) => void, before = 0): Promise<void> {
  await freeKeys(port);
  const texts = await lineTexts(port, result);
  // Whoever gets a bill has to be reached, for as long as it is kept.
  await needAgain(port, ...parts.flatMap((p) => p.bills.map((b) => b.payerId)));
  let saved = before;
  for (const part of parts) {
    // Adminium takes no key under 22 letters, and the sums do not know that.
    const bills = billsOf(part, day(run["due_on"])!, (bill, i) => texts(bill.lines[i]!));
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
/** What was answered before a run was saved, as it stands on the run. */
export const answersOf = (run: Row): Partial<Answers> & { seen?: string[] } => {
  const said = run["answers"];
  return ((typeof said === "string" && said !== "" ? JSON.parse(said) : said) ?? {}) as Answers;
};
/** The row of somebody who signs in here and is asked to look: made the first time, found ever after. */
async function lookerOf(port: StaffPort, user: string): Promise<unknown> {
  const there = async () => (await port.rows("lookers", { where: [{ column: "user_id", op: "eq", value: user }], limit: 1 }))[0]?.["id"];
  const found = await there();
  if (found !== undefined) return found;
  try {
    return (await port.save("lookers", { user_id: user }))["id"];
  } catch (error) {
    // Somebody else asked them a moment earlier.
    const now = await there();
    if (now === undefined) throw error;
    return now;
  }
}
/**
 * Ready for the second look: Adminium takes the word only when count and sum are the ones expected. Whoever is named gets a
 * mail; nobody named, and everybody who may look finds it by themselves.
 */
export async function readyForLook(port: StaffPort, run: string, user: string | null = null): Promise<Row> {
  const who = user === null ? { asked_id: null, asked_at: null } : { asked_id: await lookerOf(port, user), asked_at: new Date(port.now()).toISOString() };
  return port.update("fee_runs", run, { state: "checked", sent_back_note: null, ...who });
}
/** One more mail to whoever was asked, or the first to somebody else. */
export const askAgain = async (port: StaffPort, run: string, user: string): Promise<Row> => port.update("fee_runs", run, { asked_id: await lookerOf(port, user), asked_at: new Date(port.now()).toISOString() });
/** Not told yet: the run goes back to whoever made it, to be changed or thrown away; from the second person with a word about what is wrong. */
export const takeBack = (port: StaffPort, run: string, note?: string): Promise<Row> => port.update("fee_runs", run, { state: "writing", ...(note === undefined ? {} : { sent_back_note: note }) }, { state: "checked" });
/** How long it waits between two looks at the rows of a part whose answer never came, in milliseconds. */
const LOOKS: readonly number[] = [2_000, 5_000, 10_000, 15_000, 30_000];
export type OnPart = (done: number, of: number) => void;
interface Slowly { onPart?: OnPart | undefined; looks?: readonly number[] | undefined }
const wait = (ms: number): Promise<unknown> => (ms > 0 ? new Promise((done) => setTimeout(done, ms)) : Promise.resolve());
/**
 * Changes many rows, to the last of them. On a slow evening the answer to a part stays out while Adminium still works on it:
 * then `still` is asked which rows are as they were until that part has moved, and it goes on with those. Where nothing moves
 * any more, the error comes as it came, and a second press goes on.
 */
async function changeAll(ids: readonly string[], change: (ids: readonly string[], onPart: OnPart) => Promise<void>, still: (ids: readonly string[]) => Promise<string[]>, { onPart, looks = LOOKS }: Slowly): Promise<void> {
  let left = ids;
  while (left.length > 0) {
    const [before, all] = [ids.length - left.length, left];
    let answered = 0;
    try {
      return await change(all, (done) => { answered = done; onPart?.(before + done, ids.length); });
    } catch (error) {
      let deaf = 0;
      for (const pause of refusalOf(error) === null ? looks : [0]) {
        await wait(pause);
        const found = await still(all).catch(() => null);
        // No line at all: nobody is helped by waiting a minute for that.
        if (found === null && ++deaf === 2) break;
        if (found !== null) [left, deaf] = [found, 0];
        if (left.length < all.length - answered) break;
      }
      if (left.length >= all.length) throw error;
    }
  }
}
/** Takes many rows from one state to the next. */
const moveAll = (port: StaffPort, table: string, ids: readonly string[], patch: Row, from: string, slowly: Slowly = {}): Promise<void> =>
  changeAll(ids, (some, onPart) => port.updateMany(table, some, patch, { from: { state: from }, onPart }),
    async (some) => (await port.rows(table, { where: [{ column: "id", op: "in", value: [...some] }, { column: "state", op: "eq", value: from }] })).map((row) => id(row["id"])), slowly);
/** Takes one row to its next state. Its sums over a thousand others can take longer than the page waits: then the row itself says whether it is there. */
async function moveOne(port: StaffPort, table: string, row: string, patch: Row & { state: string }, looks: readonly number[] = LOOKS): Promise<Row> {
  try {
    return await port.update(table, row, patch);
  } catch (error) {
    let deaf = 0;
    for (const pause of refusalOf(error) === null ? looks : []) {
      await wait(pause);
      const now = await port.row(table, row).catch(() => undefined);
      if (now === undefined && ++deaf === 2) break;
      if (now !== undefined) deaf = 0;
      if (now?.["state"] === patch.state) return now;
    }
    throw error;
  }
}
/** "Yes, announce": one press by somebody who did not make the run. The run first, then its bills; pressed again it goes on. */
export async function announce(port: StaffPort, run: string, onPart?: OnPart, looks?: readonly number[]): Promise<void> {
  const row = (await port.row("fee_runs", run))!;
  // Where the club wants no second look, whoever made the run tells it; the mark of a second person is not theirs to set.
  const alone = (num(row["second_look"]) ?? 1) <= 0 && row["made_by"] === port.me().id;
  if (row["state"] === "checked") await moveOne(port, "fee_runs", run, alone ? { state: "announced" } : { looked: 1, state: "announced" }, looks);
  const open = await port.rows("bills", { where: [{ column: "run_id", op: "eq", value: run }, { column: "state", op: "eq", value: "draft" }] });
  await moveAll(port, "bills", open.map((b) => id(b["id"])), { state: "announced" }, "draft", { onPart, looks });
}

/** What the next debit of a bill may take: what is open, and never more than the payer was told. */
export const toDebit = (bill: Row): number => (num(bill["to_debit"]) === null ? cents(bill["balance"]) : cents(bill["to_debit"]));
/**
 * Bills whose last debit is over and about whose rest nobody has said yet what follows: it came back, or it was booked and the bill
 * had grown since the payer was told. They go into no file: whoever tries again gives the bill a new day first.
 */
export async function undecided(port: StaffPort, bills: readonly Row[]): Promise<Set<string>> {
  const tried = bills.filter((b) => (num(b["tries"]) ?? 0) > 0);
  if (tried.length === 0) return new Set();
  const over = await port.rows("debit_lines", { where: [{ column: "bill_id", op: "in", value: tried.map((b) => b["id"]) }, { column: "state", op: "in", value: ["booked", "returned", "refused"] }] });
  const last = new Map<string, string>();
  for (const l of over) if ((last.get(id(l["bill_id"])) ?? "") < day(l["due_on"])!) last.set(id(l["bill_id"]), day(l["due_on"])!);
  return new Set(tried.filter((b) => (last.get(id(b["id"])) ?? "") >= day(b["due_on"])!).map((b) => id(b["id"])));
}
/** The bills a bank file for this day would take: announced, by debit, with something open, told in time, on a mandate that is good. */
export async function openForFile(port: StaffPort, dueOn: string): Promise<Row[]> {
  const bills = await port.rows("bills", { where: [{ column: "way", op: "eq", value: "debit" }, { column: "state", op: "eq", value: "announced" }] });
  const fit = bills.filter((b) => yes(b["can_pay"]) && idOf(b["mandate_id"]) !== null && day(b["due_on"])! <= dueOn);
  const over = await undecided(port, fit);
  return fit.filter((b) => !over.has(id(b["id"])));
}
/** Nobody can say yet whether a save went through: the page must not call it a failure, nor press again. */
export class NoAnswer extends Error {
  constructor() {
    super("no answer yet");
    this.name = "NoAnswer";
  }
}
/** Five minutes and a half: a thousand debits in one save take two on a quiet server. */
const PAUSES: readonly number[] = [2_000, 5_000, 10_000, 15_000, ...Array<number>(10).fill(30_000)];
export interface MakeFiles {
  run?: string;
  install?: string;
  lead: string;
  /** Hears how many files there are by now. */
  onFile?: (done: number, of: number) => void;
  /** Hears that an answer is missing and the rows are being looked at instead. */
  onSilence?: () => void;
  /** How long it waits between two looks, in milliseconds. */
  pauses?: readonly number[];
}
/**
 * Freezes the bills into files of at most a thousand. The numbers of the members stand in the text of each debit.
 *
 * A file of a thousand lines is one save and can take longer than a page waits. Then the rows say whether it is there: they
 * are read until they do, and only after that is it `NoAnswer`. The key of a file is made of its bills, so a second press,
 * or a second treasurer at the same moment, gets the same file and never another one.
 */
export async function makeFiles(port: StaffPort, dueOn: string, bills: readonly Row[], options: MakeFiles): Promise<Row[]> {
  const under = (await port.rows("dues", { where: [{ column: "bill_id", op: "in", value: bills.map((b) => b["id"]) }] })).filter((d) => idOf(d["member_id"]) !== null);
  const numbers = new Map((await port.rows("members", { where: [{ column: "id", op: "in", value: [...new Set(under.map((d) => d["member_id"]))] }] })).map((m) => [id(m["id"]), id(m["number_seq"])]));
  const membersOf = new Map<string, Set<string>>();
  for (const d of under) membersOf.set(id(d["bill_id"]), (membersOf.get(id(d["bill_id"])) ?? new Set()).add(numbers.get(id(d["member_id"])) ?? ""));
  const files: Row[] = [];
  const parts = inFiles(bills);
  for (const part of parts) {
    const lines = part.map((b) => {
      const tried = (num(b["tries"]) ?? 0) + 1;
      return { bill_id: b["id"], attempt: tried, mandate_id: b["mandate_id"], end_to_end: endToEnd(id(b["id"]), tried), text: statementText(options.lead, [...(membersOf.get(id(b["id"])) ?? [])].filter((n) => n !== "")) };
    });
    // Counted just before: the file of another window may have come in meanwhile.
    const last = num((await port.rows("debit_files", { order: "id.desc", limit: 1 }))[0]?.["number_seq"]) ?? 0;
    const values = { bank_ref: messageId(options.install ?? "1", last + 1), due_on: dueOn, ...(options.run === undefined ? {} : { run_id: options.run }) };
    try {
      files.push(await port.save("debit_files", values, { children: { debit_lines: lines }, clientKey: keyOf("bank-file", dueOn, lines.map((l) => l.end_to_end)) }));
    } catch (error) {
      files.push(await foundInstead(port, lines.map((l) => l.end_to_end), error, options));
    }
    options.onFile?.(files.length, parts.length);
  }
  return files;
}
/** After a save that was refused or never answered: the file that holds exactly these debits, if it is there after all. */
async function foundInstead(port: StaffPort, wanted: readonly string[], error: unknown, { pauses = PAUSES, onSilence }: MakeFiles): Promise<Row> {
  const silent = refusalOf(error) === null;
  if (silent) onSilence?.();
  const look = async (): Promise<Row | null> => {
    const [first] = await port.rows("debit_lines", { where: [{ column: "end_to_end", op: "eq", value: wanted[0] }], limit: 1 });
    if (first === undefined) return null;
    // The same bills, and no others: another file may hold the first of them.
    const all = (await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: first["file_id"] }] })).map((l) => id(l["end_to_end"]));
    return all.length === wanted.length && all.every((e) => wanted.includes(e)) ? port.row("debit_files", id(first["file_id"])) : null;
  };
  for (const pause of silent ? pauses : [0]) {
    await wait(pause);
    const file = await look().catch(() => null);
    if (file !== null) return file;
  }
  throw silent ? new NoAnswer() : error;
}
/** Never sent, or sent back whole: its bills are free again, and the next file gets a number of its own. */
export async function withdrawFile(port: StaffPort, file: string, onPart?: (done: number, of: number) => void): Promise<Row> {
  const lines = await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file }, { column: "state", op: "eq", value: "sent" }] });
  await moveAll(port, "debit_lines", lines.map((l) => id(l["id"])), { state: "withdrawn" }, "sent", { onPart });
  return moveOne(port, "debit_files", file, { state: "withdrawn" });
}
/** A new day for bills that were told already: each payer by debit gets a new mail with it, and a letter that went names a day that is over. Those that have the day are left alone, so it goes on after a stop. */
export async function moveDue(port: StaffPort, bills: readonly Row[], dueOn: string, onPart?: (done: number, of: number) => void): Promise<void> {
  await port.updateMany("bills", bills.filter((b) => day(b["due_on"]) !== dueOn).map((b) => id(b["id"])), { due_on: dueOn, posted_on: null }, onPart === undefined ? {} : { onPart });
}
/** The payer is told once more, about the sum and the account as they stand now: with another day, or for the same one. */
export async function tellAnew(port: StaffPort, bill: Row, dueOn: string): Promise<void> {
  if (day(bill["due_on"]) !== dueOn) return moveDue(port, [bill], dueOn);
  await port.update("bills", id(bill["id"]), { told_again_at: new Date(port.now()).toISOString(), posted_on: null });
}
/** Letters about these bills are in the post since this day. */
export const lettersPosted = (port: StaffPort, bills: readonly Row[], on: string): Promise<void> => port.updateMany("bills", bills.map((b) => id(b["id"])), { posted_on: on });
/** An account number without its spaces, however somebody wrote it down; one that is wrong stays as it is. */
export const cleanIban = (v: unknown): string => {
  const found = checkIban(str(v) ?? "");
  return found.ok ? found.iban : (str(v) ?? "");
};
/** The file for the bank, always from the rows as they stand: written again another day it is the same to the last letter. */
export async function textOf(port: StaffPort, file: string): Promise<WrittenFile> {
  const row = (await port.row("debit_files", file))!;
  const lines = await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file }] });
  return writeFile({
    messageId: id(row["bank_ref"]), madeAt: id(row["created_at"]), madeOn: dayAt(port, row["created_at"])!, dueOn: day(row["due_on"])!, creditorName: write(id(row["creditor_name"]), 70).text, creditorIban: cleanIban(row["creditor_iban"]), creditorId: id(row["creditor_id"]),
    lines: lines.map((l) => ({ endToEnd: id(l["end_to_end"]), cents: cents(l["amount"]), mandateRef: id(l["mandate_ref"]), signedOn: day(l["signed_on"])!, holder: write(id(l["holder"]), 70).text, iban: cleanIban(l["iban"]), text: write(str(l["text"]) ?? "-", 140).text })),
  }, { count: num(row["count"]) ?? 0, totalCents: cents(row["total"]) });
}
/** The file is with the bank: from now on nothing in it moves. Its fingerprint tells a later copy from another file. */
export const uploaded = (port: StaffPort, file: string, fingerprint: string): Promise<Row> => moveOne(port, "debit_files", file, { fingerprint, state: "sent" });
/** The bank credited the file. Whatever was missing from its sum is refused first; the rest is booked. */
export async function booked(port: StaffPort, file: string, refused: readonly string[] = [], on?: string, onPart?: (done: number, of: number) => void): Promise<Row> {
  const lines = await port.rows("debit_lines", { where: [{ column: "file_id", op: "eq", value: file }, { column: "state", op: "eq", value: "sent" }] });
  const out = lines.filter((l) => refused.includes(id(l["id"]))).map((l) => id(l["id"]));
  await moveAll(port, "debit_lines", out, { state: "refused", returned_on: on ?? today(port) }, "sent");
  await moveAll(port, "debit_lines", lines.map((l) => id(l["id"])).filter((x) => !out.includes(x)), { state: "booked" }, "sent", { onPart });
  await mandatesUsed(port, lines.filter((l) => !out.includes(id(l["id"]))));
  return moveOne(port, "debit_files", file, { state: "booked" });
}
/** A mandate that was used is good for another three years from that day. Asked by day, so that a second press finds nothing left to do. */
async function mandatesUsed(port: StaffPort, lines: readonly Row[]): Promise<void> {
  const byDay = new Map<string, string[]>();
  for (const l of lines) byDay.set(day(l["due_on"])!, [...(byDay.get(day(l["due_on"])!) ?? []), id(l["mandate_id"])]);
  for (const [on, ids] of byDay) {
    const behind = async (some: readonly string[]) => (await port.rows("mandates", { where: [{ column: "id", op: "in", value: [...some] }] })).filter((m) => (day(m["last_used_on"]) ?? "") < on).map((m) => id(m["id"]));
    await changeAll(await behind(ids), (some, onPart) => port.updateMany("mandates", some, { last_used_on: on }, { onPart }), behind, {});
  }
}
/** Money the bank took back, with its reason. */
export const cameBack = (port: StaffPort, line: string, reason: string, on: string, charge?: number): Promise<Row> => port.update("debit_lines", line, { state: "returned", reason, returned_on: on, ...(charge === undefined ? {} : { bank_charge: fromCents(charge) }) });
/** A press sent again, and by now it says something else: the first one was taken after all, and stands as it was. */
export class TakenOtherwise extends Error {
  readonly row: Row;
  constructor(row: Row) {
    super("the first press was taken, with another sum");
    this.name = "TakenOtherwise";
    this.row = row;
  }
}
/** Adminium answers a press that is sent again with the row of the first one. Where that is another sum, day or account, it is said. */
const asSent = (row: Row, same: boolean): Row => { if (same) return row; throw new TakenOtherwise(row); };
/** Money that came in some other way, on the bill it is for and on the day it came. */
export const pay = async (port: StaffPort, bill: string, sum: string, method: "bank" | "till", account: string, clientKey: string, on = today(port)): Promise<Row> => {
  const row = await port.save("payments", { bill_id: bill, amount: fromCents(toCents(sum)), method, paid_on: on, paid_at: on === today(port) ? new Date(port.now()).toISOString() : `${on}T12:00:00.000Z`, account_id: account }, { clientKey });
  return asSent(row, cents(row["amount"]) === cents(sum) && day(row["paid_on"]) === on && idOf(row["account_id"]) === account);
};

// ── a price by hand, a bill put right ──
/** A price by hand for one member, one fee and one time, with its reason. Set again, the same row is changed. */
export async function setPrice(port: StaffPort, one: { member: string; rule: string; term: string; amount: number; reason: string }): Promise<Row> {
  const mine = await port.rows("fee_exceptions", { where: [{ column: "member_id", op: "eq", value: one.member }, { column: "rule_id", op: "eq", value: one.rule }, { column: "term", op: "eq", value: one.term }] });
  const values = { amount: fromCents(one.amount), reason: one.reason };
  return mine[0] === undefined ? port.save("fee_exceptions", { member_id: one.member, rule_id: one.rule, term: one.term, ...values }) : port.update("fee_exceptions", id(mine[0]["id"]), values);
}
/** A line that puts a bill right after it was told: the bill itself is never written over. `amount` with its sign. */
export const correct = (port: StaffPort, line: { bill: string; member?: string | null; rule?: string | null; amount: number; text: string }, clientKey: string): Promise<Row> =>
  port.save("dues", { bill_id: line.bill, kind: "correction", member_id: line.member ?? null, rule_id: line.rule ?? null, amount: fromCents(line.amount), text: line.text.slice(0, 160) }, { clientKey }).then((row) => asSent(row, cents(row["amount"]) === line.amount));
/**
 * Cancelled with its reason; its lines let go of their keys, so that the same fees can be billed anew. Broken off in between, a run
 * looks past the lines of a cancelled bill and frees them itself (`freeKeys`). Adminium refuses it while money lies on the bill.
 */
export async function cancelBill(port: StaffPort, bill: string, reason: string): Promise<void> {
  if ((await port.row("bills", bill))?.["state"] !== "cancelled") await port.update("bills", bill, { state: "cancelled", cancel_reason: reason });
  for (const d of await port.rows("dues", { where: [{ column: "bill_id", op: "eq", value: bill }, { column: "charge_key", op: "not_null" }] })) await port.update("dues", id(d["id"]), { charge_key: null });
}
/** Paid too much: noted first, paid out by hand, and said so with the day and the account it came out of. */
export const noteRefund = (port: StaffPort, bill: string, amount: number, reason: string, clientKey: string): Promise<Row> => port.save("refunds", { bill_id: bill, amount: fromCents(amount), reason }, { clientKey });
/** The credit of a bill, to be paid back: noted once, whoever presses. One that was paid or dropped before is another one: their number is in the key. */
export async function noteCredit(port: StaffPort, bill: string, sum: number, reason: string): Promise<Row> {
  const there = await port.rows("refunds", { where: [{ column: "bill_id", op: "eq", value: bill }] });
  return there.find((r) => r["state"] === "noted") ?? noteRefund(port, bill, sum, reason, keyOf("credit", bill, there.length));
}
export async function refundPaid(port: StaffPort, refund: string, on: string, account?: string): Promise<Row> {
  let from = account ?? null;
  if (from === null) {
    const [{ accounts, club }, row] = await Promise.all([clubAccounts(port), port.row("refunds", refund)]);
    from = accountOfRefund(accounts, club, await port.rows("payments", { where: [{ column: "bill_id", op: "eq", value: row?.["bill_id"] ?? "0" }] }));
  }
  return port.update("refunds", refund, { state: "paid", paid_on: on, ...(from === null ? {} : { account_id: from }) });
}
/**
 * A credit set against another bill of the same payer: the one line takes it out, the other puts it in. The words name both bills, and
 * a move is half done only where the bill it goes to has one line more with them than the one it comes from: a whole one from last
 * month is no reason to leave out half of today's. Each move has its number in the keys, so that pressed twice it is one.
 */
export async function setAgainst(port: StaffPort, from: Row, to: Row, words: { out: string; in: string }): Promise<number> {
  const credit = -cents(from["balance"]);
  if (credit <= 0) return 0;
  const lines = (bill: Row, text: string) => port.rows("dues", { where: [{ column: "bill_id", op: "eq", value: bill["id"] }, { column: "kind", op: "eq", value: "correction" }, { column: "text", op: "eq", value: text.slice(0, 160) }], order: "id.asc" });
  const [ins, outs] = await Promise.all([lines(to, words.in), lines(from, words.out)]);
  const no = outs.length;
  const half = ins[no] ?? null;
  const sum = half === null ? Math.min(credit, cents(to["balance"])) : -cents(half["amount"]);
  if (sum <= 0) return 0;
  // Whoever else presses in this moment gives it the same number: both get the line that was first.
  const put = half ?? (await correct(port, { bill: id(to["id"]), amount: -sum, text: words.in }, keyOf("set-in", from["id"], to["id"], no)).catch((error: unknown) => { if (error instanceof TakenOtherwise) return error.row; throw error; }));
  const moved = -cents(put["amount"]);
  await correct(port, { bill: id(from["id"]), amount: moved, text: words.out }, keyOf("set-out", from["id"], to["id"], no));
  return moved;
}

// ── the sheet of the year after ──
export const sheetProblems = (sheet: readonly FeeRule[]): SheetProblem[] => checkSheet(sheet);
/** The sheet as it would be from that day, with the prices raised; nothing is kept. */
export const draftSheet = (sheet: readonly FeeRule[], from: string, raise?: Raise): Omit<FeeRule, "id">[] => nextSheet(sheet, from, addDays(from, -1), raise);
/** Keeps a sheet that holds from a day on. A fee that has a row for that day already is changed, so a save that stopped goes on. */
export async function saveSheet(port: StaffPort, rows: readonly Omit<FeeRule, "id">[]): Promise<void> {
  const there = await port.rows("fee_rules");
  for (const r of rows) {
    const bands = (r.bands ?? []).map((b) => ({
      age_from: b.ageFrom ?? null, age_to: b.ageTo ?? null, with_proof: b.withProof ?? null, name: b.name ?? null, people_from: b.peopleFrom ?? null, people_to: b.peopleTo ?? null, adults_from: b.adultsFrom ?? null, adults_to: b.adultsTo ?? null,
      children_from: b.childrenFrom ?? null, children_to: b.childrenTo ?? null, amount: fromCents(b.amount),
    }));
    const values = {
      name: r.name, for_what: r.for, replaces_code: r.replaces ?? null, department_id: r.departmentId ?? null, kind_id: r.kindId ?? null, every: r.every, amount: fromCents(r.amount), minutes_owed: r.minutesOwed ?? null,
      part_year: r.partYear ?? "full", age_on: r.ageOn ?? "start", to_on: r.to ?? null, position: r.position ?? 0,
    };
    const old = there.find((x) => x["code"] === r.code && day(x["from_on"]) === r.from);
    if (old === undefined) await port.save("fee_rules", { code: r.code, from_on: r.from, ...values }, { children: { fee_bands: bands } });
    else {
      await port.update("fee_rules", id(old["id"]), values);
      const steps = await port.rows("fee_bands", { where: [{ column: "rule_id", op: "eq", value: old["id"] }] });
      for (const [i, band] of bands.entries()) await (steps[i] === undefined ? port.save("fee_bands", { rule_id: old["id"], ...band }) : port.update("fee_bands", id(steps[i]["id"]), band));
      for (const step of steps.slice(bands.length)) await port.remove("fee_bands", id(step["id"]));
    }
  }
}
/** The first day of a term, by the club's own year. */
export const startOf = (term: string, startMonth: number): string => spanOf(term, startMonth)?.from ?? `${term.slice(0, 4)}-01-01`;
/** The member and the fee a line was billed for, read from its key. */
export const billedFor = (key: unknown): { memberId: string; code: string; term: string } | null => readChargeKey(id(key));
