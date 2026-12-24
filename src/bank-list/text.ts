/** Turning what a bank or a person brings into harmless text. */

/** The largest file that is read: 10 MB, many years of a club's bookings. */
export const MOST_BYTES = 10 * 1024 * 1024;

const known: Record<string, string> = {
  "utf-8": "utf-8",
  utf8: "utf-8",
  "us-ascii": "utf-8",
  "iso-8859-1": "windows-1252",
  "iso-8859-15": "iso-8859-15",
  "windows-1252": "windows-1252",
};

function read(bytes: Uint8Array, letters: string): string | null {
  try {
    return new TextDecoder(letters, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * The bytes as text: by the mark at the start, by what an XML file says of itself, else UTF-8 and, when that doesn't
 * fit, the older Windows letters many banks still write. Null when it is no text at all.
 */
export function decode(bytes: Uint8Array): string | null {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return read(bytes, "utf-16le");
  if (a === 0xfe && b === 0xff) return read(bytes, "utf-16be");
  let head = "";
  for (const byte of bytes.subarray(0, 200)) head += String.fromCharCode(byte);
  const named = /^(?:\u00EF\u00BB\u00BF)?<\?xml[^>]*?encoding\s*=\s*["']([^"']{1,40})["']/i.exec(head)?.[1]?.toLowerCase();
  if (named !== undefined) return Object.hasOwn(known, named) ? read(bytes, known[named]!) : null;
  if (bytes.includes(0)) return null;
  return read(bytes, "utf-8") ?? read(bytes, "windows-1252");
}

/**
 * One line of harmless text: no control letters, no invisible or direction-turning ones, single spaces, a length limit.
 * Signs that start a formula in a spreadsheet are taken off the front, so the text stays harmless when somebody
 * exports it later.
 */
export function plain(text: string, most = 140): string {
  return text
    .slice(0, most * 8)
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ")
    .replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, "")
    .replace(/^[\s=+\-@'"\uFF1D\uFF0B\uFF0D\uFF20]+/, "")
    .slice(0, most)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();
}

/** For whoever writes a CSV file: a cell that a spreadsheet reads as text and never as a formula. */
export function csvCell(value: string): string {
  const text = /^[\s]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}

/** A reference a bank passed on: at most 35 allowed letters, else none. "NOTPROVIDED" means there is none. */
export function reference(text: string | null | undefined): string | null {
  const found = (text ?? "").replace(/\s+/g, " ").trim();
  if (!/^[A-Za-z0-9/\-?:().,'+ ]{1,35}$/.test(found) || /^not ?provided$/i.test(found)) return null;
  return /^[+\-']/.test(found) ? null : found;
}
