/**
 * The made-up club on other evenings than its own Monday: in January before the run, in February before its bank's list is
 * read. For tests, and for looking at a screen while it is built.
 */
import { HOUSEHOLDS, full } from "../../../data/sample/ahornfeld.ts";
import { SAMPLE_PEOPLE, SAMPLE_ZONE } from "../../../data/sample/index.ts";
import type { Row } from "../../../data/rows.ts";
import type { World } from "../../../data/world.ts";
import { instantIn } from "../../../i18n/format.ts";
import { madeUpIban } from "../../../sepa/made-up.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { announce, lettersPosted, preview, readyForLook, saveRun } from "../../../staff/ports/money.ts";
import { sampleStaff } from "../../../staff/sample.ts";
import { byPost } from "../logic/behind.ts";

export const at = (moment: string): number => Date.parse(instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE));
export const as = (world: World, who: string): StaffPort => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === who)!);
const settle = (world: World): void => (world as unknown as { settle: () => void }).settle();
const id = (r: Row): string => String(r["id"]);
export const nameOf = (world: World, person: unknown): string => { const p = world.rows.get("people")!.find((x) => id(x) === String(person)); return p === undefined ? "" : `${String(p["first_name"])} ${String(p["last_name"])}`; };
export const personOf = (world: World, name: string): Row => world.rows.get("people")!.find((p) => nameOf(world, p["id"]) === name)!;
export const billOf = (world: World, name: string, run = true): Row => world.rows.get("bills")!.filter((b) => nameOf(world, b["payer_id"]) === name && (b["run_id"] !== null) === run).at(-1)!;
const empty = (world: World, ...tables: string[]): void => { for (const t of tables) world.rows.get(t)!.length = 0; };
let extra = 100_000;
const add = (world: World, table: string, row: Row): Row => {
  extra += 1;
  const made: Row = { id: String(extra), created_at: new Date(world.now()).toISOString(), ...row };
  world.rows.get(table)!.push(made);
  return made;
};

