/**
 * The people of the made-up club "TSV Ahornfeld 1921 e.V.": 240 members in 150 households. The stories are written by hand,
 * the rest is drawn from one seed, so every run gives the same club. Nobody in it exists.
 */
export type KindOf = "adult" | "child" | "student" | "supporter" | "none";
export type DeptId = "football" | "gym" | "swim" | "brass";
/** Amounts in cents. */
export const FEES = { base: { adult: 9600, child: 4800, student: 6000, supporter: 3600, none: 0 }, family: 18000, join: 1000, hour: 1000, hoursOwed: 10 } as const;
export const DEPTS: readonly { id: DeptId; fee: number; strip: string; name: readonly [string, string] }[] = [
  { id: "football", fee: 4800, strip: "bars", name: ["Football", "Fußball"] },
  { id: "gym", fee: 3600, strip: "diagonal", name: ["Gymnastics", "Turnen"] },
  { id: "swim", fee: 2400, strip: "steps", name: ["Swimming", "Schwimmen"] },
  { id: "brass", fee: 3000, strip: "hoops", name: ["Brass band", "Blaskapelle"] },
];
type Both = readonly [string, string];
export const POOL: Both = ["Ahornfeld pool", "Hallenbad Ahornfeld"];
const GROUND: Both = ["Ahornfeld ground", "Sportplatz Ahornfeld"];
const SCHOOL: Both = ["School hall", "Turnhalle der Schule"];
export interface SampleGroup { id: string; dept: DeptId; name: readonly [string, string]; from: number; to: number; weekday: string; time: string; place: Both }
const group = (id: string, dept: DeptId, name: readonly [string, string], from: number, to: number, weekday: string, time: string, place: Both): SampleGroup => ({ id, dept, name, from, to, weekday, time, place });
export const GROUPS: readonly SampleGroup[] = [
  group("kickers", "football", ["Little kickers", "Bambini"], 2019, 2021, "wed", "16:30", GROUND),
  group("under13", "football", ["Under 13", "D-Jugend"], 2015, 2018, "wed", "17:30", GROUND),
  group("tumblers", "gym", ["Tumblers", "Purzelturnen"], 2018, 2021, "thu", "16:00", SCHOOL),
  group("beam", "gym", ["Floor and beam", "Geräteturnen"], 2012, 2017, "thu", "17:15", SCHOOL),
  group("dolphins", "swim", ["Dolphins", "Delfine"], 2015, 2018, "tue", "17:00", POOL),
  group("seahorses", "swim", ["Seahorses", "Seepferdchen"], 2019, 2021, "tue", "16:00", POOL),
  group("notes", "brass", ["First notes", "Erste Töne"], 2012, 2018, "fri", "16:00", ["Band room", "Probenraum"]),
];

export interface Somebody {
  first: string;
  last: string;
  born: number;
  kind: KindOf;
  depts: DeptId[];
  /** The member's number; nobody who only pays has one. */
  no?: number;
  /** Gets letters by post. */
  post?: boolean;
}
export interface Household {
  id: string;
  type: "four" | "three" | "couple" | "child" | "single" | "student" | "supporter";
  people: Somebody[];
  payer: Somebody;
  way: "debit" | "transfer";
  mail: boolean;
  /** Who else pays for some of them: a grandmother for one child. */
  others?: { payer: Somebody; pays: number[]; mandate: string; last4: string }[];
  /** What was billed last year, where it is not this year's sum; null for whoever is new. */
  last?: number | null;
  lastPayer?: string;
  free?: boolean;
  mandate?: string;
  mandateSince?: string;
  mandateUsed?: string;
  last4?: string;
  plain?: boolean;
}

