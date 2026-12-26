/** For whoever has no mail address: the same words as the mail, on paper, one page each, printed by the browser. */
import type { ReactNode } from "react";

import { BillLines, Paper, PrintBtn } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading } from "../../components/States.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { groupBy, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { referenceOf } from "../../lib/reference.ts";
import { inFours } from "../../sepa/index.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { cents, day, lettersPosted } from "../../staff/ports/money.ts";
import { hasDied } from "../../staff/ports/office.ts";
import { changed, useStaff } from "../../staff/state.ts";
import { readNames, shownRows, type Names, type Shown } from "./Bills.tsx";
import { nameOf, useRows } from "./parts.tsx";

export function LetterPage({ to, on, title, label, children }: { to: Row | undefined; on: string; title: string; label: string; children: ReactNode }) {
  const f = useFormat();
  const club = useStaff((s) => s.club);
  const { locale } = useI18n();
  const place = (row: Row | undefined) => [str(row?.["zip"]), str(row?.["town"])].filter((x) => x !== null).join(" ");
  return (
    <Paper label={label} lang={locale}>
      <p><b><bdi>{str(club["club_name"])}</bdi></b><br /><span className="sm mut">{[str(club["street"]), place(club), str(club["phone"])].filter((x) => x !== null && x !== "").join(" · ")}</span></p>
      <address style={{ fontStyle: "normal", paddingBlock: "46px 40px" }}><bdi>{str(to?.["name"])}</bdi><br />{str(to?.["street"])}<br />{place(to)}</address>
      <p style={{ textAlign: "end" }}>{f.date(on)}</p>
      <h2>{title}</h2>
      <div className="col" style={{ paddingTop: 18 }}>{children}</div>
    </Paper>
  );
}
/** Where a transfer goes: the club's own account, from its settings. */
export function PayTo({ bill }: { bill: Row }) {
  const { t } = useI18n();
  const club = useStaff((s) => s.club);
  const iban = str(club["creditor_iban"]);
  return (
    <p>
      {t("mo.letter.to", { who: str(club["creditor_name"]) ?? str(club["club_name"]) ?? "" })}<br />
      {iban === null ? t("mo.letter.askIban") : <span className="m">{inFours(iban)}</span>}<br />
      {t("mo.letter.ref", { n: referenceOf(bill) })}
    </p>
  );
}
/** The letters about bills that are in no run's own page: with an earlier day in them, or a sum that changed. */
export function LettersOf({ port, bills, onClose }: { port: StaffPort; bills: readonly Row[]; onClose: () => void }) {
  const read = useRows(async () => {
    const [dues, names, mandates] = await Promise.all([port.rows("dues", { where: [{ column: "bill_id", op: "in", value: bills.map((b) => b["id"]) }] }), readNames(port), port.rows("mandates")]);
    return { shown: shownRows(bills, groupBy(dues, "bill_id"), names), names, last4: new Map(mandates.map((m) => [String(m["id"]), str(m["last4"]) ?? "–"])) };
  }, [port, bills]);
  return read.status !== "ready" ? <Loading /> : <BillLetters port={port} bills={read.value.shown} names={read.value.names} last4={read.value.last4} on={today(port)} onClose={onClose} />;
}
export function BillLetters({ port, bills: all, names, last4, on, onClose }: { port: StaffPort; bills: readonly Shown[]; names: Names; last4: ReadonlyMap<string, string>; on: string; onClose: () => void }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const bills = all.filter((b) => !hasDied(names.people.get(b.payer)));
  const wait = bills.flatMap((b) => (day(b.row!["posted_on"]) === null || day(b.row!["posted_on"])! < (day(b.row!["noticed_on"]) ?? "") ? [b.row!] : []));
  // A letter to somebody who has died helps nobody: it is not printed, and named.
  const dead = [...new Set(all.filter((b) => hasDied(names.people.get(b.payer))).map((b) => nameOf(names.people, b.payer)))];
  const last = bills.map((b) => day(b.row!["posted_on"]) ?? "").sort().at(-1) ?? "";
  // A payer is debited only once their letter is on its way.
  const posted = () => void saving.run(async () => { await lettersPosted(port, wait, on); changed(); });
  const club = useStaff((s) => s.club);
  return (
    <div className="mo-print col" style={{ gap: 24 }}>
      <div className="row wrap no-print"><PrintBtn kind="main">{t("mo.letter.print", { n: bills.length })}</PrintBtn>{wait.length === 0 || !port.me().can("dues", "create") ? null : <Btn icon="mail-check" busy={saving.busy} onClick={posted}>{t("mo.letter.posted")}</Btn>}<Btn onClick={onClose}>{t("mo.letter.back")}</Btn></div>
      <div className="no-print">{wait.length > 0 || last === "" ? null : <p role="status">{t("mo.letter.postedOn", { d: f.day(last) })}</p>}{dead.length === 0 ? null : <p className="row" style={{ gap: 9 }}><Icon name="info" size={21} /><span>{t("mo.letter.died", { who: list(dead) })}</span></p>}<Failed saving={saving} onRetry={posted} /></div>
      {bills.map((b) => {
        const row = b.row!;
        const due = f.dayYear(day(row["due_on"])!);
        const account = last4.get(String(row["mandate_id"]));
        const sum = f.money(cents(row["balance"]) / 100);
        return (
          <LetterPage key={b.key} to={names.people.get(b.payer)} on={on} label={t("mo.letter.of", { who: nameOf(names.people, b.payer) })} title={t(b.way === "debit" ? "mo.letter.debitTitle" : "mo.letter.transferTitle", { n: String(row["number_seq"]), m: sum, d: due })}>
            <p>{t("mo.letter.dear", { who: nameOf(names.people, b.payer) })}</p>
            <p>{b.way === "debit" ? t("mo.letter.debit", { m: sum, d: due, last: account ?? "–", id: str(club["creditor_id"]) ?? "–" }) : t("mo.letter.transfer", { m: sum, d: due })}</p>
            <BillLines total={b.total / 100} lines={b.lines.map((l) => ({ key: l.key, text: l.text, amount: l.cents / 100 }))} />
            {b.way === "debit" ? null : <PayTo bill={row} />}
            <p>{t("mo.letter.wrong")}</p>
            <p>{t("mo.letter.bye", { club: str(club["club_name"]) ?? "" })}</p>
          </LetterPage>
        );
      })}
    </div>
  );
}
