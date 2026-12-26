import { describe, expect, it } from "vitest";

import { unzip } from "../../testing/unzip.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../sample/index.ts";
import { ownRows, takeAlong, withFile } from "./my-data.ts";
import { samplePublic } from "./sample.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
/** Nothing but the end of the list: the smallest zip there is. */
const EMPTY = new Uint8Array(22);
new DataView(EMPTY.buffer).setUint32(0, 0x06054b50, true);
const memberCalled = (name: string) => {
  const world = sampleWorld();
  return samplePublic(world, { signedIn: String(world.rows.get("people")!.find((p) => p["name"] === name)!["id"]) });
};

describe("one's own data as a file", () => {
  it("puts one more file into a zip, and another behind it", () => {
    const two = withFile(withFile(EMPTY, "a.json", bytes('{"ä":1}')), "b.txt", bytes("x".repeat(300)));
    expect([...unzip(two)]).toEqual([["a.json", '{"ä":1}'], ["b.txt", "x".repeat(300)]]);
    expect(() => withFile(bytes("no zip at all, only words in a row"), "a", bytes(""))).toThrow("no zip");
  });
  it("holds the membership, the bills and the departments by their names, and nobody else's", async () => {
    const port = memberCalled("Irina Petrov");
    const own = await ownRows(port);
    expect(own["me"]).toHaveLength(1);
    expect(own["members"]!.every((m) => m["person_name"] === "Irina Petrov")).toBe(true);
    expect(own["my_departments"]!.length).toBeGreaterThan(0);
    for (const row of own["my_departments"]!) expect(row["department"]).toEqual(expect.any(String));
    expect(own["bills"]!.length).toBeGreaterThan(0);
    expect(SAMPLE_PEOPLE.some((p) => JSON.stringify(own["me"]).includes(p.email))).toBe(false);
  });
  it("comes as Adminium's zip with the pages' file in it, and alone where there is no zip", async () => {
    const port = memberCalled("Irina Petrov");
    expect((await takeAlong(port)).name).toBe("my-data.json");
    const { name, file } = await takeAlong({ ...port, myData: async () => new Blob([EMPTY], { type: "application/zip" }) });
    expect(name).toBe("my-data.zip");
    expect(JSON.parse(unzip(new Uint8Array(await file.arrayBuffer())).get("club-pages.json")!)).toHaveProperty("bills");
  });
});
