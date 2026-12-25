/** The page a member lands on: what is owed, the family with its next trainings, helping, and what is rarely done. */
import { useState, type ReactNode } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { memberHref } from "../../app/address.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Dep, NextTo, Next, Patch, StateChip } from "../../components/club.tsx";
import { Btn, Icon, Say } from "../../components/ui.tsx";
import { readHelping, type Helping } from "../../data/public/hours.ts";
import { isAhead, readInvitations, type Invitation } from "../../data/public/meeting.ts";
import { first, isOpen, readOwing, yearOfBill, type BillOf } from "../../data/public/owe.ts";
import { cameOfAge, dayOf, keyOf, numberOf, today, type Family, type Someone } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { readTrainings, type Training } from "../../data/public/training.ts";
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { CantCome } from "./CantCome.tsx";
import { ParentLinks, WaitingLinks } from "./Links.tsx";
import { Calm, Heading, LinkTo, Needs, Opens, Read, Sect, Signed, SubPage, useNames } from "./parts.tsx";
import { PhotoQuestions, PhotosPage } from "./Photos.tsx";

export default function Home({ port }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("member.home")}>{(family, reload) => <Mine port={port} family={family} again={reload} />}</Signed>;
}

interface All { bills: BillOf[]; trainings: Training[]; helping: Helping | null; meetings: Invitation[] }
const readAll = async (port: PublicPort, family: Family): Promise<All> => {
  const [owing, trainings, helping, meetings] = await Promise.all([readOwing(port), readTrainings(port, family.people), port.has("hours") && family.people.length > 0 ? readHelping(port, family.people) : null, readInvitations(port, family.people)]);
  return { bills: owing.bills, trainings, helping, meetings: meetings.filter((m) => isAhead(port, m)) };
};
function Mine({ port, family, again }: { port: PublicPort; family: Family; again: () => void }) {
  const { t } = useI18n();
  const names = useNames();
  const [open, setOpen] = useState<"photos" | "grown" | null>(null);
  const read = useAsync(() => readAll(port, family), [port, family]);
  const day = today(port);
  const { people, self } = family;
  const grown = self === null ? null : cameOfAge(family.me, day);
  if (open === "photos") return <PhotosPage port={port} people={people} onSaved={again} onBack={() => setOpen(null)} />;
  if (open === "grown") return <Grown port={port} family={family} self={self!} again={again} onBack={() => setOpen(null)} />;
  const kids = people.filter((p) => p.child !== null);
  const quiet = (
    <section>
      <ul className="rule rows mb-links">
        {people.length === 0 ? null : <li><Opens icon="camera" onPress={() => setOpen("photos")}>{kids.length === 0 ? t("mb.home.photosYou") : t("mb.home.photos", { n: kids.length, k: names(kids.map((p) => p.first)) })}</Opens></li>}
        {people.length === 0 ? <li><LinkTo icon="landmark" view="account">{t("mb.home.changed")}</LinkTo></li> : <li><LinkTo icon="file-text" view="papers">{t("mb.home.papers")}</LinkTo></li>}
        {people.length === 0 ? null : <li><LinkTo icon="log-out" view="leave">{t(kids.length === 0 ? "mb.home.leave" : "mb.home.leaveSomebody")}</LinkTo></li>}
      </ul>
    </section>
  );
  return (
    <MemberPage title={<Heading>{t("member.home")}</Heading>}>
      <Read of={read}>
        {({ bills, trainings, helping, meetings }) => (
          <>
            <Head family={family} bills={bills} grown={grown} onGrown={() => setOpen("grown")} />
            <div className="mb-two even">
              <div className="mb-col">
                {family.waiting.length === 0 ? null : <WaitingLinks port={port} links={family.waiting} onDone={again} />}
                {people.length === 0 ? (family.waiting.length > 0 ? null : <p>{t(bills.length > 0 ? "mb.home.payer" : "mb.home.nobody")}</p>) : (
                  <Sect title={t(kids.length === 0 ? "mb.you" : "mb.home.family")}>
                    <ul className="rows mb-links">{people.map((p) => <li key={keyOf(p)}><Person port={port} one={p} trainings={trainings.filter((x) => x.who.child === p.child)} onSaid={read.reload} /></li>)}</ul>
                  </Sect>
                )}
              </div>
              <div className="mb-col">
                {meetings.length === 0 ? null : <section><ul className="rule rows mb-links">{meetings.map((m) => <li key={String(m.meeting["id"])}><Invited of={m} /></li>)}</ul></section>}
                {helping === null ? null : <Help helping={helping} />}
                {quiet}
              </div>
            </div>
          </>
        )}
      </Read>
    </MemberPage>
  );
}

