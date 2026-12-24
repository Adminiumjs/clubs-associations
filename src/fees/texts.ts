import type { FeeResult, Line } from "./types.ts";

/**
 * What each line says on the bill, in the club's own words for its fees: "Football: Jonas", "Family: Selin, Jonas, Mila" for
 * the line that carries the household's price, "Member: Mila (Family)" for one inside it, "Member: Nora, 10/12" for a part of the year.
 */
export function textsOf(result: FeeResult, feeName: (ruleId: string) => string, firstName: (personId: string) => string): (line: Line) => string {
  const all = result.bills.flatMap((b) => b.lines);
  const who = new Map(all.map((l) => [l.memberId, firstName(l.personId)]));
  const family = new Map<string, string>();
  for (const l of all) for (const w of l.why) if (w.step === "household") for (const m of w.members) family.set(`${m}/${l.code}/${l.term}`, feeName(w.ruleId));
  return (line) => {
    const name = feeName(line.ruleId);
    const mine = who.get(line.memberId) ?? "";
    const price = line.why.find((w) => w.step === "household");
    if (price !== undefined) return `${feeName(price.ruleId)}: ${price.members.map((m) => who.get(m) ?? "").filter((x) => x !== "").join(", ")}`.slice(0, 160);
    const inside = line.why.some((w) => w.step === "with" || w.step === "share") ? family.get(`${line.memberId}/${line.code}/${line.term}`) : undefined;
    const part = line.why.find((w) => w.step === "part");
    return `${name}: ${mine}${inside === undefined ? "" : ` (${inside})`}${part === undefined || part.parts === part.of ? "" : `, ${String(part.parts)}/${String(part.of)}`}`.slice(0, 160);
  };
}
