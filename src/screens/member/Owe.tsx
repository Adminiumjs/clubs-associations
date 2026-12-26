/** What is owed: one bill at a time, for whom, by which way, and what to do when something is wrong with it. */
import { useState, type ReactNode } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { memberHref } from "../../app/address.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { billState, Dep, Next, NextTo, Shirt, StateChip, Sum } from "../../components/club.tsx";
import { Btn, Icon, Mono, Say } from "../../components/ui.tsx";
import { first, isOpen, readOwing, referenceOf, yearOfBill, type BillOf, type Owing } from "../../data/public/owe.ts";
import { clubMail, dayOf, keyOf, today, type Family } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { groupBy, num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { fileDays } from "../../sepa/days.ts";
import { inFours } from "../../sepa/iban.ts";
import { goCustomer } from "../../state/customer.ts";
import { whyBack } from "./back.ts";
import { useAsync } from "../../state/useAsync.ts";
import { PayingSays, usePaying } from "./paying.tsx";
import { Heading, LinkTo, Opens, Read, Sect, Signed, SubPage, WriteTo } from "./parts.tsx";

export default function Owe({ port, rest }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("member.owe")}>{(family) => <Bills port={port} family={family} id={rest} />}</Signed>;
}
function Bills({ port, family, id }: { port: PublicPort; family: Family; id: string | null }) {
  const { t } = useI18n();
  const read = useAsync(() => readOwing(port), [port]);
  const [wrong, setWrong] = useState(false);
  const chosen = read.status !== "ready" ? null : id === null ? first(read.value.bills) : (read.value.bills.find((b) => b.id === id) ?? null);
  // An id that is not among one's own bills names nothing; the page says so and shows the way to the others.
  if (wrong && chosen !== null) return <Wrong port={port} bill={chosen} onBack={() => setWrong(false)} />;
  return (
    <MemberPage title={chosen === null && read.status === "ready" ? t(id === null ? "mb.owe.none" : "mb.owe.gone") : <Heading>{t("member.owe")}</Heading>}>
      <Read of={read}>
        {(owing) =>
          chosen === null ? (
            <>
              <p>{t(id === null ? "mb.owe.noneSub" : "mb.owe.goneSub")}</p>
              {id === null ? null : <Others bills={owing.bills} but={null} day={today(port)} />}
            </>
          ) : <Bill key={chosen.id} port={port} family={family} owing={owing} bill={chosen} reload={read.reload} onWrong={() => setWrong(true)} />
        }
      </Read>
    </MemberPage>
  );
}

