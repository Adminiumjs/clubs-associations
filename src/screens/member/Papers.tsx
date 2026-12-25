/** What the club has on paper about somebody: proofs and until when they hold, gifts, and the receipts for them. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { StateChip, Sum } from "../../components/club.tsx";
import { Icon } from "../../components/ui.tsx";
import { dayOf, keyOf, today, type Family } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { groupBy, str, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Read, Sect, Signed, WriteTo } from "./parts.tsx";

const back = () => goCustomer("home");
async function readPapers(port: PublicPort, family: Family) {
  const gifts = port.has("gifts");
  const [proofs, given, receipts, lines] = await Promise.all([
    Promise.all(family.people.map(async (who) => ({ who, rows: await port.rows("proofs", { child: who.child }) }))),
    gifts ? port.rows("gifts") : [], gifts ? port.rows("receipts") : [], gifts ? port.rows("receipt_lines") : [],
  ]);
  const latest = (rows: Row[], column: string) => [...rows].sort((a, b) => String(b[column] ?? "").localeCompare(String(a[column] ?? "")));
  return { proofs: proofs.filter((p) => p.rows.length > 0), gifts: latest(given, "day"), receipts: latest(receipts, "issued_on"), lines: groupBy(lines, "receipt_id") };
}
export default function Papers({ port }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("mb.home.papers")} back={back}>{(family) => <Mine port={port} family={family} />}</Signed>;
}
function Mine({ port, family }: { port: PublicPort; family: Family }) {
  const { t, rich, colon } = useI18n();
  const f = useFormat();
  const read = useAsync(() => readPapers(port, family), [port, family]);
  const day = today(port);
  const proof = (p: Row) => {
    const until = dayOf(p["valid_until"]);
    const over = until !== null && until < day;
    return (
      <li key={String(p["id"])} className="row">
        <Icon name="file-text" size={22} />
        <span className="grow"><b>{t(`mb.proof.${String(p["what"])}` as MessageKey)}</b><br /><span className={over ? "bad" : "mut"}>{until === null ? t("mb.papers.always") : t(over ? "mb.papers.ended" : "mb.papers.until", { d: f.date(until) })}</span></span>
      </li>
    );
  };
  return (
    <MemberPage title={t("mb.home.papers")} onBack={back}>
      <Read of={read}>
        {({ proofs, gifts, receipts, lines }) => (
          <>
            {proofs.length === 0 ? <Sect title={t("mb.papers.proofs")}><p style={{ paddingTop: 12 }}>{t("mb.papers.noProofs")}</p></Sect> : proofs.map((p) => <Sect key={keyOf(p.who)} title={t("mb.papers.proofsOf", { name: p.who.first })}><ul className="rows">{p.rows.map(proof)}</ul></Sect>)}
            <p>{rich("mb.papers.send", { m: <WriteTo port={port} /> })}</p>
            {receipts.length === 0 ? null : (
              <Sect title={t("mb.papers.receipts")}>
                <ul className="rows">
                  {receipts.map((r) => (
                    <li key={String(r["id"])} className="col" style={{ gap: 4 }}>
                      <div className="row wrap" style={{ gap: "4px 12px" }}><span className="grow"><b>{t("mb.papers.receipt", { n: str(r["number_seq"]) ?? "" })}</b><br /><span className="mut">{dayOf(r["issued_on"]) === null ? null : f.date(dayOf(r["issued_on"])!)}</span></span><Sum of={r["total"]} /><StateChip of="receipts" state={r["state"]} /></div>
                      {(lines.get(String(r["id"])) ?? []).length < 2 ? null : <p className="sm mut">{(lines.get(String(r["id"])) ?? []).map((l) => `${f.day(dayOf(l["day"])!)}${colon}${f.money(Number(l["amount"]))}`).join(" · ")}</p>}
                    </li>
                  ))}
                </ul>
                <p className="sm mut">{t("mb.papers.receiptsSub")}</p>
              </Sect>
            )}
            {gifts.length === 0 ? null : (
              <Sect title={t("mb.papers.gifts")}>
                <ul className="rows">{gifts.map((g) => <li key={String(g["id"])} className="row"><span className="grow"><b><bdi>{str(g["purpose"]) ?? t("mb.papers.gift")}</bdi></b><br /><span className="mut">{f.date(dayOf(g["day"])!)}</span></span><Sum of={g["amount"]} />{g["state"] === "returned" ? <StateChip of="gifts" state="returned" /> : null}</li>)}</ul>
              </Sect>
            )}
          </>
        )}
      </Read>
    </MemberPage>
  );
}
