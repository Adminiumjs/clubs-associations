/** Bringing an old list in, on a real Adminium. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "import")` opens a club that is set up, with ports of this file's own.
    it.todo("reads a list of members, says what is wrong with which line, and takes the rest");
    it.todo("takes back an import that went wrong");
  });
