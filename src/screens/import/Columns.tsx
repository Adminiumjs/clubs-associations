/** Which column says what: guessed from the headings, and put right here. What speaks of health, or is a number of the state, can't be chosen at all and shows none of its cells. */
import { useState } from "react";

import { Btn, Icon, Say } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { change, type List } from "./desk.ts";
import { FIELDS, leftOut, MANY, secret, type FieldKey } from "./logic/fields.ts";

const SHOWN = 5;
export function Columns({ list }: { list: List }) {
  const { t, list: listed, quote } = useI18n();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const { heads, rows } = list.sheet;
  const left = leftOut(heads, rows, list.map);
  const never = (["health", "state"] as const).map((why) => [why, left.filter((l) => l.why === why).map((l) => l.column)] as const).filter(([, columns]) => columns.length > 0);
  const asked = heads.flatMap((_, c) => (list.asks[c] === undefined ? [] : [c]));
  const known = list.map.flatMap((field, c) => (field === null ? [] : [c]));
  // What was not recognised is always in sight: that is where a column gets lost.
  const unknown = left.filter((l) => l.why === "unknown" && !asked.includes(l.column)).map((l) => l.column);
  const empty = left.filter((l) => l.why === "empty").map((l) => l.column);
  const shown = [...asked, ...(all ? known : known.slice(0, SHOWN)), ...unknown];
  const called = (c: number) => (heads[c] === "" ? t("import.col.noHead", { n: c + 1 }) : heads[c]!);
  const pick = (c: number, field: FieldKey | null) => {
    // One column says the last name: whichever said it before gives it up.
    change({
      asks: Object.fromEntries(Object.entries(list.asks).filter(([at]) => Number(at) !== c)),
      map: list.map.map((was, i) => (i === c ? field : field !== null && was === field && !MANY.includes(field) ? null : was)),
    });
    setOpen(null);
  };
  return (
    <>
      <ul className="im-cols">
        {shown.map((c) => {
          const field = list.map[c]!;
          const first = rows.find((r) => r[c] !== "" && !secret(r[c]!))?.[c] ?? "";
          const could = list.asks[c];
          if (could !== undefined && open !== c)
            return (
              <li key={c} className="ask">
                <span className="from"><bdi>{called(c)}</bdi></span>
                <span className="ar"><Icon name="circle-help" size={19} /></span>
                <b className="to">{t("import.col.which")}</b>
                <span className="mut ex"><bdi>{first}</bdi></span>
                <span className="row wrap which">{could.map((f) => <Btn key={f} onClick={() => pick(c, f)}>{t(`import.field.${f}`)}</Btn>)}<Btn kind="quiet" onClick={() => pick(c, null)}>{t("import.col.none")}</Btn></span>
              </li>
            );
          return (
            <li key={c}>
              <span className="from"><bdi>{called(c)}</bdi></span>
              <span className="ar"><Icon name="arrow-right" size={19} /></span>
              {open === c ? (
                <select className="to" autoFocus aria-label={t("import.col.pick", { c: called(c) })} value={field ?? ""} onChange={(e) => pick(c, e.target.value === "" ? null : (e.target.value as FieldKey))}>
                  <option value="">{t("import.col.none")}</option>
                  {FIELDS.map((f) => <option key={f} value={f}>{t(`import.field.${f}`)}</option>)}
                </select>
              ) : field === null ? <span className="to mut">{t("import.col.none")}</span> : <b className="to">{t(`import.field.${field}`)}</b>}
              <span className="mut ex"><bdi>{first}</bdi></span>
              <Btn kind="quiet" aria-label={t(open === c ? "import.col.keepWho" : "import.col.changeWho", { c: called(c) })} onClick={() => setOpen(open === c ? null : c)}>{t(open === c ? "common.close" : "import.col.change")}</Btn>
            </li>
          );
        })}
      </ul>
      {known.length > SHOWN ? <p className="li" style={{ paddingTop: 8 }}><Btn kind="quiet" onClick={() => setAll(!all)}>{all ? t("import.col.fewer") : t("import.col.more", { n: known.length - SHOWN })}</Btn></p> : null}
      {empty.length === 0 ? null : <p className="mut" style={{ paddingTop: 8 }}>{t("import.col.empty", { n: empty.length })}</p>}
      {never.map(([why, columns]) => <div key={why} style={{ paddingTop: 12 }}><Say tone="info" icon="shield-check" title={t("import.col.health", { n: columns.length, list: listed(columns.map((c) => quote(called(c)))) })}>{t(`import.col.${why}Sub`)}</Say></div>)}
    </>
  );
}
