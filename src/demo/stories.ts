/**
 * The stories: a few steps each, seen through the eyes of whoever does them. A step is an open page and one thing to do or to
 * see there. Whether it is done is read from the club's own rows, so it counts however somebody got there; and what a visitor
 * skipped is done by the person whose step it was, so every page has something on it.
 *
 * Demo build only.
 */
import type { IconName } from "../components/icons.ts";
import { idOf, num, yes, type Row } from "../data/rows.ts";
import { addDays } from "../i18n/format.ts";
import type { MessageKey } from "../i18n/en.ts";
import type { StaffKey } from "../data/sample/team.ts";
import type { StaffPort } from "../staff/port.ts";
import type { CustomerView, StaffView } from "../surface-nav.ts";
import type { DemoClub, Season } from "./company.ts";

/** Whose eyes: somebody who works for the club, a member, or somebody who is none yet. */
export type Eyes =
  | { side: "staff"; id: StaffKey }
  | { side: "member"; as: "site" }
  | { side: "member"; as: "person"; id: string };
export interface Place {
  eyes: Eyes;
  view: StaffView | CustomerView;
  rest?: string | null;
  /** False: a phone without a signal. What is pressed there does not leave it. */
  signal?: boolean;
}
/** The highest id of each table when a story began: what is above it, the visitor made. */
export type Marks = ReadonlyMap<string, number>;
export interface Scene { c: DemoClub; marks: Marks }
/** A scene in which somebody of the club can still do something. */
export interface Before extends Scene { as: (who: StaffKey) => Promise<StaffPort> }
export interface Step {
  at: (s: Scene) => Place;
  /** The clock goes on to this moment, written as the sample writes its days, or as the rows have it. */
  when?: string | ((s: Scene) => number);
  /** What has to have happened before the clock goes on, where the visitor did not do it. */
  before?: (s: Before) => Promise<void>;
  /** What has happened by the time the page opens, once the clock has gone on. */
  ready?: (s: Before) => Promise<void>;
  /** Without it, there is only something to see. */
  done?: (s: Scene) => boolean;
  /** The button to press, by the app's own word for it. */
  press?: MessageKey;
}
export interface Story { id: string; icon: IconName; season?: Season; steps: readonly Step[] }

export const marksOf = (c: DemoClub): Marks => new Map([...c.rows].map(([ref, rows]) => [ref, rows.reduce((top, r) => Math.max(top, Number(r["id"])), 0)]));
const made = ({ c, marks }: Scene, ref: string): Row[] => c.rows.get(ref)!.filter((r) => Number(r["id"]) > (marks.get(ref) ?? 0));
const id = (row: Row): string => String(row["id"]);
const all = ({ c }: Scene, ref: string): Row[] => c.rows.get(ref)!;
const staff = (who: StaffKey, view: StaffView, rest: string | null = null): Place => ({ eyes: { side: "staff", id: who }, view, rest });
const member = (person: Row, view: CustomerView, rest: string | null = null): Place => ({ eyes: { side: "member", as: "person", id: id(person) }, view, rest });

// ── the fee run ──
const term = ({ c }: Scene): string => c.on("2027-01-01", "").slice(0, 4);
const run = (s: Scene): Row | null => made(s, "fee_runs").at(-1) ?? null;
const isWhole = (s: Scene, r: Row): boolean => all(s, "bills").filter((b) => idOf(b["run_id"]) === id(r)).length === num(r["payers_wanted"]);
const due = (s: Scene): string => String(run(s)!["due_on"]).slice(0, 10);
const told = (s: Scene): boolean => { const r = run(s); return r !== null && r["state"] === "announced" && !all(s, "bills").some((b) => idOf(b["run_id"]) === id(r) && b["state"] === "draft"); };
async function saved(s: Before): Promise<Row> {
  const there = run(s);
  const { answersOf, finishRun, preview, readyForLook, saveRun } = await import("../staff/ports/money.ts");
  const murat = await s.as("murat");
  // The day the page itself proposes.
  const dueOn = (await import("../screens/money/CheckRun.tsx")).usualDue(murat, all(s, "settings")[0]!, term(s));
  let row = there;
  if (row === null) row = await saveRun(murat, { title: s.c.said(["Fees 2027", "Beiträge 2027"]), term: term(s), dueOn } as Parameters<typeof saveRun>[1], await preview(murat, { term: term(s), dueOn }));
  else if (!isWhole(s, row)) await finishRun(murat, row, await preview(murat, { term: term(s), dueOn }, answersOf(row) as Parameters<typeof preview>[2]));
  if (row["state"] === "writing") await readyForLook(murat, id(row));
  return run(s)!;
}
async function announced(s: Before): Promise<void> {
  const row = await saved(s);
  const { announce, lettersPosted } = await import("../staff/ports/money.ts");
  if (!told(s)) await announce(await s.as("petra"), id(row));
  // The letters to whoever has no mail are in the post too.
  const { byPost } = await import("../screens/money/logic/behind.ts");
  const people = new Map(all(s, "people").map((p) => [id(p), p]));
  const wait = all(s, "bills").filter((b) => idOf(b["run_id"]) === id(row) && b["way"] === "debit" && b["posted_on"] == null && byPost(people.get(String(b["payer_id"]))));
  if (wait.length > 0) await lettersPosted(await s.as("murat"), wait, String(wait[0]!["noticed_on"]).slice(0, 10));
}

