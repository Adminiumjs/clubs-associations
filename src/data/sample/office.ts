/** What the office's part of the sample adds: who asks to join, who gives notice, whose papers are missing, and the days the hall is shut. */
import { madeUpIban } from "../../sepa/made-up.ts";
import { member, named, somebody } from "./club.ts";
import { link, person, type Sample } from "./maker.ts";

const HOME = { zip: "99999", town: "Ahornfeld", language: "de-DE" };

export function officeRows(s: Sample): void {
  // A mother asks for her two children, this afternoon.
  const marie = s.add("applications", {
    first_name: "Marie", last_name: "Castellan", email: "marie.castellan@example.com", phone: "+49 40 0000 0231", street: "Mühlgasse 14", ...HOME, payer_is: "applicant", payer_promise_at: "2027-03-01 17:18",
    mandate_wanted: true, iban: madeUpIban(9231), last4: madeUpIban(9231).slice(-4), holder: "Marie Castellan", typed_at: "2027-03-01 17:20", statutes_version: "2025-1", wanted_from: "2027-04-01",
  }, "application:castellan");
  const wants = (first: string, born: string, gender: string, department: string, consents: readonly string[]) =>
    s.add("application_people", { application_id: marie, first_name: first, last_name: "Castellan", born_on: born, gender, kind_id: link("kind:member"), departments_wanted: [departmentNo(s, department)], consents });
  wants("Noé", "2016-05-14", "male", "swim", []);
  wants("Lia", "2019-09-02", "female", "gym", ["photo_website"]);

  // A mother gives notice for her son.
  const [grace, daniel] = [somebody("Grace Okafor"), somebody("Daniel Okafor")];
  s.add("guardian_links", { guardian_id: named(grace), person_id: named(daniel), state: "active", guardian_proved_at: "2026-09-08 19:12", office_confirmed_at: "2026-09-10 18:30" });
  s.add("notices", { person_id: named(daniel), member_id: member(daniel), received_on: "2027-03-01", from_whom: "guardian", guardian_id: named(grace), wanted_on: "2027-12-31", last_day: "2027-12-31" });
  s.change("member:Daniel Okafor", { trainer_phone: "+49 40 0000 0166", photo_website: true, photo_press: true });
  for (const purpose of ["photo_website", "photo_press"]) s.add("consents", { person_id: named(daniel), member_id: member(daniel), purpose, state: "given", given_at: "2026-09-08 19:14", given_by_id: named(grace), text_version: "2026-1" });

  // A student's proof has run out, and a grandmother's mails come back.
  const [proof] = [...s.tables.get("proofs")!].filter(({ row }) => row["member_id"] instanceof Object && (row["member_id"] as { to: string }).to === "member:Carla Bruns");
  s.change(proof!.label, { valid_until: "2027-02-28", remind_on: "2027-01-29" });
  s.change("person:Helga Lorenz", { bounced_at: "2027-01-22 08:04" });

  // Certificates: looked at and noted, never kept.
  const shown = (name: string, issued: string, seen: string, next: string) => s.add("certificate_notes", { person_id: named(somebody(name)), issued_on: issued, seen_on: seen, seen_by: person("goran"), next_on: next });
  shown("Tobias Renk", "2025-08-28", "2025-09-10", "2030-08-28");
  shown("Ines Albers", "2022-03-16", "2022-04-06", "2027-03-16");
  shown("Jana Pohl", "2024-01-15", "2024-02-07", "2029-01-15");

  s.add("closures", { from_on: "2027-05-06", to_on: "2027-05-08", reason: ["Hall closed for repairs", "Halle wird repariert"] });
}
/** A list of departments holds their numbers: in the sample's memory a row's number is its place in its table. */
const departmentNo = (s: Sample, id: string): string => String(s.tables.get("departments")!.findIndex(({ label }) => label === `department:${id}`) + 1);