/** What is owed, on a shirt; in the club's colour as soon as somebody has to do something. */
function Head({ family, bills, grown, onGrown }: { family: Family; bills: readonly BillOf[]; grown: string | null; onGrown: () => void }) {
  const { t, rich, gap } = useI18n();
  const f = useFormat();
  const bill = first(bills);
  const name = str(family.me["last_name"]) ?? "";
  const owe = () => goCustomer("owe", bill?.id ?? null);
  const href = memberHref("owe", bill?.id ?? null);
  const due = bill === null ? "" : f.day(bill.due);
  const more = bills.filter((b) => isOpen(b) && b.id !== bill?.id).length;
  const others = more === 0 ? null : <p className="mut">{t("mb.home.moreBills", { n: more })}</p>;
  const sum = bill === null ? "" : f.money(Math.abs(bill.open));
  let head: ReactNode;
  let urgent = false;
  if (bill !== null && ["back", "late", "transfer", "no_account"].includes(bill.standing)) {
    urgent = true;
    const line = { back: t("mb.home.back"), late: t("mb.home.late", { d: due }), transfer: t("mb.home.transfer", { d: due }), no_account: t("mb.home.noAccount") }[bill.standing as "back"];
    head = <Needs name={name} sum={sum} line={line} href={href} onGo={owe}>{t(bill.standing === "no_account" ? "mb.home.giveAccount" : bill.standing === "transfer" ? "mb.home.seeHow" : "mb.home.pay", { m: sum })}</Needs>;
  } else if (bill !== null && (isOpen(bill) || bill.standing === "credit")) {
    head = <Calm name={name} sum={sum} line={bill.standing === "credit" ? t("mb.home.credit") : rich("mb.home.debit", { d: <b>{due}</b> })} act={<Btn onClick={owe}>{t("mb.home.forWhom")}</Btn>} />;
  } else {
    head = (
      <div className="rule mb-done">
        <Icon name="check" size={28} />
        <div><h2 style={{ fontSize: 26 }}>{t("mb.home.nothing")}</h2>{bill === null ? null : <p style={{ marginTop: 6 }}>{bill.paidOn === null ? t("mb.home.paid", { y: yearOfBill(bill), m: f.money(num(bill.row["total"]) ?? 0) }) : t("mb.home.paidOn", { y: yearOfBill(bill), m: f.money(num(bill.row["total"]) ?? 0), d: f.day(bill.paidOn) })}</p>}</div>
      </div>
    );
  }
  const charge = bill?.standing === "back" ? bill.lines.filter((l) => l["kind"] === "returned").at(-1) : undefined;
  return (
    <>
      {grown === null ? null : urgent ? <Say tone="n" icon="cake" title={t("mb.grown.title")} act={<Btn onClick={onGrown}>{t("mb.grown.go")}</Btn>} /> : (
        <div className="rule mb-col" style={{ paddingTop: 16, gap: 10 }}><h2 style={{ fontSize: 28 }}>{t("mb.grown.title")}</h2><p>{t("mb.grown.sub", { d: f.date(grown) })}</p><Next line={t("mb.grown.two")} onPress={onGrown}>{t("mb.grown.go")}</Next></div>
      )}
      {head}
      {bill?.back != null && bill.standing === "back" ? (
        <p className="bad mb-why"><Icon name="undo-2" size={22} /><span>{t("mb.home.backWhy", { a: f.money(num(bill.back["amount"]) ?? 0), d: f.day(dayOf(bill.back["returned_on"]) ?? bill.due) })}{gap}{charge === undefined ? null : t("mb.home.backCharge", { c: f.money(num(charge["amount"]) ?? 0) })}</span></p>
      ) : null}
      {others}
    </>
  );
}

