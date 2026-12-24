/**
 * Many banks put the fields of a payment into its text: "EREF+B1042-1 MREF+M-17 SVWZ+Beitrag", and others write
 * "End-to-End-Ref.: B1042-1 Mandatsref: M-17". This takes such a text apart.
 */
import { reference } from "./text.ts";
import { moneyIn } from "./csv.ts";

export interface Tagged {
  /** what is left for people to read */
  text: string;
  endToEnd: string | null;
  mandateRef: string | null;
  originalCents: number | null;
  chargeCents: number | null;
  name: string | null;
  iban: string | null;
}

type Field = "end" | "mandate" | "original" | "charge" | "text" | "name" | "iban" | "other";

const PLUS: Record<string, Field> = {
  EREF: "end",
  MREF: "mandate",
  OAMT: "original",
  COAM: "charge",
  SVWZ: "text",
  KREF: "other",
  CRED: "other",
  DEBT: "other",
  PURP: "other",
  ABWA: "other",
  ABWE: "other",
  BREF: "other",
  RREF: "other",
};

const LABELS: [string, Field][] = [
  ["End-to-End-Ref\\.?", "end"],
  ["Mandatsref(?:erenz)?\\.?", "mandate"],
  ["Gl(?:ä|ae)ubiger-ID", "other"],
  ["Kundenreferenz", "other"],
  ["Buchungstext", "text"],
  ["Auftraggeber", "name"],
  ["Empf(?:ä|ae)nger", "name"],
  ["Zahlungspflichtiger", "name"],
  ["Kto/IBAN", "iban"],
  ["BLZ/BIC", "other"],
];

// "EREF+" may stand right behind other letters, because banks join lines without a space. "EREF:" needs a border.
const MARK = new RegExp(
  `(${Object.keys(PLUS).join("|")})\\+|(?<![A-Za-z])(${Object.keys(PLUS).join("|")}):|(${LABELS.map(([label]) => label).join("|")}):|(?<=\\s)(Ref\\.)(?=\\s)`,
  "g",
);
const LABEL_FIELDS = LABELS.map(([label, field]): [RegExp, Field] => [new RegExp(`^${label}$`), field]);

const oneReference = (value: string | undefined): string | null =>
  value === undefined ? null : (reference(value) ?? reference(value.trim().split(/\s/)[0]));

export function takeApart(whole: string): Tagged {
  const found: { field: Field; from: number; start: number }[] = [];
  for (const mark of whole.matchAll(MARK)) {
    const short = mark[1] ?? mark[2];
    const label = mark[3];
    const field = short ? PLUS[short]! : label ? LABEL_FIELDS.find(([words]) => words.test(label))![1] : "other";
    found.push({ field, from: mark.index, start: mark.index + mark[0].length });
    if (found.length > 40) break;
  }
  const values: Partial<Record<Field, string>> = {};
  found.forEach((one, i) => {
    const value = whole.slice(one.start, found[i + 1]?.from).trim();
    if (value !== "" && one.field !== "other") values[one.field] ??= value;
  });
  const front = (found[0] ? whole.slice(0, found[0].from) : whole).trim();
  return {
    text: [front, values.text ?? ""].filter((part) => part !== "").join(" "),
    endToEnd: oneReference(values.end),
    mandateRef: oneReference(values.mandate),
    originalCents: moneyIn(values.original),
    chargeCents: moneyIn(values.charge),
    name: values.name ?? null,
    iban: values.iban ?? null,
  };
}
