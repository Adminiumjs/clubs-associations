/**
 * `manifest.json`, assembled from the modules beside this file: the tables and their rules, the pages, the roles and the
 * public doors. The file is checked in; `drift.test.ts` fails when it and the modules disagree.
 */
import { SAMPLE_FILE } from "../data/sample/file.ts";
import { TEAM } from "../data/sample/team.ts";
import { emailTemplates } from "../manifest-words/emails.ts";
import { textTemplates } from "../manifest-words/texts.ts";
import { ADD_ONS } from "./add-ons.ts";
import { AUTOMATIONS } from "./automations.ts";
import { ISSUES } from "./issues.ts";
import { l, unwritten } from "./labels.ts";
import { OUTBOX } from "./outbox.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { MODULES } from "./parts.ts";
import { PAYMENTS } from "./payments.ts";
import { PEOPLE } from "./people.ts";
import { lookLikeLinks, unfilled } from "./placeholders.ts";
import { POINTS } from "./points.ts";
import { PUBLIC_ACCESS, PUBLIC_KEYS } from "./public.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

export const KEY = "clubs";
export const VERSION = "0.1.0";
/** The Adminium release that first reads everything below; the validator's pin moves with it. */
export const MIN_ADMINIUM = "0.4.17";
/** What a club's own skin package is written for: `public/skin-contract.json`, served beside the members' page. */
export const SKIN_CONTRACT = "1.0";

const LEGAL = {
  kinds: ["legal_notice", "privacy", "accessibility"],
  identity: { table: "settings", name: "club_name", address: ["street", "zip", "town"], email: "email", phone: "phone" },
};
const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: KEY,
    name: "Clubs & Associations",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.clubs.desc",
      fallback: "For clubs and associations: members and families, fees worked out for each household, direct debits and the bank file, reminders, departments and training, helping hours, the general meeting with its minutes, gifts with receipts, and a cash book the auditors can read, on your own database.",
    },
    categories: ["operations"],
    compatibility: { minAdminiumVersion: MIN_ADMINIUM, engines: ["sqlite", "postgres", "mysql"] },
    capabilities: ["email-delivery"],
    modules: MODULES,
    frontends: [
      { side: "staff", kind: "spa", entry: "index.html", env: ENV, placement: "internal", instances: true, routes: { today: "/today" } },
      {
        side: "customer", kind: "spa", entry: "index.html", env: ENV, placement: "external", instances: true,
        routes: { home: "/", join: "/join", owe: "/owe", bill: "/bill", account: "/account", stop: "/stop", leave: "/leave", training: "/training", meeting: "/meeting", hours: "/hours", papers: "/papers" },
        embed: { paths: ["/join"], modes: ["inline"] },
        skin: { contract: SKIN_CONTRACT },
      },
    ],
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    recordClasses: RECORD_CLASSES,
    people: PEOPLE,
    publicKeys: PUBLIC_KEYS,
    publicAccess: PUBLIC_ACCESS,
    payments: PAYMENTS,
    issues: ISSUES,
    legal: LEGAL,
    points: POINTS,
    outbox: OUTBOX,
    emailTemplates: emailTemplates(l),
    textTemplates: textTemplates(l),
    automations: AUTOMATIONS,
    sampleData: { file: SAMPLE_FILE, people: TEAM },
  };
}

type Mails = Parameters<typeof unfilled>[0]["templates"][number][];
/** The manifest as it is checked in: every label in the languages that are written; one still open is left out, and Adminium shows English. */
export function manifestText(): string {
  const manifest = buildManifest();
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  const dead = unfilled({ tables: TABLES, outbox: OUTBOX, templates: [...(manifest["emailTemplates"] as Mails), ...(manifest["textTemplates"] as Mails)] });
  if (dead.length > 0) throw new Error(`these mails would never be sent:\n  ${dead.join("\n  ")}`);
  const guessed = lookLikeLinks(TABLES);
  if (guessed.length > 0) throw new Error(`these columns are called like a link and are none:\n  ${guessed.join("\n  ")}`);
  const missing = unwritten();
  if (missing.length > 0) throw new Error(`these labels are not in translations/manifest:\n  ${missing.join("\n  ")}`);
  return text;
}
/** The manifest while some words are missing: to try a change, and never checked in. */
export const draftText = (): string => `${JSON.stringify(buildManifest(), null, 2)}\n`;
