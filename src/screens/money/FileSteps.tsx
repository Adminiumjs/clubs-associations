/** The three steps on one sheet: what is done folds into a line, what comes later is only named. */
import type { ReactNode } from "react";

import { Sum } from "../../components/club.tsx";
import { Icon } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";

export function FileSteps({ now, open, done = {} }: { now: 1 | 2 | 3; open: ReactNode; done?: Partial<Record<1 | 2 | 3, ReactNode>> }) {
  const { t } = useI18n();
  return (
    <ol>
      {([1, 2, 3] as const).map((n) => (
        <li key={n} className="mo-step" {...(n === now ? { "aria-current": "step" } : {})}>
          <span className="no" style={n > now ? { color: "var(--fg-muted)" } : undefined}>{n < now ? <Icon name="check" size={26} /> : n}</span>
          <div className="in"><h2 style={n > now ? { color: "var(--fg-muted)" } : undefined}>{t(`mo.file.step${n}`)}</h2>{n === now ? open : n < now && done[n] !== undefined ? <p>{done[n]}</p> : null}</div>
        </li>
      ))}
    </ol>
  );
}
export const Checked = ({ children, bad = false }: { children: ReactNode; bad?: boolean }) => (
  <li className="row" style={{ gap: 12, padding: "8px 0", alignItems: "flex-start" }}><Icon name={bad ? "circle-alert" : "check"} size={22} style={{ marginTop: 1 }} /><span>{children}</span></li>
);
/** What is in the file and what is not, with the sum of both. */
export function FileSums({ lines, total }: { lines: readonly { key: string; text: ReactNode; cents: number }[]; total?: { text: ReactNode; cents: number } }) {
  return (
    <dl className="facts">
      {lines.map((l) => <div key={l.key}><dt>{l.text}</dt><dd><Sum of={l.cents / 100} /></dd></div>)}
      {total === undefined ? null : <div style={{ borderTop: "3px solid var(--fg)" }}><dt><b>{total.text}</b></dt><dd><Sum of={total.cents / 100} /></dd></div>}
    </dl>
  );
}
