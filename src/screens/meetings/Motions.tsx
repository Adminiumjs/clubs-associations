/** What members want the meeting to decide: put down as it comes in, in time or not, and what became of it. */
import { useState } from "react";

import { Day } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, Chip, TextArea, TextField } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import type { Rules } from "../../staff/ports/meetings.ts";
import { changed } from "../../staff/state.ts";
import { Sect } from "../money/parts.tsx";
import { ItemSheet } from "./ItemSheet.tsx";
import { Ask, FindSomebody, Rule } from "./parts.tsx";

const LOOK = { new: ["warn", "inbox"], on_agenda: ["pos", "check"], urgent: ["info", "gavel"], not_taken: ["n", "x"] } as const;
export function Motions({ port, rules, meeting, motions, items, offices, people, last }: { port: StaffPort; rules: Rules; meeting: Row; motions: readonly Row[]; items: readonly Row[]; offices: readonly Row[]; people: ReadonlyMap<string, Row>; last: string | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [open, setOpen] = useState<{ add: true } | { take: Row } | { refuse: Row } | null>(null);
  const planned = meeting["state"] === "planned";
  const done = !planned && meeting["state"] !== "invited";
  if (done && motions.length === 0) return null;
  const urgent = (m: Row) => void saving.run(async () => { await port.update("motions", String(m["id"]), { state: "urgent" }, undefined, { state: m["state"] }); changed(); });
  return (
    <Sect title={t("gm.motions")} right={done ? undefined : <Btn icon="plus" onClick={() => setOpen({ add: true })}>{t("gm.addMotion")}</Btn>}>
      {last === null || done ? null : <p style={{ paddingBottom: 12 }}>{rich("gm.motionsUntil", { day: <b><Day>{f.day(last)}</Day></b> })}</p>}
      {motions.length === 0 ? <p className="rule mut" style={{ paddingTop: 12 }}>{t("gm.noMotions")}</p> : (
        <ul className="rows rule">
          {motions.map((m) => {
            const late = last !== null && String(m["received_on"]).slice(0, 10) > last;
            const item = items.find((i) => String(i["id"]) === String(m["agenda_item_id"]));
            const look = LOOK[String(m["state"]) as keyof typeof LOOK] ?? LOOK.new;
            const from = str(people.get(idOf(m["person_id"]) ?? "")?.["name"]);
            return (
              <li key={String(m["id"])} className="col gm-motion">
                <div className="row wrap" style={{ gap: "6px 14px" }}>
                  <b className="grow" style={{ fontSize: 18 }}><bdi>{str(m["title"])}</bdi></b>
                  <Chip tone={look[0]} icon={look[1]}>{t(`gm.m.${String(m["state"]) as keyof typeof LOOK}`)}</Chip>
                </div>
                <p>{from === null ? null : <><bdi>{from}</bdi>, </>}<Day>{f.day(String(m["received_on"]))}</Day>{late ? <>, <span className="bad">{t("gm.m.late")}</span></> : null}{item === undefined ? null : <>, {t("gm.itemNo", { n: String(item["position"]) })}</>}</p>
                {str(m["text"]) === null ? null : <p className="mut" style={{ whiteSpace: "pre-line" }}>{str(m["text"])}</p>}
                {str(m["why"]) === null ? null : <p>{str(m["why"])}</p>}
                {m["state"] === "new" && !done ? (
                  <div className="row wrap" style={{ gap: 8 }}>
                    {planned ? <Btn icon="check" onClick={() => setOpen({ take: m })}>{t("gm.m.take")}</Btn> : <Btn icon="gavel" busy={saving.busy} onClick={() => urgent(m)}>{t("gm.m.ask")}</Btn>}
                    <Btn onClick={() => setOpen({ refuse: m })}>{t("gm.m.not")}</Btn>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {!planned && !done && motions.some((m) => m["state"] === "new") ? <Rule>{t("gm.m.lateRule")}</Rule> : null}
      {open === null ? null : "add" in open ? <AddMotion port={port} meeting={meeting} people={people} onClose={() => setOpen(null)} />
        : "take" in open ? <ItemSheet port={port} rules={rules} meeting={String(meeting["id"])} item={null} motion={open.take} offices={offices} onClose={() => setOpen(null)} />
        : <RefuseMotion port={port} motion={open.refuse} onClose={() => setOpen(null)} />}
    </Sect>
  );
}
function AddMotion({ port, meeting, people, onClose }: { port: StaffPort; meeting: Row; people: ReadonlyMap<string, Row>; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [who, setWho] = useState<Row | null>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [day, setDay] = useState(today(port));
  const go = () => void saving.run(async () => {
    await port.save("motions", { meeting_id: meeting["id"], person_id: who?.["id"] ?? null, title: title.trim(), text: text.trim() === "" ? null : text.trim(), received_on: day });
    changed();
    onClose();
  });
  return (
    <Ask title={t("gm.addMotion")} go={t("common.save")} saving={saving} off={title.trim() === "" || day === "" || day > today(port) || who === null} onGo={go} onClose={onClose}>
      {who === null ? <FindSomebody people={people} label={t("gm.m.from")} onPick={setWho} /> : <p className="row"><b className="grow"><bdi>{str(who["name"])}</bdi></b><Btn kind="quiet" onClick={() => setWho(null)}>{t("gm.somebodyElse")}</Btn></p>}
      <TextField label={t("gm.m.title")} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
      <TextArea label={t("gm.m.text")} value={text} rows={4} onChange={(e) => setText(e.target.value)} />
      <TextField label={t("gm.m.received")} hint={t("gm.m.receivedHint")} type="date" value={day} max={today(port)} onChange={(e) => setDay(e.target.value)} />
    </Ask>
  );
}
function RefuseMotion({ port, motion, onClose }: { port: StaffPort; motion: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [why, setWhy] = useState("");
  const go = () => void saving.run(async () => {
    await port.update("motions", String(motion["id"]), { state: "not_taken", why: why.trim() }, undefined, { state: motion["state"] });
    changed();
    onClose();
  });
  return <Ask title={t("gm.m.notTitle", { title: str(motion["title"]) ?? "" })} go={t("common.save")} saving={saving} off={why.trim() === ""} onGo={go} onClose={onClose}><TextArea label={t("gm.m.why")} hint={t("gm.m.whyHint")} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></Ask>;
}
