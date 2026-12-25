/** The lists that came in before, and taking one back while nobody has used it. */
import { Loading, NotRead } from "../../components/States.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Chip, Say } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import type { StaffPort } from "../../staff/port.ts";
import { whyNot, type Import, type WhyNot } from "../../staff/ports/import.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Part, ToBtn } from "../office/parts.tsx";
import { undo } from "./desk.ts";

export function Before({ list, onBack }: { list: readonly Import[]; onBack: (one: Import) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const done = list.filter((i) => i.state === "done" || i.state === "undone");
  if (done.length === 0) return null;
  return (
    <Part title={t("import.before")} small>
      <ul className="im-before">
        {done.map((i) => (
          <li key={i.id}>
            <span className="when">{f.dayYear(i.doneAt ?? i.at)}</span>
            <span className="grow"><b>{t("import.people", { n: i.people })}</b> <span className="mut"><bdi>{i.by}</bdi></span></span>
            {i.state === "undone" ? <Chip icon="undo-2">{t("import.wasBack", { d: f.day(i.undoneAt ?? i.at) })}</Chip> : <Btn icon="undo-2" onClick={() => onBack(i)}>{t("import.back.do")}</Btn>}
          </li>
        ))}
      </ul>
    </Part>
  );
}
/** Why it can't be taken back: what was done with these people, and since when. */
export function Late({ why, port }: { why: WhyNot; port: StaffPort }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  return (
    <Say tone="danger" icon="circle-x" title={t("import.late.title")} act={mayOpen(port.me(), port, "members") ? <ToBtn view="members">{t("import.late.go")}</ToBtn> : undefined}>
      {why.on === null ? null : `${t("import.late.since", { d: f.dayYear(why.on) })}${gap}`}{t(`import.late.${why.used}`, { n: why.n })}{gap}{t("import.late.now")}
    </Say>
  );
}
export function BackSheet({ port, one, onClose }: { port: StaffPort; one: Import; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const asked = useAsync(() => whyNot(port, one.id), [port, one.id]);
  const free = asked.status === "ready" && asked.value === null;
  return (
    <Sheet
      title={t("import.back.title")}
      onClose={onClose}
      foot={<div className="row wrap">{free ? <Btn kind="main" icon="undo-2" onClick={() => { onClose(); void undo(port, one.id, one.people); }}>{t("import.back.go", { n: one.people })}</Btn> : null}<Btn onClick={onClose}>{t(free ? "import.back.keep" : "common.close")}</Btn></div>}
    >
      {asked.status === "loading" ? <Loading /> : asked.status === "error" ? <NotRead error={asked.error} onRetry={asked.reload} /> : asked.value !== null ? <Late why={asked.value} port={port} /> : (
        <>
          <p>{t("import.back.say", { n: one.people, d: f.dayYear(one.at) })}</p>
          <p>{t("import.back.stay")}</p>
        </>
      )}
    </Sheet>
  );
}
