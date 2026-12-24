/** The general meeting on a real Adminium: calling it, the evening itself, the minutes. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "meetings")` opens a club that is set up, with ports of this file's own.
    it.todo("invites everybody who belongs there, by mail or by letter");
    it.todo("counts who may vote and types the results");
    it.todo("signs the minutes, and nothing of the evening changes after");
  });
