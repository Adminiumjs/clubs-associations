/**
 * What this app needs that its Adminium cannot run yet, each with the exact place where it goes in. A word Adminium does not
 * take stays out of `manifest.json` until the release that carries it, so nothing here pretends to be kept.
 */
export interface Pending {
  id: "two-addresses" | "links-ahead" | "offline-page";
  /** The release that carries it, once one is named. */
  release?: string;
  /** What is missing, in one line. */
  what: string;
  /** Where it goes in, once a release carries it. */
  where: string[];
  /** What the app does until then. */
  untilThen: string;
}

export const PENDING: Pending[] = [
  {
    id: "two-addresses",
    release: "0.4.17",
    what: "A person's letters go to one address, which a family may share, and their page opens with another, which is theirs alone",
    where: ["build.ts: `people: PEOPLE`, with `email: 'email'` for the letters and `signIn: 'sign_in_email'` for the page", "outbox.ts: `purposes`, so that a yes to helping is asked by its own purpose", "public.ts, people: the tick for `help_ok`"],
    untilThen: "Adminium is not told which table holds the people. Finding, exporting and erasing one person is done from the person's page of this app, and \"Helpers wanted\" stays off.",
  },
  {
    id: "links-ahead",
    release: "0.4.17",
    what: "A row of the sample points at one that comes after it, so that two rows can name each other",
    where: ["data/sample/index.ts: `people.mandate_id` and `dues.reminder_id` as `{ '@ref': … }`, and out of `POINTS_AHEAD`", "contract/install.test.ts: `people.has_mandate` is read, and out of `OPEN_IN_THE_FILE`"],
    untilThen: "Both links are left out of the file. In a club with the sample added nobody has a mandate on their own page, and a charge for a reminder does not name it. A club's own rows are not touched by it.",
  },
  {
    id: "offline-page",
    what: "The staff pages open without a signal",
    where: ["build.ts, the staff frontend", "screens/sport: the list of a training kept on the phone"],
    untilThen: "An open list goes on taking marks without a signal and sends them later, each with its own key. A page closed meanwhile opens again once there is a signal.",
  },
];
