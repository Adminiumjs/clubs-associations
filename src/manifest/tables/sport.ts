/** Training from a weekly plan, who came, helping at events and the hours it counts for. */
import { askedWhen, at, bool, choice, count, createdAt, date, fk, followed, hhmm, id, int, opt, personal, pressKey, SPAN, staffUser, table, text, WEEKDAYS, who, type Table } from "../columns.ts";
import { HOURS, SPORT } from "../parts.ts";

/** The dated trainings, made so many weeks ahead from the weekly ones; what somebody moved by hand stays where they put it. */
const TIMETABLE = {
  slots: { table: "training_slots", link: "slot_id", day: "slot_on", weekday: "weekday", starts: "starts", minutes: "minutes", from: "from_on", until: "to_on", active: "active" },
  time: { start: "starts_at", end: "ends_at", byHand: "time_by_hand" },
  carries: [{ byHand: "place_by_hand", columns: [{ column: "place", from: "place" }] }, { byHand: "group_by_hand", columns: [{ column: "group_id", from: "group_id" }], kept: true }],
  ahead: { table: "settings", column: "weeks_ahead" },
  state: { column: "state", open: "planned", cancelled: "cancelled" },
  held: ["marks"],
  closures: { table: "closures", from: "from_on", to: "to_on", active: "active" },
  refusals: { table: "trainings_not_made", link: "slot_id", day: "slot_on", reason: "reason", reasons: [], other: "other", detail: "detail", seen: "seen" },
};