// ── a debit that came back ──
const back = (s: Scene, name: string): Row => s.c.seek("debit_lines", (l) => l["state"] === "returned" && idOf(l["payer_id"]) === id(s.c.person(name)), `debit of ${name} that came back`);
const billOf = (s: Scene, name: string): Row => s.c.seek("bills", (b) => id(b) === idOf(back(s, name)["bill_id"]), `bill of ${name}`);
/** Somebody decided what comes next: it is debited again, paid some other way, or waits for a transfer. */
const decided = (s: Scene, name: string): boolean => {
  const [line, bill] = [back(s, name), billOf(s, name)];
  return yes(bill["is_paid"]) || bill["state"] !== "announced" || bill["way"] !== "debit" || String(bill["due_on"]).slice(0, 10) > String(line["due_on"]).slice(0, 10);
};

/** Money that is not there today may be there in two weeks. */
async function triedAgain(s: Before): Promise<void> {
  if (decided(s, "Sven Lüders")) return;
  const line = back(s, "Sven Lüders");
  await (await import("../screens/money/logic/bank.ts")).comesNext(await s.as("murat"), all(s, "settings")[0]!, line, "again", String(line["returned_on"]).slice(0, 10));
}
async function paid(s: Before): Promise<void> {
  if (!yes(billOf(s, "Irina Petrov")["is_paid"])) await (await import("./visitor.ts")).payFor(s.c, id(s.c.person("Irina Petrov")), id(billOf(s, "Irina Petrov")));
}

// ── somebody joins ──
const applied = (s: Scene): Row | null => made(s, "applications").at(-1) ?? null;
/** The person the visitor signed up, once they are a member. */
export const ownPerson = (s: Scene): Row | null => {
  const application = applied(s);
  return application?.["state"] !== "accepted" ? null : (made(s, "people").find((p) => p["first_name"] === application["first_name"] && p["last_name"] === application["last_name"]) ?? made(s, "people")[0] ?? null);
};
async function hasApplied(s: Before): Promise<Row> {
  if (applied(s) === null) await (await import("./visitor.ts")).applyFor(s.c);
  return applied(s)!;
}
async function takenIn(s: Before, application: Row): Promise<void> {
  if (application["state"] !== "new") return;
  const { accept, applicants, groupFor, listOf } = await import("../staff/ports/office.ts");
  const lena = await s.as("lena");
  const groups = (await applicants(lena, id(application))).map((p) => [id(p), listOf(p["departments_wanted"]).flatMap((d) => { const g = groupFor(all(s, "groups"), d, p["born_on"]); return g === null ? [] : [id(g)]; })] as const);
  await accept(lena, application, id(all(s, "member_kinds")[0]!), {}, { groups: Object.fromEntries(groups) });
}
const isIn = async (s: Before): Promise<void> => takenIn(s, await hasApplied(s));
/** The parent and the child who came with them. */
const tie = (s: Scene): Row | undefined => made(s, "guardian_links").find((l) => idOf(l["guardian_id"]) === idOf(ownPerson(s)?.["id"] ?? null));
const proved = (link: Row | undefined): boolean => link?.["guardian_proved_at"] !== null && link?.["guardian_proved_at"] !== undefined;
async function isTheirs(s: Before): Promise<void> {
  await isIn(s);
  if (!proved(tie(s))) await (await import("./visitor.ts")).saysYes(s.c, id(ownPerson(s)!), id(tie(s)!));
}
async function isChecked(s: Before): Promise<void> {
  await isTheirs(s);
  if (tie(s)!["state"] === "waiting") await (await import("../staff/ports/office.ts")).checkGuardian(await s.as("lena"), tie(s)!);
}
const castellan = ({ c }: Scene): Row => c.seek("applications", (a) => a["last_name"] === "Castellan", "application of the Castellans");

