/** The book of a closed year: read and printed, never written in. What turns up later goes into the open one. */
import { StateChip, NextTo, PrintBtn } from "../../components/club.tsx";
import { Btn, Say } from "../../components/ui.tsx";
import { hrefOf } from "../../app/address.ts";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { day as dayOf } from "../../staff/ports/money.ts";
import type { Book } from "../../staff/ports/book.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { MoneyPage, Sect } from "../money/parts.tsx";
import { csv } from "./logic/csv.ts";
import { EntriesPaper, entriesRows } from "./papers.tsx";
import { fileName, handOver, useSums } from "./parts.tsx";

export function ClosedBook({ book }: { book: Book }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { currency } = useSums();
  const club = str(useStaff((s) => s.club)["club_name"]) ?? "";
  const year = str(book.year["name"]) ?? "";
  const open = str(book.open?.["name"]);
  const on = dayOf(book.year["closed_at"]);
  return (
    <MoneyPage title={t("bk.closed.title", { year })} shown onBack={() => goStaff("book")} actions={<StateChip of="years" state="closed" />}
      side={<><PrintBtn>{t("bk.closed.print", { year })}</PrintBtn><Btn icon="download" onClick={() => handOver(fileName(club, "book", year), csv(entriesRows(t, book, locale, currency, true), locale))}>{t("yr.file")}</Btn></>}
      {...(open === null ? {} : { act: <NextTo href={hrefOf("book", "write")} onGo={() => goStaff("book", "write")} icon="pencil" line={t("bk.closed.inOpen")}>{t("bk.closed.write", { year: open })}</NextTo> })}>
      <Say tone="info" icon="lock" title={on === null ? t("bk.closed.noDay", { year }) : t("bk.closed.on", { year, d: f.date(on) })}>{t("bk.closed.sub")}</Say>
      <Sect title={t("bk.closed.found", { year })}><div className="rule" style={{ paddingTop: 14 }}><p style={{ maxWidth: 640 }}>{open === null ? t("bk.closed.noOpen") : t("bk.closed.how", { year: open })}</p></div></Sect>
      <div className="mo-print"><EntriesPaper book={book} /></div>
    </MoneyPage>
  );
}
