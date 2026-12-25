/** The cash book: what came in is sorted here, one press each; what no row of the club knows is written down by hand. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { readBook } from "../../staff/ports/book.ts";
import { useEvery } from "../../components/saving.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { NotYet, useRows } from "../money/parts.tsx";
import { ClosedBook } from "./ClosedBook.tsx";
import { Count } from "./Count.tsx";
import { Fix } from "./Fix.tsx";
import { Month } from "./Month.tsx";
import { NoBook } from "./parts.tsx";
import { Places } from "./Places.tsx";
import { ToSort } from "./ToSort.tsx";
import { MoveOver, WriteDown } from "./WriteDown.tsx";

export default function BookPage({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const [, year = null] = /^y-(.+)$/.exec(rest ?? "") ?? [];
  const [, wrong = null] = /^fix-(.+)$/.exec(rest ?? "") ?? [];
  const read = useRows(async () => {
    if (wrong === null) return readBook(port, year);
    // A line of an older year opens with that year's book.
    const row = await port.row("entries", wrong);
    return readBook(port, row === null || row["year_id"] === null ? null : String(row["year_id"]));
  }, [port, year, wrong]);
  // Lines of Adminium's own arrive some seconds after the money they are about.
  useEvery(30_000, read.reload);
  if (read.status !== "ready") return <NotYet title={t("nav.book")} read={read} />;
  const book = read.value;
  if (book === null) return <NoBook title={t("nav.book")} />;
  if (wrong !== null) return <Fix key={wrong} port={port} book={book} id={wrong} />;
  if (rest === "write") return <WriteDown port={port} book={book} />;
  if (rest === "move") return <MoveOver port={port} book={book} />;
  if (rest === "count") return <Count port={port} book={book} />;
  if (rest === "places") return <Places port={port} book={book} />;
  const [, month = null] = /^month-(\d{4}-\d{2})$/.exec(rest ?? "") ?? [];
  if (rest === "months" || month !== null) return <Month port={port} book={book} month={month} />;
  if (book.year["state"] === "closed") return <ClosedBook book={book} />;
  return <ToSort port={port} book={book} />;
}
