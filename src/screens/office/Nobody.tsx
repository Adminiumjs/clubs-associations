/**
 * People nobody needs any more: whom the club keeps an address and a birthday of without a reason. The app proposes names,
 * the board looks through them and says yes; nobody disappears by themselves.
 */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Tick } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { ADDRESS_YEARS } from "../../manifest/periods.ts";
import { letGo, nameOf, notNeeded, type NotNeeded } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Line, Office, Part, registerOf, saved, Trouble } from "./parts.tsx";

/** Marked, and not emptied yet: until that night it can be taken back. */
const waits = (p: Row): boolean => p["done_on"] != null && ["street", "born_on", "email", "phone"].some((c) => str(p[c]) !== null);

export default function Nobody({ port }: ScreenProps) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const all = await registerOf(port, version);
    return { list: await notNeeded(port, all), marked: [...all.people.values()].filter(waits) };
  }, [port, version]));
  const saving = useSaving();
  const [keep, setKeep] = useState<ReadonlySet<string>>(new Set());
  const [sure, setSure] = useState(false);
  const title = t("office.nobody.title");
  const back = () => goStaff("members");
  if (read.status === "loading") return <Office title={title} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={title} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const { list, marked } = read.value;
  const going = list.filter((n) => !keep.has(String(n.person["id"])));
  const board = port.me().roles.includes("board");
  const was = (n: NotNeeded) => (n.member === null ? t("office.nobody.payer") : t("office.nobody.member", { no: String(n.member["number_seq"]) }));
  const go = () => saving.run(async () => {
    const gone = await letGo(port, going);
    setSure(false);
    saved([...(gone === 0 ? [] : [t("office.nobody.done", { n: gone })]), ...(gone === going.length ? [] : [t("office.nobody.neededNow")])].join(gap));
  });
  const undo = (p: Row) => saving.run(async () => {
    await port.update("people", String(p["id"]), { done_on: null });
    saved(t("office.nobody.undone", { name: nameOf(p) }));
  });
  return (
    <Office
      title={title}
      say={list.length === 0 ? undefined : `${t("office.nobody.say", { n: list.length })}${gap}${t("office.nobody.gone", { n: ADDRESS_YEARS })}`}
      onBack={back}
      act={board && going.length > 0 ? <Next line={t("office.nobody.line")} onPress={() => setSure(true)}>{t("office.nobody.go", { n: going.length })}</Next> : undefined}
    >
      {list.length === 0 ? <div className="rule col" style={{ paddingTop: 18 }}><Line icon="check"><b>{t("office.nobody.none")}</b>{gap}{t("office.nobody.noneSub", { n: ADDRESS_YEARS })}</Line></div> : (
        <Part title={t("office.nobody.look")}>
          <ul className="rows">
            {list.map((n) => {
              const id = String(n.person["id"]);
              return <li key={id} style={{ paddingBlock: 0 }}><Tick disabled={!board} on={!keep.has(id)} onChange={(on) => setKeep((s) => { const next = new Set(s); if (on) next.delete(id); else next.add(id); return next; })} label={<b><bdi>{nameOf(n.person)}</bdi></b>} sub={<>{was(n)}{gap}{t("office.nobody.since", { day: f.date(n.since) })}</>} /></li>;
            })}
          </ul>
        </Part>
      )}
      {list.length > 0 ? <p>{t(board ? "office.nobody.what" : "office.nobody.board")}</p> : null}
      <Trouble saving={saving} />
      {marked.length === 0 ? null : (
        <Part title={t("office.nobody.marked")} small>
          <p className="mut" style={{ paddingTop: 10 }}>{t("office.nobody.markedSub")}</p>
          <ul className="rows">{marked.map((p) => <li key={String(p["id"])} className="row"><span className="grow"><bdi>{nameOf(p)}</bdi></span>{board ? <Btn disabled={saving.busy} onClick={() => void undo(p)}>{t("office.nobody.undo")}</Btn> : null}</li>)}</ul>
        </Part>
      )}
      {sure ? (
        <Sheet title={t("office.nobody.sure", { n: going.length })} onClose={() => setSure(false)} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={() => void go()}>{t("office.nobody.yes")}</Btn><Btn onClick={() => setSure(false)}>{t("office.notNow")}</Btn></div>}>
          <p>{t("office.nobody.what")}</p>
          <Trouble saving={saving} />
        </Sheet>
      ) : null}
    </Office>
  );
}
