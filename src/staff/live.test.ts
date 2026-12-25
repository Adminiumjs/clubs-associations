/** What the port to a real Adminium does when it is told to wait. */
import { expect, it, vi } from "vitest";

import { waiting } from "./live.ts";

it("reads again when Adminium was asked too often, as long as it says, and gives up after the third time", async () => {
  const busy = (times: number) => {
    let left = times;
    return vi.fn(async () => { if (left-- > 0) throw Object.assign(new Error("too many"), { status: 429, retryAfterMs: 1 }); return "here"; });
  };
  await expect(waiting(busy(2))).resolves.toBe("here");
  const never = busy(3);
  await expect(waiting(never)).rejects.toMatchObject({ status: 429 });
  const refused = vi.fn(async () => { throw Object.assign(new Error("no"), { status: 403 }); });
  await expect(waiting(refused)).rejects.toMatchObject({ status: 403 });
  expect([never.mock.calls.length, refused.mock.calls.length]).toEqual([3, 1]);
});
