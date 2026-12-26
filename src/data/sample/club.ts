/** What everything in the made-up club stands on: its settings, departments, groups, fee sheet, offices, households and members. */
import { DEPTS, FEES, full, genderOf, GROUPS, HOUSEHOLDS, type Household, type Somebody } from "./ahornfeld.ts";
import { link, person, type Both, type Link, type Sample } from "./maker.ts";
import type { StaffKey } from "./team.ts";

/** Cents, as a column of money holds them. */
export const euros = (cents: number): string => (cents / 100).toFixed(2);
export const named = (p: Somebody): Link => link(`person:${full(p)}`);
export const member = (p: Somebody): Link => link(`member:${full(p)}`);
export const household = (id: string): Household => HOUSEHOLDS.find((h) => h.id === id)!;
/** Somebody by their name, member or not. */
export const somebody = (name: string): Somebody => HOUSEHOLDS.flatMap((h) => [...h.people, h.payer, ...(h.others ?? []).map((o) => o.payer)]).find((p) => full(p) === name)!;

/** Who works at the screen is a member too: their person's row carries their account. */
const WORKS: Record<string, StaffKey> = { "Petra Winkler": "petra", "Murat Aydin": "murat", "Lena Hoffmann": "lena", "Ines Albers": "ines", "Tobias Renk": "tobias", "Goran Ilic": "goran", "Ruth Seidel": "ruth", "Nils Roth": "nils" };
const PLACE = { zip: "99999", town: "Ahornfeld", country: "DE" };
const STREETS = ["Lindenweg", "Mühlgasse", "Am Sportplatz", "Kirchstraße", "Ahornallee", "Bachweg", "Schulstraße", "Feldrain"];
const address = (p: Somebody): string =>
  `${full(p).toLowerCase().replaceAll("ł", "l").replaceAll("ß", "ss").replaceAll("ø", "o").replace(/[äöü]/g, (c) => ({ ä: "ae", ö: "oe", ü: "ue" })[c]!).normalize("NFD").replace(/[^a-z ]/g, "").replaceAll(" ", ".")}@example.com`;

const KINDS: readonly { id: string; name: Both; votes: boolean }[] = [
  { id: "member", name: ["Member", "Mitglied"], votes: true },
  { id: "supporter", name: ["Supporter", "Fördermitglied"], votes: false },
];
const YEAR = { from_on: "2027-01-01", every: "year", part_year: "months" };

export function clubRows(s: Sample): void {
  s.add("settings", {
    club_name: "TSV Ahornfeld 1921 e.V.", short_name: "TSV Ahornfeld", kind: "sport", street: "Am Sportplatz 1", ...PLACE, email: "buero@tsv-ahornfeld.example.com", phone: "+49 40 0000 1921", color: "#c2410c", page_look: "jersey",
    currency: "EUR", year_starts_month: 1, notice_months: 3, only_at_year_end: true, vote_from_age: 16, guardian_votes: false, invite_days: 14, invite_way: "mail",
    office_email: "buero@tsv-ahornfeld.example.com", treasurer_email: "beitrag@tsv-ahornfeld.example.com", board_email: "vorstand@tsv-ahornfeld.example.com", charge_1: "2.50", charge_2: "5.00", return_charge: "bank",
  }, "club");
  KINDS.forEach((k, i) => s.add("member_kinds", { name: k.name, votes: k.votes, position: i + 1, example: true }, `kind:${k.id}`));
  DEPTS.forEach((d, i) => s.add("departments", { name: d.name, strip: d.strip, position: i + 1 }, `department:${d.id}`));
  s.add("department_staff", { department_id: link("department:swim"), user_id: person("ines"), from_on: "2024-04-01" });
  GROUPS.forEach((g, i) => {
    s.add("groups", { department_id: link(`department:${g.dept}`), name: g.name, born_from: g.from, born_to: g.to, place_text: g.place, position: i + 1 }, `group:${g.id}`);
    s.add("training_slots", { group_id: link(`group:${g.id}`), weekday: g.weekday, starts: g.time, minutes: 60, place: g.place, from_on: "2027-01-04" }, `slot:${g.id}`);
  });
  // Tobias's access ends this week.
  s.add("group_staff", { group_id: link("group:dolphins"), user_id: person("tobias"), from_on: "2025-09-01", to_on: "2027-03-07" });
  s.add("group_staff", { group_id: link("group:seahorses"), user_id: person("tobias"), from_on: "2025-09-01", to_on: "2027-03-07" });

  // The fee sheet of 2027.
  s.add("fee_rules", { ...YEAR, code: "base", name: ["Member", "Mitglied"], for_what: "club", kind_id: link("kind:member"), amount: euros(FEES.base.adult), position: 1 }, "fee:base");
  s.add("fee_bands", { rule_id: link("fee:base"), age_to: 17, amount: euros(FEES.base.child) });
  s.add("fee_bands", { rule_id: link("fee:base"), age_from: 18, with_proof: "student", amount: euros(FEES.base.student) });
  s.add("fee_rules", { ...YEAR, code: "supporter", name: ["Supporter", "Fördermitglied"], for_what: "club", kind_id: link("kind:supporter"), replaces_code: "base", amount: euros(FEES.base.supporter), position: 2 }, "fee:supporter");
  s.add("fee_rules", { ...YEAR, code: "family", name: ["Family", "Familie"], for_what: "household", replaces_code: "base", amount: euros(FEES.family), position: 3 }, "fee:family");
  s.add("fee_bands", { rule_id: link("fee:family"), adults_from: 1, children_from: 1, amount: euros(FEES.family) });
  DEPTS.forEach((d, i) => s.add("fee_rules", { ...YEAR, code: d.id, name: d.name, for_what: "department", department_id: link(`department:${d.id}`), amount: euros(d.fee), position: 4 + i }, `fee:${d.id}`));
  s.add("fee_rules", { ...YEAR, code: "joining", name: ["Joining", "Aufnahme"], for_what: "joining", every: "once", part_year: "full", amount: euros(FEES.join), position: 8 }, "fee:joining");
  s.add("fee_rules", { ...YEAR, code: "hours", name: ["Hours not done", "Nicht geleistete Stunden"], for_what: "hours", part_year: "full", amount: euros(FEES.hour), minutes_owed: FEES.hoursOwed * 60, position: 9 }, "fee:hours");

  peopleRows(s);

  const office = (label: string, name: Both, position: number, who: string, from: string, to: string) => {
    s.add("offices", { name, position }, `office:${label}`);
    s.add("office_terms", { office_id: link(`office:${label}`), person_id: named(somebody(who)), from_on: from, to_on: to, handover: {} }, `term:${label}`);
  };
  office("chair", ["Chair", "Vorsitz"], 1, "Petra Winkler", "2025-03-21", "2028-03-31");
  office("deputy", ["Deputy chair", "Stellvertretung"], 2, "Karim Haddad", "2025-03-21", "2028-03-31");
  office("treasurer", ["Treasurer", "Kasse"], 3, "Murat Aydin", "2026-03-20", "2029-03-31");
  office("secretary", ["Secretary", "Schriftführung"], 4, "Lena Hoffmann", "2026-03-20", "2029-03-31");
  office("youth", ["Head of youth", "Jugendleitung"], 5, "Ines Albers", "2024-03-15", "2027-03-31");
  office("equipment", ["Keeper of equipment", "Zeugwart"], 6, "Dirk Naumann", "2024-03-15", "2027-03-31");
}