function Person({ port, one, trainings, onSaid }: { port: PublicPort; one: Someone; trainings: readonly Training[]; onSaid: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const next = trainings.find((x) => !x.cancelled);
  const leaves = dayOf(one.member["leaves_on"]);
  return (
    <div className="mb-who">
      <Patch no={numberOf(one)} />
      <div>
        <p style={{ lineHeight: 1.35 }}><b style={{ fontSize: 19 }}><bdi>{one.first}</bdi></b>{one.year === null ? null : <span className="mut"> {one.year}</span>}</p>
        {one.departments.length === 0 ? <span className="mut">{t("mb.home.noDept")}</span> : <div className="row wrap" style={{ gap: "4px 18px" }}>{one.departments.map((d) => <Dep key={String(d["id"])} department={d} />)}</div>}
        {one.member["state"] === "active" ? null : <p className="row wrap" style={{ gap: 8, paddingTop: 6 }}><StateChip of="members" state={one.member["state"]} />{leaves === null ? null : <span className="mut">{t("mb.home.until", { d: f.date(leaves) })}</span>}</p>}
      </div>
      {next === undefined ? null : <div className="more"><CantCome port={port} of={[next]} onSaid={onSaid} /></div>}
    </div>
  );
}

const Invited = ({ of }: { of: Invitation }) => {
  const { t } = useI18n();
  const f = useFormat();
  return <LinkTo icon="gavel" view="meeting" rest={String(of.meeting["id"])}><b><bdi>{str(of.meeting["title"]) ?? t("member.meeting")}</bdi></b><br /><span className="mut">{f.when(String(of.meeting["starts_at"]))}</span></LinkTo>;
};

function Help({ helping }: { helping: Helping }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const counted = helping.people.filter((p) => p.open !== null && p.open + p.done > 0);
  const next = helping.duties.find((d) => d.left > 0);
  if (counted.length === 0 && next === undefined && helping.hour === null) return null;
  const hours = (n: number) => String(Math.round((n / 60) * 10) / 10);
  return (
    <section className="col">
      <h2>{t("mb.home.helping")}</h2>
      {counted.map((p) => <p key={keyOf(p.who)}>{rich("mb.home.hours", { name: <bdi>{p.who.first}</bdi>, a: <b>{hours(p.done)}</b>, b: hours(p.done + p.open!) })}</p>)}
      {next === undefined ? null : <p>{t("mb.home.wanted", { n: next.left, d: f.day(String(next.row["day"])) })}</p>}
      <div><NextLink /></div>
    </section>
  );
}
const NextLink = () => {
  const { t } = useI18n();
  return <Btn onClick={() => goCustomer("hours")}>{t("mb.home.seeHelp")}</Btn>;
};

/** Somebody has come of age: what is theirs to decide now, on one page. */
function Grown({ port, family, self, again, onBack }: { port: PublicPort; family: Family; self: Someone; again: () => void; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <SubPage title={t("mb.grown.title")} onBack={onBack}>
      <Sect title={t("mb.photosMay")}><PhotoQuestions port={port} one={self} onSaved={again} /></Sect>
      <Sect title={t("mb.grown.who")}><ParentLinks port={port} links={family.parents} onDone={again} /></Sect>
      <Sect title={t("mb.grown.account")}><p style={{ paddingTop: 12 }}>{t("mb.grown.accountSub")}</p></Sect>
      <NextTo slim href={memberHref("account")} onGo={() => goCustomer("account")}>{t("mb.grown.toAccount")}</NextTo>
    </SubPage>
  );
}
