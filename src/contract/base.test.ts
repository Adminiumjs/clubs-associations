/** The app installs on each database, whole, and lists its public doors. */
import { describe, expect, it } from "vitest";

import { ALL_DOORS, keyOf, refOf, type Door } from "../data/public/doors.ts";
import { clubOn, ok, why } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";

/** Open to anybody who has signed in, whoever they are: Adminium names these to nobody before. */
const UNNAMED: readonly Door[] = ["duties", "club_account", "bill_club", "mandate_club"];

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = clubOn(engine, "base", { staff: ["treasurer"] });
    it("lists its public doors, each at its own key", async () => {
      for (const key of ["customer", "bill", "mandate"] as const) {
        const { data } = ok(await (await co.visitor(key)).ask<{ refs: Record<string, unknown> }>("GET", "config"));
        expect(Object.keys(data.refs).sort(), key).toEqual(ALL_DOORS.filter((door) => keyOf(door) === key && !UNNAMED.includes(door)).map(refOf).sort());
      }
    });
  });
