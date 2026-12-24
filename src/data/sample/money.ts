/** What the money's part adds: mandates, the fee run of 2027 and its bills, bank files, what came back, the bank's list. */
import { inParts, textsOf, workOut, type FeeInput, type FeeRule } from "../../fees/index.ts";
import { madeUpIban, TEST_CREDITOR } from "../../sepa/made-up.ts";
import { DEPTS, FEES, full, HOUSEHOLDS, type Somebody } from "./ahornfeld.ts";
import { euros, member, named, somebody } from "./club.ts";
import { link, person, type Both, type Sample } from "./maker.ts";

const YEAR = "2027";
const DUE = "2027-02-15";
const TOLD = "2027-01-22 19:40";
/** The one with a new account, collected a week after the others. */
const NADIA = { name: "Nadia Haddad", due: "2027-02-22", told: "2027-02-03 21:10", reference: "TSV-0588", last4: "7712" };
const BACK = [{ name: "Sven Lüders", reason: "AM04" }, { name: "Irina Petrov", reason: "AC04" }];
const RETURN = 3_50;

const ACCOUNT = "account:bank";
const mandateOf = (name: string): string => `mandate:${name}`;
const billOf = (name: string): string => `bill:${name}`;
const debitOf = (name: string): string => `debit:${name}`;
interface Pays { payer: Somebody; mandate: string; last4: string; since: string }

export function moneyRows(s: Sample): void {
  s.add("accounts", { name: ["Bank", "Bank"], kind: "bank", iban_last4: "0815", list_until: "2027-02-24" }, ACCOUNT);
  s.change("club", { creditor_name: "TSV Ahornfeld 1921 e.V.", creditor_iban: madeUpIban(815), creditor_id: TEST_CREDITOR, bank_name: "Sparkasse Ahornfeld", notice_days: 14, main_account_id: link(ACCOUNT) });
  s.add("fee_exceptions", { member_id: member(somebody("Hermann Stolz")), reason: ["Honorary member", "Ehrenmitglied"], made_by: person("murat") });

  const debits = mandates(s);
  const { bills, texts } = billed();
  bringOver(s);
  // The run: worked out on the 17th, looked at and told on the 22nd by somebody else.
  s.add("fee_runs", {
    title: ["Fees 2027", "Beiträge 2027"], term: YEAR, due_on: DUE, file_from: "2027-02-01", file_until: "2027-02-10", file_last_call: "2027-02-08", state: "announced", looked: 1, payers_wanted: bills.length, wanted: euros(bills.reduce((n, b) => n + b.total, 0)),
    made_by: person("murat"), announced_by: person("petra"), announced_at: TOLD, created_at: "2027-01-17 20:10",
  }, "run:2027");
  let number = 1;
  inParts("run", bills, { rows: 100 }).forEach((part, i) => {
    s.add("fee_run_parts", { run_id: link("run:2027"), part_no: i + 1, created_at: "2027-01-17 20:10" }, `part:${String(i + 1)}`);
    for (const bill of part.bills) {
      const name = bill.payerId;
      const debit = debits.has(name);
      number += 1;
      s.add("bills", {
        number_seq: number, part_id: link(`part:${String(i + 1)}`), run_id: link("run:2027"), payer_id: link(`person:${name}`), way: debit ? "debit" : "transfer", mandate_id: debit ? link(name === NADIA.name ? mandateOf("new") : mandateOf(name)) : null, state: "announced",
        due_on: name === NADIA.name ? NADIA.due : DUE, noticed_on: (name === NADIA.name ? NADIA.told : TOLD).slice(0, 10), created_at: "2027-01-17 20:10",
      }, billOf(name));
      for (const l of bill.lines) s.add("dues", { bill_id: link(billOf(name)), member_id: link(`member:${l.memberId}`), rule_id: link(l.ruleId), charge_key: `ms${String(s.of(`member:${l.memberId}`)["number_seq"])}/${l.code}/${l.term}`, kind: "fee", text: [texts[0](l), texts[1](l)], amount: euros(l.amount), created_at: "2027-01-17 20:10" });
    }
  });
  // Two files: everybody's, and the one of whoever told a new account in time for the week after.
  const due = bills.filter((b) => debits.has(b.payerId));
  file(s, 1, DUE, "2027-02-08 20:40", due.filter((b) => b.payerId !== NADIA.name).map((b) => ({ name: b.payerId, cents: b.total })));
  file(s, 2, NADIA.due, "2027-02-16 20:05", due.filter((b) => b.payerId === NADIA.name).map((b) => ({ name: b.payerId, cents: b.total })));
  for (const one of BACK) {
    s.change(debitOf(one.name), { state: "returned", reason: one.reason, returned_on: "2027-02-18", bank_charge: euros(RETURN) });
    s.add("dues", { bill_id: link(billOf(one.name)), kind: "returned", text: ["Charge of the bank: debit returned", "Gebühr der Bank: Lastschrift zurück"], amount: euros(RETURN), created_at: "2027-02-18 20:15" }, `charge:${one.name}`);
  }
  list(s, new Map(bills.map((b) => [b.payerId, b.total])));
}