let seed = 1921;
const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
const words = (text: string): string[] => text.trim().split(" ");
const LAST = words(
  "Ackermann Arslan Bauer Baum Becker Berg Bergmann Bianchi Böhm Brinkmann Busch Celik Christensen Conrad Dietz Dorn Ebert " +
  "Engel Fischer Fontana Frank Friedrich Fuchs Funke Garcia Gerlach Graf Groß Hahn Hansen Hartmann Heinz Herzog Horn Huber " +
  "Ivanova Jahn Jansen Kaiser Kaya Keller Klein Koch Kowalski Kraft Krause Krüger Kuhn Kurz Lambert Lehmann Lindner " +
  "Lorenzen Ludwig Maier Marin Martens Mertens Meyer Moretti Möller Mutlu Nguyen Novak Otte Özdemir Paulsen Pereira Peters " +
  "Pfeiffer Pohlmann Popescu Quast Radu Rasmussen Reimers Richter Riedel Ritter Rossi Sahin Sander Santos Schäfer Schilling " +
  "Schmitt Scholz Schreiber Schubert Schulte Schwarz Seifert Simon Sommer Stein Steiner Tahiri Thomsen Tran Uhland Urban " +
  "Vogel Vogt Voss Wagner Walter Weber Wendt Werner Wiese Wilk Winter Wolf Yilmaz Zander Ziegler Zimmer ",
);
const FIRST = words(
  "Anna Bernd Birgit Claudia Daniela Dieter Elif Erik Eva Frank Franziska Georg Gisela Hannah Heike Henning Ibrahim Inga " +
  "Jan Jens Julia Kai Karin Katrin Lars Laura Lukas Maja Manfred Maria Markus Martin Mehmet Michael Monika Nadine Nina Olaf " +
  "Paula Peter Rainer Renate Sabine Sandra Silke Simon Stefan Susanne Sven Tanja Thomas Tim Ute Uwe Vera Volker Walter " +
  "Wiebke Yasmin ",
);
const KIDS = words(
  "Ada Alma Anton Arda Ben Clara David Ela Elias Emma Finn Frida Greta Hugo Ida Jakob Jette Jona Juna Karl Kerem Lena Leni " +
  "Levi Lina Lotte Luis Malte Marie Mats Mia Milan Mina Moritz Nele Nico Noah Nora Oskar Paul Pia Romy Samuel Sofia Theo " +
  "Tilda Vito Zoe ",
);
const WOMEN = new Set(words(
  "Selin Mila Agnieszka Zofia Grace Ruth Carla Nadia Irina Ulla Rita Deniz Ayla Petra Lena Jana Ines Laura Nora Mina Nina " +
  "Silke Juna Ute Greta Romy Sabine Emma Hannah Tanja Ida Monika Tilda Katrin Franziska Claudia Marie Susanne Leni Heike " +
  "Paula Nadine Alma Birgit Elif Maja Inga Gisela Anna Daniela Ada Zoe Nele Jette Frida Clara Ela Eva Yasmin Karin Julia ",
));

const all: Household[] = [];
const P = (first: string, last: string, born: number, kind: KindOf, depts: DeptId[] = []): Somebody => ({ first, last, born, kind, depts });
const add = (id: string, type: Household["type"], people: Somebody[], more: Partial<Household> = {}): void => void all.push({ id, type, people, way: "debit", mail: true, payer: people[0]!, ...more });
const kid = (first: string, last: string, born: number, depts: DeptId[] = []) => P(first, last, born, "child", depts);
const adult = (first: string, last: string, born: number, depts: DeptId[] = []) => P(first, last, born, "adult", depts);
const single = (first: string, last: string, born: number, depts: DeptId[] = [], more: Partial<Household> = {}) => add(`${first}-${last}`.toLowerCase(), "single", [adult(first, last, born, depts)], more);

