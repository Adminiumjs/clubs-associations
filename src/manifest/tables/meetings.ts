/** The general meeting: whom it was sent to and how, who came, what was decided, and the minutes nobody changes once signed. */
import { askedWhen, at, bool, choice, count, createdAt, date, fk, flag, id, int, longText, opt, stampNow, table, taken, text, type Table } from "../columns.ts";
import { MEETINGS as PART } from "../parts.ts";

export const MEETING_STATES = { planned: "Planned", invited: "Invited", held: "Held", signed: "Minutes signed", called_off: "Called off" };
export const MEETINGS: Table = table(
  "meetings",
  "Meeting",
  "Meetings",
  [
    id,
    createdAt,
    text("title", 120, "Title"),
    at("starts_at", "Starts"),
    text("place", 160, "Where", opt),
    choice("way", "Held", { hall: "In a room", both: "In a room and online", online: "Online" }, { default: "hall" }),
    text("how_to_join", 400, "How to join online", { ...opt, rules: askedWhen("way", "both", "online") }),
    date("online_decided_on", "Decided to meet online on", { ...opt, rules: askedWhen("way", "online") }),
    choice("state", "State", MEETING_STATES, { default: "planned", tones: { planned: "neutral", invited: "info", held: "pos", signed: "pos", called_off: "danger" } }),
    // The invitation names the club's settings, and may only while the club has said who votes.
    fk("settings_id", "settings", "Voting rules", true, { rules: { linkable: { where: [{ column: "voting_said", eq: 1 }] }, ...askedWhen("state", "invited", "held", "signed") } }),
    text("why", 300, "Why", { ...opt, rules: askedWhen("state", "called_off") }),
    at("invited_at", "Invited", { ...opt, rules: stampNow("state", ["invited"]) }),
    count("invited", "People invited", "meeting_people", "meeting_id"),
    count("votes_present", "Votes present", "meeting_people", "meeting_id", { where: { column: "votes_here", eq: true } }),
  ],
  { keyField: "title", module: PART },
);
export const AGENDA_ITEMS: Table = table(
  "agenda_items",
  "Item of the agenda",
  "Agenda",
  [id, createdAt, fk("meeting_id", "meetings", "Meeting"), int("position", "Number"), text("title", 160, "Title"), longText("text", "Text"), choice("kind", "Kind", { report: "Report", decision: "Decision", election: "Election", statutes: "Change of the statutes" }, { default: "report" })],
  { keyField: "title", module: PART },
);
export const MEETING_PEOPLE: Table = table(
  "meeting_people",
  "Member at a meeting",
  "Members at a meeting",
  [
    id,
    createdAt,
    fk("meeting_id", "meetings", "Meeting"),
    fk("member_id", "members", "Member"),
    fk("person_id", "people", "Person", true, { rules: taken("member_id", "person_id") }),
    int("member_no", "Number of the member", opt),
    choice("invited_how", "Invited by", { mail: "Mail", post: "Post" }, opt),
    date("invited_on", "Invited on", opt),
    bool("has_vote", "Has a vote", true),
    fk("votes_through_id", "people", "Votes through", true),
    choice("here", "Came", { hall: "In the room", online: "Online", no: "No" }, { default: "no" }),
    bool("votes_here", "Votes today", false),
    bool("signed", "Signed the list", false),
  ],
  { module: PART, unique: [["meeting_id", "member_id"]] },
);
/** Abstentions count for nobody. Three quarters of the votes given is what a change of the statutes needs by law. */
const MORE_THAN = (needs: string, times: number) => ({ and: [{ eq: ["needs", needs] }, { gt: ["yes", 0] }, { gte: ["yes", { mul: ["no", times] }] }] });
export const RESULTS: Table = table(
  "results",
  "Result",
  "Results",
  [
    id,
    createdAt,
    fk("agenda_item_id", "agenda_items", "Item of the agenda"),
    fk("meeting_id", "meetings", "Meeting", true, { rules: taken("agenda_item_id", "meeting_id") }),
    text("question", 1_000, "Question as it was put"),
    int("yes", "Yes", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    int("no", "No", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    int("abstained", "Abstained", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    choice("needs", "Needs", { simple: "More yes than no", two_thirds: "Two thirds", three_quarters: "Three quarters" }, { default: "simple" }),
    flag("passed", "Accepted", { or: [{ and: [{ eq: ["needs", "simple"] }, { gt: ["yes", "no"] }] }, MORE_THAN("two_thirds", 2), MORE_THAN("three_quarters", 3)] }),
    fk("elected_id", "people", "Elected", true),
    bool("accepted", "Took the office", null, opt),
  ],
  { module: PART },
);
export const MINUTES: Table = table(
  "minutes",
  "Minutes",
  "Minutes",
  [
    id,
    createdAt,
    fk("meeting_id", "meetings", "Meeting"),
    longText("text", "Text"),
    fk("leader_id", "people", "Led by", true),
    fk("writer_id", "people", "Written by", true),
    choice("state", "State", { draft: "Draft", signed: "Signed" }, { default: "draft", tones: { draft: "neutral", signed: "pos" } }),
    date("signed_on", "Signed on", { ...opt, rules: askedWhen("state", "signed") }),
    // Signed minutes stay as they are; a mistake is put right by a second paper that names the first.
    fk("corrects_id", "minutes", "Corrects", true, { unique: true }),
  ],
  { module: PART },
);
