/**
 * What a list of members can say, and by which headings it is known. The headings are those club programs and hand-made lists
 * use, in German and English, and the app's own in the language of whoever reads the list. A column that speaks of somebody's health is never taken over, whatever it is called.
 */
export const FIELDS = [
  "number", "first", "last", "name", "born", "gender", "email", "phone", "street", "house", "zip", "town", "country",
  "kind", "joined", "left", "household", "payer", "department", "fee", "proof", "proofUntil",
  "iban", "holder", "reference", "signed", "used", "balance",
] as const;
export type FieldKey = (typeof FIELDS)[number];
/** Said by several columns at once: up to five departments, a phone at home and one in the pocket. */
export const MANY: readonly FieldKey[] = ["department", "phone"];

/** Letters and digits alone, small, without accents: "Straße / Nr." is "strasse nr". */
export const bareWords = (text: string): string =>
  text.normalize("NFKC").toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const HEADINGS: Record<FieldKey, string> = {
  number: "mitgliedsnummer|mitgliedsnr|mitgliednr|mitglied nr|mitglieds nr|mitgl nr|mitglnr|mitgliedernummer|nr|nummer|externe mitgliedsnummer|member number|member no|member id|membership number|membership no|membership id|number|no|id",
  first: "vorname|vornamen|rufname|first name|firstname|given name|forename|christian name",
  last: "nachname|name nachname|familienname|zuname|last name|lastname|surname|family name|name",
  name: "vollstaendiger name|ganzer name|name vorname|nachname vorname|vorname nachname|vor und nachname|mitglied|full name|member name|member",
  born: "geburtsdatum|geburtstag|geb|geb datum|geb dat|geb am|geboren|geboren am|gebdat|birthday|birth date|birthdate|date of birth|dob|born|born on|geburtsjahr|jahrgang|year of birth|birth year",
  gender: "geschlecht|gender|sex|m w|m w d|w m|anrede|salutation",
  email: "e mail|email|mail|mailadresse|e mail adresse|emailadresse|e mail privat|private e mail|email privat|email address|e mail address|mail address",
  phone: "telefon|telefonnummer|telefon privat|private telefonnummer|private mobilnummer|tel|tel privat|festnetz|mobil|mobiltelefon|mobilnummer|handy|handynummer|phone|phone number|telephone|mobile|mobile phone|mobile number|cell|cell phone|home phone",
  street: "strasse|str|strasse hausnummer|strasse und hausnummer|strasse nr|strasse hausnr|strasse u hausnummer|anschrift|adresse|street|street address|address|address 1|address line 1|address1",
  house: "hausnummer|hausnr|haus nr|house number|house no",
  zip: "plz|postleitzahl|zip|zip code|zipcode|postcode|post code|postal code",
  town: "ort|wohnort|stadt|town|city|town city",
  country: "land|staat|country",
  kind: "mitgliedsart|art der mitgliedschaft|mitgliedschaft|mitgliedschaftsart|mitgliedstyp|mitgliedsstatus|kind of member|member type|membership type|membership|membership level|type",
  joined: "eintritt|eintrittsdatum|eintritt am|eingetreten|eingetreten am|beitritt|beitrittsdatum|mitglied seit|joined|joined on|join date|date joined|member since|start date",
  left: "austritt|austrittsdatum|austritt am|ausgetreten|ausgetreten am|austritt zum|kuendigung zum|left|left on|leaves on|last day|end date|date left|leaving date",
  household: "haushalt|haushaltsnummer|haushaltsnr|familie|familien nr|familiennr|familiennummer|familien id|familienverband|household|household number|household no|household id|family|family id|family number|family no",
  payer: "zahler|zahlt|beitragszahler|beitragszahler nr|abweichender zahler|abw zahler|zahlendes mitglied|payer|paid by|pays|who pays|bill to",
  department: "abteilung|abteilungen|sparte|sparten|sportart|sportarten|department|departments|section|sections|sport|sports",
  fee: "beitrag|jahresbeitrag|halbjahresbeitrag|beitragshoehe|mitgliedsbeitrag|beitrag eur|beitrag in eur|beitrag euro|fee|fees|dues|membership fee|annual fee|subscription",
  proof: "nachweis|ermaessigung|ermaessigungsgrund|ermaessigt|status ermaessigung|proof|reduced|reduction|reason for reduction|concession|discount",
  proofUntil: "nachweis bis|nachweis gueltig bis|ermaessigung bis|ermaessigt bis|proof until|proof good until|reduced until|concession until",
  iban: "iban|iban nummer|iban nr|kontonummer iban|konto iban|account iban|bank account",
  holder: "kontoinhaber|kontoinhaberin|konto inhaber|ktoi|ktoi name|abweichender kontoinhaber|account holder|holder|account name|account owner",
  reference: "mandatsreferenz|sepa mandatsreferenz|mandatsref|mandatsnummer|mandats nr|mandat|mandate|mandate reference|mandate ref|mandate id",
  signed: "mandatsdatum|mandat vom|mandat datum|mandatdatum|sepa mandatsdatum|datum mandat|mandat unterschrieben|unterschrift mandat|unterschriftsdatum|mandate date|mandate signed|mandate signed on|date of mandate|signed on",
  used: "letzte abbuchung|letzte lastschrift|letzter einzug|zuletzt abgebucht|zuletzt eingezogen|last debit|last debited|last debited on|last collection|last used",
  balance: "offen|offener betrag|offener beitrag|offene forderung|offene forderungen|rueckstand|saldo|kontostand|schulden|open|open amount|open balance|opening balance|balance|owes|owed|arrears|outstanding",
};
const BY_HEADING = new Map(FIELDS.flatMap((field) => HEADINGS[field].split("|").map((words) => [words, field] as const)));

