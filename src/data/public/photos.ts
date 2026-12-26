/** Where somebody may be shown. Each answer is a no until somebody says yes, a no of anybody who speaks for them wins over every yes, and each is kept with its day. */
import { idOf, isShown, num, type Row } from "../rows.ts";
import type { Someone } from "./people.ts";
import { isRefusal, type PublicPort } from "./port.ts";

export const PHOTO_PURPOSES = ["photo_website", "photo_press", "photo_social"] as const;
export type PhotoPurpose = (typeof PHOTO_PURPOSES)[number];
/** Which wording somebody said yes to: raised when the question on the page changes. */
export const PHOTO_WORDING = "1";

/** What holds, for the lists of the club: a yes that somebody said, and nobody's no beside it. */
export const photosOf = (one: Pick<Someone, "member">): Record<PhotoPurpose, boolean> => ({ photo_website: isShown(one.member, "photo_website"), photo_press: isShown(one.member, "photo_press"), photo_social: isShown(one.member, "photo_social") });
/**
 * What the buttons show. `no`: whoever is signed in said it. `theirs`: somebody else did, another parent or the child, and it holds
 * until they take it back or the office does; whose it is, nobody is told. Null: nobody has said anything yet.
 */
export type PhotoSaid = "yes" | "no" | "theirs" | null;
export async function photosSaid(port: PublicPort, one: Someone): Promise<Record<PhotoPurpose, PhotoSaid>> {
  const [mine, asked] = await Promise.all([minesOf(port, one), port.rows("consents", { child: one.child })]);
  const holds = photosOf(one);
  const of = (purpose: PhotoPurpose): PhotoSaid => {
    if (mine.some((no) => no["purpose"] === purpose)) return "no";
    if ((num(one.member[purpose.replace("photo", "no")]) ?? 0) > 0) return "theirs";
    return holds[purpose] ? "yes" : asked.some((c) => c["purpose"] === purpose) ? "no" : null;
  };
  return { photo_website: of("photo_website"), photo_press: of("photo_press"), photo_social: of("photo_social") };
}
/** The noes that whoever is signed in has said about somebody, and that still stand. */
async function minesOf(port: PublicPort, one: Someone): Promise<Row[]> {
  const all = one.child === null ? await port.rows("noes_of_mine") : (await port.rows("noes_for_child")).filter((no) => idOf(no["person_id"]) === one.child);
  return all.filter((no) => no["state"] === "stands");
}
/** Somebody else's no stands: a yes is not taken beside it. Adminium answers as if there were nothing to change. */
export const isAgainst = (error: unknown): boolean => isRefusal(error) && (error as { status?: number }).status === 404;

/**
 * A no holds first and is then written down, as a row of whoever said it: from then on nobody else's yes is taken. It is switched off
 * once more at the end, for a yes that somebody said in between. A yes takes back one's own no, is noted, and only then holds.
 * Broken off anywhere, nobody is shown who did not say yes.
 */
export async function answerPhoto(port: PublicPort, one: Someone, purpose: PhotoPurpose, on: boolean): Promise<PhotoSaid> {
  const whom = { child: one.child };
  const member = String(one.member["id"]);
  const mine = (await minesOf(port, one)).filter((no) => no["purpose"] === purpose);
  const given = (await port.rows("consents", whom)).filter((c) => c["purpose"] === purpose && c["state"] === "given");
  if (on) {
    for (const no of mine) await port.change(one.child === null ? "noes_of_mine" : "noes_for_child", String(no["id"]), { state: "taken_back" });
    if (given.length === 0) await port.make("consents", { purpose, member_id: one.member["id"], state: "given", text_version: PHOTO_WORDING }, whom);
    try {
      await port.change(purpose, member, { [purpose]: true }, whom);
    } catch (error) {
      if (!isAgainst(error)) throw error;
      return "theirs";
    }
    return "yes";
  }
  const off = () => port.change("members", member, { [purpose]: false }, whom);
  await off();
  if (mine.length === 0) await port.make("say_no", { member_id: one.member["id"], purpose }, whom);
  await off();
  for (const c of given) await port.change("take_back", String(c["id"]), { state: "withdrawn" }, whom);
  return "no";
}
