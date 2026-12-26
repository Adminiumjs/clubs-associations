/** Memberships: who belongs to the club and to which department and group, who asked to join, and who gives notice. */
import { among, askedWhen, at, bool, choice, count, createdAt, date, fk, flag, followed, heard, id, int, json, opt, personal, pressKey, running, SPAN, staffUser, stampDay, table, taken, text, who, type Table } from "../columns.ts";
import { SPORT } from "../parts.ts";
import { FROM_LIST } from "./imports.ts";
import { FROM_PERSON, GENDERS, PHOTO_PURPOSES } from "./people.ts";

export const MEMBER_KINDS: Table = table(
  "member_kinds",
  "Kind of member",
  "Kinds of member",
  [id, createdAt, text("name", 60, "Name"), bool("votes", "May vote", true), bool("pays", "Pays", true), bool("counts_for_association", "Counts for the association", true), int("position", "Order", { default: 0 }), bool("active", "In use", true), bool("example", "From the sample", false)],
  { keyField: "name" },
);

/** `photo_press` → the column that counts the noes. */
export const noTo = (purpose: string): string => purpose.replace("photo", "no");
/** `photo_press` → whether a no holds back a yes. */
export const heldBack = (purpose: string): string => purpose.replace("photo", "held");
const NOES: Record<string, string> = { photo_website: "Noes to photos on the website", photo_press: "Noes to photos in the press", photo_social: "Noes to photos on social media" };
export const MEMBER_STATES = { active: "Member", leaving: "Leaving", left: "Left", struck: "Struck off", excluded: "Excluded", died: "Died" };
export const MEMBERS: Table = table(
  "members",
  "Member",
  "Members",
  [
    id,
    createdAt,
    running("Number"),
    fk("person_id", "people", "Person"),
    fk("kind_id", "member_kinds", "Kind of member"),
    // Pays for this one member; else the household's payer does, else the member.
    fk("payer_id", "people", "Who pays", true),
    choice("state", "State", MEMBER_STATES, { default: "active", tones: { active: "pos", leaving: "warn", left: "neutral", struck: "danger", excluded: "danger", died: "neutral" } }),
    flag("stands", "Is a member now", among("state", "active", "leaving")),
    date("joined_on", "Joined on"),
    date("leaves_on", "Last day", { ...opt, rules: askedWhen("state", "leaving", "left", "struck", "excluded") }),
    text("left_reason", 300, "Why", { ...opt, rules: { ...personal, ...askedWhen("state", "struck", "excluded") } }),
    // Where the statutes send an appeal to the board, it reads the reason here; else the office alone does, above.
    text("board_reason", 300, "Why|for the board", { ...opt, rules: personal }),
    date("told_on", "Told in writing on", opt),
    choice("told_how", "Told by", { mail: "Mail", post: "Post" }, opt),
    // The board took its decision back: the member is told again.
    at("taken_back_at", "Decision taken back at", opt),
    // The family fills it in for the trainer: giving it is the yes.
    // Not marked personal, or Adminium would refuse the whole row to a parent: they give this number for their child. No role reads it here without the right to personal details.
    text("trainer_phone", 32, "Phone for the trainer", { ...opt, rules: { personal: false } }),
    // The answers about photos, each a no until somebody says yes: taken back, it is gone from every list in the same second.
    ...Object.entries(PHOTO_PURPOSES).map(([ref, label]) => bool(ref, label, false)),
    // Noes that stand: beside one of them no yes is taken at the members' page, whoever says it.
    ...Object.keys(PHOTO_PURPOSES).map((ref) => count(noTo(ref), NOES[ref]!, "photo_noes", "member_id", { where: { column: "against", eq: ref } })),
    // A yes that a no stands beside: a rule takes it off every list, should the page that said no have broken off before it did.
    ...Object.keys(PHOTO_PURPOSES).map((ref) => heard(heldBack(ref), "A no stands beside a yes", { and: [{ eq: [ref, true] }, { gt: [noTo(ref), 0] }] })),
    fk("changed_by_id", "people", "Changed by the parent", true),
    int("hours_open", "Minutes still to do", opt),
    at("hours_told_at", "Told of the hours still to do", opt),
    text("person_name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    int("birth_year", "Year of birth", { ...opt, rules: followed("person_id", "birth_year") }),
    // What the board decided stands behind this link, and the link goes only to the address the mail goes to.
    text("person_email", 254, "Email of the member", { ...opt, rules: { ...followed("person_id", "email"), ...personal } }),
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    FROM_LIST,
  ],
  { keyField: "person_name" },
);

export const DEPARTMENT_MEMBERS: Table = table(
  "department_members",
  "Member of a department",
  "Members of departments",
  [id, createdAt, fk("department_id", "departments", "Department"), fk("member_id", "members", "Member"), ...SPAN, fk("person_id", "people", "Person", true, { rules: taken("member_id", "person_id") }), int("member_no", "Number", { ...opt, rules: followed("member_id", "number_seq") }), ...FROM_PERSON],
  { keyField: "name", unique: [["department_id", "member_id"]], belongs: [{ via: "department_id" }] },
);
export const GROUP_MEMBERS: Table = table(
  "group_members",
  "Member of a group",
  "Members of groups",
  [
    id,
    createdAt,
    fk("group_id", "groups", "Group"),
    fk("department_member_id", "department_members", "Member of the department"),
    bool("active", "In the group", true),
    // Empty while they are in it, whoever put them back: a day once left would go on counting down for whom to call.
    date("left_on", "Left the group on", opt),
    fk("person_id", "people", "Person", true, { rules: taken("department_member_id", "person_id") }),
    fk("member_id", "members", "Member", true, { rules: taken("department_member_id", "member_id") }),
    // The last day in the department is the last day in its groups: a rule lets go of the place.
    date("ends_on", "Last day in the department", { ...opt, rules: followed("department_member_id", "to_on") }),
    int("member_no", "Number", { ...opt, rules: followed("member_id", "number_seq") }),
    // The list says that somebody is named; who it is stands behind a press that Adminium writes down.
    bool("has_pickup", "Somebody is named to call or to fetch", false),
    ...FROM_PERSON,
  ],
  { keyField: "name", module: SPORT, unique: [["group_id", "department_member_id"]], belongs: [{ via: "group_id" }] },
);

const SECRET = { ...opt, rules: personal };
/**
 * Whom to call for a child and who may fetch it, given by the family for this one group. Read by whoever trains this group
 * and leads its department, and each time somebody opens it Adminium writes down who it was. Names and a phone, nothing else.
 */
export const PICKUPS: Table = table(
  "pickups",
  "Whom to call for a child",
  "Whom to call for children",
  [
    id,
    createdAt,
    fk("group_member_id", "group_members", "Member of the group", false, { unique: true }),
    fk("person_id", "people", "Person", true, { rules: taken("group_member_id", "person_id") }),
    text("call_name", 120, "Whom to call", SECRET),
    text("call_phone", 32, "Their phone", SECRET),
    choice("goes", "Goes home", { alone: "May go alone", parents: "Is fetched by the parents", named: "Is fetched only by" }, opt),
    text("fetched_by", 160, "Who may fetch the child", { ...opt, rules: { ...personal, ...askedWhen("goes", "named") } }),
    // The family gave it, for this: without a name and a day it is not kept.
    text("said_by", 120, "Said by", { rules: personal }),
    date("said_on", "Said on"),
    staffUser("written_by", "Written down by", { ...opt, maxLength: 36, rules: who("create") }),
  ],
  { module: SPORT, access: "named", readLog: { subject: "person_id" }, belongs: [{ via: "group_member_id" }] },
);

const P = { ...opt, rules: personal };
export const APPLICATION_STATES = { new: "New", accepted: "Accepted", refused: "Refused" };
/** What somebody typed who wants to join. It makes nobody a member and debits nobody: the office does the first, the treasurer the second. */
export const APPLICATIONS: Table = table("applications", "Application", "Applications", [
  id,
  createdAt,
  running("Number"),
  choice("state", "State", APPLICATION_STATES, { default: "new", tones: { new: "info", accepted: "pos", refused: "neutral" } }),
  text("first_name", 80, "First name", P),
  text("last_name", 80, "Last name", P),
  // The two as one, by which Adminium finds whose application it is.
  text("name", 160, "Name|person", { ...P, rules: { ...personal, formula: { join: ["first_name", " ", "last_name"] } } }),
  text("email", 254, "Email", P),
  text("phone", 32, "Phone", P),
  text("street", 120, "Street", P),
  text("zip", 12, "Postcode", P),
  text("town", 80, "Town", P),
  text("language", 16, "Language", opt),
  choice("payer_is", "Who pays", { applicant: "Whoever fills this in", other: "Somebody else" }, { default: "applicant" }),
  text("payer_name", 160, "Name of who pays", P),
  text("payer_email", 254, "Email of who pays", P),
  at("payer_promise_at", "The parent promised to pay", opt),
  bool("mandate_wanted", "Pays by debit", false),
  text("iban", 34, "IBAN", P),
  text("last4", 4, "Last four of the IBAN", opt),
  text("holder", 70, "Account holder", P),
  at("typed_at", "Mandate typed", opt),
  text("typed_from", 64, "Mandate typed from", P),
  text("statutes_version", 20, "Statutes read", opt),
  date("wanted_from", "Wants to join from", opt),
  // The numbers they got, for the mail that welcomes them.
  text("member_numbers", 200, "Numbers given", { ...opt, rules: { personal: false } }),
  text("answer_text", 400, "A line for the applicant", opt),
  date("closed_on", "Decided on", { ...opt, rules: stampDay("state", "accepted", "refused") }),
  pressKey,
]);
export const APPLICATION_PEOPLE: Table = table("application_people", "Person on an application", "People on applications", [
  id,
  createdAt,
  fk("application_id", "applications", "Application"),
  text("first_name", 80, "First name", P),
  text("last_name", 80, "Last name", P),
  date("born_on", "Birthday", P),
  choice("gender", "Gender", GENDERS, P),
  fk("kind_id", "member_kinds", "Kind of member", true),
  json("departments_wanted", "Departments wanted"),
  json("consents", "Said yes to"),
]);

export const NOTICES: Table = table("notices", "Notice to leave", "Notices to leave", [
  id,
  createdAt,
  // Asked for, not copied: a member or a parent writes for a person of their own, and the member has to be that person's.
  fk("person_id", "people", "Person"),
  fk("member_id", "members", "Member", false, { rules: { linkable: { where: [{ column: "state", in: ["active", "leaving"] }], same: [{ column: "person_id", as: "person_id" }] } } }),
  // Typed for a letter or a word; one from the members' page came when Adminium took it in.
  date("received_on", "Received on", opt),
  choice("from_whom", "From whom", { member: "The member", guardian: "A parent", office: "The office" }, { default: "member" }),
  fk("guardian_id", "people", "Given by the parent", true),
  date("wanted_on", "Wanted for", opt),
  date("last_day", "Last day"),
  text("reason", 400, "Why", P),
  choice("state", "State", { new: "New", confirmed: "Confirmed", withdrawn: "Withdrawn" }, { default: "new", tones: { new: "info", confirmed: "pos", withdrawn: "neutral" } }),
]);
