/** The trainings of the next two weeks, day by day, and "can't come" beside each: two children in one group stand together. */
import { useState } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Patch, Strip } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Btn, classes, Icon, TextField } from "../../components/ui.tsx";
import { keyOf, numberOf, type Family, type Someone } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { DAYS_SHOWN, readTrainings, type Training as One } from "../../data/public/training.ts";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";
import { CantCome } from "./CantCome.tsx";
import { Read, Sect, Signed, useSigned } from "./parts.tsx";

export default function Training({ port }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("mb.train.title")}>{(family, reload) => <Weeks port={port} family={family} again={reload} />}</Signed>;
}
function Weeks({ port, family, again }: { port: PublicPort; family: Family; again: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  // The page of a sport that was switched off is still an address somebody has kept.
  const read = useAsync(() => readTrainings(port, family.people, DAYS_SHOWN), [port, family]);
  const none = read.status === "ready" && read.value.length === 0;
  return (
    <MemberPage title={t(none ? "mb.train.none" : "mb.train.title")}>
      <Read of={read}>
        {(all) => {
          if (all.length === 0) return <div className="rule col" style={{ paddingTop: 16 }}><p className="mb-lead">{t(family.people.length > 1 ? "mb.train.noneFamily" : "mb.train.noneYou")}</p></div>;
          const days = new Map<string, Map<string, One[]>>();
          for (const x of all) {
            const day = f.dayOf(x.starts);
            const its = days.get(day) ?? new Map<string, One[]>();
            days.set(day, its.set(x.id, [...(its.get(x.id) ?? []), x]));
          }
          const trained = family.people.filter((p) => all.some((x) => x.who === p));
          return (
            <>
              {[...days].map(([day, its]) => (
                <Sect key={day} title={f.day(day)}>
                  <ul className="rows">{[...its.values()].map((of) => <li key={of[0]!.id} className={classes("mb-train", of.length === 1 && "one")}><Session port={port} of={of} onSaid={read.reload} /></li>)}</ul>
                </Sect>
              ))}
              <Phones port={port} people={trained} onSaved={again} />
            </>
          );
        }}
      </Read>
    </MemberPage>
  );
}
function Session({ port, of, onSaid }: { port: PublicPort; of: readonly One[]; onSaid: () => void }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const one = of[0]!;
  return (
    <>
      <div className="col">
        {of.map((x) => (
          <div key={x.spot} className="row" style={{ alignItems: "flex-start" }}>
            <Patch no={numberOf(x.who)} small />
            <div className="grow">
              <p style={{ fontSize: 18, lineHeight: 1.4 }}><b><bdi>{x.who.first}</bdi></b> <span style={x.cancelled ? { textDecoration: "line-through" } : undefined}>{f.time(x.starts)}</span></p>
              <p className="row" style={{ gap: 8 }}><Strip kind={x.department?.["strip"]} height={20} /><bdi>{x.group}</bdi></p>
              {x === of.at(-1) ? <p className="mut">{x.place === null ? null : <><bdi>{x.place}</bdi>{comma}</>}<span style={{ whiteSpace: "nowrap" }}>{t("mb.train.until", { t: f.time(x.ends) })}</span></p> : null}
            </div>
          </div>
        ))}
      </div>
      {one.cancelled ? <p className="mb-why" style={{ paddingTop: 8 }}><Icon name="calendar-x" size={22} /><span><b>{t("mb.train.cancelled")}</b> <bdi>{one.why}</bdi></span></p> : <CantCome port={port} of={of} line={false} open={of.length > 1} onSaid={onSaid} />}
    </>
  );
}
/** Whom a trainer rings when something happens: kept with each member, and seen by the trainer of their group. */
function Phones({ port, people, onSaved }: { port: PublicPort; people: readonly Someone[]; onSaved: () => void }) {
  const { t } = useI18n();
  return (
    <Sect title={t("mb.train.phones")}>
      <ul className="rows">{people.map((p) => <li key={keyOf(p)}><Phone port={port} one={p} onSaved={onSaved} /></li>)}</ul>
    </Sect>
  );
}
function Phone({ port, one, onSaved }: { port: PublicPort; one: Someone; onSaved: () => void }) {
  const { t, rich } = useI18n();
  const saving = useSigned();
  const now = str(one.member["trainer_phone"]);
  const [typed, setTyped] = useState<string | null>(null);
  const save = () =>
    void saving.run(async () => {
      await port.change("members", String(one.member["id"]), { trainer_phone: typed!.trim() === "" ? null : typed!.trim() }, { child: one.child });
      setTyped(null);
      onSaved();
    });
  if (typed !== null)
    return (
      <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextField label={t("mb.train.phoneOf", { name: one.first })} type="tel" autoComplete="tel" maxLength={32} value={typed} onChange={(e) => setTyped(e.target.value)} hint={t("mb.train.phoneHint")} />
        <Failed saving={saving} onRetry={save} />
        <div className="row wrap" style={{ gap: 10 }}><Btn kind="main" type="submit" busy={saving.busy}>{t("common.save")}</Btn><Btn onClick={() => setTyped(null)}>{t("common.cancel")}</Btn></div>
      </form>
    );
  return (
    <div className="row wrap" style={{ gap: "6px 12px" }}>
      <p className="grow">{now === null ? rich("mb.train.noPhone", { name: <b><bdi>{one.first}</bdi></b> }) : <><b><bdi>{one.first}</bdi></b> <bdi dir="ltr">{now}</bdi></>}</p>
      <Btn aria-label={t("mb.train.phoneOf", { name: one.first })} onClick={() => setTyped(now ?? "")}>{t(now === null ? "mb.train.addPhone" : "mb.train.changePhone")}</Btn>
    </div>
  );
}
