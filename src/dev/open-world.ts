/**
 * The made-up club as an address asks for it: `?as=murat` puts somebody who works there at the screen (their first name),
 * `?as=selin brandt` signs a member in on the members' side (first name, or the whole one), `?now=2027-03-19T19:05` moves the clock, on the club's wall. For looking at a screen; only the sample build carries it.
 */
import { SAMPLE_PEOPLE, SAMPLE_ZONE, sampleWorld } from "../data/sample/index.ts";
import type { World } from "../data/world.ts";
import { instantIn } from "../i18n/format.ts";
import { browserLanguages, keptLanguage, pickLanguage } from "../i18n/locale.ts";
import type { SamplePerson } from "../staff/sample.ts";

export function openWorld(ask: URLSearchParams): World {
  const now = ask.get("now");
  const world = sampleWorld(now === null ? undefined : Date.parse(instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE)), pickLanguage(keptLanguage(), ...browserLanguages()));
  (window as unknown as { world?: World }).world = world;
  return world;
}
const named = (as: string | undefined): SamplePerson => SAMPLE_PEOPLE.find((p) => p.name.split(" ")[0]!.toLowerCase() === as?.toLowerCase()) ?? SAMPLE_PEOPLE[0]!;
/** `?as=nils`, or `?as=nils,petra`: the first of them, with the roles of all. */
export function personAt(as: string | null): SamplePerson {
  const all = (as ?? "").split(",").map(named);
  return { ...all[0]!, roles: [...new Set(all.flatMap((p) => p.roles))] };
}
/** The person a member's page is opened as; null, and one signs in as everybody does. */
export function memberAt(world: World, as: string | null): string | null {
  const wanted = as?.toLowerCase();
  const one = world.rows.get("people")?.find((p) => wanted !== undefined && [String(p["first_name"]), `${String(p["first_name"])} ${String(p["last_name"])}`].some((n) => n.toLowerCase() === wanted));
  return one === undefined ? null : String(one["id"]);
}
