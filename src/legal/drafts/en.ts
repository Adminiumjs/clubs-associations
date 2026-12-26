import type { Draft } from "../drafts.ts";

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
[A club that is in no register takes these two lines out and writes instead that it is an association without an entry in a register.]

## Tax number
[VAT number, if the club has one.]
[Only in Germany: the business identification number (Wirtschafts-Identifikationsnummer), if the club has one.]
[A club that has neither takes this part out. The tax number itself does not belong here.]

## Who answers for the texts
[Name and postal address of one person, if the page also carries news or reports.]
[Where the law asks for it, as in France: who hosts the page, with address and phone number, and who is responsible for publishing it.]

## Disputes with consumers
[Whether the club takes part in dispute resolution before a consumer body, and which one.]`;

const PRIVACY = `${SAMPLE_LINE}

## Who is responsible
{club_name}, {street}, {zip} {town}. Phone {phone}, email {email}.
[Data protection officer, if the club must have one: name and how to reach them.]

[For the board: this text names everything the app can keep. Take out what belongs to a part the club has switched off: Training, Helping and hours, General meeting, Gifts and receipts, Cash book.]

## When you ask to join
- What you fill in, for yourself and for the others you sign up: names, birthdays, address, mail address, phone, the departments wanted, who pays, and the account if you allow a debit.
- What we decided, and when.

## What we keep about members
- Name, birthday, address, mail address, phone and language, for the membership.
- Your number, the kind of membership, your first day, and your departments and groups.
- Your gender, only if you tell us. It is voluntary and used for the yearly figures of our association.
- Who belongs to your household, and who pays for whom.
- For a child: who its parents are, and that we have checked it.
- The account the fees come from, who holds it, and when and how you allowed the debit.
- For a lower fee: which kind of proof we saw, who saw it, and until when it counts. We do not keep the paper.
- A price set for you alone, with the reason.
- A short note of the office. [Say what the club uses it for, or take this line out.]

We need these to keep the membership (Article 6(1)(b) of the GDPR), except what is marked as voluntary (Article 6(1)(a)). [Say what nobody can become a member without, for example name, birthday and address.]

## What comes later
- Bills, payments, money given back, the debits sent to the bank and those that came back, because we must keep our books (Article 6(1)(c)).
- The lists of our bank: the day, the sum, and the name and text the bank gives, also of people who are not members (Article 6(1)(c)).
- The cash book, with photos of the slips (Article 6(1)(c)).
- Reminders, and what the board decided about money that is still open (Article 6(1)(b)).
- Who was at a training, who was not, and who said that they can't come. We keep no reason (Article 6(1)(f)).
- The first name of a guest at a training who is on no list yet (Article 6(1)(f)).
- What you signed up to help with, whether you came, and your hours [only if the club counts them] (Article 6(1)(b)).
- For a meeting: how you were invited, whether you have a vote and if not, why; who votes for you, whether you came, and from when to when (Article 6(1)(b)).
- Motions, the minutes, and who was elected to which office. We do not keep who voted how (Article 6(1)(b)).
- Your notice to leave, who gave it, and the reason if you name one. If the board ends a membership: its reasons (Article 6(1)(b)).
- Which mails and text messages we sent you, when, to which address or number, whether they arrived, and why if you get none (Article 6(1)(f)).

## When you give something
- Your name and address, the day, the sum or the thing, and what it is for.
- The receipt we wrote for it, because tax law asks for that (Article 6(1)(c)).

## Whom to call for a child
Only if you tell us, for one group: whom to call and their phone number, whether the child goes home alone, who may fetch it, and who told us so (Article 6(1)(f)). Please tell the people you name. Each look at it is written down, with the name of whoever looked.

## When you work for the club
- Which tasks, departments and groups you have, and from when to when.
- What you entered, checked, confirmed or announced, and when.
- If you work with children: when your certificate of good conduct was issued, when we saw it, who saw it, and when we have to see it again. We keep neither the certificate nor what it says.
[The ground for each: for example the agreement with whoever works for the club, or the law on child protection.]

## Photos
We show pictures of a member on our website, in the newspaper or on social media only if you said yes to that one place (Article 6(1)(a)). We keep each answer with its day. No answer counts as a no. You can change each answer at any time on your own page. What was printed before stays printed. If anybody who speaks for a child says no, no picture is shown, whatever somebody else said. The other parents and the office hear of that no.

