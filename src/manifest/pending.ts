/**
 * What this app needs that its Adminium cannot run yet, each with the exact place where it goes in. A word Adminium does not
 * take stays out of `manifest.json` until the release that carries it, so nothing here pretends to be kept.
 */
export interface Pending {
  id: "offline-page" | "sample-out";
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
    id: "offline-page",
    what: "The staff pages open without a signal",
    where: ["build.ts, the staff frontend", "screens/sport: the list of a training kept on the phone"],
    untilThen: "An open list goes on taking marks without a signal and sends them later, each with its own key. A page closed meanwhile opens again once there is a signal.",
  },
  {
    id: "sample-out",
    what: "A row of the club's own that hangs on a made-up one keeps it when the sample is taken out, and with it all that hangs on that: name one real auditor for the made-up year, and its 51 entries stay",
    where: ["contract/sample-out.test.ts", "words: `office.example.say`"],
    untilThen: "The pages where somebody is named say to enter nobody real while the made-up club is there. Taken off the made-up year again before it is removed, all of it goes.",
  },
];