function Bill({ port, family, owing, bill, reload, onWrong }: { port: PublicPort; family: Family; owing: Owing; bill: BillOf; reload: () => void; onWrong: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const paying = usePaying(port, "bills", bill.id, reload);
  const { standing, row } = bill;
  const y = yearOfBill(bill);
  const due = <b>{f.day(bill.due)}</b>;
  const credit = standing === "credit";
  const settled = ["paid", "cancelled", "credit"].includes(standing);
  const waits = paying.now === "confirming";
  const canPay = paying.can === true && row["can_pay"] !== false && row["can_pay"] !== 0 && isOpen(bill) && standing !== "in_file" && !waits;
  const sum = f.money(settled && !credit ? (num(row["total"]) ?? 0) : Math.abs(bill.open));
  const account = <b><bdi dir="ltr">… {str(owing.mandate?.["last4"]) ?? ""}</bdi></b>;
  const told = num(row["to_debit"]) ?? bill.open;
  const says: Record<BillOf["standing"], ReactNode> = {
    // A bill that grew since it was told: only what was told is taken.
    debit: told < bill.open ? rich("mb.owe.debitTold", { y, a: account, d: due, m: <b>{f.money(told)}</b> }) : rich("mb.owe.debit", { y, a: account, d: due }),
    in_file: rich("mb.owe.inFile", { y, d: due }),
    paid: bill.paidOn === null ? t("mb.owe.paid", { y }) : rich("mb.owe.paidOn", { y, d: <b>{f.day(bill.paidOn)}</b> }),
    transfer: rich("mb.owe.transfer", { y, d: due }),
    late: rich("mb.owe.late", { y, d: due }),
    no_account: t("mb.owe.noAccount", { y }),
    back: t("mb.home.back"),
    credit: t("mb.owe.credit", { a: f.money((num(row["paid"]) ?? 0) + (num(row["debited"]) ?? 0)), b: f.money(num(row["owed"]) ?? num(row["total"]) ?? 0) }),
    cancelled: t("mb.owe.cancelled", { y }),
  };
  const payNext = (
    <div className="mb-needs">
      <Next busy={paying.saving.busy} onPress={paying.pay} line={<><Shirt name={str(family.me["last_name"]) ?? ""} no={sum} size={70} /><span className="mb-lead">{says[standing]}</span></>}>{t(paying.saving.busy ? "mb.pay.opening" : "mb.pay.now")}</Next>
    </div>
  );
  const calm = (
    <div className="mb-calm">
      <Shirt name={str(family.me["last_name"]) ?? ""} no={sum} size={70} />
      <div className="col"><p className="mb-lead">{says[standing]}</p>{standing === "paid" ? <div><StateChip of="bills" state="paid" /></div> : null}</div>
    </div>
  );
  const urgent = (standing === "back" || standing === "late") && canPay;
  const transfer = ["transfer", "late", "no_account"].includes(standing) || (standing === "back" && paying.can === false);
  return (
    <>
      {urgent ? payNext : calm}
      <PayingSays of={paying} />
      {standing === "in_file" ? <Say tone="n" icon="lock" title={t("mb.owe.locked")}>{t("mb.owe.lockedSub")}</Say> : null}
      {standing === "back" ? <CameBack bill={bill} day={today(port)} online={canPay} /> : null}
      {credit ? (
        <section className="col"><p>{t("mb.owe.creditSub")}</p>{clubMail(port) === null ? null : <div><a className="btn" href={mailto(port, t("mb.owe.creditMail", { n: str(row["number_seq"]) ?? "" }))}><Icon name="undo-2" /><span>{t("mb.owe.creditAsk")}</span></a></div>}</section>
      ) : null}
      {standing === "no_account" ? <NextTo slim href={memberHref("account")} onGo={() => goCustomer("account")}>{t("mb.owe.giveAccount")}</NextTo> : null}
      <div className="mb-two even">
        <div className="mb-col">
          {transfer ? <Transfer club={owing.club} reference={referenceOf(row)} sum={bill.open} /> : null}
          <ForWhom family={family} bill={bill} />
        </div>
        <div className="mb-col">
          {settled ? null : (
            <section aria-label={t("mb.owe.ways")}>
              <ul className="rule rows mb-links">
                {standing === "in_file" ? null : <li><LinkTo icon="landmark" view="account">{t(row["way"] === "debit" ? "mb.owe.changed" : "mb.owe.debitNext")}</LinkTo></li>}
                {canPay && !urgent ? <li><Opens icon="credit-card" onPress={paying.pay}>{t(paying.saving.busy ? "mb.pay.opening" : "mb.owe.online")}</Opens></li> : null}
                <li><Opens icon="message-square" onPress={onWrong}>{t("mb.owe.wrong")}</Opens></li>
              </ul>
            </section>
          )}
          {row["way"] === "debit" && owing.mandate !== null ? <BankWords creditor={str(owing.club["creditor_id"])} mandate={str(owing.mandate["reference"])} /> : null}
          <Others bills={owing.bills} but={bill.id} day={today(port)} />
        </div>
      </div>
    </>
  );
}
const mailto = (port: PublicPort, subject: string): string => `mailto:${clubMail(port) ?? ""}?subject=${encodeURIComponent(subject)}`;

/** The lines under the name they are for. Somebody whose name was taken off the bill is "another member". */
function ForWhom({ family, bill }: { family: Family; bill: BillOf }) {
  const { t } = useI18n();
  const groups = groupBy(bill.lines, "member_id");
  const none = bill.lines.filter((l) => l["member_id"] === null || l["member_id"] === undefined);
  const known = (id: string) => family.people.find((p) => keyOf(p) === id);
  const line = (l: Row) => <div key={String(l["id"])} className="mb-line"><dt><bdi>{str(l["text"]) ?? ""}</bdi></dt><dd><Sum of={l["amount"]} /></dd></div>;
  const named = [...groups].filter(([id]) => id !== "null" && id !== "undefined" && id !== "");
  if (bill.lines.length === 0) return null;
  return (
    <Sect title={t("mb.owe.forWhom")}>
      <div className="mb-bill">
        {none.length === 0 ? null : <dl>{none.map(line)}</dl>}
        {named.map(([id, lines]) => {
          const who = known(id);
          return <div key={id}><h3><bdi>{who?.name ?? str(lines[0]!["member_name"]) ?? t("mb.owe.another")}</bdi></h3>{who === undefined || who.departments.length === 0 ? null : <p className="row wrap sm" style={{ gap: "2px 16px" }}>{who.departments.map((d) => <Dep key={String(d["id"])} department={d} />)}</p>}<dl>{lines.map(line)}</dl></div>;
        })}
        <dl className="all"><div className="mb-line"><dt>{t("bill.total")}</dt><dd><Sum of={bill.row["total"]} /></dd></div>
        {isOpen(bill) && num(bill.row["total"]) !== bill.open ? <div className="mb-line"><dt>{t("bill.open")}</dt><dd><Sum of={bill.open} /></dd></div> : null}</dl>
      </div>
    </Sect>
  );
}
function CameBack({ bill, day, online }: { bill: BillOf; day: string; online: boolean }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const why = whyBack(bill.back);
  const charge = bill.lines.filter((l) => l["kind"] === "returned").reduce((n, l) => n + (num(l["amount"]) ?? 0), 0);
  return (
    <section className="col">
      <p className="bad mb-why"><Icon name="undo-2" size={22} /><span>{t("mb.home.backWhy", { a: f.money(num(bill.back?.["amount"]) ?? 0), d: f.day(dayOf(bill.back?.["returned_on"]) ?? bill.due) })}{charge > 0 ? `${gap}${t("mb.home.backCharge", { c: f.money(charge) })}` : null}</span></p>
      {why === null ? null : <p>{t(why)}</p>}
      <p>{online ? t("mb.owe.backSub") : null} {bill.due > day ? t("mb.owe.backAgain", { d: f.day(bill.due) }) : null}</p>
    </section>
  );
}
/** Where a transfer goes, to copy in one press. */
export function Transfer({ club, reference, sum }: { club: Row; reference: string; sum: number }) {
  const { t } = useI18n();
  const f = useFormat();
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const [name, iban, bic] = [str(club["creditor_name"]), str(club["creditor_iban"]), str(club["creditor_bic"])];
  if (iban === null) return <Sect title={t("mb.owe.toAccount")}><p style={{ paddingTop: 12 }}>{t("mb.owe.noClubAccount")}</p></Sect>;
  const copy = () => {
    const text = [name, inFours(iban), reference].filter((x) => x !== null).join("\n");
    void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setCopied("yes"), () => setCopied("no"));
  };
  return (
    <Sect title={t("mb.owe.toAccount")}>
      <dl className="facts">
        <div><dt>{t("mb.owe.to")}</dt><dd><b><bdi>{name}</bdi></b></dd></div>
        <div><dt>{t("mb.owe.account")}</dt><dd><Mono><bdi dir="ltr">{inFours(iban)}</bdi></Mono></dd></div>
        {bic === null ? null : <div><dt>{t("mb.owe.bic")}</dt><dd><Mono>{bic}</Mono></dd></div>}
        <div><dt>{t("mb.owe.reference")}</dt><dd><b><bdi dir="ltr">{reference}</bdi></b></dd></div>
        <div><dt>{t("mb.owe.amount")}</dt><dd><b>{f.money(sum)}</b></dd></div>
      </dl>
      <Btn wide icon={copied === "yes" ? "check" : "copy"} onClick={copy}>{t(copied === "yes" ? "mb.owe.copied" : "mb.owe.copy")}</Btn>
      <p className="vh" role="status">{copied === "yes" ? t("mb.owe.copied") : null}</p>
      {copied === "no" ? <p className="sm" role="status">{t("mb.owe.copyNot")}</p> : null}
    </Sect>
  );
}
function BankWords({ creditor, mandate }: { creditor: string | null; mandate: string | null }) {
  const { t } = useI18n();
  return (
    <section>
      <h2 style={{ fontSize: 19, paddingBottom: 8 }}>{t("mb.owe.bank")}</h2>
      <dl className="facts li sm">
        {creditor === null ? null : <div><dt>{t("mb.owe.creditor")}</dt><dd><Mono>{creditor}</Mono></dd></div>}
        {mandate === null ? null : <div><dt>{t("mb.owe.mandate")}</dt><dd><Mono>{mandate}</Mono></dd></div>}
      </dl>
    </section>
  );
}
/** The other bills: those still open first, then the years before. */
function Others({ bills, but, day }: { bills: readonly BillOf[]; but: string | null; day: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const rest = bills.filter((b) => b.id !== but);
  const list = (title: string, some: readonly BillOf[]) =>
    some.length === 0 ? null : (
      <Sect title={title}>
        <ul className="rows mb-links">
          {some.map((b) => (
            <li key={b.id}>
              <LinkTo icon="receipt-text" view="owe" rest={b.id} right={<StateChip of="bills" state={billState(b.row, day)} />}><b>{f.date(b.due)}</b><br /><Sum of={b.standing === "credit" || isOpen(b) ? Math.abs(b.open) : b.row["total"]} /></LinkTo>
            </li>
          ))}
        </ul>
      </Sect>
    );
  return <>{list(t("mb.owe.alsoOpen"), rest.filter(isOpen))}{list(t("mb.owe.earlier"), rest.filter((b) => !isOpen(b)))}</>;
}
function Wrong({ port, bill, onBack }: { port: PublicPort; bill: BillOf; onBack: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const mail = clubMail(port);
  return (
    <SubPage title={t("mb.owe.wrong")} onBack={onBack}>
      <div className="rule col" style={{ paddingTop: 14 }}>
        <p>{t("mb.owe.wrongSub")}</p>
        {bill.standing === "debit" ? <p>{t("mb.owe.wrongBefore", { d: f.day(fileDays(bill.due).from) })}</p> : null}
        {mail === null ? <p>{t("mb.askClub")}</p> : <a className="btn p w" href={mailto(port, t("mb.owe.wrongMail", { n: str(bill.row["number_seq"]) ?? "" }))}><Icon name="mail" /><span>{t("mb.owe.write")}</span></a>}
        <p className="sm mut"><WriteTo port={port} /></p>
      </div>
    </SubPage>
  );
}
