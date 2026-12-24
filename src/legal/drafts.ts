/**
 * DRAFTS OF THE LEGAL TEXTS A CLUB HAS TO WRITE. NOT LEGAL ADVICE. The board copies one into
 * Admin, Legal texts, changes it to what the club really does, and has it read before it is published. The app never
 * publishes one, and no member sees one. `{hole}` is filled from the club's settings; a bracket `[…]` is for the board.
 */
export type DraftKind = "legal_notice" | "privacy" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
/** Stands on top of every draft, and goes when somebody has checked it. */
export const SAMPLE_LINE = "SAMPLE, to be checked by a lawyer. Take this line out when that is done.";

const LEGAL_NOTICE = `${SAMPLE_LINE}

{club_name}
{street}
{zip} {town}

Phone: {phone}
Email: {email}

## Who speaks for the club
[The board members who may sign for the club together, with their full names and offices.]

## Register
Registered at [court that keeps the register], number [number].

## Tax number
[VAT number, if the club has one. Otherwise take this part out. The tax number itself does not belong here.]

## Who answers for the texts
[Name and address of one person, if the page also carries news or reports.]

## Disputes with consumers
[Whether the club takes part in dispute resolution before a consumer body, and which one.]`;

const PRIVACY = `${SAMPLE_LINE}

## Who is responsible
{club_name}, {street}, {zip} {town}. Phone {phone}, email {email}.
[Data protection officer, if the club must have one: name and how to reach them.]

## What we keep when you join
- Name, birthday, address, mail address and phone, for the membership.
- Departments and groups, for training and teams.
- Your gender, only if you tell us. It is voluntary and used for the yearly figures of our association.
- For a child: who its parents are and that they agreed.
- The account the fees come from, who holds it, and when and how you allowed the debit.

We need these to keep the membership (Article 6(1)(b) of the GDPR), except what is marked as voluntary (Article 6(1)(a)).

## What comes later
- Bills, payments and reminders, because we must keep our books (Article 6(1)(c)).
- Who could not come to a training, so that the trainer can plan (Article 6(1)(f)).
- Hours helped, if the club counts them.
- Invitations to meetings, who came, and the minutes.
- That a trainer has shown a certificate of good conduct, and when. We do not keep the certificate.

## Photos
We show pictures of a member on our website, in the newspaper or on social media only if you said yes to that one place. No answer counts as a no. You can change each answer at any time on your own page. What was printed before stays printed.

## Who sees what
- The office sees the members and their addresses, but not the full account number once it is stored.
- The treasurer sees bills and payments.
- A trainer sees only their own groups: name, birth year, the phone number you gave for the trainer, and photo answers.
- Parents see the page of their child until it turns 18.

## Who else gets data
- The bank, to collect the fees.
- [Payment provider], if you pay a bill by card or PayPal.
- [Regional association]: figures without names, once a year. [Names of players for passes, if that applies.]
- [Hosting company], which runs the computers this page is on, under a contract with us.
- [Company that sends our mails.]
[Say here if any of them is outside the European Union, and on what ground.]

## How long
- After you leave we delete what we no longer need: phone and mail address after [time], account number after [time].
- Bills and payments stay as long as tax law asks: [years].
- An application we did not accept is deleted after [time].
- Names of people who held an office or were honoured may stay in the club's history. You can object.

## Cookies
This page sets only what it needs to keep you signed in. It follows nobody. [Change this if the club adds anything.]

## Your rights
You can ask what we keep about you, have it corrected, deleted or limited, object to its use, and take it along. On your page, under Me, you can download it yourself. What you agreed to you can take back at any time; it then no longer counts from that day on.
You can complain to the data protection authority: [name of the authority of your state].`;

const ACCESSIBILITY = `${SAMPLE_LINE}

We want everybody to be able to use the pages of {club_name}.

## What works
- Every page can be used with the keyboard alone.
- Screen readers are told headings, fields, errors and what has changed.
- Text can be made larger, and pages fit a narrow phone.
- Nothing is told by colour alone.

## What does not work yet
[What the club knows of, for example PDF files or pictures without a description.]

## How we checked
[Who checked it, how, and on which day.]

## Tell us
Something does not work for you? Write to {email} or call {phone}. We answer within [days].
[Name of the body that watches over accessibility, if the club has to name one.]`;

export const DRAFTS: readonly Draft[] = [
  { kind: "legal_notice", language: "en-US", body: LEGAL_NOTICE },
  { kind: "privacy", language: "en-US", body: PRIVACY },
  { kind: "accessibility", language: "en-US", body: ACCESSIBILITY },
];
/** A draft with the club's own details in it. What the settings do not hold yet stays a bracket for the board. */
export const fillDraft = (draft: Draft, settings: Record<string, unknown>): string =>
  draft.body.replace(/\{(\w+)\}/g, (_, column: string) => (typeof settings[column] === "string" && settings[column] !== "" ? settings[column] : `[${column.replaceAll("_", " ")}]`));
