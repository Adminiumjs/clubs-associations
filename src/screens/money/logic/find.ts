/** A name as somebody types it: no matter the case or the marks over the letters. */
export const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l").replaceAll("Ł", "l").replaceAll("ß", "ss").replaceAll("ø", "o").toLowerCase().trim();
