/** An evening of the made-up club, made once for a test file and handed out as a fresh copy each time. */
import { SAMPLE_ZONE, sampleWorld } from "../../../data/sample/index.ts";
import type { Rows } from "../../../data/worked.ts";
import { World } from "../../../data/world.ts";

const copy = (rows: Rows): Rows => new Map([...rows].map(([ref, list]) => [ref, list.map((r) => ({ ...r }))]));
export function evening<T>(story: (world: World) => T | Promise<T>): () => Promise<{ world: World; it: T }> {
  let made: Promise<{ rows: Rows; now: number; it: T }> | null = null;
  return async () => {
    made ??= (async () => { const world = sampleWorld(); const it = await story(world); return { rows: copy(world.rows), now: world.now(), it }; })();
    const { rows, now, it } = await made;
    return { world: new World(copy(rows), { now, zone: SAMPLE_ZONE }), it };
  };
}
