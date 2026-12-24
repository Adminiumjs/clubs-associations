/** Departments on a real Adminium: training, helping, hours, and the figures for the association. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "sport")` opens a club that is set up, with ports of this file's own.
    it.todo("marks a training in the hall, twice pressed and counted once");
    it.todo("plans a day of helpers");
    it.todo("counts the members of a year for the association");
  });
