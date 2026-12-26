/** The people of the club, as Adminium is told of them: one table, and every copy of a name or an address kept elsewhere. */
const copy = (table: string, column: string, holds: "name" | "email" | "phone" | "details", via: string) => ({ table, column, holds, via });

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
      copy("bills", "payer_email", "email", "payer_id"),
      copy("mandates", "payer_email", "email", "payer_id"),
      copy("mandates", "holder", "name", "payer_id"),
      copy("mandates", "iban", "details", "payer_id"),
      copy("debit_lines", "holder", "name", "payer_id"),
      copy("debit_lines", "iban", "details", "payer_id"),
      copy("receipts", "name", "name", "person_id"),
      copy("receipts", "address", "details", "person_id"),
      copy("messages", "to_address", "email", "person_id"),
    ],
  },
];