add("brandt", "four", [adult("Selin", "Brandt", 1986), adult("Jonas", "Brandt", 1984, ["football"]), kid("Mila", "Brandt", 2015, ["swim", "gym"]), kid("Emil", "Brandt", 2018, ["football"])], { last: 28800, last4: "3000", mandate: "TSV-0188", mandateSince: "2019-02-04" });
add("nowak", "four", [adult("Agnieszka", "Nowak", 1985), adult("Piotr", "Nowak", 1983), kid("Zofia", "Nowak", 2014, ["gym"]), kid("Jan", "Nowak", 2017, ["gym"])], { last: 18000 });
add("okafor", "three", [adult("Grace", "Okafor", 1988), kid("Daniel", "Okafor", 2014, ["football"]), kid("Ruth", "Okafor", 2017, ["brass"])], { others: [{ payer: P("Helga", "Lorenz", 1951, "none"), pays: [2], mandate: "TSV-0214", last4: "9034" }] });
add("weiss", "child", [kid("Tim", "Weiss", 2013, ["football", "gym"])], { payer: P("Anke", "Weiss", 1981, "none"), way: "transfer" });
single("Leon", "Marek", 2008, [], { way: "transfer", last: 4800, lastPayer: "Beata Marek" });
add("bruns", "student", [P("Carla", "Bruns", 2003, "student")]);
single("Ewald", "Thiel", 1949, ["brass"], { mail: false, mandateUsed: "2024-03-12" });
single("Hermann", "Stolz", 1938, [], { free: true, mail: false });
single("Nadia", "Haddad", 1990, [], { last4: "4410", mandate: "TSV-0412", mandateSince: "2024-03-12" });
single("Sven", "Lüders", 1992, ["football"], { last4: "6120" });
single("Irina", "Petrov", 1979, ["gym"], { last4: "2207" });
single("Kurt", "Behrens", 1961, [], { way: "transfer" });
single("Ulla", "Haas", 1955, [], { way: "transfer" });
single("Pavel", "Dvorak", 1987, [], { way: "transfer" });
add("olsen", "supporter", [P("Rita", "Olsen", 1958, "supporter")], { way: "transfer" });
single("Łukasz", "Wilk", 1988, ["football"]);
add("aydin", "four", [adult("Murat", "Aydin", 1979), adult("Deniz", "Aydin", 1981), kid("Ayla", "Aydin", 2012, ["swim"]), kid("Can", "Aydin", 2016, ["football"])]);
for (const [f, l, b, d] of [
  ["Petra", "Winkler", 1966, []],
  ["Karim", "Haddad", 1974, ["football"]],
  ["Lena", "Hoffmann", 1983, ["gym"]],
  ["Dirk", "Naumann", 1959, []],
  ["Tobias", "Renk", 1991, ["swim"]],
  ["Jana", "Pohl", 1997, ["gym"]],
  ["Ruth", "Seidel", 1957, []],
  ["Goran", "Ilic", 1963, ["brass"]],
  ["Nils", "Roth", 1980, ["football"]],
] as [string, string, number, DeptId[]][]) single(f, l, b, d);
add("albers", "couple", [adult("Ines", "Albers", 1976, ["swim"]), adult("Holger", "Albers", 1972)]);