/** Whoever pays by debit, and since when they allow it. */
function mandates(s: Sample): Map<string, Pays> {
  const all = new Map<string, Pays>();
  HOUSEHOLDS.forEach((h, i) => {
    const since = h.mandateSince ?? `20${String(18 + (i % 8))}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + ((i * 7) % 28)).padStart(2, "0")}`;
    if (h.way === "debit" && h.free !== true) all.set(full(h.payer), { payer: h.payer, mandate: h.mandate!, last4: h.last4!, since });
    for (const o of h.others ?? []) all.set(full(o.payer), { payer: o.payer, mandate: o.mandate, last4: o.last4, since: "2021-09-01" });
  });
  let n = 0;
  const add = (label: string, p: Pays, more: Record<string, string>) => {
    n += 1;
    s.add("mandates", { payer_id: named(p.payer), reference: p.mandate, typed_holder: full(p.payer), typed_iban: madeUpIban(n * 10_000 + Number(p.last4)), typed_last4: p.last4, signed_on: p.since, how: "imported", state: "active", created_at: `${p.since} 18:00`, ...more }, label);
  };
  for (const [name, p] of all) {
    const moved = name === NADIA.name;
    const closed = BACK.some((b) => b.name === name && b.reason === "AC04");
    add(mandateOf(name), p, moved ? { state: "ended", last_used_on: "2026-02-16", over_on: NADIA.told.slice(0, 10) } : { last_used_on: DUE, ...(closed ? { state: "ended", over_on: "2027-02-18" } : {}) });
    if (moved) add(mandateOf("new"), { ...p, mandate: NADIA.reference, last4: NADIA.last4, since: NADIA.told.slice(0, 10) }, { how: "typed", typed_at: NADIA.told, last_used_on: NADIA.due });
    if (!closed) s.change(`person:${name}`, { mandate_id: link(moved ? mandateOf("new") : mandateOf(name)) });
  }
  return all;
}