/** Words that say something about somebody's health, in a heading or in a cell; in all languages the app speaks, as `bareWords` writes them. */
const HEALTH =
  /allerg|krank|gesundheit|behinder|schwerbeschaed|\bgdb\b|diagnos|medikament|medizin|arznei|attest|impf|blutgruppe|blutdruck|diabet|asthma|epileps|herzfehler|herzleiden|rheuma|pflegegrad|reha\b|schwanger|\bhealth|illness|disease|disab|handicap|medical|medication|medicine|vaccin|blood|pregnan|chronic|chronisch|wheelchair|rollstuhl|autis|\badhs\b|\badhd\b|depress|injur|verletzung|\bmaladi|\bsante\b|groupe sanguin|enceinte|invalidit|\bsygdom|\bhelbred|\bblodtype|\bgravid|zdravot|\bnemoc|alergi|postizen|\bleky\b|ockovan|krevni|tehoten|invalidn|حساسي|مرض|امراض|الصحة|الصحية|صحية|اعاقة|اعاقه|دواء|ادوية|تطعيم|لقاح|فصيلة الدم|السكري|过敏|過敏|健康|疾病|病史|病症|残疾|殘疾|残障|殘障|身心障碍|身心障礙|药物|藥物|用药|用藥|医疗|醫療|疫苗|血型|怀孕|懷孕|糖尿|哮喘|气喘|氣喘|癫痫|癲癇/;
export const speaksOfHealth = (text: string): boolean => HEALTH.test(bareWords(text));

export type Mapping = (FieldKey | null)[];
/** Why a column is not brought in: nobody knows it, it holds nothing, or it speaks of health. */
export type LeftOut = "unknown" | "empty" | "health";

