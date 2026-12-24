/** The office on a real Adminium: members, households, applications, certificates, settings and what is due today. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "office")` opens a club that is set up, with ports of this file's own.
    it.todo("takes in a family from an application");
    it.todo("changes a department from a day on, and the next fees follow");
    it.todo("shows today what waits, and nothing that is done");
  });