/** The bills of 2027, by the club's own sums. Whoever is meant is named by the label of their row. */
function billed() {
  const both = (en: string, de: string): Both => [en, de];
  const NAMES = new Map<string, Both>([["fee:base", both("Member", "Mitglied")], ["fee:supporter", both("Supporter", "Fördermitglied")], ["fee:family", both("Family", "Familie")], ...DEPTS.map((d) => [`fee:${d.id}`, d.name] as const)]);
  const rule = (code: string, amount: number, more: Partial<FeeRule>): FeeRule => ({ id: `fee:${code}`, code, name: code, for: "club", every: "year", partYear: "months", amount, from: "2027-01-01", ...more });
  const sheet = [
    rule("base", FEES.base.adult, { kindId: "member", bands: [{ ageTo: 17, amount: FEES.base.child }, { ageFrom: 18, withProof: "student", amount: FEES.base.student }] }),
    rule("supporter", FEES.base.supporter, { kindId: "supporter", replaces: "base" }),
    rule("family", FEES.family, { for: "household", replaces: "base", bands: [{ adultsFrom: 1, childrenFrom: 1, amount: FEES.family }] }),
    ...DEPTS.map((d) => rule(d.id, d.fee, { for: "department", departmentId: d.id })),
  ];
  const everybody = HOUSEHOLDS.flatMap((h) => h.people.map((p, at) => ({ h, p, at, name: full(p) })));
  const payers = HOUSEHOLDS.flatMap((h) => [{ name: full(h.payer), debit: h.way === "debit" }, ...(h.others ?? []).map((o) => ({ name: full(o.payer), debit: true }))]);
  const first = new Map(everybody.map(({ name, p }) => [name, p.first]));
  const input: FeeInput = {
    club: { yearStartsMonth: 1 }, sheet, kinds: [{ id: "member", pays: true }, { id: "supporter", pays: true }], run: { term: YEAR, dueOn: DUE },
    people: everybody.map(({ p, name }) => ({ id: name, bornOn: `${String(p.born)}-07-01` })),
    members: everybody.map(({ h, p, at, name }) => { const other = h.others?.find((o) => o.pays.includes(at)); return { id: name, personId: name, kindId: p.kind === "supporter" ? "supporter" : "member", payerId: other !== undefined ? full(other.payer) : full(h.payer) === name ? null : full(h.payer), joinedOn: "2019-05-01" }; }),
    departments: everybody.flatMap(({ p, name }) => p.depts.map((departmentId) => ({ memberId: name, departmentId, from: "2019-05-01" }))),
    households: HOUSEHOLDS.map((h) => ({ id: h.id, payerId: full(h.payer) })),
    householdPeople: everybody.map(({ h, p, name }) => ({ householdId: h.id, personId: name, as: p.kind === "child" ? "child" as const : "adult" as const })),
    proofs: everybody.filter(({ p }) => p.kind === "student").map(({ name }) => ({ memberId: name, what: "student" as const, validUntil: "2027-09-30" })),
    exceptions: everybody.filter(({ h }) => h.free === true).map(({ name }) => ({ id: name, memberId: name, reason: "free" })),
    payers: payers.map((p) => ({ personId: p.name, email: true, mandate: p.debit ? {} : null })),
  };
  const result = workOut(input);
  const texts = ([0, 1] as const).map((l) => textsOf(result, (id) => NAMES.get(id)![l], (name) => first.get(name) ?? "")) as [ReturnType<typeof textsOf>, ReturnType<typeof textsOf>];
  return { bills: result.bills, texts };
}
/** A bill of the year before, brought over when the club began here: 96.00, and two reminders. */
function bringOver(s: Sample): void {
  s.add("bills", { number_seq: 1, payer_id: link("person:Kurt Behrens"), way: "transfer", state: "announced", due_on: "2026-02-16", noticed_on: "2026-01-23", created_at: "2026-01-23 19:10" }, "bill:Kurt Behrens 2026");
  const line = (kind: string, text: Both, cents: number, at: string, label?: string) => s.add("dues", { bill_id: link("bill:Kurt Behrens 2026"), kind, text, amount: euros(cents), created_at: at, ...(kind === "fee" ? { member_id: link("member:Kurt Behrens") } : {}) }, label);
  line("fee", ["Member: Kurt, 2026", "Mitglied: Kurt, 2026"], FEES.base.adult, "2026-01-23 19:10");
  line("reminder", ["First reminder", "Erste Mahnung"], 2_50, "2026-03-09 20:00", "charge:first");
  line("reminder", ["Last reminder", "Letzte Mahnung"], 5_00, "2026-04-13 20:00", "charge:last");
}
/**
 * The two reminders themselves, and which debit each charge of the bank belongs to. For the sample as soon as its order has
 * the rounds in it, and the lines of bills after what they point at.
 */
