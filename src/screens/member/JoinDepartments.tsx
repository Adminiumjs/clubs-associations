/** Step 2: the departments, each with the group that fits and what it costs a year; and the price, as it grows. */
import { Fragment, useState, type ReactNode } from "react";

import { MemberPage } from "../../components/MemberPage.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Next, Shirt, Strip, Sum } from "../../components/club.tsx";
import { Btn, Icon, Say, SelectField } from "../../components/ui.tsx";
import { birthdayOf, draftPrice, joining, priceIn, startOf, wanting, withMe, type Draft, type JoiningPerson } from "../../data/public/join.ts";
import { ageOn } from "../../fees/index.ts";
import { ADULT, today } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { nextYearStart, placeIn, tell, withProof, yearName, type Group, type Prices } from "../../data/public/prices.ts";
import { useI18n } from "../../i18n/index.tsx";
import { addDays, instantIn, weekdayText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useStore } from "../../state/store.ts";
import { changePerson, joinForm } from "./joinState.ts";
import { nameOf, Sect, Steps, useNames } from "./parts.tsx";
import { useOffline } from "./useOffline.ts";

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** Students are asked for a proof up to this age. */
const STUDY_UNTIL = 30;

export function JoinDepartments({ port, prices }: { port: PublicPort; prices: Prices }) {
  const { t, locale, comma } = useI18n();
  const f = useFormat();
  const names = useNames();
  const offline = useOffline();
  const draft = useStore(joinForm, (s) => s.draft);
  const [open, setOpen] = useState(false);
  const day = today(port);
  const start = startOf(day);
  const people = joining(draft);
  const price = draftPrice(prices, draft, day);
  const told = price === null ? null : tell(prices, price, people.length);
  const cash = (cents: number) => <Sum of={cents / 100} />;
  const at = (g: Group): string => {
    const i = WEEK.indexOf(g.weekday ?? "");
    if (i < 0 || g.starts === null) return g.name;
    // The first Monday of a leap year will do: only its name is shown.
    return `${g.name}${comma}${weekdayText(locale, addDays("2024-01-01", i))} ${f.time(instantIn(start, g.starts, port.zone()))}`;
  };
  const block = (p: JoiningPerson) => {
    const born = birthdayOf(p.born)!;
    const year = Number(born.slice(0, 4));
    const places = prices.departments.map((d) => ({ d, place: placeIn(d, year) }));
    const tooYoung = places.length > 0 && places.every((x) => x.place.young !== null);
    const student = ageOn(born, start) >= ADULT && ageOn(born, start) < STUDY_UNTIL ? withProof(prices, wanting(p), start) : null;
    return (
      <Sect key={p.key} title={<><bdi>{p.first}</bdi> <span className="mut mb-born">{t("mb.bornIn", { y: String(year) })}</span></>}>
        {prices.kinds.length > 1 && ageOn(born, start) >= ADULT ? (
          <div style={{ padding: "12px 0" }}><SelectField label={t("mb.joinsAs")} value={p.kind ?? prices.kinds[0]!.id} onChange={(e) => changePerson(p.key, { kind: e.target.value })} options={prices.kinds.map((k) => ({ value: k.id, label: k.name }))} /></div>
        ) : null}
        {places.map(({ d, place }, i) => {
          const on = p.departments.includes(d.id);
          if (place.young !== null)
            return (
              <div key={d.id} className={`mb-dep no${i > 0 ? " li" : ""}`}>
                <Strip kind={d.row["strip"]} />
                <span><bdi>{nameOf(d.row)}</bdi><br /><span className="sm mut">{t("mb.tooYoung", { y: String(place.young) })}</span></span>
              </div>
            );
          const costs = priceIn(prices, { ...p, departments: [] }, d.id, day);
          return (
            <label key={d.id} className={`mb-dep${i > 0 ? " li" : ""}`}>
              <input type="checkbox" className="vh" checked={on} onChange={() => changePerson(p.key, { departments: on ? p.departments.filter((x) => x !== d.id) : [...p.departments, d.id] })} />
              <Strip kind={d.row["strip"]} />
              <span style={{ gridColumn: 1 }}><b><bdi>{nameOf(d.row)}</bdi></b>{place.group === null ? null : <><br /><span className="sm mut">{at(place.group)}</span></>}</span>
              <span>{costs === null ? null : cash(costs)}</span>
              <span className={`box${on ? " on" : ""}`} aria-hidden="true">{on ? <Icon name="check" size={20} /> : null}</span>
            </label>
          );
        })}
        {tooYoung ? <Say tone="n" icon="info" title={t("mb.youngAll", { name: p.first })}>{t("mb.youngAllSub", { y: String(Math.max(...places.map((x) => x.place.young ?? 0))) })}</Say> : null}
        {student === null ? null : <Say tone="info" icon="file-text" title={t("mb.student", { a: f.money(student.pays / 100), b: f.money(student.instead / 100) })}>{t("mb.studentSub")}</Say>}
      </Sect>
    );
  };
  const none = people.every((p) => p.departments.length === 0) && prices.departments.length > 0;
  const lines = price === null ? null : <PriceLines port={port} prices={prices} draft={draft} />;
  const go = (line?: ReactNode) => <Next slim line={line} onPress={() => goCustomer("join", "3")}>{t("mb.goOn")}</Next>;
  return (
    <MemberPage title={t("mb.join.depts")} onBack={() => goCustomer("join")}>
      <Steps now={2} of={3} />
      <p>{t("mb.join.deptsSub", { d: f.day(start) })}</p>
      {offline ? <Say tone="warn" icon="wifi-off">{t("mb.offline")}</Say> : null}
      <div className="mb-two narrow">
        <div className="mb-col">
          {told?.family == null ? null : <Say tone="n" icon="check" title={t("mb.familyCheaper")}>{t("mb.familyCheaperSub", { a: f.money(told.family.pays / 100), b: f.money(told.family.singles / 100) })}</Say>}
          <div className="mb-side">{people.map(block)}</div>
          {none ? <p className="mut">{t("mb.noneTicked", { k: names(people.map((p) => p.first)) })}</p> : null}
        </div>
        <aside className="mb-foot" aria-label={t("mb.adds")}>
          {price === null ? <p>{t("mb.noPrice")}</p> : (
            <>
              <div className="mb-sum" role="status">
                <Shirt name={t("mb.forYear", { y: yearName(prices, start) })} no={f.money(price.now / 100)} />
                <Btn kind="quiet" className="mb-how" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t("mb.adds")}<Icon name="chevron-up" /></Btn>
              </div>
              <div className="mb-lines">{lines}</div>
            </>
          )}
          {go()}
        </aside>
      </div>
      {open && price !== null ? <Sheet title={t("mb.adds")} onClose={() => setOpen(false)} foot={go(t("mb.notBinding"))}>{lines}</Sheet> : null}
    </MemberPage>
  );
}
/** How the price adds up, line by line. */
export function PriceLines({ port, prices, draft }: { port: PublicPort; prices: Prices; draft: Draft }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const day = today(port);
  const start = startOf(day);
  const people = joining(draft);
  const price = draftPrice(prices, draft, day);
  if (price === null) return <p>{t("mb.noPrice")}</p>;
  const { family, lines, joining: once, part } = tell(prices, price, people.length);
  const more = withMe(prices, draft, day);
  const cash = (cents: number) => f.money(cents / 100);
  const row = (key: string, what: ReactNode, cents: number) => <div key={key}><dt>{what}</dt><dd><Sum of={cents / 100} /></dd></div>;
  const department = (id: string | null) => prices.departments.find((d) => d.id === id);
  return (
    <>
      {part === null ? null : <p>{t(part.what === "months" ? "mb.partMonths" : "mb.partQuarters", { a: part.parts, b: part.of, d: f.day(start) })}</p>}
      <dl className="mb-dl">
        {family === null ? null : row("family", <><b>{t(family.all ? "mb.familyAll" : "mb.family")}</b><br /><span className="sm mut">{t("mb.familySingles", { a: cash(family.pays), b: cash(family.singles) })}</span></>, family.pays)}
        {lines.map((l, i) => {
          const d = department(l.department);
          return row(String(i), <Fragment><b><bdi>{people[l.who]?.first ?? ""}</bdi></b>{comma}<bdi>{d === undefined ? l.name : nameOf(d.row)}</bdi></Fragment>, l.amount);
        })}
        {once.count === 0 ? null : row("joining", once.each === null ? t("mb.once") : t("mb.onceEach", { n: String(once.count), m: cash(once.each) }), once.sum)}
        <div className="all"><dt>{t("mb.forYear", { y: yearName(prices, start) })}</dt><dd><Sum of={price.now / 100} /></dd></div>
      </dl>
      <p>{t("mb.fromYear", { y: yearName(prices, nextYearStart(prices, start)), m: cash(price.year) })}</p>
      {more === null ? null : <p className="mut">{t("mb.withMe", { a: cash(more.all), b: cash(more.now) })}</p>}
      {prices.hour === null || !port.has("hours") ? null : <p className="mut">{t("mb.hourCosts", { m: cash(prices.hour) })}</p>}
    </>
  );
}
