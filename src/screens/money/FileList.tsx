/** Every bank file, and the days that still need one. */
import { hrefOf } from "../../app/address.ts";
import { NextTo, StateChip, Sum } from "../../components/club.tsx";
import { Go } from "../../components/ui.tsx";
import { num, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { fileMoment } from "../../sepa/index.ts";
import { day } from "../../staff/ports/money.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { goStaff } from "../../staff/state.ts";
import { waitsFor, type Waits } from "./logic/file.ts";
import { Head, MoneyPage, NotYet, Sect, useRows } from "./parts.tsx";

/** What is to be done about files today: a file that was made goes first, then one the bank should have booked, then a day that needs one. */
export function fileNow(files: readonly Row[], waits: readonly Waits[], now: string): { rest: string; what: "upload" | "book" | "make"; due: string; count: number } | null {
  const made = files.find((x) => x["state"] === "made");
  if (made !== undefined) return { rest: String(made["id"]), what: "upload", due: day(made["due_on"])!, count: num(made["count"]) ?? 0 };
  const due = files.find((x) => x["state"] === "sent" && day(x["due_on"])! <= now);
  if (due !== undefined) return { rest: String(due["id"]), what: "book", due: day(due["due_on"])!, count: num(due["count"]) ?? 0 };
  const wait = waits.find((w) => fileMoment(w.due, now) !== "too-early");
  return wait === undefined ? null : { rest: wait.key, what: "make", due: wait.due, count: wait.count };
}
export function FileList({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useRows(async () => ({ files: await port.rows("debit_files", { order: "id.desc" }), waits: (await waitsFor(port)).days }), [port]);
  if (read.status !== "ready") return <NotYet title={t("nav.bankfile")} read={read} />;
  const { files, waits } = read.value;
  const now = fileNow(files, waits, today(port));
  const to = (rest: string) => ({ href: hrefOf("bankfile", rest), onGo: () => goStaff("bankfile", rest) });
  const first = waits[0];
  return (
    <MoneyPage title={t("nav.bankfile")} onBack={() => goStaff("bank")} act={now === null ? undefined : <NextTo {...to(now.rest)} line={t(`mo.files.${now.what}Line`, { d: f.day(now.due) })}>{t(`mo.files.${now.what}`)}</NextTo>}>
      <Head name={t("nav.bankfile")} no={now?.count ?? first?.count ?? 0} hollow icon="landmark" note={t("mo.file.nothingMoves")}>
        {now !== null ? t(`mo.files.${now.what}Say`, { n: now.count, d: f.day(now.due) }) : first !== undefined ? t("mo.files.later", { n: first.count, d: f.day(first.due), a: f.day(first.from) }) : t("mo.files.none")}
      </Head>
      {waits.length === 0 ? null : (
        <Sect title={t("mo.files.waits")}>
          <ul className="mo-rows far">{waits.map((w) => <li key={w.key}><span className="grow"><Go {...to(w.key)}><b>{t("mo.files.for", { d: f.day(w.due) })}</b></Go><br /><span className="mut">{t("mo.files.window", { n: w.count, a: f.day(w.from), b: f.day(w.until) })}</span></span><Sum of={w.total / 100} /></li>)}</ul>
        </Sect>
      )}
      {files.length === 0 ? null : (
        <Sect title={t("mo.files.all")}>
          <ul className="mo-rows far">{files.map((x) => <li key={String(x["id"])}><span className="grow"><Go {...to(String(x["id"]))}><b>{t("mo.files.for", { d: f.dayYear(day(x["due_on"])!) })}</b></Go><br /><span className="mut">{t("mo.debits", { n: num(x["count"]) ?? 0 })}</span></span><StateChip of="files" state={x["state"]} /><Sum of={x["total"]} /></li>)}</ul>
        </Sect>
      )}
    </MoneyPage>
  );
}