// ── training ──
const tuesday = (s: Scene): Row => s.c.seek("trainings", (t) => String(t["starts_at"]) === new Date(s.c.at("2027-03-02 17:00")).toISOString() && idOf(t["group_id"]) === dolphins(s), "training of the Dolphins on Tuesday");
const dolphins = ({ c }: Scene): string => idOf(c.seek("training_slots", (t) => t["weekday"] === "tue" && String(t["starts"]).startsWith("17:00"), "Dolphins' hour")["group_id"])!;
const markOf = (s: Scene, name: string): Row | undefined => all(s, "attendance").find((a) => idOf(a["training_id"]) === id(tuesday(s)) && idOf(a["person_id"]) === id(s.c.person(name)));
/** A parent's word that their child stays at home, where the visitor did not give it. */
async function excused(s: Before): Promise<void> {
  if (markOf(s, "Mila Brandt") === undefined) await (await import("./visitor.ts")).cantComeFor(s.c, id(s.c.person("Selin Brandt")), id(tuesday(s)));
}
/** The list is finished, and still on the trainer's phone. */
function waits(s: Scene): boolean {
  try {
    return (JSON.parse(localStorage.getItem(`clubs-hall-tobias-${id(tuesday(s))}`) ?? "null") as { done: string | null } | null)?.done != null;
  } catch {
    return false;
  }
}
async function listed(s: Before): Promise<void> {
  await excused(s);
  if (waits(s) || ticked(s)) return;
  const { hallOf, held, mark } = await import("../staff/ports/sport.ts");
  const tobias = await s.as("tobias");
  const hall = (await hallOf(tobias, id(tuesday(s))))!;
  for (const m of hall.list) if (!hall.marks.has(id(m))) await mark(tobias, id(tuesday(s)), m, m["name"] === "Juna Busch" ? "away" : "here");
  await held(tobias, id(tuesday(s)));
}
const ticked = (s: Scene): boolean => tuesday(s)["state"] === "held" && !waits(s);

// ── the general meeting ──
const meeting = ({ c }: Scene): Row => c.rows.get("meetings")!.reduce((a, b) => (String(a["starts_at"]) > String(b["starts_at"]) ? a : b));
const items = (s: Scene): Row[] => all(s, "agenda_items").filter((i) => idOf(i["meeting_id"]) === id(meeting(s))).sort((a, b) => Number(a["position"]) - Number(b["position"]));
const isInvited = (s: Scene): boolean => meeting(s)["state"] !== "planned";
const result = (s: Scene, no: number): Row | undefined => all(s, "results").find((r) => idOf(r["agenda_item_id"]) === id(items(s)[no - 1]!));
const comes = (s: Scene, name: string): Row | undefined => all(s, "meeting_people").find((r) => idOf(r["meeting_id"]) === id(meeting(s)) && idOf(r["person_id"] ?? r["told_id"]) === id(s.c.person(name)));
const isHere = (s: Scene, name: string): boolean => ((r) => r?.["here"] === "hall" || r?.["here"] === "online")(comes(s, name));
const minutes = (s: Scene): Row | undefined => all(s, "minutes").find((m) => idOf(m["meeting_id"]) === id(meeting(s)));
/** The people at the door, for whom nobody has to press. */
async function gathered(s: Before, but: string | null = null): Promise<void> {
  await (await import("./evening.ts")).gather(await s.as("lena"), id(meeting(s)), new Date(s.c.at("2027-03-19 18:30")).toISOString(), but);
}
/** Everybody is there, and the meeting began at seven. */
async function begun(s: Before): Promise<void> {
  await invited(s);
  s.c.goOn("2027-03-19 19:00");
  await gathered(s);
  await (await import("../staff/ports/meetings.ts")).begin(await s.as("lena"), meeting(s));
}
async function voted(s: Before): Promise<void> {
  await (await import("./evening.ts")).vote(await s.as("lena"), id(meeting(s)));
}
async function invited(s: Before): Promise<void> {
  if (!isInvited(s)) await (await import("../staff/ports/meetings.ts")).invite(await s.as("lena"), id(meeting(s)));
}

