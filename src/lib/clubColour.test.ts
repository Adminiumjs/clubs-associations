import { describe, expect, it } from "vitest";

import { clubColour, clubStyle, contrast, DARK, READABLE, WHITE } from "./clubColour.ts";

describe("the club's colour", () => {
  it("stays as the club chose it, with the text that reads better on it", () => {
    expect(clubColour("#c2410c")).toEqual({ shown: "#c2410c", ink: WHITE, moved: false });
    expect(clubColour("#ffd400")).toEqual({ shown: "#ffd400", ink: DARK, moved: false });
    expect(clubColour("fd0")).toEqual({ shown: "#ffdd00", ink: DARK, moved: false });
  });
  it("is readable whatever is typed, and moves only where neither text could be read", () => {
    for (let v = 0; v < 4096; v += 7) {
      const typed = `#${v.toString(16).padStart(3, "0")}`;
      const got = clubColour(typed)!;
      expect(contrast(got.shown, got.ink), typed).toBeGreaterThanOrEqual(READABLE);
      const full = `#${[...typed.slice(1)].map((c) => c + c).join("")}`;
      expect(got.moved, typed).toBe(Math.max(contrast(full, DARK), contrast(full, WHITE)) < READABLE);
    }
  });
  it("is the page's own for what is no colour", () => {
    for (const none of [null, undefined, "", "orange", "#12345", 7]) expect(clubStyle(none)).toEqual({});
  });
});
