/** For whoever has no mail address: the same words as the mail, on paper, one page each, printed by the browser. */
import type { ReactNode } from "react";

import { BillLines, Paper, PrintBtn } from "../../components/club.tsx";
import { Btn } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { referenceOf } from "../../lib/reference.ts";
import { inFours } from "../../sepa/index.ts";
import { cents, day } from "../../staff/ports/money.ts";
import { useStaff } from "../../staff/state.ts";
import type { Names, Shown } from "./Bills.tsx";
import { nameOf } from "./parts.tsx";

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
export function BillLetters({ bills, names, last4, on, onClose }: { bills: readonly Shown[]; names: Names; last4: ReadonlyMap<string, string>; on: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const club = useStaff((s) => s.club);
  return (
    <div className="mo-print col" style={{ gap: 24 }}>
      <div className="row wrap no-print"><PrintBtn kind="main">{t("mo.letter.print", { n: bills.length })}</PrintBtn><Btn onClick={onClose}>{t("mo.letter.back")}</Btn></div>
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
