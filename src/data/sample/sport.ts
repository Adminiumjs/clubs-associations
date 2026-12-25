/** Training, helping and hours of the made-up club: who came on the last Tuesdays, the spring party, and what members have done this season. */
import { TABLES } from "../../manifest/tables.ts";
import { HOUSEHOLDS } from "./ahornfeld.ts";
import { member, named, somebody } from "./club.ts";
import { dayOf, later, link, person, type Both, type Made, type Sample } from "./maker.ts";

const knows = (table: string, column?: string): boolean => TABLES.some((t) => t.ref === table && (column === undefined || t.columns.some((c) => c.ref === column)));
/** Columns the app's tables do not have yet are left out. */
const only = (table: string, row: Made): Made => Object.fromEntries(Object.entries(row).filter(([c]) => knows(table, c)));

const POOL: Both = ["Ahornfeld pool", "Hallenbad Ahornfeld"];
/** The Tuesdays with a list, and who was missing on each; the last one is still open. */
const DOLPHINS: readonly (readonly [day: string, away: readonly string[], excused: readonly string[]] | readonly [day: string])[] = [
  ["2027-02-09", ["Zoe Klein"], ["Nora Berg", "Arda Moretti"]],
  ["2027-02-16", ["Juna Busch"], ["Mila Brandt"]],
  ["2027-02-23"],
];
const SILENT = ["Arda Moretti", "Juna Busch", "Juna Wendt", "Mina Fischer", "Nele Funke", "Zoe Klein"];
const NO_PHOTOS = ["Arda Moretti", "Mina Fischer"];
interface Work { what: Both; from: string; to: string; wanted: number; who: readonly string[] }
const PARTY: { day: string; name: Both; duties: readonly Work[] } = {
  day: "2027-04-24", name: ["Spring party", "Frühlingsfest"],
  duties: [
    { what: ["Putting up tents", "Zelte aufbauen"], from: "08:00", to: "10:00", wanted: 4, who: ["Volker Thomsen", "Lars Santos", "Thomas Horn", "Jan Moretti"] },
    { what: ["Cake, first shift", "Kuchen, erste Schicht"], from: "11:00", to: "14:00", wanted: 3, who: ["Monika Lambert", "Nadine Ivanova"] },
    { what: ["Grill", "Grill"], from: "11:00", to: "15:00", wanted: 2, who: ["Rainer Scholz"] },
    { what: ["Cake, second shift", "Kuchen, zweite Schicht"], from: "14:00", to: "17:00", wanted: 3, who: ["Laura Wiese", "Birgit Wiese", "Maja Stein"] },
    { what: ["Taking tents down", "Zelte abbauen"], from: "17:00", to: "19:00", wanted: 4, who: ["Jens Keller"] },
  ],
};
const DONE: readonly (readonly [who: string, day: string, minutes: number, what: Both])[] = [
  ["Volker Thomsen", "2027-01-16", 240, ["Clearing the snow at the pool", "Schnee räumen am Bad"]],
  ["Katrin Brinkmann", "2027-01-16", 120, ["Clearing the snow at the pool", "Schnee räumen am Bad"]],
  ["Simon Richter", "2027-02-13", 180, ["Timing at the winter gala", "Zeitnahme beim Wintergala"]],
  ["Selin Brandt", "2027-02-13", 120, ["Cake at the winter gala", "Kuchen bei der Wintergala"]],
];
/** Hours the fee sheet asks of everybody from sixteen on. */
const ASKED = 600;

