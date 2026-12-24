import { describe, expect, it } from "vitest";

import { DEBITED_COUNTRIES, anyIban, checkCreditorId, checkIban, inFours } from "./iban.ts";
import { TEST_CREDITOR, madeUpAccount, madeUpIban } from "./made-up.ts";

/** The example of each country in the public registry of account numbers. */
const EXAMPLES = `AT611904300234573201 BE68539007547034 BG80BNBG96611020345678 CY17002001280000001200527600 CZ6508000000192000145399
DE89370400440532013000 DK5000400440116243 EE382200221020145685 ES9121000418450200051332 FI2112345600000785 FR1420041010050500013M02606
GR1601101250000000012300695 HR1210010051863000160 HU42117730161111101800000000 IE29AIBK93115212345678 IS140159260076545510730339
IT60X0542811101000000123456 LI21088100002324013AA LT121000011101001000 LU280019400644750000 LV80BANK0000435195001
MT84MALT011000012345MTLCAST001S NL91ABNA0417164300 NO9386011117947 PL61109010140000071219812874 PT50000201231234567890154
RO49AAAA1B31007593840000 SE4550000000058398257466 SI56263300012039086 SK3112000000198742637541`.split(/\s+/);

describe("account numbers", () => {
  it("takes the example of every country that is debited", () => {
    for (const iban of EXAMPLES) expect(checkIban(iban), iban).toMatchObject({ ok: true, iban, country: iban.slice(0, 2) });
    expect(EXAMPLES.map((iban) => iban.slice(0, 2)).sort()).toEqual([...DEBITED_COUNTRIES].sort());
    expect(DEBITED_COUNTRIES).toHaveLength(30);
  });

  it("reads what people type and shows it in fours", () => {
    expect(checkIban(" de89 3704\u00a00044 0532 0130 00\u200b")).toEqual({ ok: true, iban: "DE89370400440532013000", country: "DE", last4: "3000" });
    expect(inFours("DE89370400440532013000")).toBe("DE89 3704 0044 0532 0130 00");
  });

  it("says that an account of another country can only transfer", () => {
    for (const iban of ["CH9300762011623852957", "GB29NWBK60161331926819", "SM86U0322509800000000270100", "MC5811222000010123456789030"])
      expect(checkIban(iban), iban).toMatchObject({ ok: false, fault: "country" });
    expect(anyIban("GB29 NWBK 6016 1331 9268 19")).toBe("GB29NWBK60161331926819");
    expect(anyIban("Miete 2027")).toBeNull();
  });

  it("finds every single wrong digit and every two that changed places", () => {
    const good = "DE89370400440532013000";
    for (let i = 2; i < good.length; i += 1) {
      for (let digit = 0; digit < 10; digit += 1) {
        const other = good.slice(0, i) + digit + good.slice(i + 1);
        expect(checkIban(other).ok, other).toBe(other === good);
      }
      const turned = good.slice(0, i) + (good[i + 1] ?? "") + good[i] + good.slice(i + 2);
      if (i + 1 < good.length && turned !== good) expect(checkIban(turned).ok, turned).toBe(false);
    }
  });

  it("names the fault", () => {
    const fault = (text: string): unknown => checkIban(text);
    expect(fault("  ")).toMatchObject({ fault: "empty" });
    expect(fault("DE8937040044053201300")).toMatchObject({ fault: "shape", country: "DE" });
    expect(fault("DE89370400440532013001")).toMatchObject({ fault: "digits" });
    expect(fault("3704004405320130")).toMatchObject({ fault: "letters" });
    expect(fault("DE89-3704-0044")).toMatchObject({ fault: "letters" });
    expect(fault("constructor")).toMatchObject({ ok: false });
    expect(fault("D".repeat(1_000_000))).toMatchObject({ fault: "shape" });
    // Right by the sum, but digits nobody is given: 98 less is the same rest.
    expect(checkIban(`DE${"00"}${"0".repeat(18)}`).ok).toBe(false);
  });

  it("makes test numbers that pass", () => {
    expect(checkIban(madeUpIban(1)).ok).toBe(true);
    expect(checkIban(madeUpAccount("AT", "9999900000000001")).ok).toBe(true);
  });
});

describe("creditor numbers", () => {
  it("takes the published test number, whatever stands on places 5 to 7", () => {
    expect(checkCreditorId("de98 zzz0 9999 9999 99")).toEqual({ ok: true, id: TEST_CREDITOR });
    expect(checkCreditorId("DE98AB109999999999").ok).toBe(true);
  });
  it("names the fault", () => {
    expect(checkCreditorId("")).toEqual({ ok: false, fault: "empty" });
    expect(checkCreditorId("DE97ZZZ09999999999")).toEqual({ ok: false, fault: "digits" });
    expect(checkCreditorId("DE98ZZZ0999999999")).toEqual({ ok: false, fault: "shape" });
    expect(checkCreditorId("DE98ZZÜ09999999999")).toEqual({ ok: false, fault: "letters" });
  });
});
