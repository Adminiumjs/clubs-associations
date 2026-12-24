/** Gifts and the cash book on a real Adminium. */
import { describe, it } from "vitest";

import { why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `clubOn(engine, "book")` opens a club that is set up, with ports of this file's own.
    it.todo("sorts what came in and counts the cash box");
    it.todo("writes a gift receipt and takes one back");
    it.todo("shows a year to the auditors and closes it");
  });