export function sportRows(s: Sample): void {
  const places = (group: string): string[] => s.tables.get("group_members")!.map((m) => m.label).filter((l) => l.startsWith(`place:${group}:`));
  const training = (group: string, day: string, starts: string, state: string): string => {
    const label = `training:${group}:${day}`;
    s.add("trainings", { slot_id: link(`slot:${group}`), slot_on: day, group_id: link(`group:${group}`), starts_at: `${day} ${starts}`, ends_at: later(`${day} ${starts}`, 60), place: POOL, state }, label);
    return label;
  };
  const mark = (at: string, place: string, how: string, more: Made = {}) =>
    s.add("attendance", only("attendance", { training_id: link(at), person_id: named(somebody(place.split(":")[2]!)), group_member_id: link(place), mark: how, said_by: "trainer", ...more }));
  for (const [day, away, excused] of DOLPHINS) {
    const at = training("dolphins", day, "17:00", away === undefined ? "planned" : "held");
    const small = training("seahorses", day, "16:00", "held");
    for (const p of places("seahorses")) mark(small, p, "here");
    if (away !== undefined) for (const p of places("dolphins")) mark(at, p, away.includes(p.split(":")[2]!) ? "away" : excused!.includes(p.split(":")[2]!) ? "excused" : "here");
  }
  // Mila has to go to the dentist tomorrow: her mother wrote it on Sunday.
  const selin = somebody("Selin Brandt");
  const tomorrow = training("dolphins", "2027-03-02", "17:00", "planned");
  mark(tomorrow, "place:dolphins:Mila Brandt", "excused", { guardian_id: named(selin), said_by: "member", note: ["dentist", "Zahnarzt"] });
  // Whom to call, and who may be in which picture: most families said yes to all of it.
  for (const p of places("dolphins")) {
    const [child, n] = [somebody(p.split(":")[2]!), places("dolphins").indexOf(p)];
    const who = member(child).to;
    if (s.of(who)["trainer_phone"] === undefined && !SILENT.includes(p.split(":")[2]!)) s.change(who, { trainer_phone: `+49 40 5550 ${String(210 + n).padStart(4, "0")}` });
    if (p.endsWith("Mila Brandt") || NO_PHOTOS.includes(p.split(":")[2]!)) continue;
    s.change(who, { photo_website: true, photo_press: true, photo_social: true });
    const home = HOUSEHOLDS.find((h) => h.people.includes(child))!;
    for (const purpose of ["photo_website", "photo_press", "photo_social"]) s.add("consents", { person_id: named(child), purpose, state: "given", given_at: "2026-09-08 18:40", given_by_id: named(home.payer), text_version: "2026-1" });
  }
  // Karl came to the swimmers at New Year.
  s.change("in:swim:Karl Maier", { from_on: "2027-01-01" });
  if (knows("training_guests")) s.add("training_guests", { training_id: link("training:seahorses:2027-02-23"), name: "Noé", settled: false });
  if (knows("child_notes")) {
    const note = (place: string, row: Made) => {
      s.change(place, { has_note: true });
      s.add("child_notes", { group_member_id: link(place), written_by: person("ines"), ...row });
    };
    note("place:dolphins:Elias Kaiser", { call_name: ["His father", "Der Vater"], call_phone: "+49 40 5550 0142", care: ["Nuts. His pen is in the red bag.", "Nüsse. Sein Pen ist in der roten Tasche."], goes: "alone", said_by: ["His father", "Der Vater"], said_on: "2027-01-12" });
    note("place:seahorses:Karl Maier", { call_name: ["His mother", "Die Mutter"], call_phone: "+49 40 5550 0127", goes: "named", fetched_by: ["His mother or his grandmother", "Die Mutter oder die Oma"], said_by: ["His mother", "Die Mutter"], said_on: "2027-01-05" });
  }

  for (const d of PARTY.duties) {
    const label = `duty:${d.what[0]}`;
    s.add("duties", only("duties", { title: d.what, event: PARTY.name, day: PARTY.day, starts_at: `${PARTY.day} ${d.from}`, ends_at: `${PARTY.day} ${d.to}`, place: ["Club house", "Vereinsheim"], people_wanted: d.wanted, open: true, department_id: link("department:swim") }), label);
    for (const who of d.who) s.add("duty_people", { duty_id: link(label), member_id: member(somebody(who)), person_id: named(somebody(who)), state: "coming" });
  }
  const done = new Map<string, number>();
  for (const [who, day, minutes, what] of DONE) {
    s.add("hours", { member_id: member(somebody(who)), person_id: named(somebody(who)), department_id: link("department:swim"), season: "2027", day, minutes, what, state: "confirmed", confirmed_by: person("ines") });
    done.set(who, (done.get(who) ?? 0) + minutes);
  }
  s.add("hours", { member_id: member(somebody("Rainer Scholz")), person_id: named(somebody("Rainer Scholz")), department_id: link("department:swim"), season: "2027", day: "2027-02-27", minutes: 90, what: ["Mended the lane ropes", "Leinen geflickt"], state: "noted" });

  // Nobody under sixteen owes hours; what is open stands on each member's own page.
  s.add("fee_bands", { rule_id: link("fee:hours"), age_to: 15, amount: "0.00" });
  const free = new Set((s.tables.get("fee_exceptions") ?? []).map(({ row }) => JSON.stringify(row["member_id"])));
  for (const p of HOUSEHOLDS.flatMap((h) => h.people)) {
    const born = dayOf(String(s.of(`person:${p.first} ${p.last}`)["born_on"]));
    if (born > "2011-01-01" || free.has(JSON.stringify(member(p)))) continue;
    s.change(member(p).to, { hours_open: Math.max(0, ASKED - (done.get(`${p.first} ${p.last}`) ?? 0)) });
  }

  // Long with the club: the ones who are thanked this year.
  for (const [since, names] of [["1977-04-01", ["Ruth Seidel", "Dirk Naumann"]], ["1987-09-01", ["Goran Ilic", "Walter Pereira"]], ["2002-05-01", ["Eva Schäfer", "Lars Bauer", "Thomas Horn", "Uwe Zander"]]] as const)
    for (const who of names) s.change(member(somebody(who)).to, { joined_on: since });
}