## Who sees what
- You see your own page. Parents see the page of their child until it turns 18. Whoever pays sees the bills.
- The office sees members, families, applications, notices to leave, proofs, trainings, helpers and hours, meetings, which mails we sent, and whom to call for a child. Of a bill it sees whether it is paid, of an account at most the last four digits.
- The treasurer sees names, addresses, families, applications, notices to leave, proofs, hours, bills, payments, gifts, the lists of the bank, the cash book, which mails we sent, and the full account numbers.
- The board sees what the office sees, but not whom to call for a child. It also sees bills, payments, gifts and the cash book, but no list of the bank and of an account only the last four digits. Your gender, the note of the office and why somebody was excluded stay with the office. An application to join it reads whole, since it may decide on it. [If your statutes send an appeal against an exclusion to the board: then it reads that reason too.]
- Heads of department see their own department: name, birth year, the phone number you gave for the trainer, photo answers, trainings, helpers and hours, and whom to call for a child.
- Trainers see only their own groups: name, birth year, the phone number you gave for the trainer, photo answers, who came, and whom to call for a child.
- Whoever looks after child protection sees who trains which group, and the notes on certificates. The board and the heads see only until when one counts.
- The auditors see the cash book and its slips for the years they check, and of the lists of the bank only the day and the sum.
[Whoever sets up the app with the role "Set-up" sees almost everything, also account numbers. Take the role away afterwards, or name the person here. Say too who runs the server.]

## Who else gets data
- The bank, to collect the fees.
- [Payment provider, for example Stripe or PayPal], if you pay a bill online.
- [Regional association]: figures without names, once a year. [Names of players for passes, if that applies.]
- [Hosting company], which runs the computers this page is on, under a contract with us.
- [Company that sends our mails.]
- [Company that sends our text messages, only if the club has switched on "Text message: training called off" in the settings.]
- [Whoever does the club's taxes, if they get the cash book.]
- [The court that keeps the register, if the club is in one: who is on the board.]
[Say here if any of them is outside the European Union, and on what ground.]

## How long
[These are the periods the app comes with. The board can change most of them in Adminium, under "Privacy & public pages", "Record keeping". Then change them here too.]
- What you filled in to join: 6 months after our decision.
- Address, birthday, gender, mail address, phone and the note of the office: 2 years after you left, if nothing is open any more and the board has looked through the names.
- Why a membership ended, who paid for you, and the phone number for the trainer: 3 years after your last day. Proofs, prices set for you alone and notices to leave: 3 years after it too.
- What the board decided about money that is still open: 3 years after the day it runs to.
- Bills, reminders, payments, debits with the account number, gifts, receipts, the lists of the bank and the cash book with its slips: 11 years, so that 10 whole years are covered. [Check what tax law asks for in your country.] After that the names go and the sums stay.
- What allows us to debit your account, with the account number: 3 years after it ended.
- Whom to call for a child: 1 month after the child left the group.
- Who came to a training: 1 year. The first name of a guest: 3 months.
- Who signed up to help: 1 year. Hours: 3 years.
- Who was invited to a meeting and who came, and motions: 3 years after the meeting.
- Notes on certificates: 3 months after the last day with children or after the day the certificate ran out.
- Answers about photos: 3 years after you took them back or after you left.
- Who is whose parent, and who belongs to a household: 1 year after it ended.
- Which mails and text messages we sent: 14 months.
- What stays: your name, birth year and number, when you were a member and in which departments and groups, the minutes, and who held which office. You can object. [Decide whether the club needs all of it.]

## What your browser keeps
- The language you chose, until you clear your browser.
- While the page is open in a tab: that you are signed in, the link you came by, and what you typed when joining, but not the account number.
- For those who work for the club: a cookie that keeps them signed in, how they set some of their pages, and what could not be sent yet, for example who came to a training.
None of this follows you. [If the club counts visits, under "Tracking" in Adminium: put the paragraph here that Adminium writes for it. Change this part if the club adds anything else.]

## Your rights
You can ask what we keep about you, have it corrected, deleted or limited, object to its use, and take it along. On your page, under Me, you can download it yourself. What you agreed to you can take back at any time; it then no longer counts from that day on.
You can complain to the data protection authority: [name of the authority of your state].`;

const ACCESSIBILITY = `${SAMPLE_LINE}

We want everybody to be able to use the pages of {club_name}.

## What works
[Only what somebody of the club has tried, for example: joining, paying a bill and giving notice with the keyboard alone, with a screen reader, on a phone, or with large text.]

## What does not work yet
[What the club knows of, for example PDF files or pictures without a description.]

## How we checked
[Who checked it, how, and on which day.]

## Tell us
Something does not work for you? Write to {email} or call {phone}. [Within how many days the club answers.]
[Name of the body that watches over accessibility, if the club has to name one.]`;

export const ENGLISH: readonly Draft[] = [
  { kind: "legal_notice", language: "en-US", body: LEGAL_NOTICE },
  { kind: "privacy", language: "en-US", body: PRIVACY },
  { kind: "accessibility", language: "en-US", body: ACCESSIBILITY },
];
