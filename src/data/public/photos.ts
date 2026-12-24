/** Where somebody may be shown. Each answer is a no until somebody says yes, and each yes and no is kept with its day. */
import { yes, type Row } from "../rows.ts";
import type { Someone } from "./people.ts";
import type { PublicPort } from "./port.ts";

export const PHOTO_PURPOSES = ["photo_website", "photo_press", "photo_social"] as const;
export type PhotoPurpose = (typeof PHOTO_PURPOSES)[number];
/** Which wording somebody said yes to: raised when the question on the page changes. */
export const PHOTO_WORDING = "1";

export const photosOf = (one: Pick<Someone, "member">): Record<PhotoPurpose, boolean> => ({ photo_website: yes(one.member["photo_website"]), photo_press: yes(one.member["photo_press"]), photo_social: yes(one.member["photo_social"]) });
/**
 * Two rows: the answer the lists read, and the note of when it was given. A yes is noted first and then holds; a no holds first.
 * Broken off between the two, nobody is shown who did not say yes.
 */
export async function answerPhoto(port: PublicPort, one: Someone, purpose: PhotoPurpose, on: boolean): Promise<Row> {
  const note = async () => {
    const there = (await port.rows("consents", { child: one.child })).find((c) => c["purpose"] === purpose);
    const state = on ? "given" : "withdrawn";
    if (there?.["state"] === state) return;
    if (there !== undefined) await port.change("consents", String(there["id"]), { state, text_version: PHOTO_WORDING }, { child: one.child });
    // Never said yes: there is nothing to take back.
    else if (on) await port.make("consents", { purpose, state, text_version: PHOTO_WORDING }, { child: one.child });
  };
  const hold = () => port.change("members", String(one.member["id"]), { [purpose]: on }, { child: one.child });
  if (on) {
    await note();
    return hold();
  }
  const row = await hold();
  await note();
  return row;
}
