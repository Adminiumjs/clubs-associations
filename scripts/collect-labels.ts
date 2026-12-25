/**
 * `npm run manifest:labels`: every label the manifest shows goes into the English file of `translations/manifest`, in order.
 * The other languages keep the words they have, in the same order; what nobody asks for any more goes, and what they lack is named.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { LANGUAGES } from "../src/i18n/languages.ts";
import { buildManifest } from "../src/manifest/build.ts";
import { asked, englishOf } from "../src/manifest/labels.ts";

buildManifest();
const labels = asked();
for (const tag of LANGUAGES) {
  const file = join(import.meta.dirname, "..", "translations", "manifest", `${tag}.json`);
  const had = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  const words = labels.map((label) => [label, tag === "en-US" ? englishOf(label) : had[label]] as const);
  writeFileSync(file, `${JSON.stringify(Object.fromEntries(words.filter(([, word]) => word !== undefined)), null, 2)}\n`);
  const lacking = words.filter(([, word]) => word === undefined).map(([label]) => label);
  if (lacking.length > 0) console.warn(`[manifest] ${tag} lacks: ${lacking.join(" · ")}`);
}
console.info(`[manifest] ${String(labels.length)} labels`);