// ── the book ──
const year = (s: Scene): Row => s.c.seek("book_years", (y) => y["name"] === term(s), "book of this year");
const unsorted = (s: Scene): Row[] => all(s, "entries").filter((e) => idOf(e["year_id"]) === id(year(s)) && !yes(e["sorted"]));
const january = (s: Scene): string => `${term(s)}-01`;
const isShut = (s: Scene): boolean => all(s, "book_months").some((m) => m["name"] === january(s) && m["state"] === "closed");
/** January's lines, each to where the page itself would put it. */
async function sorted(s: Before): Promise<void> {
  const [{ place, readBook, sort }, { guess, habits }] = await Promise.all([import("../staff/ports/book.ts"), import("../screens/book/logic/guess.ts")]);
  const murat = await s.as("murat");
  const book = (await readBook(murat))!;
  const known = {
    categories: book.categories, dues: idOf(book.settings["dues_category_id"]), gifts: idOf(book.settings["gifts_category_id"]), before: habits(book.entries, book.bank ?? new Map()),
    given: new Set((book.sources.gifts ?? []).flatMap((g) => [idOf(g["bank_line_id"]), idOf(g["back_line_id"])]).filter((x) => x !== null)),
  };
  for (const e of book.entries.filter((x) => !x.sorted && x.day.startsWith(january(s)))) {
    const found = guess(e, e.bankLineId === null ? null : (book.bank?.get(e.bankLineId) ?? null), known);
    await (found?.is === "category" ? place(murat, e, found.id) : sort(murat, e.id));
  }
}
const gift = (s: Scene): Row => s.c.seek("donations", (g) => g["state"] !== "returned" && String(g["day"]) > s.c.on("2027-01-01", "") && idOf(g["person_id"]) === id(s.c.person("Dora Lang")), "gift of Dora Lang");
/** "Wait a month", where the visitor did not decide. */
async function waited(s: Before): Promise<void> {
  if (made(s, "arrears").length > 0) return;
  const { decide } = await import("../screens/money/logic/behind.ts");
  await decide(await s.as("petra"), { payer: s.c.person("Kurt Behrens"), decided: null }, "wait", s.c.on("2027-03-31", ""), "");
}
const checked = (s: Scene): Row => s.c.seek("book_years", (y) => Number(y["name"]) === Number(term(s)) - 1, "book of the year before");

