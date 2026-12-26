/** Sums as they are typed into a page: read in its language and the club's currency, and asked about where one could be two. */
import { useI18n } from "../i18n/index.tsx";
import { sumText, sumTyped } from "../i18n/sums.ts";
import { useStaff } from "../staff/state.ts";

export interface Typing {
  /** Hundredths, or null while it is no sum or could be two. */
  read: (text: string) => number | null;
  /** "That can be 1,200.00 or 1.20", or null where nothing has to be asked. */
  asks: (text: string) => string | null;
  /** What is wrong with it, or null. */
  wrong: (text: string) => string | null;
}
export function useTyping(): Typing {
  const { t, locale } = useI18n();
  const currency = useStaff((s) => s.port)?.currency() ?? "EUR";
  const asks = (text: string): string | null => {
    const sum = sumTyped(text, locale, currency);
    return sum === null || typeof sum === "number" ? null : t("common.sumEither", { a: sumText(locale, currency, sum.either[0]), b: sumText(locale, currency, sum.either[1]) });
  };
  const read = (text: string): number | null => {
    const sum = sumTyped(text, locale, currency);
    return typeof sum === "number" ? sum : null;
  };
  return { read, asks, wrong: (text) => asks(text) ?? (read(text) === null ? t("mo.price.noSum") : null) };
}
