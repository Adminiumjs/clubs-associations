// @vitest-environment happy-dom
/** What the treasurer's sheets ask before a payment is written down, and how they read a sum. */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { Row } from "../../data/rows.ts";
import { translator } from "../../i18n/index.tsx";
import { FormatProvider } from "../../i18n/useFormat.tsx";
import { sampleStaff } from "../../staff/sample.ts";
import { clean, draw, settle } from "../../testing/render.tsx";
import { BillActs } from "./BillActs.tsx";

afterEach(clean);
const murat = SAMPLE_PEOPLE.find((p) => p.id === "murat")!;
async function open(locale: string): Promise<{ page: HTMLElement; bill: Row; port: ReturnType<typeof sampleStaff> }> {
  const port = sampleStaff(sampleWorld(), murat);
  const bill = (await port.rows("bills")).find((b) => b["state"] === "announced" && Number(b["balance"]) > 0 && Number(b["in_file"] ?? 0) === 0)!;
  const page = await draw(<FormatProvider zone="Europe/Berlin" currency="EUR"><BillActs port={port} bill={bill} who="Ada Berg" /></FormatProvider>, locale);
  return { page, bill, port };
}
const press = async (el: Element | undefined | null) => { await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const type = async (el: HTMLInputElement, text: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text); el.dispatchEvent(new Event("input", { bubbles: true })); }); };

describe("a payment entered by hand", () => {
  it("asks on which day the money came in", async () => {
    const { page } = await open("en-US");
    await press([...page.querySelectorAll("button")][0]);
    expect(document.querySelectorAll("dialog input, [role=dialog] input").length).toBeGreaterThan(0);
    expect(document.querySelectorAll("input[type=date]").length).toBe(1);
  });
  it("a German who types 1.200 for twelve hundred euro does not enter one euro twenty", async () => {
    const { page, bill, port } = await open("de-DE");
    await press([...page.querySelectorAll("button")][0]);
    const field = document.querySelector<HTMLInputElement>("dialog input, [role=dialog] input")!;
    await type(field, "1.200");
    const t = translator("de-DE");
    await press([...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === t("mo.act.paidSave")));
    const paid = (await port.rows("payments", { where: [{ column: "bill_id", op: "eq", value: bill["id"] }] })).map((p) => Number(p["amount"]));
    expect(paid.filter((n) => Math.abs(n - 1.2) < 0.001)).toEqual([]);
  });
});
