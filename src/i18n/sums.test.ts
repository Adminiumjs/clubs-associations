import { describe, expect, it } from "vitest";

import { sumTyped } from "./sums.ts";

const read = (locale: string, currency = "EUR") => (text: string) => sumTyped(text, locale, currency);

describe("a sum as somebody types it", () => {
  it("is read the way the language writes figures", () => {
    expect(["1.200", "1.200,00", "12.500", "1.234,5", "48", "48,00", "48.00", "€ 60,-", "1 200,50 €"].map(read("de-DE"))).toEqual([1_200_00, 1_200_00, 12_500_00, 1_234_50, 48_00, 48_00, 48_00, 60_00, 1_200_50]);
    expect(["1,250", "1,250.00", "12,500", "48.5", "48,50"].map(read("en-US"))).toEqual([1_250_00, 1_250_00, 12_500_00, 48_50, 48_50]);
  });
  it("is asked about where it can be two sums", () => {
    expect(["1,250", "12,375"].map(read("de-DE"))).toEqual([{ either: [1_250_00, 1_25] }, { either: [12_375_00, 12_38] }]);
    expect(read("en-US")("1.200")).toEqual({ either: [1_200_00, 1_20] });
    // These group with a space: either mark can be anything.
    for (const locale of ["fr-FR", "cs-CZ"]) expect(["1.200", "1,200"].map(read(locale))).toEqual([{ either: [1_200_00, 1_20] }, { either: [1_200_00, 1_20] }]);
  });
  it("takes a space for one between thousands only before three figures, and asks where it can be the point", () => {
    for (const locale of ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"]) {
      expect(["1 200", "12 500", "1 234 567", "1'200", "1\u202f200", "64"].map(read(locale)), locale).toEqual([1_200_00, 12_500_00, 1_234_567_00, 1_200_00, 1_200_00, 64_00]);
      expect(read(locale)("64 50"), locale).toEqual({ either: [6_450_00, 64_50] });
      expect(["1 2", "10 1234", "1 20 000", "0.125", "0,125", "00.125"].map(read(locale)), locale).toEqual([null, null, null, null, null, null]);
    }
    expect(read("en-US", "JPY")("64 50")).toBeNull();
  });
  it("never needs an answer in a currency without a smaller part", () => {
    expect(["1.200", "1,200", "12.5", "¥980"].map(read("en-US", "JPY"))).toEqual([1_200_00, 1_200_00, null, 980_00]);
  });
  it("reads other figures, and refuses what is no sum", () => {
    expect(read("ar-EG")("١٢٠٫٥٠")).toBe(120_50);
    expect(["", "abc", "1.2.3", "1,2,3", "1.200,000", "0,125", "12e3", "-5", "1234567890"].map(read("de-DE"))).toEqual(Array.from({ length: 9 }, () => null));
  });
});