/** What the page opens with: one round through the club, five steps. */
export const ROUND: Story = {
  id: "round", icon: "list-checks",
  steps: [
    { at: (s) => member(s.c.person("Selin Brandt"), "home"), press: "mb.cant", done: (s) => markOf(s, "Mila Brandt") !== undefined },
    { at: (s) => staff("tobias", "training", id(tuesday(s))), when: "2027-03-02 17:02", before: excused, done: ticked },
    { at: (s) => staff("lena", "application", id(castellan(s))), done: (s) => castellan(s)["state"] === "accepted" },
    { at: (s) => staff("murat", "returned", id(back(s, "Sven Lüders"))), done: (s) => decided(s, "Sven Lüders") },
    { at: (s) => staff("petra", "meeting", id(meeting(s))), done: isInvited },
  ],
};
export const STORIES: readonly Story[] = [
  ROUND,
  {
    id: "run", icon: "send", season: "january",
    steps: [
      { at: (s) => (run(s) === null ? staff("murat", "run", `new-${term(s)}`) : staff("murat", "run", id(run(s)!))), done: (s) => run(s) !== null && run(s)!["state"] !== "writing" },
      { at: (s) => staff("petra", "run", id(run(s)!)), when: "2027-01-22 19:40", before: async (s) => void (await saved(s)), done: told },
      { at: (s) => member(s.c.person("Selin Brandt"), "owe"), ready: announced },
      { at: (s) => staff("murat", "bankfile", `due-${due(s)}`), when: (s) => s.c.momentOf(addDays(due(s), -7), "20:40"), before: announced, done: (s) => made(s, "debit_files").length > 0 },
    ],
  },
  {
    id: "back", icon: "undo-2",
    steps: [
      { at: (s) => staff("murat", "returned", id(back(s, "Sven Lüders"))), done: (s) => decided(s, "Sven Lüders") },
      { at: (s) => member(s.c.person("Irina Petrov"), "owe"), ready: triedAgain, done: (s) => yes(billOf(s, "Irina Petrov")["is_paid"]) },
      { at: () => staff("murat", "returned", "all"), ready: async (s) => { await triedAgain(s); await paid(s); } },
    ],
  },
  {
    id: "join", icon: "file-pen",
    steps: [
      { at: () => ({ eyes: { side: "member", as: "site" }, view: "join" }), done: (s) => applied(s) !== null },
      { at: (s) => staff("lena", "application", id(applied(s)!)), ready: async (s) => void (await hasApplied(s)), done: (s) => applied(s)?.["state"] === "accepted" },
      { at: (s) => member(ownPerson(s)!, "home"), ready: isIn, done: (s) => proved(tie(s)) },
      { at: (s) => staff("lena", "member", id(all(s, "members").find((m) => idOf(m["person_id"]) === idOf(tie(s)!["person_id"]))!)), ready: isTheirs, done: (s) => tie(s)?.["state"] === "active" },
      { at: (s) => member(ownPerson(s)!, "home"), ready: isChecked },
    ],
  },
  {
    id: "meeting", icon: "gavel",
    steps: [
      { at: (s) => staff("lena", "meeting", id(meeting(s))), done: isInvited },
      { at: (s) => member(s.c.person("Dirk Naumann"), "meeting", id(meeting(s))), ready: invited },
      { at: (s) => staff("lena", "meetingday", id(meeting(s))), when: "2027-03-19 18:52", before: invited, ready: (s) => gathered(s, "Dirk Naumann"), done: (s) => isHere(s, "Dirk Naumann") },
      { at: (s) => staff("lena", "meetingday", `${id(meeting(s))}_3`), when: "2027-03-19 19:20", before: begun, done: (s) => result(s, 3) !== undefined },
      { at: (s) => staff("lena", "minutes", id(meeting(s))), when: "2027-03-19 20:40", before: begun, ready: voted, done: (s) => minutes(s)?.["state"] === "signed" },
    ],
  },
  {
    id: "marks", icon: "circle-check",
    steps: [
      { at: (s) => member(s.c.person("Selin Brandt"), "training"), press: "mb.cant", done: (s) => markOf(s, "Mila Brandt") !== undefined },
      { at: (s) => ({ ...staff("tobias", "training", id(tuesday(s))), signal: false }), when: "2027-03-02 17:02", before: excused, done: (s) => waits(s) || ticked(s) },
      { at: (s) => staff("tobias", "training", id(tuesday(s))), when: "2027-03-02 18:10", before: listed, done: ticked },
      { at: (s) => staff("ines", "training", id(tuesday(s))), before: listed },
    ],
  },
  {
    id: "month", icon: "calendar-check",
    steps: [
      { at: () => staff("murat", "book"), done: (s) => unsorted(s).length === 0 },
      { at: () => staff("murat", "book", "count"), done: (s) => made(s, "entries").some((e) => e["count_day"] !== null && e["count_day"] !== undefined) },
      { at: (s) => staff("murat", "book", `month-${january(s)}`), ready: sorted, done: isShut },
    ],
  },
  {
    id: "gift", icon: "gift",
    steps: [
      { at: (s) => staff("murat", "gifts", `r-${id(gift(s))}`), done: (s) => made(s, "receipts").some((r) => r["state"] === "issued") },
      { at: () => staff("murat", "gifts") },
    ],
  },
  {
    id: "audit", icon: "eye",
    steps: [
      { at: (s) => staff("ruth", "audit", `y-${id(checked(s))}`) },
      { at: (s) => staff("ruth", "audit", `sheet-${id(checked(s))}`) },
      { at: (s) => staff("petra", "year", id(checked(s))) },
    ],
  },
  {
    id: "late", icon: "clock-alert",
    steps: [
      { at: () => staff("petra", "behind"), done: (s) => made(s, "arrears").length > 0 },
      { at: () => staff("murat", "behind"), ready: waited },
    ],
  },
];
export const storyOf = (which: string | null): Story | null => STORIES.find((s) => s.id === which) ?? null;
