/** Somebody comes in on the staff side: the club's settings, for the frame around the screens. */
import type { StaffPort } from "./port.ts";
import { changed, staff } from "./state.ts";

/** A trainer or an auditor may not read them: the frame stands and says less. */
export async function enter(port: StaffPort): Promise<void> {
  const [club] = port.me().can("settings", "read") ? await port.rows("settings").catch(() => []) : [];
  staff.set({ club: club ?? {} });
}
/** What stands in the frame was changed: read again. What was saved is saved, whether or not the frame can be read now. */
export async function refresh(port: StaffPort): Promise<void> {
  await enter(port).catch(() => undefined);
  changed();
}
