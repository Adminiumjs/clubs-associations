/** The made-up club's legal pages, as a club would publish its own. They are no template: `src/legal` has the drafts. */
import type { Legal } from "../public/port.ts";

const text = (body: string) => ({ body, language: "en-US" });
export const LEGAL: Legal = {
  version: 1,
  publishedAt: "2027-01-04T09:00:00.000Z",
  texts: {
    legal_notice: text("TSV Ahornfeld 1921 e.V.\nAm Sportplatz 1, 99999 Ahornfeld\n\nThis club is made up. Nobody can join it, and nothing is collected."),
    privacy: text("This page shows a made-up club. What you type stays in this browser tab and is gone when you close it."),
    accessibility: text("Every page can be used with a keyboard and read by a screen reader. If something does not work for you, tell the office."),
  },
};
