/** A list whose columns nobody knows: its first rows, and a person says which is which. */
import { useState } from "react";

import type { CsvWish } from "../../bank-list/index.ts";
import { Next } from "../../components/club.tsx";
import { Btn, Say, SelectField } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { Sect } from "./parts.tsx";

const ASKED = ["day", "amount", "name", "text"] as const;
type Asked = (typeof ASKED)[number];
export function Columns({ rows, onWish, onClose }: { rows: readonly (readonly string[])[]; onWish: (wish: CsvWish) => void; onClose: () => void }) {
  const { t } = useI18n();
  const wide = Math.max(1, ...rows.map((r) => r.length));
  const [pick, setPick] = useState<Partial<Record<Asked, number>>>({});
  // A row with a figure in it is a booking; what stands above it are the names.
  const [first, setFirst] = useState(() => Math.max(0, rows.findIndex((r) => r.some((c) => /^\s*[-+]?\d[\d.,']*[.,]\d{2}\s*$/.test(c)))));
  const [tried, setTried] = useState(false);
  const missing = (k: Asked) => tried && pick[k] === undefined && k !== "name";
  const heads = rows[Math.max(0, first - 1)] ?? [];
  const go = () => {
    setTried(true);
    const { day, amount, name, text } = pick;
    if (day === undefined || amount === undefined || text === undefined) return;
    onWish({ columns: { day, amount, text, ...(name === undefined ? {} : { name }) }, firstRow: first });
  };
  return (
    <Sect title={t("mo.cols.title")}>
      <div className="col" style={{ gap: 18 }}>
        <Say tone="info" icon="info">{t("mo.cols.sub")}</Say>
        <div className="tbl-in" style={{ overflowX: "auto" }}>
          <table className="tbl"><tbody>{rows.slice(0, 8).map((r, i) => <tr key={i} style={i < first ? { color: "var(--fg-muted)" } : undefined}><td className="mut">{i + 1}</td>{r.map((c, j) => <td key={j}><bdi>{c.slice(0, 40)}</bdi></td>)}</tr>)}</tbody></table>
        </div>
        {ASKED.map((k) => (
          <SelectField key={k} label={t(`mo.cols.${k}`)} value={pick[k] === undefined ? "" : String(pick[k])} error={missing(k) ? t("mo.cols.choose") : null}
            options={[{ value: "", label: "–" }, ...Array.from({ length: wide }, (_, j) => ({ value: String(j), label: t("mo.cols.column", { n: j + 1, name: (heads[j] ?? "").slice(0, 30) }) }))]}
            onChange={(e) => setPick({ ...pick, [k]: e.target.value === "" ? undefined : Number(e.target.value) })} />
        ))}
        <SelectField label={t("mo.cols.first")} value={String(first)} options={rows.slice(0, 20).map((_, i) => ({ value: String(i), label: t("mo.cols.row", { n: i + 1 }) }))} onChange={(e) => setFirst(Number(e.target.value))} />
        <Next line={t("mo.bank.nothingSaved")} onPress={go}>{t("mo.cols.read")}</Next>
        <div><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></div>
      </div>
    </Sect>
  );
}