export function moneyLinks(s: Sample): void {
  ([["first", 1, "2026-03-09", 96_00], ["last", 2, "2026-04-13", 98_50]] as const).forEach(([which, level, day, open]) => {
    s.add("reminder_rounds", { day, bank_list_until: day, created_at: `${day} 20:00` }, `round:${which}`);
    s.add("reminders", { round_id: link(`round:${which}`), bill_id: link("bill:Kurt Behrens 2026"), level, open_then: euros(open), created_at: `${day} 20:00` }, `reminder:${which}`);
    s.change(`charge:${which}`, { reminder_id: link(`reminder:${which}`) });
  });
  for (const one of BACK) s.change(`charge:${one.name}`, { returned_line_id: link(debitOf(one.name)) });
}
function file(s: Sample, no: number, due: string, made: string, lines: readonly { name: string; cents: number }[]): void {
  const label = `file:${String(no)}`;
  s.add("debit_files", { number_seq: no, run_id: link("run:2027"), message_id: `TSV-2027-${String(no)}`, due_on: due, creditor_name: "TSV Ahornfeld 1921 e.V.", creditor_iban: madeUpIban(815), creditor_id: TEST_CREDITOR, state: "booked", created_at: made }, label);
  for (const l of lines) s.add("debit_lines", { file_id: link(label), bill_id: link(billOf(l.name)), attempt: 1, mandate_id: s.of(billOf(l.name))["mandate_id"], amount: euros(l.cents), end_to_end: `TSV-2027-${String(s.of(billOf(l.name))["number_seq"])}-1`, text: `Beitrag 2027, ${l.name}`.slice(0, 140), state: "booked", created_at: made }, debitOf(l.name));
}
/** The bank's list until 24 February, every line at its place, and the one who paid by card. */
function list(s: Sample, owed: ReadonlyMap<string, number>): void {
  let n = 0;
  const line = (day: string, name: string, text: string, cents: number): string => {
    n += 1;
    const label = `line:${String(n)}`;
    s.add("bank_lines", { account_id: link(ACCOUNT), day, amount: euros(cents), name, text, mark: `TSV-2027-${String(n).padStart(3, "0")}`, state: "matched", created_at: "2027-02-24 20:20" }, label);
    return label;
  };
  const paid = (day: string, name: string, text: string, cents: number, bills: readonly string[]) => {
    const from = line(day, name, text, cents);
    for (const b of bills) s.add("payments", { bill_id: link(billOf(b)), amount: euros(bills.length === 1 ? cents : owed.get(b)!), method: "bank", paid_at: `${day} 12:00`, account_id: link(ACCOUNT), bank_line_id: link(from), created_at: "2027-02-24 20:20" });
  };
  const alone = (day: string, name: string) => paid(day, name, `Beitrag 2027 ${name}`, owed.get(name)!, [name]);
  line("2027-01-09", "Metzgerei Grün", "Spende", 200_00);
  line("2027-01-29", "", "Entgelt Januar", -7_00);
  alone("2027-01-29", "Simon Seifert");
  line("2027-01-30", "Dora Lang", "Spende", 50_00);
  line("2027-01-30", "Dora Lang", "Spende", 50_00);
  line("2027-02-01", "Sporthalle Ahornfeld", "Januar", -480_00);
  alone("2027-02-01", "Leon Marek");
  line("2027-02-02", "Dora Lang", "Zurück", -50_00);
  alone("2027-02-03", "Peter Hartmann");
  alone("2027-02-04", "Ibrahim Winter");
  alone("2027-02-05", "Uwe Zander");
  alone("2027-02-08", "Ibrahim Celik");
  paid("2027-02-09", "Ulla Haas", "Mitgliedsbeitrag", 120_00, ["Ulla Haas"]);
  line("2027-02-10", "Zahlungsdienst", "Auszahlung", 94_35);
  alone("2027-02-10", "Nina Tran");
  line("2027-02-11", "Schiedsrichter Kreis Ahorn", "Spiele Januar", -120_00);
  alone("2027-02-11", "Walter Fuchs");
  paid("2027-02-12", "Eva Schäfer", "Beitrag 2027 Schäfer und Möller", 192_00, ["Eva Schäfer", "Claudia Möller"]);
  alone("2027-02-12", "Jens Radu");
  alone("2027-02-12", "Walter Pereira");
  const all = [...owed].filter(([name]) => s.tables.get("debit_lines")!.some((l) => l.label === debitOf(name)) && name !== NADIA.name).reduce((sum, [, cents]) => sum + cents, 0);
  line(DUE, "", "Sammellastschrift TSV-2027-1", all);
  paid(DUE, "Walter", "Walter, Beitrag", 192_00, ["Walter Novak"]);
  for (const one of BACK) line("2027-02-18", one.name, `Rücklastschrift ${one.reason}`, -owed.get(one.name)!);
  line(NADIA.due, "", "Sammellastschrift TSV-2027-2", owed.get(NADIA.name)!);
  s.add("payments", { bill_id: link(billOf("Pavel Dvorak")), amount: euros(owed.get("Pavel Dvorak")!), method: "online", paid_at: "2027-02-06 18:32", fee: "1.65", payment_ref: "sample-payment-1", provider: "sample", created_at: "2027-02-06 18:32" });
}
