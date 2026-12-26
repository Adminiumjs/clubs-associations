/**
 * What the book's part adds: gifts and receipts, accounts and categories, three book years and their lines. 2025 is closed,
 * 2026 is with the auditors, 2027 is open and has nine lines to sort on the Monday the sample stands on.
 *
 * Adminium writes the lines of payments, files and gifts by itself. Here they are written out with the same ties to their rows,
 * so that an install that adds the sample finds each of them there already and writes no second one.
 */
import { euros } from "./club.ts";
import { link, person, type Both, type Link, type Made, type Sample } from "./maker.ts";
import { num, type Row } from "../rows.ts";
import { GERMAN, printedOf } from "../../screens/book/logic/wording.ts";
import { monthRows } from "../../screens/book/logic/entries.ts";
import { wholeName } from "../../lib/names.ts";

const [BANK, BOX, CARDS] = ["account:bank", "account:box", "account:cards"];
/** The areas and what stands in them: key, name, area, way. */
const CATEGORIES: readonly (readonly [string, Both, string, "in" | "out" | "both"])[] = [
  ["fees", ["Fees", "Beiträge"], "purpose", "in"], ["gifts", ["Gifts", "Spenden"], "purpose", "in"], ["grant", ["Grant from the town", "Zuschuss der Stadt"], "purpose", "in"],
  ["trainers", ["Trainers", "Trainerteam"], "purpose", "out"], ["halls", ["Halls and pool", "Hallen und Bad"], "purpose", "out"], ["feds", ["Associations", "Verbände"], "purpose", "out"], ["balls", ["Balls, suits, instruments", "Bälle, Trikots, Instrumente"], "purpose", "out"], ["refs", ["Referees", "Schiedsrichter"], "purpose", "out"], ["office", ["Office, post, bank", "Büro, Post, Bank"], "purpose", "out"],
  ["room", ["Rent for the club room", "Miete für das Vereinszimmer"], "assets", "in"], ["repairs", ["Repairs", "Reparaturen"], "assets", "out"],
  ["games", ["Entry to games", "Eintritt bei Spielen"], "purpose_business", "in"], ["prizes", ["Prizes and referees' food", "Preise und Verpflegung"], "purpose_business", "out"],
  ["party", ["Spring party", "Frühlingsfest"], "taxable_business", "in"], ["shirts", ["Names on shirts", "Werbung auf Trikots"], "taxable_business", "in"], ["goods", ["Food and drink bought", "Einkauf Essen und Trinken"], "taxable_business", "out"],
  ["between", ["Between own accounts", "Zwischen eigenen Konten"], "between_own", "both"],
];
interface One { day: string; cents: number; category: string; text: string | Both; account?: string; more?: Made }

