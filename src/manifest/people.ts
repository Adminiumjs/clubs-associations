/**
 * The people of the club, as Adminium is told of them: the people themselves with every copy of a name, an address or a word
 * about them kept elsewhere, and whoever asked to join. What is named here goes when somebody is erased; every other column that
 * could hold such a thing stands in `people.test.ts` with the reason it stays.
 */
const copy = (table: string, column: string, holds: "name" | "email" | "phone" | "details", via: string | string[]) => ({ table, column, holds, via });
/** On a paper the law keeps, which does without it. */
const goesAnyway = (table: string, column: string, holds: "email", via: string) => ({ ...copy(table, column, holds, via), evenIfKept: true as const });

export const PEOPLE = [
  {
    table: "people",
    kind: "people",
    email: "email",
    signIn: "sign_in_email",
    name: "name",
    phone: "phone",
    firstName: "firstWordOfName",
    language: "language",
    consent: { column: "help_ok", purpose: "newsletter" },
    copies: [
      copy("members", "person_name", "name", "person_id"),
      copy("members", "person_email", "email", "person_id"),
      copy("members", "trainer_phone", "phone", "person_id"),
      copy("department_members", "name", "name", "person_id"),
      copy("department_members", "trainer_phone", "phone", "person_id"),
      copy("group_members", "name", "name", "person_id"),
      copy("group_members", "trainer_phone", "phone", "person_id"),
      copy("guardian_links", "guardian_name", "name", "guardian_id"),
      copy("guardian_links", "guardian_email", "email", "guardian_id"),
      copy("guardian_links", "person_name", "name", "person_id"),
      copy("photo_noes", "by_name", "name", "by_id"),
      copy("photo_noes", "person_name", "name", "person_id"),
      copy("notices", "reason", "details", "person_id"),
      copy("duty_people", "name", "name", "person_id"),
      copy("hours", "name", "name", "person_id"),
      goesAnyway("bills", "payer_email", "email", "payer_id"),
      goesAnyway("mandates", "payer_email", "email", "payer_id"),
      copy("mandates", "holder", "name", "payer_id"),
      copy("mandates", "iban", "details", "payer_id"),
      copy("debit_lines", "holder", "name", "payer_id"),
      copy("debit_lines", "iban", "details", "payer_id"),
      copy("receipts", "name", "name", "person_id"),
      copy("receipts", "address", "details", "person_id"),
      copy("messages", "to_address", "email", "person_id"),
      copy("households", "name", "name", "payer_id"),
      copy("households", "price_reason", "details", "payer_id"),
      copy("photo_noes", "said_by", "name", "by_id"),
      // With it goes everything else the family wrote there: the phone, who may fetch the child, who said so.
      copy("pickups", "call_name", "details", "person_id"),
      copy("arrears", "note", "details", "payer_id"),
      copy("hours", "refused_why", "details", "person_id"),
      copy("meeting_people", "vote_note", "details", "person_id"),
      copy("fee_exceptions", "reason", "details", ["member_id", "person_id"]),
    ],
  },
  // Whoever asks to join is no person of the club yet: found by the address they typed, with everybody they put on the form.
  {
    table: "applications",
    kind: "people",
    email: "email",
    name: "name",
    phone: "phone",
    language: "language",
    copies: [copy("application_people", "first_name", "name", "application_id"), copy("application_people", "last_name", "name", "application_id")],
  },
];
