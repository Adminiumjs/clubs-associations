/** Fees and the bank on a real Adminium: the fee sheet, a run from its first look to the last cent, what came back. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "money")` opens a club that is set up, with ports of this file's own.
    it.todo("bills a half-year, and corrects one bill of it");
    it.todo("reads the bank's list and puts each line where it belongs");
    it.todo("reminds whoever is late, once a step");
  });