export function bookRows(s: Sample): void {
  // ── the years, the accounts, the categories ──
  s.add("book_years", { name: "2025", from_on: "2025-01-01", to_on: "2025-12-31", state: "closed", closed_by: person("petra"), closed_at: "2026-03-20 20:40", created_at: "2025-01-02 18:00", example: true }, "year:2025");
  s.add("book_years", { name: "2026", from_on: "2026-01-01", to_on: "2026-12-31", state: "checking", created_at: "2026-01-04 18:00", example: true }, "year:2026");
  s.add("book_years", { name: "2027", from_on: "2027-01-01", to_on: "2027-12-31", state: "open", created_at: "2027-01-03 18:00", example: true }, "year:2027");
  // The other two years have no month yet: their days move with the day somebody adds the sample, and the calendar's months do not. The page makes them before it closes the first.
  for (const { n, name, from_on, to_on } of monthRows("2025-01-01", "2025-12-31")) s.add("book_months", { year_id: link("year:2025"), n: Number(n), name: String(name), from_on: String(from_on), to_on: String(to_on), state: "closed", closed_by: person("murat"), closed_at: "2026-01-20 19:00", created_at: "2025-01-02 18:00" }, `month:${String(name)}`);
  s.add("accounts", { name: ["Cash box", "Barkasse"], kind: "cash_box" }, BOX);
  s.add("accounts", { name: ["Card payments", "Kartenzahlungen"], kind: "provider" }, CARDS);
  CATEGORIES.forEach(([key, name, area, way], i) => s.add("categories", { name, area, way, position: key === "between" ? 99 : i + 1 }, `category:${key}`));
  const balance = (year: string, account: string, opening: number, counted: number | null) => s.add("year_balances", { year_id: link(`year:${year}`), account_id: link(account), opening: euros(opening), ...(counted === null ? {} : { counted: euros(counted) }) });
  for (const [year, bank, box, bankIs, boxIs] of [["2025", 2140_30, 164_10, 2712_40, 192_30], ["2026", 2712_40, 192_30, 8412_60, 214_30], ["2027", 8412_60, 214_30, null, null]] as const) {
    balance(year, BANK, bank, bankIs);
    balance(year, BOX, box, boxIs);
    balance(year, CARDS, 0, bankIs === null ? null : 0);
  }
  s.add("auditors", { year_id: link("year:2025"), user_id: person("ruth"), from_on: "2026-02-02", to_on: "2026-03-15" });
  s.add("auditors", { year_id: link("year:2026"), user_id: person("ruth"), from_on: "2027-02-08", to_on: "2027-03-21" });
  s.change("club", {
    open_year_id: link("year:2027"), dues_category_id: link("category:fees"), gifts_category_id: link("category:gifts"), online_account_id: link(CARDS), cash_box_on: true,
    tax_office: "Finanzamt Ahornfeld", tax_number: "99/999/99999", tax_notice_kind: "exempt", tax_notice_on: "2025-06-17", purposes_text: "Sport und Kultur", receipt_wording_checked_on: "2027-01-08", receipt_wording_checked_by: "Kanzlei Beispiel",
  });
  const cards = s.tables.get("payments")!.filter((p) => p.row["method"] === "online");
  for (const p of cards) p.row["account_id"] = link(CARDS);

  // ── who gave ──
  const giver = (label: string, last: string, first: string | null, street: string) => s.add("people", { ...(first === null ? {} : { first_name: first }), last_name: last, name: wholeName(first, last), street, zip: "99999", town: "Ahornfeld", country: "DE", created_at: "2026-02-20 18:00" }, `person:${label}`);
  giver("Metzgerei Grün", "Metzgerei Grün", null, "Marktplatz 7");
  giver("Dora Lang", "Lang", "Dora", "Ahornallee 21");
  giver("Optik Schreiber", "Optik Schreiber", null, "Marktplatz 3");
  const gift = (label: string, who: string, day: string, cents: number, more: Made = {}) => s.add("donations", { person_id: link(`person:${who}`), day, amount: euros(cents), way: "bank", account_id: link(BANK), created_at: `${day} 20:00`, ...more }, `gift:${label}`);
  for (const month of ["03", "06", "09", "12"]) gift(`optik ${month}`, "Optik Schreiber", `2026-${month}-15`, 50_00);
  gift("summer", "Metzgerei Grün", "2026-08-12", 560_00, { purpose: ["Summer camp", "Sommerlager"] });
  gift("christmas", "Dora Lang", "2026-12-22", 100_00);
  const noted = { created_at: "2027-02-24 20:30" };
  gift("butcher", "Metzgerei Grün", "2027-01-09", 200_00, { bank_line_id: link("line:1"), ...noted });
  gift("dora", "Dora Lang", "2027-01-30", 50_00, { bank_line_id: link("line:4"), ...noted });
  gift("dora twice", "Dora Lang", "2027-01-30", 50_00, { bank_line_id: link("line:5"), state: "returned", returned_on: "2027-02-02", back_account_id: link(BANK), back_line_id: link("line:8"), ...noted });
  const receipt = (no: number, name: string, state: "issued" | "withdrawn", reason: string | Both | null) => {
    s.add("receipts", { number_seq: no, person_id: link("person:Metzgerei Grün"), name, address: "Marktplatz 7, 99999 Ahornfeld", form: "de_single", issued_on: "2027-02-25", signer_id: link("person:Murat Aydin"), state, settings_id: link("club"), printed: { ...printedOf(s.of("club") as Row, "de_single", 200_00, "Murat Aydin", GERMAN.office) }, ...(reason === null ? {} : { reason }), created_at: "2027-02-25 19:10" }, `receipt:${String(no)}`);
    s.add("receipt_lines", { receipt_id: link(`receipt:${String(no)}`), ...(state === "issued" ? { donation_id: link("gift:butcher") } : {}), day: "2027-01-09", amount: euros(200_00), created_at: "2027-02-25 19:10" });
  };
  receipt(1, "Metzgerei Gruen", "withdrawn", ["wrong name", "falscher Name"]);
  receipt(2, "Metzgerei Grün", "issued", null);

  // ── the lines, each year in the order of its days ──
  const LAST: One[] = [
    { day: "2025-02-17", cents: 20_880_00, category: "fees", text: ["Fees 2025", "Beiträge 2025"] }, { day: "2025-05-05", cents: 3_500_00, category: "grant", text: ["Grant 2025", "Zuschuss 2025"] },
    { day: "2025-07-14", cents: 28_20, category: "party", text: ["Lemonade stand", "Limonadenstand"], account: BOX }, { day: "2025-09-15", cents: -2_180_00, category: "feds", text: ["Associations 2025", "Verbände 2025"] },
    { day: "2025-10-13", cents: -5_707_90, category: "balls", text: ["Suits for both teams", "Trikots für beide Mannschaften"] }, { day: "2025-12-15", cents: -10_440_00, category: "trainers", text: ["Trainers 2025", "Trainerteam 2025"] }, { day: "2025-12-15", cents: -5_480_00, category: "halls", text: ["Halls 2025", "Hallen 2025"] },
  ];
  /** What is paid all year: December by itself, as the auditors read it, and the months before it in three lines. */
  const allYear = (cents: number, category: string, dayOf: number, en: string, de: string): One[] => ([[3, ["January to March", "Januar bis März"], 3], [7, ["April to July", "April bis Juli"], 4], [11, ["August to November", "August bis November"], 4], [12, ["December", "Dezember"], 1]] as const).map(([month, [enSpan, deSpan], times]) => ({ day: `2026-${String(month).padStart(2, "0")}-${String(dayOf).padStart(2, "0")}`, cents: cents * times, category, text: [`${en}, ${enSpan}`, `${de}, ${deSpan}`] }));
  const count = (day: string, cents: number, category: string, text: Both): One => ({ day, cents, category, text, account: BOX, more: { count_day: day } });
  const move = (day: string, cents: number): One[] => [BOX, BANK].map((account, i) => ({ day, cents: i === 0 ? -cents : cents, category: "between", text: ["Cash box to bank", "Barkasse an Bank"], account, more: { between_key: `sample-${day}` } }));
  const BEFORE: One[] = [
    ...allYear(-470_00, "halls", 1, "Hall", "Halle"), ...allYear(-870_00, "trainers", 18, "Trainers", "Trainerteam"), ...allYear(-115_00, "refs", 8, "Referees", "Schiedsrichter"), ...allYear(-7_00, "office", 30, "Bank charges", "Bankgebühr"),
    { day: "2026-02-04", cents: 1_200_00, category: "shirts", text: ["Name on the shirts 2026", "Werbung auf den Trikots 2026"] }, { day: "2026-02-16", cents: 21_000_00, category: "fees", text: ["Fees 2026, bank file", "Beiträge 2026, Bankdatei"] }, { day: "2026-02-24", cents: 912_00, category: "fees", text: ["Fees 2026, transfers", "Beiträge 2026, Überweisungen"] }, { day: "2026-12-04", cents: 36_00, category: "fees", text: ["Fee 2026, a transfer", "Beitrag 2026, eine Überweisung"] },
    { day: "2026-03-02", cents: -1_245_00, category: "feds", text: ["Sports federation 2026", "Landessportbund 2026"] }, { day: "2026-09-07", cents: -1_000_00, category: "feds", text: ["Football association, season", "Fußballverband, Saison"] }, { day: "2026-04-13", cents: -1_380_10, category: "balls", text: ["Shirts under 13", "Trikots D-Jugend"] }, { day: "2026-08-24", cents: -1_050_00, category: "balls", text: ["Trumpet, second hand", "Trompete, gebraucht"] },
    { day: "2026-05-11", cents: -378_30, category: "office", text: ["Paper, stamps, ink", "Papier, Porto, Tinte"] }, { day: "2026-06-01", cents: 3_500_00, category: "grant", text: ["Grant 2026", "Zuschuss 2026"] }, { day: "2026-01-12", cents: 300_00, category: "room", text: ["Club room, first half", "Vereinszimmer, erstes Halbjahr"] }, { day: "2026-07-13", cents: 300_00, category: "room", text: ["Club room, second half", "Vereinszimmer, zweites Halbjahr"] }, { day: "2026-07-27", cents: -1_540_00, category: "repairs", text: ["Roof of the club room", "Dach des Vereinszimmers"] },
    count("2026-03-15", 585_00, "games", ["Entry, four home games", "Eintritt, vier Heimspiele"]), count("2026-06-14", 590_00, "games", ["Entry, summer cup", "Eintritt, Sommerpokal"]), count("2026-09-20", 590_00, "games", ["Entry, start of the season", "Eintritt, Saisonstart"]),
    { day: "2026-06-14", cents: -400_00, category: "prizes", text: ["Cups and food for referees", "Pokale und Verpflegung"], account: BOX }, { day: "2026-09-20", cents: -640_00, category: "prizes", text: ["Prizes, start of the season", "Preise, Saisonstart"], account: BOX },
    count("2026-04-18", 1_461_70, "party", ["Spring party, counted", "Frühlingsfest, gezählt"]), count("2026-07-11", 700_00, "party", ["Summer evening, counted", "Sommerabend, gezählt"]), count("2026-12-12", 148_50, "party", ["Club evening, counted", "Vereinsabend, gezählt"]),
    { day: "2026-04-16", cents: -900_00, category: "goods", text: ["Food and drink, spring party", "Essen und Trinken, Frühlingsfest"] }, { day: "2026-07-09", cents: -383_60, category: "goods", text: ["Food and drink, summer evening", "Essen und Trinken, Sommerabend"] },
    ...move("2026-04-20", 1_900_00), ...move("2026-09-22", 963_20), ...move("2026-12-14", 150_00),
    ...s.tables.get("donations")!.filter((g) => String(g.row["day"]).startsWith("2026")).map((g): One => ({ day: String(g.row["day"]), cents: Math.round(num(g.row["amount"])! * 100), category: "gifts", text: "", more: { donation_id: link(g.label), text: (g.row["purpose"] as Both | undefined) ?? null } })),
  ];
  let no = 0;
  const write = (year: string, list: readonly One[], created?: string) => {
    for (const e of [...list].sort((a, b) => a.day.localeCompare(b.day))) {
      no += 1;
      s.add("entries", { number_seq: no, year_id: link(`year:${year}`), account_id: link(e.account ?? BANK), category_id: link(`category:${e.category}`), day: e.day, amount: euros(e.cents), text: e.text, sorted: true, created_at: `${created ?? e.day} 20:00`, ...e.more });
    }
  };
  write("2025", LAST);
  write("2026", BEFORE);

  // ── 2027: from the rows of the club's money, and from the bank's own lines ──
  const cents = (row: Made, column = "amount"): number => Math.round(num(row[column])! * 100);
  const wait = { sorted: false };
  const NOW: One[] = [];
  const add = (from: Record<string, Link>, day: string, sum: number, more: Made & { account?: string; category?: string } = {}) => {
    const { account = BANK, category = "fees", ...rest } = more;
    NOW.push({ day, cents: sum, category, text: "", account, more: { text: null, ...from, ...rest } });
  };
  for (const p of s.tables.get("payments")!) if (String(p.row["paid_on"]).startsWith("2027")) add({ payment_id: link(p.label) }, String(p.row["paid_on"]), cents(p.row), p.row["method"] === "online" ? { account: CARDS } : {});
  const lines = s.tables.get("debit_lines")!;
  for (const f of s.tables.get("debit_files")!.filter((x) => x.row["state"] === "booked")) {
    const mine = lines.filter((l) => String((l.row["file_id"] as Link).to) === f.label && ["booked", "returned"].includes(String(l.row["state"])));
    add({ file_id: link(f.label) }, String(f.row["due_on"]), mine.reduce((n, l) => n + cents(l.row), 0), { text: String(f.row["bank_ref"]), ...(f.label === "file:2" ? wait : {}) });
  }
  for (const l of lines.filter((x) => x.row["state"] === "returned")) add({ line_id: link(l.label) }, String(l.row["returned_on"]), -cents(l.row), { text: String(l.row["end_to_end"]) });
  // Gifts that came by the bank's list: the gift names the bank's line, and the book has it from there.
  for (const label of ["gift:butcher", "gift:dora", "gift:dora twice"]) add({ bank_line_id: s.of(label)["bank_line_id"] as Link }, String(s.of(label)["day"]), cents(s.of(label)), { category: "gifts", ...wait });
  add({ bank_line_id: link("line:8") }, "2027-02-02", -50_00, { category: "gifts", ...wait });
  // What no row of the club knows came from the bank's list, as a line of its own.
  const known = new Set(["line:1", "line:4", "line:5", "line:8"]);
  for (const l of s.tables.get("bank_lines")!) if (["Entgelt Januar", "Januar", "Auszahlung", "Spiele Januar"].includes(String(l.row["text"])) && !known.has(l.label)) add({ bank_line_id: link(l.label) }, String(l.row["day"]), cents(l.row), { text: [l.row["name"], l.row["text"]].filter((x) => x !== "").join(", "), ...wait });
  write("2027", NOW, "2027-02-24");
}
