/** The members' page on a real Adminium, in browsers of their own. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "member")` opens a club that is set up, with ports of this file's own.
    it.todo("joins as a family with a mandate");
    it.todo("pays a bill by its link");
    it.todo("says that a child can't come, as a checked parent");
    it.todo("gives notice and reads the last day");
  });
