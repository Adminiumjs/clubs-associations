/** One bill, opened by the link in its mail. A mail is passed on: so it shows a number, a day and a sum, and no name. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { memberHref } from "../../app/address.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Next, NextTo, Shirt } from "../../components/club.tsx";
import { Btn, Icon, Say } from "../../components/ui.tsx";
import { referenceOf, standingOf } from "../../data/public/owe.ts";
import { dayOf, today } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Transfer } from "./Owe.tsx";
import { PayingSays, usePaying } from "./paying.tsx";
import { Heading, Read } from "./parts.tsx";

const toOwe = () => goCustomer("owe");
export default function Bill({ port }: MemberProps) {
  const { t } = useI18n();
  const held = port.holds("bill");
  const read = useAsync(async () => (held ? { bill: (await port.rows("bill", { limit: 1 }))[0] ?? null, club: (await port.rows("bill_club", { limit: 1 }))[0] ?? {} } : { bill: null, club: {} }), [port, held]);
  if (read.status === "ready" && read.value.bill === null)
    return (
      <MemberPage title={t("mb.link.ended")}>
        <p>{t("mb.link.endedBill")}</p>
        <NextTo slim href={memberHref("owe")} onGo={toOwe}>{t("mb.bill.signIn")}</NextTo>
      </MemberPage>
    );
  return (
    <MemberPage title={<Heading>{t("member.bill")}</Heading>}>
      <Read of={read}>{({ bill, club }) => <Shown port={port} bill={bill!} club={club} reload={read.reload} />}</Read>
    </MemberPage>
  );
}
function Shown({ port, bill, club, reload }: { port: PublicPort; bill: Row; club: Row; reload: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const id = String(bill["id"]);
  const paying = usePaying(port, "bill", id, reload);
  // Whether it came back is somebody's own business: it is told after signing in.
  const standing = standingOf(bill, { back: false, mandate: true, day: today(port) });
  const open = num(bill["balance"]) ?? 0;
  const due = dayOf(bill["due_on"]) ?? "";
  const no = str(bill["number_seq"]) ?? "";
  const y = due.slice(0, 4);
  const d = <b>{f.day(due)}</b>;
  const waits = paying.now === "confirming";
  const says = {
    debit: rich("mb.bill.debit", { y, d }), transfer: rich("mb.owe.transfer", { y, d }), late: rich("mb.owe.late", { y, d }), in_file: rich("mb.owe.inFile", { y, d }),
    paid: null, cancelled: t("mb.owe.cancelled", { y }), credit: t("mb.bill.credit", { y }), back: null, no_account: null,
  }[standing];
  const isOpen = ["debit", "transfer", "late"].includes(standing);
  const canPay = isOpen && !waits && paying.can === true && bill["can_pay"] !== false && bill["can_pay"] !== 0;
  const signIn = <Btn wide kind={canPay ? "plain" : "main"} onClick={toOwe}>{t("mb.bill.signIn")}</Btn>;
  return (
    <>
      {standing === "paid" ? (
        <div className="rule mb-done">
          <Icon name="check" size={28} />
          <div><h2 style={{ fontSize: 26 }}>{t("mb.bill.isPaid", { n: no })}</h2><p style={{ marginTop: 6 }}>{t("mb.bill.thanks", { y })}</p></div>
        </div>
      ) : (
        <div className="mb-calm">
          <Shirt name={t("mb.bill.no", { n: no })} no={f.money(Math.abs(open))} size={70} />
          <div className="col"><p className="mb-lead">{says}</p></div>
        </div>
      )}
      <PayingSays of={paying} />
      {standing === "in_file" ? <Say tone="n" icon="lock" title={t("mb.owe.locked")}>{t("mb.owe.lockedSub")}</Say> : null}
      {canPay ? <Next slim busy={paying.saving.busy} onPress={paying.pay} line={t("mb.bill.online")}>{t(paying.saving.busy ? "mb.pay.opening" : "mb.home.pay", { m: f.money(open) })}</Next> : null}
      {isOpen && bill["way"] === "transfer" ? <Transfer club={club} reference={referenceOf(bill)} sum={open} /> : null}
      <section className="col"><p>{t("mb.bill.passedOn")}</p>{signIn}</section>
    </>
  );
}
