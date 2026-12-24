/** The application is in: its number where there is one, and what comes next. */
import { MemberPage } from "../../components/MemberPage.tsx";
import { Shirt } from "../../components/club.tsx";
import { Btn } from "../../components/ui.tsx";
import type { PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goHome } from "./SignIn.tsx";
import { reset, type Sent } from "./joinState.ts";
import { Heading, Sect, useNames, Why } from "./parts.tsx";

export function JoinSent({ sent }: { port: PublicPort; sent: Sent }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const names = useNames();
  const who = <b><bdi>{names(sent.names)}</bdi></b>;
  const steps = [
    t("mb.next.reads"),
    sent.parent === null ? t("mb.next.mail") : t("mb.next.mailParent", { name: sent.parent }),
    sent.debit === null ? t("mb.next.from", { d: f.day(sent.from) }) : t("mb.next.fromDebit", { d: f.day(sent.from), e: f.day(sent.debit) }),
  ];
  return (
    <MemberPage title={sent.no === null ? t("mb.sent.title") : <Heading>{t("mb.sent.title")}</Heading>}>
      {sent.no === null ? null : <Shirt name={t("mb.sent.yours")} no={`A-${sent.no}`} size={104} />}
      <p className="mb-lead">{rich("mb.sent.for", { k: who })}</p>
      <Sect title={t("mb.next.title")}>
        <ol className="rows">{steps.map((x, i) => <li key={x} className="row" style={{ alignItems: "flex-start", gap: 14 }}><b className="hd" style={{ flex: "0 0 22px" }} aria-hidden="true">{i + 1}</b><span>{x}</span></li>)}</ol>
      </Sect>
      <Why icon="mail">{rich("mb.sent.copy", { m: <b><bdi dir="ltr">{sent.mail}</bdi></b> })}</Why>
      <p className="mut">{t("mb.sent.again")}</p>
      <div><Btn onClick={() => { reset(); goHome(); }}>{t("mb.sent.back")}</Btn></div>
    </MemberPage>
  );
}
