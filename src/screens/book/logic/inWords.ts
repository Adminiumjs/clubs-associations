/** A sum in German words, as the tax office's form wants it beside the figures: "zwölfhundert" is written "eintausendzweihundert". */
const ONES = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];

/** Below a thousand, as it stands before another word ("einhunderteinund…"). */
function small(n: number): string {
  const [hundreds, rest] = [Math.floor(n / 100), n % 100];
  const tail = rest === 0 ? "" : rest < 20 ? ONES[rest]! : `${rest % 10 === 0 ? "" : `${ONES[rest % 10]!}und`}${TENS[Math.floor(rest / 10)]!}`;
  return `${hundreds === 0 ? "" : `${ONES[hundreds]!}hundert`}${tail}`;
}
export function numberInGerman(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1_000_000_000) throw new RangeError(`no words for ${String(n)}`);
  if (n === 0) return "null";
  const [millions, thousands, rest] = [Math.floor(n / 1_000_000), Math.floor(n / 1000) % 1000, n % 1000];
  const below = `${thousands === 0 ? "" : `${small(thousands)}tausend`}${small(rest)}`;
  return `${millions === 0 ? "" : millions === 1 ? "eine Million" : `${small(millions)} Millionen`}${millions > 0 && below !== "" ? " " : ""}${below}`;
}
/** "fünfzig Euro" · "zwölf Euro und fünfzig Cent" · "ein Euro und ein Cent". */
export function eurosInWords(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new RangeError(`no words for ${String(cents)} cents`);
  const [euros, rest] = [Math.floor(cents / 100), cents % 100];
  return [...(euros === 0 ? [] : [`${numberInGerman(euros)} Euro`]), ...(rest === 0 ? [] : [`${numberInGerman(rest)} Cent`])].join(" und ");
}
