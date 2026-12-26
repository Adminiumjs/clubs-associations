/** The general meeting: whom it was sent to and how, who came, what was decided, and the minutes nobody changes once signed. */
import { askedWhen, at, bool, choice, count, createdAt, date, decided, fk, flag, id, int, longText, opt, stampNow, table, taken, text, type Table } from "../columns.ts";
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
    choice("way", "How it is held", { hall: "In a room", both: "In a room and online", online: "Online" }, { default: "hall" }),
    text("how_to_join", 400, "How to join online", { ...opt, rules: askedWhen("way", "both", "online") }),
    date("online_decided_on", "Decided to meet online on", { ...opt, rules: askedWhen("way", "online") }),
    choice("state", "State", MEETING_STATES, { default: "planned", tones: { planned: "neutral", invited: "info", held: "pos", signed: "pos", called_off: "danger" } }),
    // The invitation names the club's settings, and may only while the club has said who votes.
    fk("settings_id", "settings", "Voting rules", true, { rules: { linkable: { where: [{ column: "voting_said", eq: 1 }] }, ...askedWhen("state", "invited", "held") } }),
    text("why", 300, "Why", { ...opt, rules: askedWhen("state", "called_off") }),
    // What the last day was by the rules of that moment: the settings may say something else a year later.
    date("invite_by", "Had to be called by", opt),
    at("began_at", "Began", opt),
    at("ended_at", "Ended at", opt),
    at("invited_at", "Invited on", { ...opt, rules: stampNow("state", ["invited"]) }),
    decided("called", "Everybody was invited", { if: [{ isNull: "invited_at" }, 0, 1] }),
    count("invited", "People invited", "meeting_people", "meeting_id"),
    count("votes_present", "Votes present", "meeting_people", "meeting_id", { where: { column: "votes_here", eq: true } }),
  ],
  { keyField: "title", module: PART },
);
const NEEDS = { simple: "More yes than no", two_thirds: "Two thirds", three_quarters: "Three quarters" };
export const AGENDA_ITEMS: Table = table(
  "agenda_items",
  "Item of the agenda",
  "Agenda",
  [
    id,
    createdAt,
    fk("meeting_id", "meetings", "Meeting"),
    int("position", "Number"),
    text("title", 160, "Title"),
    longText("text", "Text"),
    choice("kind", "Kind", { report: "Report", decision: "Decision", election: "Election", statutes: "Change of the statutes" }, { default: "report" }),
    choice("needs", "Needs", NEEDS, { default: "simple" }),
    text("question", 1_000, "Question to be put", opt),
    fk("office_id", "offices", "Office to be filled", true),
    date("until_on", "Elected until", opt),
    // Taken in by the meeting itself, after everybody was invited.
    // Filled in when the item is written: nobody types it but the made-up club, whose meetings come in when they are long over.
    int("late", "Came in at the meeting", { default: 0, rules: { copy: { via: "meeting_id", from: "called" } } }),
  ],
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
    // Who reads the invitation: the member, or for a child whoever answers for it.
    fk("told_id", "people", "Told", true),
    choice("invited_how", "Invited by", { mail: "Mail", post: "Post", both: "Mail and post" }, opt),
    // One message to each of many reaches two thousand people: a larger club is told in parts.
    int("mail_block", "Part of the mails", { default: 1 }),
    date("invited_on", "Invited on", opt),
    date("posted_on", "Letter posted on", opt),
    bool("has_vote", "Has a vote", true),
    choice("no_vote_why", "Why no vote", { kind: "A kind of member without a vote", age: "Too young", owes: "Owes the club" }, opt),
    text("vote_note", 200, "Vote set by hand because", opt),
    fk("votes_through_id", "people", "Votes through", true),
    // Which of the votes in this person's hand it is: no two are the same one, so nobody holds more than the statutes allow.
    int("proxy_no", "Vote in this hand", opt),
    choice("here", "Came", { hall: "In the room", online: "Online", no: "No" }, { default: "no" }),
    bool("votes_here", "Votes today", false),
    at("came_at", "Came at", opt),
    at("left_at", "Left at", opt),
    bool("signed", "Signed the list", false),
  ],
  { module: PART, unique: [["meeting_id", "member_id"], ["meeting_id", "votes_through_id", "proxy_no"]] },
);
/** Abstentions count for nobody, unless the statutes take the majority of everybody there. Three quarters of the votes given is what a change of the statutes needs by law. */
const NOT_YES = { add: ["no", { if: [{ eq: ["abstentions", true] }, "abstained", 0] }] };
const MORE_THAN = (needs: string, times: number) => ({ and: [{ eq: ["needs", needs] }, { gt: ["yes", 0] }, { gte: ["yes", { mul: [NOT_YES, times] }] }] });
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
    int("yes", "Votes for", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    int("no", "Votes against", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    int("abstained", "Abstained", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    choice("needs", "Needs", NEEDS, { default: "simple" }),
    bool("abstentions", "Abstentions counted", false),
    int("votes_here", "Votes in the room", opt),
    // That it was secret, never who voted how.
    bool("by_ballot", "Voted in secret, on paper", false),
    int("round", "Round", { default: 1 }),
    // Which count of the item it is: two people who write the same one down leave one row, and never two that say different things.
    text("slot", 40, "Which count", opt),
    flag("passed", "Accepted|motion", { or: [{ and: [{ eq: ["needs", "simple"] }, { gt: ["yes", NOT_YES] }] }, MORE_THAN("two_thirds", 2), MORE_THAN("three_quarters", 3)] }),
    fk("elected_id", "people", "Elected", true),
    bool("accepted", "Took the office", null, opt),
    // A wrong count stays as it was written; the right one names it, and says why.
    fk("corrects_id", "results", "Corrects", true, { unique: true }),
    text("correct_why", 300, "Why it was corrected", { ...opt }),
  ],
  { module: PART, unique: [["agenda_item_id", "slot"]] },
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
    int("sheet_no", "Sheet", { default: 1 }),
  ],
  { module: PART, unique: [["meeting_id", "sheet_no"]] },
);
/** What members want the meeting to decide. In time it goes on the agenda; later the meeting itself decides whether it takes it. */
export const MOTIONS: Table = table(
  "motions",
  "Motion",
  "Motions",
  [
    id,
    createdAt,
    fk("meeting_id", "meetings", "Meeting"),
    fk("person_id", "people", "From whom", true),
    text("title", 160, "Title"),
    longText("text", "Text"),
    date("received_on", "Received on"),
    choice("state", "State", { new: "New", on_agenda: "On the agenda", urgent: "For the meeting to take in", not_taken: "Not taken" }, { default: "new", tones: { new: "warn", on_agenda: "pos", urgent: "info", not_taken: "neutral" } }),
    text("why", 300, "Why", { ...opt, rules: askedWhen("state", "not_taken") }),
    fk("agenda_item_id", "agenda_items", "Item of the agenda", true),
  ],
  { keyField: "title", module: PART },
);
