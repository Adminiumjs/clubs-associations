/**
 * People, who pays for whom, and what they said yes to. A person is no member: a grandmother who pays and a parent without a
 * membership are people too. Letters go to `email`, which a family may share; `sign_in_email` opens the member's page and is
 * one person's alone, so it is unique and only the office changes it.
 */
import { among, at, bool, choice, count, createdAt, date, daysAfter, decided, fk, flag, followed, id, int, opt, personal, staffUser, stampNow, sum, table, text, who, type Column, type Table } from "../columns.ts";
import { FROM_LIST } from "./imports.ts";

export const GENDERS = { female: "Female", male: "Male", diverse: "Diverse", no_answer: "No answer" };
export const PHOTO_PURPOSES = { photo_website: "Photos on the website", photo_press: "Photos in the press", photo_social: "Photos on social media" };

export const PEOPLE: Table = table(
  "people",
  "Person",
  "People",
  [
    id,
    createdAt,
    text("first_name", 80, "First name", { ...opt, rules: personal }),
    text("last_name", 80, "Last name", { rules: personal }),
    // The whole name, set with the two by whoever saves them (`named` in `lib/names.ts`): no formula reads what is marked personal,
    // and what isn't marked stays when somebody is erased.
    text("name", 160, "Name|person", { ...opt, semantic: "name" }),
    text("email", 254, "Email for letters", { ...opt, semantic: "email" }),
    text("sign_in_email", 254, "Email to sign in with", { ...opt, unique: true, rules: { normalize: "email" } }),
    text("phone", 32, "Phone", { ...opt, rules: personal }),
    text("street", 120, "Street", { ...opt, rules: personal }),
    text("zip", 12, "Postcode", { ...opt, rules: personal }),
    text("town", 80, "Town", { ...opt, rules: personal }),
    text("country", 2, "Country", opt),
    date("born_on", "Birthday", { ...opt, rules: personal }),
    int("birth_year", "Year of birth", { ...opt, rules: { validation: { min: 1900, max: 2100 } } }),
    choice("gender", "Gender", GENDERS, { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    staffUser("user_id", "Signs in to Adminium as", { ...opt, maxLength: 36 }),
    // Asked to help at an event: a mail that needs a yes.
    bool("help_ok", "May be asked to help", false),
    text("note", 500, "Note", { ...opt, rules: personal }),
    at("bounced_at", "Mail came back", opt),
    date("no_mail_since", "Gets no letters since", opt),
    choice("no_mail_reason", "Why no letters", { died: "Died", moved_away: "Moved away", asked: "Asked for none" }, { ...opt, rules: { personal: false } }),
    // Follows the day above by itself: every mail to a person asks it first.
    bool("gets_mail", "Gets mail", true),
    // Only one that is good today; a new one takes its place on every open bill.
    fk("mandate_id", "mandates", "Mandate", true, { rules: { linkable: { where: [{ column: "state", eq: "active" }] } } }),
    decided("has_mandate", "Pays by debit", { if: [{ isNull: "mandate_id" }, 0, 1] }),
    at("mandate_asked_at", "Asked to sign a mandate", opt),
    date("done_on", "Nobody needs these details since", opt),
    // What still needs somebody: while any of it stands, the day above is taken away again and nothing of them is emptied.
    sum("memberships", "Memberships that stand", "members", "person_id", "stands", {}, "int"),
    sum("pays_for", "Members they pay for", "members", "payer_id", "stands", {}, "int"),
    sum("parent_of", "Children they answer for", "guardian_links", "guardian_id", "stands", {}, "int"),
    // As the club's own lists would have it: a household entered by hand, an office without a last day (one with a day to come is found
    // by a rule each hour), and whoever signs in for the club.
    count("homes", "Households they pay for", "households", "payer_id"),
    sum("in_office", "Offices they hold", "office_terms", "person_id", "stands", {}, "int"),
    decided("signs_in", "Signs in for the club", { if: [{ isNull: "user_id" }, 0, 1] }),
    // Whoever has died needs no letters: their bills are somebody else's to pay.
    flag("needed", "Is needed", { and: [{ or: [{ isNull: "no_mail_reason" }, { neq: ["no_mail_reason", "died"] }] }, { or: ["memberships", "pays_for", "parent_of", "homes", "in_office", "signs_in"].map((column) => ({ gt: [column, 0] })) }] }),
    FROM_LIST,
  ],
  { keyField: "name" },
);

export const HOUSEHOLDS: Table = table(
  "households",
  "Household",
  "Households",
  [
    id,
    createdAt,
    text("name", 80, "Name"),
    fk("payer_id", "people", "Pays", true),
    fk("price_rule_id", "fee_rules", "Price set by hand", true),
    text("price_reason", 200, "Why this price", opt),
    staffUser("price_by", "Set by", { ...opt, maxLength: 36, rules: who({ columns: ["price_rule_id"] }) }),
    date("price_until", "Price good until", opt),
    FROM_LIST,
  ],
  { keyField: "name" },
);
export const HOUSEHOLD_PEOPLE: Table = table("household_people", "Person of a household", "People of households", [
  id, createdAt, fk("household_id", "households", "Household"), fk("person_id", "people", "Person", false, { unique: true }), choice("as_what", "As", { adult: "Adult", child: "Child" }), date("to_on", "Until", opt),
]);
/**
 * A parent reaches a child's rows only while the link stands: they proved their own mailbox, and the office checked. Adminium
 * writes the parent's proof itself, and the link lets go when the child is of age and has not said yes.
 */
export const GUARDIAN_LINKS: Table = table(
  "guardian_links",
  "Parent of a child",
  "Parents and children",
  [
    id,
    createdAt,
    fk("guardian_id", "people", "Parent"),
    fk("person_id", "people", "Child"),
    text("guardian_name", 160, "Name of the parent", { ...opt, rules: { ...followed("guardian_id", "name"), personal: false } }),
    // The mail that invites a child to a meeting goes to the parent, and names the child.
    text("person_name", 160, "Name of the child", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    text("guardian_email", 254, "Email of the parent", { ...opt, rules: followed("guardian_id", "sign_in_email") }),
    choice("state", "State", { waiting: "To be checked", active: "Checked", ended: "Ended" }, { default: "waiting", tones: { waiting: "warn", active: "pos", ended: "neutral" } }),
    flag("stands", "Not ended", among("state", "waiting", "active")),
    at("guardian_proved_at", "Parent proved their mailbox", opt),
    at("child_accepted_at", "Child said yes", opt),
    at("office_confirmed_at", "Checked by the office", opt),
    staffUser("checked_by", "Checked by", { ...opt, maxLength: 36, rules: who({ columns: ["office_confirmed_at"] }) }),
    at("ended_at", "Ended on", opt),
    choice("ended_by", "Ended by", { guardian: "The parent", student: "The child", office: "The office", age: "Of age", left: "The child has left" }, opt),
    at("of_age_asked_at", "Asked on coming of age", opt),
    // Thirty days before the birthday: the mail that says what changes.
    date("warn_on", "Told from", opt),
    // Named in that mail: no mail carries a birthday of the person's own row.
    date("of_age_on", "Of age on", { ...opt, rules: { ...daysAfter("warn_on", 30), personal: false } }),
  ],
  { unique: [["guardian_id", "person_id"]] },
);
/** Who said yes to what, when and to which wording. The answer a list shows stands on the member. Taken back, a yes is over for good, and given again it is a new row: the years an old one is kept never run on one that holds. */
export const CONSENTS: Table = table(
  "consents",
  "Consent",
  "Consents",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    choice("purpose", "What for", PHOTO_PURPOSES),
    choice("state", "State", { given: "Given", withdrawn: "Taken back" }, { default: "given", tones: { given: "pos", withdrawn: "neutral" } }),
    at("given_at", "Given on", { default: "now" }),
    fk("given_by_id", "people", "Given by", true),
    text("text_version", 20, "Wording", opt),
    fk("taken_by_id", "people", "Taken back by the parent", true),
    at("withdrawn_at", "Taken back on", { ...opt, rules: stampNow("state", ["withdrawn"]) }),
    // The membership it was said for: with its end the yes ends too.
    fk("member_id", "members", "Member", true, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    int("still_here", "Is a member now", { ...opt, rules: followed("member_id", "stands") }),
  ],
);
/**
 * A no to photos, by whoever said it: for a child each parent has one of their own. While one stands nobody is shown for this
 * purpose, whatever anybody else says; whoever said it takes it back, or the office does. Said once more, it is a new row.
 */
export const PHOTO_NOES: Table = table(
  "photo_noes",
  "No to photos",
  "Noes to photos",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    fk("member_id", "members", "Member", false, { rules: { linkable: { same: [{ column: "person_id", as: "person_id" }] } } }),
    choice("purpose", "What for", PHOTO_PURPOSES),
    choice("state", "State", { stands: "Stands", taken_back: "Taken back" }, { default: "stands", tones: { stands: "warn", taken_back: "neutral" } }),
    // Empty: the person themselves.
    fk("by_id", "people", "Said by the parent", true),
    // Whoever types it at the office needs no mail about it, and a family that joins gets one welcome.
    choice("how", "Said", { page: "On the members' page", office: "At the office", form: "When joining" }, { default: "page" }),
    flag("own", "Said by the member", { isNull: "by_id" }),
    text("by_name", 160, "Name of who said it", { ...opt, rules: { ...followed("by_id", "name"), personal: false } }),
    text("person_name", 160, "Name|person", { ...opt, rules: { ...followed("person_id", "name"), personal: false } }),
    text("said_by", 160, "Said by", { ...opt, rules: { personal: false, formula: { if: [{ isNull: "by_name" }, { join: ["person_name", " "] }, { join: ["by_name", " "] }] } } }),
    at("since_at", "Said on", { default: "now" }),
    at("over_at", "Taken back on", { ...opt, rules: stampNow("state", ["taken_back"]) }),
    // The last day of the membership: a strike may still be taken back some weeks later, and the no holds until then.
    date("left_on", "Last day", { ...opt, rules: followed("member_id", "leaves_on") }),
    text("against", 40, "Holds back", { default: "photo_website", rules: { formula: { if: [{ eq: ["state", "stands"] }, { join: ["purpose", " "] }, { join: ["state", " "] }] } } }),
    int("still_here", "Is a member now", { ...opt, rules: followed("member_id", "stands") }),
  ],
);
/** That a certificate was looked at, and when. Never the paper, never what it says. */
export const CERTIFICATE_NOTES: Table = table("certificate_notes", "Certificate looked at", "Certificates looked at", [
  id,
  createdAt,
  fk("person_id", "people", "Person"),
  // Their sign-in, so that the board and a head see on a trainer's line until when the last look counts, and nothing else of it.
  staffUser("user_id", "Their sign-in", { ...opt, maxLength: 36, rules: followed("person_id", "user_id") }),
  date("issued_on", "Issued on"),
  date("seen_on", "Looked at on"),
  staffUser("seen_by", "Looked at by", { ...opt, maxLength: 36, rules: who("create") }),
  date("next_on", "Again by"),
  date("last_duty_on", "Last day with children", opt),
  // Nobody pressed it: they train nobody any more. Somebody who trains again has the note again.
  bool("by_itself", "Ended by itself", false),
]);

/** The same column of the row a link points at, kept in step with it. */
const kept = (via: string, from: string) => ({ copy: { via, from, mode: "always", follow: true } });
/** What a trainer's list shows of a person, kept in step: heads and trainers need no right on people or members at all. */
export const FROM_PERSON: Column[] = [
  text("name", 160, "Name|person", { ...opt, rules: { ...kept("person_id", "name"), personal: false } }),
  int("birth_year", "Year of birth", { ...opt, rules: kept("person_id", "birth_year") }),
  text("trainer_phone", 32, "Phone for the trainer", { ...opt, rules: { ...kept("member_id", "trainer_phone"), ...personal } }),
  ...Object.entries(PHOTO_PURPOSES).map(([ref, label]) => bool(ref, label, null, { ...opt, rules: kept("member_id", ref) })),
];