function peopleRows(s: Sample): void {
  const known = new Set<Somebody>();
  const add = (p: Somebody, h: Household, street: string) => {
    if (known.has(p)) return;
    known.add(p);
    const child = p.kind === "child";
    const mail = h.mail && !child && p.post !== true ? address(p) : null;
    s.add("people", {
      first_name: p.first, last_name: p.last, name: full(p), email: mail, sign_in_email: mail, street, ...PLACE, birth_year: p.born, born_on: p.kind === "none" ? null : `${String(p.born)}-${String(1 + ((p.no! * 7) % 12)).padStart(2, "0")}-${String(1 + ((p.no! * 11) % 28)).padStart(2, "0")}`,
      gender: genderOf(p), language: "de-DE", user_id: WORKS[full(p)] === undefined ? null : person(WORKS[full(p)]!),
    }, `person:${full(p)}`);
  };
  HOUSEHOLDS.forEach((h, i) => {
    const street = `${STREETS[i % STREETS.length]!} ${String(1 + (i % 37))}`;
    for (const p of [h.payer, ...h.people]) add(p, h, street);
    for (const o of h.others ?? []) add(o.payer, h, "Kirchstraße 9");
    if (h.type !== "single" && h.type !== "student" && h.type !== "supporter") {
      s.add("households", { name: h.payer.last, payer_id: named(h.payer) }, `household:${h.id}`);
      for (const p of h.people) s.add("household_people", { household_id: link(`household:${h.id}`), person_id: named(p), as_what: p.kind === "child" ? "child" : "adult" });
    }
    for (const p of h.people) {
      const other = h.others?.find((o) => o.pays.includes(h.people.indexOf(p)));
      s.add("members", { number_seq: p.no, person_id: named(p), kind_id: link(p.kind === "supporter" ? "kind:supporter" : "kind:member"), payer_id: other === undefined ? null : named(other.payer), state: "active", joined_on: `${String(Math.max(1990, Math.min(2026, p.born + 7)))}-01-01` }, `member:${full(p)}`);
      if (p.kind === "student") s.add("proofs", { member_id: member(p), what: "student", valid_until: "2027-09-30", remind_on: "2027-08-31" });
      for (const d of p.depts) {
        const label = `in:${d}:${full(p)}`;
        s.add("department_members", { department_id: link(`department:${d}`), member_id: member(p), from_on: `${String(Math.max(2010, Math.min(2026, p.born + 8)))}-01-01` }, label);
        const group = GROUPS.find((g) => g.dept === d && p.born >= g.from && p.born <= g.to);
        if (group !== undefined) s.add("group_members", { group_id: link(`group:${group.id}`), department_member_id: link(label) }, `place:${group.id}:${full(p)}`);
      }
    }
  });
  // A mother the office has checked, and what she said for her daughter.
  const [selin, , mila, emil] = household("brandt").people as [Somebody, Somebody, Somebody, Somebody];
  for (const child of [mila, emil])
    s.add("guardian_links", { guardian_id: named(selin), person_id: named(child), state: "active", guardian_proved_at: "2026-09-02 18:20", office_confirmed_at: "2026-09-03 19:05", warn_on: child === mila ? "2033-03-12" : null });
  s.change(`member:${full(mila)}`, { trainer_phone: "+49 40 0000 0188", photo_website: true });
  s.add("consents", { person_id: named(mila), member_id: member(mila), purpose: "photo_website", state: "given", given_at: "2026-09-02 18:24", given_by_id: named(selin), text_version: "2026-1" });
}