const names = new Set(all.map((h) => h.payer.last));
let at = 0;
const newLast = (): string => {
  while (names.has(LAST[at % LAST.length]!)) at += 1;
  const name = LAST[at % LAST.length]!;
  names.add(name);
  if (at >= LAST.length - 1) names.clear();
  at += 1;
  return name;
};
LAST.splice(0, LAST.length, ...LAST.map((x) => [rnd(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
const year = (from: number, to: number): number => from + Math.floor(rnd() * (to - from + 1));
const WANT: Record<Household["type"], number> = { four: 18, three: 12, couple: 12, child: 22, single: 62, student: 8, supporter: 16 };
const seen = new Set(all.flatMap((h) => h.people.map((p) => p.first + p.last)));
const fresh = (list: readonly string[], last: string): string => {
  let first: string;
  do first = pick(list);
  while (seen.has(first + last));
  seen.add(first + last);
  return first;
};
for (const [type, wanted] of Object.entries(WANT) as [Household["type"], number][])
  while (all.filter((h) => h.type === type).length < wanted) {
    const last = newLast();
    const id = `${type}-${String(all.length)}`;
    const A = (from: number, to: number, kind: KindOf = "adult") => P(fresh(FIRST, last), last, year(from, to), kind);
    const K = () => P(fresh(KIDS, last), last, year(2011, 2021), "child");
    if (type === "four") add(id, type, [A(1974, 1990), A(1974, 1990), K(), K()]);
    if (type === "three") add(id, type, [A(1974, 1990), A(1974, 1990), K()]);
    if (type === "couple") add(id, type, [A(1948, 1985), A(1948, 1985)]);
    if (type === "child") add(id, type, [K()], { payer: A(1974, 1990, "none") });
    if (type === "single") add(id, type, [A(1946, 2004)]);
    if (type === "student") add(id, type, [A(2000, 2008, "student")]);
    if (type === "supporter") add(id, type, [A(1944, 1985, "supporter")]);
  }
const drawn = (type: Household["type"]) => all.filter((h) => h.type === type && /-\d+$/.test(h.id));
for (const h of drawn("single").slice(0, 5)) Object.assign(h, { way: "transfer", plain: true });
// Seven payers are new.
for (const h of drawn("single").slice(5, 12)) Object.assign(h, { last: null, plain: true });
for (const h of drawn("supporter").slice(0, 4)) h.way = "transfer";
for (const h of drawn("couple").slice(0, 3)) Object.assign(h, { way: "transfer", plain: true });
// Five payers have no mail address; one more member gets letters by post.
for (const h of [...drawn("single").filter((x) => x.plain !== true && x.payer.born < 1965).slice(0, 2), ...drawn("supporter").slice(5, 7)]) h.mail = false;
drawn("couple").find((h) => h.plain !== true)!.people[1]!.post = true;
// Nineteen under eighteen are old enough to vote.
all.filter((h) => /-\d+$/.test(h.id)).flatMap((h) => h.people.filter((p) => p.kind === "child")).filter((_, i) => i % 3 === 1).slice(0, 19).forEach((p) => { p.born = 2010; });

// Places in the departments, filled up to their counts.
const COUNT: Record<DeptId, number> = { swim: 52, gym: 64, football: 58, brass: 26 };
const feeOf = (d: DeptId): number => DEPTS.find((x) => x.id === d)!.fee;
const inDept = (d: DeptId): number => all.flatMap((h) => h.people).filter((p) => p.depts.includes(d)).length;
const pool = all
  .filter((h) => /-\d+$/.test(h.id) && h.plain !== true && h.type !== "supporter")
  .flatMap((h) => h.people.map((p) => ({ p, h, r: rnd() + (p.kind === "child" ? 0 : 0.55) })))
  .sort((a, b) => a.r - b.r);
const extra = (h: Household): number => h.people.reduce((sum, p) => sum + p.depts.reduce((all, d) => all + feeOf(d), 0), 0);
const place = (d: DeptId, fits: (p: Somebody) => boolean): void => {
  for (const pass of [1, 2])
    for (const { p, h } of pool) if (inDept(d) < COUNT[d] && p.depts.length < pass && !p.depts.includes(d) && extra(h) + feeOf(d) <= (h.type === "four" ? 144 : 150) * 100 && fits(p)) p.depts.push(d);
};
const dolphin = (p: Somebody): boolean => p.born >= 2015 && p.born <= 2018;
for (const { p } of pool) if (all.flatMap((h) => h.people).filter((x) => x.depts.includes("swim") && dolphin(x)).length < 14 && dolphin(p)) p.depts.push("swim");
place("brass", (p) => p.born <= 2018);
place("football", (p) => p.born >= 1972);
place("swim", (p) => !dolphin(p));
place("gym", () => true);

// The numbers: the Brandts hold 1023 to 1026.
let no = 1001;
all.find((h) => h.id === "brandt")!.people.forEach((p, i) => { p.no = 1023 + i; });
for (const [, h] of all.filter((x) => x.id !== "brandt").map((x) => [rnd(), x] as const).sort((a, b) => a[0] - b[0]))
  for (const p of h.people) {
    if (no === 1023) no = 1027;
    p.no = no++;
  }
let ref = 100;
const refs = new Set(["TSV-0188", "TSV-0214", "TSV-0412", "TSV-0588"]);
for (const h of all)
  if (h.way === "debit" && h.free !== true) {
    while (h.mandate === undefined) {
      const next = `TSV-0${String(++ref)}`;
      if (!refs.has(next)) h.mandate = next;
    }
    h.last4 ??= String(year(1000, 9999));
  }

export const HOUSEHOLDS: readonly Household[] = all;
export const full = (p: Somebody): string => `${p.first} ${p.last}`;
const MEMBERS = all.flatMap((h) => h.people);
const quiet = new Set(MEMBERS.filter((p) => p.no! >= 1028 && p.no !== 1069 && p.no !== 1174).filter((_, i) => i % 6 === 2).slice(0, 31));
/** Said by whoever wanted to: thirty-one gave no answer. */
export const genderOf = (p: Somebody): string | null => (quiet.has(p) ? null : p.no === 1143 || p.no === 1210 ? "diverse" : WOMEN.has(p.first) ? "female" : "male");