export const TRAINING_SLOTS: Table = table(
  "training_slots",
  "Weekly training",
  "Weekly trainings",
  [
    id,
    createdAt,
    fk("group_id", "groups", "Group"),
    choice("weekday", "Weekday", WEEKDAYS),
    hhmm("starts", "Starts"),
    int("minutes", "Length in minutes", { default: 90, rules: { validation: { min: 5, max: 720 } } }),
    text("place", 120, "Where", opt),
    ...SPAN,
    bool("active", "In use", true),
  ],
  { module: SPORT, belongs: [{ via: "group_id" }] },
);
export const TRAININGS: Table = table(
  "trainings",
  "Training",
  "Trainings",
  [
    id,
    createdAt,
    fk("slot_id", "training_slots", "Weekly training", true),
    date("slot_on", "Day of the plan", opt),
    fk("group_id", "groups", "Group"),
    at("starts_at", "Starts"),
    at("ends_at", "Ends"),
    text("place", 120, "Where", opt),
    bool("time_by_hand", "Time set by hand", false),
    bool("place_by_hand", "Place set by hand", false),
    bool("group_by_hand", "Group set by hand", false),
    choice("state", "State", { planned: "Planned", held: "Held", cancelled: "Called off" }, { default: "planned", tones: { planned: "info", held: "pos", cancelled: "danger" } }),
    text("why", 200, "Why", { ...opt, rules: askedWhen("state", "cancelled") }),
    // Pressed by whoever moved it: the families hear it once, with the new time and place together.
    at("told_at", "Families told of the change at", opt),
    count("marks", "People marked", "attendance", "training_id"),
    count("came", "People there", "attendance", "training_id", { where: { column: "mark", eq: "here" } }),
  ],
  { module: SPORT, unique: [["slot_id", "slot_on"]], timetable: TIMETABLE, belongs: [{ via: "group_id" }] },
);
export const TRAININGS_NOT_MADE: Table = table(
  "trainings_not_made",
  "Training not made",
  "Trainings not made",
  [id, createdAt, fk("slot_id", "training_slots", "Weekly training"), date("slot_on", "Day"), choice("reason", "In the way", { other: "Something else" }), text("detail", 200, "Details", opt), bool("seen", "Seen", false)],
  { module: SPORT, unique: [["slot_id", "slot_on"]], belongs: [{ via: "slot_id" }] },
);
export const ATTENDANCE: Table = table(
  "attendance",
  "Mark at a training",
  "Marks at trainings",
  [
    id,
    createdAt,
    fk("training_id", "trainings", "Training"),
    fk("person_id", "people", "Person"),
    // Theirs: a mark on somebody else's place in the group is refused.
    fk("group_member_id", "group_members", "Member of the group", false, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    fk("guardian_id", "people", "Said by the parent", true),
    choice("mark", "Attendance", { here: "Here", away: "Away", excused: "Can't come" }, { tones: { here: "pos", away: "neutral", excused: "info" } }),
    choice("said_by", "Said by", { member: "The member", trainer: "The trainer" }, { default: "trainer" }),
    // For the file of one's own data; a trainer reads names in the group, and only of who is in it.
    text("person_name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
  ],
  { module: SPORT, unique: [["training_id", "group_member_id"]], belongs: [{ via: "training_id" }] },
);

/** Somebody who is there and on no list: a first name, until the head of department has found out the rest. */
export const TRAINING_GUESTS: Table = table(
  "training_guests",
  "Guest at a training",
  "Guests at trainings",
  [id, createdAt, fk("training_id", "trainings", "Training"), text("name", 80, "First name", { rules: personal }), bool("settled", "Found out", false), pressKey],
  { module: SPORT, belongs: [{ via: "training_id" }] },
);

export const DUTIES: Table = table(
  "duties",
  "Help wanted",
  "Help wanted",
  [
    id,
    createdAt,
    text("title", 120, "What"),
    text("event", 80, "Belongs to", opt),
    date("day", "Day"),
    at("starts_at", "Starts", opt),
    at("ends_at", "Ends", opt),
    text("place", 120, "Where", opt),
    int("people_wanted", "People wanted", { default: 1, rules: { validation: { min: 1, max: 500 } } }),
    count("coming", "People coming", "duty_people", "duty_id", { where: { column: "state", eq: "coming" } }),
    bool("open", "Members may sign up", false),
    fk("department_id", "departments", "Department", true),
  ],
  { keyField: "title", module: HOURS, belongs: [{ via: "department_id" }] },
);
export const DUTY_PEOPLE: Table = table(
  "duty_people",
  "Helper",
  "Helpers",
  [
    id,
    createdAt,
    fk("duty_id", "duties", "Help wanted"),
    fk("person_id", "people", "Person"),
    fk("member_id", "members", "Member", false, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    // Their name goes with the row: a head of department reads no people, and helpers come from everywhere in the club.
    text("name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    fk("guardian_id", "people", "Said by the parent", true),
    choice("state", "State", { asked: "Asked", coming: "Coming", done: "Done", not_come: "Did not come" }, { default: "asked", tones: { asked: "info", coming: "pos", done: "pos", not_come: "neutral" } }),
  ],
  { module: HOURS, unique: [["duty_id", "member_id"]], belongs: [{ via: "duty_id" }] },
);
export const HOURS_DONE: Table = table(
  "hours",
  "Hours helped",
  "Hours helped",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    fk("member_id", "members", "Member", false, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    // Their name goes with the row: a head of department reads no people, and helpers come from everywhere in the club.
    text("name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    fk("department_id", "departments", "For the department", true),
    text("season", 12, "Season"),
    // Hours that were helped, never ones to come.
    date("day", "Day", { rules: { notAfter: "today" } }),
    int("minutes", "Length in minutes", { rules: { validation: { min: 1, max: 1_440 } } }),
    text("what", 160, "What", opt),
    fk("duty_id", "duties", "Help wanted", true),
    fk("guardian_id", "people", "Noted by the parent", true),
    choice("state", "State", { noted: "To confirm", confirmed: "Confirmed", refused: "Not counted" }, { default: "noted", tones: { noted: "warn", confirmed: "pos", refused: "neutral" } }),
    // Read by the member and by a parent for their child, so it is not marked personal: a word about the work, not about somebody.
    text("refused_why", 200, "Why not counted", { ...opt, rules: { personal: false } }),
    staffUser("confirmed_by", "Confirmed by", { ...opt, maxLength: 36, rules: who({ column: "state", values: ["confirmed"] }) }),
    pressKey,
  ],
  // A shift counts once for a member, whoever presses.
  { module: HOURS, unique: [["duty_id", "member_id"]], belongs: [{ via: "department_id" }] },
);
