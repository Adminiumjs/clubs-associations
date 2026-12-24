/**
 * The first days of a club on an Adminium where the app was just installed, without the sample: set up, a family and an
 * application taken in, fees told, the bank's file, its answer, a training, a meeting. Every step goes through the ports the
 * screens use, as the person who does it (`src/testing/first-day.ts`, which is also played in memory).
 */
import { describe, it } from "vitest";

import { clubOn, HOUR, ok, why, ZONE, type StaffKey } from "../testing/club.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { playFirstDays, type Somebody } from "../testing/first-day.ts";
import { instantIn } from "../i18n/format.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const team: readonly Somebody[] = ["setup", "board", "treasurer", "secretary", "trainer"];
    const co = clubOn(engine, "first-day", { bare: true, staff: team as readonly StaffKey[] });
    it("goes through from an empty app, each step by whoever does it", async () => {
      ok(await co.root.put("/api/v1/public-api", { enabled: true }));
      ok(await co.root.put("/api/v1/privacy/notice", { businessName: "SV Example", noticeUrl: "https://example.com/privacy" }));
      let signedIn = co.now();
      const fresh = new Set<Somebody>(team);
      await playFirstDays({
        as: async (who) => {
          if (!fresh.has(who)) await co.again(who);
          fresh.add(who);
          return co.portOf(who);
        },
        idOf: (who) => co.staff[who].id,
        stranger: co.inBrowser,
        goTo: async (day) => {
          await co.later(Date.parse(instantIn(day, "09:40", ZONE)));
          if (co.now() - signedIn > HOUR) fresh.clear();
          signedIn = co.now();
        },
        until: (look, what) => co.until(look, what, 90_000, 1_000),
        mailbox: co.mailbox,
      });
    });
  });
