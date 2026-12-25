/** Where a list comes from: a file, cells copied out of a spreadsheet, or an empty one for whoever starts from paper. */
import { useRef, useState, type ClipboardEvent } from "react";

import { csvCell } from "../../bank-list/index.ts";
import { Next } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, classes, Icon, Say, TextArea } from "../../components/ui.tsx";
import { useI18n, type T } from "../../i18n/index.tsx";
import type { FieldKey } from "./logic/fields.ts";
import { fingerprintOf, MOST_ROWS, readBytes, readText, SheetFailed, type Sheet, type SheetFault } from "./logic/sheet.ts";

/** The columns of an empty list, in the order somebody would fill them in. */
const EMPTY: readonly (FieldKey | readonly [FieldKey, number])[] = [
  "number", "first", "last", "born", "email", "phone", "street", "zip", "town", "joined", "left", "household", "payer",
  ["department", 1], ["department", 2], ["department", 3], ["department", 4], ["department", 5], "kind", "fee", "proof", "proofUntil", "iban", "holder", "reference", "signed", "used", "balance",
];
export const emptyHeads = (t: T): string[] => EMPTY.map((x) => (typeof x === "string" ? t(`import.field.${x}`) : `${t(`import.field.${x[0]}`)} ${String(x[1])}`));
/** Where a sum is written with a comma, a spreadsheet opens lists with semicolons. */
const between = (locale: string): string => (new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",");
export function EmptyOne() {
  const { t, locale } = useI18n();
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`\uFEFF${emptyHeads(t).map(csvCell).join(between(locale))}\r\n`], { type: "text/csv;charset=utf-8" }));
    link.download = `${t("import.empty.file")}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  };
  return <p className="im-empty"><span className="mut">{t("import.empty.say")}</span> <Btn kind="quiet" onClick={download}>{t("import.empty.do")}</Btn></p>;
}

export function Take({ onTake, onBack }: { onTake: (name: string, sheet: Sheet, print: string) => void; onBack?: (() => void) | undefined }) {
  const { t, locale } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [fault, setFault] = useState<SheetFault | null>(null);
  const reading = useSaving();
  const read = (name: string, work: () => Promise<Sheet> | Sheet) => void reading.run(async () => {
    setFault(null);
    try {
      const sheet = await work();
      onTake(name, sheet, fingerprintOf(sheet));
    } catch (error) {
      setFault(error instanceof SheetFailed ? error.why : "broken");
    }
  });
  const choose = (file: File | undefined) => { if (file !== undefined) read(file.name, async () => readBytes(new Uint8Array(await file.arrayBuffer()), locale)); };
  // Cells copied out of a spreadsheet need no field to land in.
  const pasted = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\n") || e.target instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    read(t("import.pasted"), () => readText(text));
  };
  return (
    <div className="col" style={{ gap: 20 }} onPaste={pasted}>
      {fault === null ? null : <Say tone="danger" icon="circle-alert" title={t(`import.no.${fault}`, { n: MOST_ROWS })}>{t(`import.no.${fault}Do`)}</Say>}
      <div className={classes("im-drop", over && "over")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}>
        <h2>{t("import.take.title")}</h2>
        <p>{t("import.take.say")}</p>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" className="vh" tabIndex={-1} aria-label={t("import.take.choose")} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
        <Next icon="file-up" busy={reading.busy} onPress={() => input.current?.click()}>{t("import.take.choose")}</Next>
        {paste !== null ? null : <Btn kind="quiet" onClick={() => setPaste("")}>{t("import.take.paste")}</Btn>}
      </div>
      {paste === null ? null : (
        <form className="col" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); read(t("import.pasted"), () => readText(paste)); }}>
          <TextArea label={t("import.take.cells")} hint={t("import.take.cellsHint")} rows={7} value={paste} spellCheck={false} autoComplete="off" onChange={(e) => setPaste(e.target.value)} />
          <p className="row wrap"><Btn type="submit" kind="main" disabled={paste.trim() === ""} busy={reading.busy}>{t("import.take.read")}</Btn><Btn onClick={() => setPaste(null)}>{t("common.cancel")}</Btn></p>
        </form>
      )}
      <EmptyOne />
      <p className="row" style={{ alignItems: "flex-start" }}><Icon name="lock" style={{ marginTop: 3 }} /><span>{t("import.take.stays")}</span></p>
      {onBack === undefined ? null : <p><Btn icon="arrow-left" onClick={onBack}>{t("import.take.back")}</Btn></p>}
    </div>
  );
}