/** Before their debit came back, the account of Irina Petrov was as good as any. */
function stillGood(world: World): void {
  const irina = personOf(world, "Irina Petrov");
  const mandate = world.rows.get("mandates")!.find((m) => String(m["payer_id"]) === id(irina))!;
  Object.assign(mandate, { state: "active", over_on: null });
  irina["mandate_id"] = mandate["id"];
}
/** Sunday 17 January: nothing billed for 2027 yet, and the year before as it was. */
export function january(world: World, last = true): void {
  world.setNow(at("2027-01-17 20:10"));
  const now = new Map(HOUSEHOLDS.map((h) => [h.id, Math.round(Number(billOf(world, full(h.payer))?.["total"] ?? 0) * 100)]));
  const old = billOf(world, "Kurt Behrens", false);
  world.rows.set("bills", [old]);
  world.rows.set("dues", world.rows.get("dues")!.filter((d) => String(d["bill_id"]) === id(old)));
  empty(world, "fee_runs", "fee_run_parts", "debit_files", "debit_lines", "bank_lines", "payments");
  world.rows.get("accounts")![0]!["list_until"] = null;
  const mandates = world.rows.get("mandates")!;
  world.rows.set("mandates", mandates.filter((m) => m["reference"] !== "TSV-0588"));
  for (const m of world.rows.get("mandates")!) {
    const h = HOUSEHOLDS.find((x) => x.mandate === m["reference"]);
    m["last_used_on"] = h?.mandateUsed ?? "2026-02-16";
    m["lapses_on"] = m["warn_on"] = undefined;
    if (m["reference"] === "TSV-0412") { Object.assign(m, { state: "active", over_on: null }); personOf(world, "Nadia Haddad")["mandate_id"] = m["id"]; }
    if (h?.mandateUsed !== undefined) m["lapses_on"] = "2027-03-12";
  }
  for (const p of world.rows.get("proofs")!) if (nameOf(world, world.rows.get("members")!.find((m) => id(m) === String(p["member_id"]))?.["person_id"]) === "Carla Bruns") p["valid_until"] = "2026-09-30";
  stillGood(world);
  if (last) lastYear(world, now);
  settle(world);
}
/** The run of 2026, each payer with what they paid then. */
function lastYear(world: World, now: ReadonlyMap<string, number>): void {
  const run = add(world, "fee_runs", { title: "Fees 2026", term: "2026", due_on: "2026-02-16", file_from: "2026-02-02", file_until: "2026-02-11", state: "announced", looked: 1, second_look: 1, made_by: "murat", announced_by: "petra", announced_at: "2026-01-23T18:10:00.000Z", payers_wanted: 0, wanted: 0, created_at: "2026-01-20T18:10:00.000Z" });
  for (const h of HOUSEHOLDS) {
    if (h.last === null || h.free === true || full(h.payer) === "Kurt Behrens") continue;
    const cents = h.last ?? now.get(h.id)!;
    const bill = add(world, "bills", { number_seq: extra, run_id: run["id"], payer_id: id(personOf(world, full(h.payer))), way: "transfer", state: "announced", due_on: "2026-02-16", noticed_on: "2026-01-23" });
    add(world, "dues", { bill_id: bill["id"], run_id: run["id"], payer_id: bill["payer_id"], kind: "fee", text: "2026", amount: (cents / 100).toFixed(2) });
    add(world, "payments", { bill_id: bill["id"], payer_id: bill["payer_id"], amount: (cents / 100).toFixed(2), method: "bank", paid_on: "2026-02-16", paid_at: "2026-02-16T11:00:00.000Z", voided: false });
  }
}
/** Friday 22 January: saved by one, and waiting for another. */
export async function saved(world: World): Promise<string> {
  january(world);
  const murat = as(world, "murat");
  const days = { title: "Fees 2027", term: "2027", dueOn: "2027-02-15" };
  const run = await saveRun(murat, days, await preview(murat, days));
  await readyForLook(murat, id(run));
  world.setNow(at("2027-01-22 19:40"));
  return id(run);
}
/** The letters to whoever has no mail went the same evening. */
export async function posted(world: World, run: string): Promise<void> {
  const people = new Map(world.rows.get("people")!.map((p) => [id(p), p]));
  await lettersPosted(as(world, "murat"), world.rows.get("bills")!.filter((b) => String(b["run_id"]) === run && b["way"] === "debit" && byPost(people.get(String(b["payer_id"])))), world.today());
}
/** Monday 8 February: everybody has been told, and the file is due today. */
export async function told(world: World): Promise<string> {
  const run = await saved(world);
  const petra = as(world, "petra");
  await petra.update("fee_runs", run, { looked: 1 });
  await announce(petra, run);
  await posted(world, run);
  world.setNow(at("2027-02-08 20:40"));
  return run;
}
/** Thursday 18 February: the file is with the bank, and its list has not been read since. */
export function beforeList(world: World): void {
  world.setNow(at("2027-02-18 20:15"));
  world.rows.set("dues", world.rows.get("dues")!.filter((d) => d["kind"] !== "returned"));
  world.rows.set("payments", world.rows.get("payments")!.filter((p) => p["method"] === "online"));
  empty(world, "bank_lines");
  // What the book had from the list goes with it.
  world.rows.set("entries", world.rows.get("entries")!.filter((e) => e["bank_line_id"] === null || e["bank_line_id"] === undefined));
  for (const f of world.rows.get("debit_files")!) f["state"] = "sent";
  for (const l of world.rows.get("debit_lines")!) Object.assign(l, { state: "sent", reason: null, returned_on: null, bank_charge: null });
  world.rows.get("accounts")![0]!["list_until"] = null;
  stillGood(world);
  settle(world);
}
/** What the bank's page gives for it: 24 lines, as a German savings bank writes them. */
export function bankList(world: World): string {
  const head = '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
  const money = (cents: number) => `${cents < 0 ? "-" : ""}${String(Math.floor(Math.abs(cents) / 100))},${String(Math.abs(cents) % 100).padStart(2, "0")}`;
  const line = (day: string, kind: string, text: string, name: string, cents: number, more: { mandate?: string; end?: string; batch?: string; of?: number; charge?: number } = {}) => {
    const d = `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(2, 4)}`;
    return [madeUpIban(815), d, d, kind, text, "", more.mandate ?? "", more.end ?? "", more.batch ?? "", more.of === undefined ? "" : money(more.of), more.charge === undefined ? "" : money(more.charge), name, "", "", money(cents), "EUR", "Umsatz gebucht"].map((x) => `"${x}"`).join(";");
  };
  const paid = (day: string, name: string) => { const b = billOf(world, name); return line(day, "GUTSCHR. UEBERWEISUNG", `Rechnung B-${String(b["number_seq"])}`, name, Math.round(Number(b["total"]) * 100)); };
  const back = (name: string, reason: string) => { const b = billOf(world, name); const l = world.rows.get("debit_lines")!.find((x) => String(x["bill_id"]) === id(b))!; const cents = Math.round(Number(l["amount"]) * 100); return line("2027-02-18", "RUECKLASTSCHRIFT", `${reason} Beitrag 2027`, name, -cents - 3_50, { mandate: String(l["mandate_ref"]), end: String(l["end_to_end"]), of: cents, charge: 3_50 }); };
  const file = world.rows.get("debit_files")![0]!;
  return [
    head,
    line("2027-01-09", "GUTSCHR. UEBERWEISUNG", "Spende", "Metzgerei Grün", 200_00), line("2027-01-29", "ENTGELTABSCHLUSS", "Entgelt Januar", "", -7_00), paid("2027-01-29", "Simon Seifert"),
    line("2027-01-30", "GUTSCHR. UEBERWEISUNG", "Spende", "Dora Lang", 50_00), line("2027-01-30", "GUTSCHR. UEBERWEISUNG", "Spende zwei", "Dora Lang", 50_00), line("2027-02-01", "UEBERWEISUNG", "Januar", "Sporthalle Ahornfeld", -480_00),
    paid("2027-02-01", "Leon Marek"), line("2027-02-02", "UEBERWEISUNG", "Zurück", "Dora Lang", -50_00), paid("2027-02-03", "Peter Hartmann"), paid("2027-02-04", "Ibrahim Winter"), paid("2027-02-05", "Uwe Zander"), paid("2027-02-08", "Ibrahim Celik"),
    line("2027-02-09", "GUTSCHR. UEBERWEISUNG", "Mitgliedsbeitrag", "Ulla Haas", 120_00), line("2027-02-10", "GUTSCHR. UEBERWEISUNG", "Auszahlung", "Zahlungsdienst", 94_35), paid("2027-02-10", "Nina Tran"),
    line("2027-02-11", "UEBERWEISUNG", "Spiele Januar", "Schiedsrichter Kreis Ahorn", -120_00), paid("2027-02-11", "Walter Fuchs"), line("2027-02-12", "GUTSCHR. UEBERWEISUNG", "Beitrag 2027 Schäfer und Möller", "Eva Schäfer", 192_00),
    paid("2027-02-12", "Jens Radu"), line("2027-02-15", "SAMMEL-LS-EINZUG", `Sammler ${String(file["bank_ref"])}`, "", Math.round(Number(file["total"]) * 100), { batch: String(file["bank_ref"]) }),
    line("2027-02-15", "GUTSCHR. UEBERWEISUNG", "Walter, Beitrag", "Walter", 192_00), back("Sven Lüders", "AM04 RUECKGABE MANGELS DECKUNG"), back("Irina Petrov", "AC04 KONTO AUFGELOEST"),
  ].join("\r\n");
}