const looksLike: readonly (readonly [FieldKey, RegExp])[] = [
  ["iban", /^[A-Z]{2}\d{2}[A-Z0-9 ]{11,40}$/i],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/],
];
/** The headings of the empty list the app gives out, as this language writes them. */
export type OwnHeadings = ReadonlyMap<string, FieldKey>;
export const ownHeadings = (named: (field: FieldKey) => string): OwnHeadings => new Map(FIELDS.map((field) => [bareWords(named(field)), field]));
/** The field a heading names, or null: "Abteilung 2", "E-Mail (privat)" and "Beitrag €" are known too. */
export function fieldNamed(heading: string, own?: OwnHeadings): FieldKey | null {
  const words = bareWords(heading);
  const bare = words.replace(/ ?\d{1,2}$/, "");
  // The app's own come first: an empty list it gave out is known again whatever a column is called.
  const mine = own?.get(words) ?? own?.get(bare);
  if (mine !== undefined) return mine;
  if (words === "" || speaksOfHealth(heading)) return null;
  const known = BY_HEADING.get(words) ?? BY_HEADING.get(bare);
  if (known !== undefined) return known;
  const without = bareWords(heading.replace(/[([].*$/, "").replace(/[€$£]/g, " "));
  return without === words ? null : (BY_HEADING.get(without) ?? null);
}
/** Yes or no as a list writes it. Null: neither. */
export function yesNo(cell: string): boolean | null {
  const words = bareWords(cell);
  if (/^(x|ja|j|yes|y|true|wahr|1|oui|o|vrai|ano|a|نعم|是|对|對|有)$/.test(words) || /^[✓✔☑]$/u.test(cell.trim())) return true;
  return words === "" || /^(nein|n|no|false|falsch|0|non|faux|nej|ne|لا|否|不|无|無|没有|沒有)$/.test(words) ? false : null;
}

export interface Columns {
  map: Mapping;
  left: { column: number; why: LeftOut }[];
}
/**
 * Which column is what. Read from the headings; where one says nothing, from what stands under it. A heading that is the name of a
 * department, with crosses under it, says who is in it. `departments` are the names the club has.
 */
export function guess(heads: readonly string[], rows: readonly (readonly string[])[], departments: readonly string[] = [], own?: OwnHeadings): Columns {
  const known = new Set(departments.map(bareWords));
  const cells = heads.map((_, c) => rows.map((r) => (r[c] ?? "").trim()).filter((x) => x !== ""));
  const taken = new Set<FieldKey>();
  const map: Mapping = heads.map(() => null);
  const health = heads.map((h, c) => isHealth(h, cells[c]!, own));
  const take = (c: number, field: FieldKey | null) => {
    if (field === null || map[c] !== null || health[c] || (taken.has(field) && !MANY.includes(field))) return;
    map[c] = field;
    taken.add(field);
  };
  heads.forEach((h, c) => cells[c]!.length > 0 && known.has(bareWords(h)) && cells[c]!.every((x) => yesNo(x) !== null) && take(c, "department"));
  heads.forEach((h, c) => {
    const field = fieldNamed(h, own);
    // "Straße | Nr." : the number of the house, and not the member's.
    take(c, field === "number" && c > 0 && map[c - 1] === "street" && /^(nr|nummer|no|number)$/.test(bareWords(h)) ? "house" : field);
  });
  heads.forEach((_, c) => {
    if (map[c] !== null || cells[c]!.length === 0) return;
    const field = looksLike.find(([, like]) => cells[c]!.filter((x) => like.test(x)).length * 5 >= cells[c]!.length * 4)?.[0];
    if (field !== undefined) take(c, field);
  });
  // "Name" beside no first name holds both.
  if (!taken.has("first") && taken.has("last") && !taken.has("name")) {
    const c = map.indexOf("last");
    if (cells[c]!.filter((x) => /[\s,]/.test(x)).length * 2 > cells[c]!.length) map[c] = "name";
  }
  return { map, left: leftOut(heads, rows, map) };
}
/** A heading that speaks of health, or a column where every tenth cell does. */
export function isHealth(heading: string, cells: readonly string[], own?: OwnHeadings): boolean {
  const field = fieldNamed(heading, own);
  return (field === null && speaksOfHealth(heading)) || (field === null && cells.filter(speaksOfHealth).length * 10 > cells.length && cells.length > 0);
}
export function leftOut(heads: readonly string[], rows: readonly (readonly string[])[], map: Mapping): Columns["left"] {
  return heads.flatMap((h, column) => {
    if (map[column] !== null) return [];
    const cells = rows.map((r) => (r[column] ?? "").trim()).filter((x) => x !== "");
    if (h.trim() === "" && cells.length === 0) return [];
    return [{ column, why: isHealth(h, cells) ? "health" : cells.length === 0 ? "empty" : "unknown" } as const];
  });
}
