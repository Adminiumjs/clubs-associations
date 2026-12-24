/** A port whose answers get lost: what a page sees when the line breaks after Adminium has kept a row, or before. */
import type { StaffPort } from "../../../staff/port.ts";

export const lost = (): Error => new TypeError("Failed to fetch");
/** The `at`th save into this table is kept, and its answer never comes. `kept: false`: it did not even arrive. */
export function losing(port: StaffPort, table: string, { at = 1, kept = true, times = 1 } = {}): StaffPort {
  let n = 0;
  return {
    ...port,
    save: async (ref, values, more) => {
      if (ref !== table) return port.save(ref, values, more);
      n += 1;
      if (n < at || n >= at + times) return port.save(ref, values, more);
      if (kept) await port.save(ref, values, more);
      throw lost();
    },
  };
}
/** The page stops waiting for the first save into this table after `ms`, and Adminium goes on with it: a big file on a slow evening. */
export function hanging(port: StaffPort, table: string, ms: number): StaffPort {
  let first = true;
  return {
    ...port,
    save: async (ref, values, more) => {
      const work = port.save(ref, values, more);
      if (ref !== table || !first) return work;
      first = false;
      work.catch(() => undefined);
      return Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(lost()), ms))]);
    },
  };
}
