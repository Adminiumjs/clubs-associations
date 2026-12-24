/** Joining, in three steps and a page that says what comes next. Each step has an address, so a browser's own "back" works. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { Loading, NotRead } from "../../components/States.tsx";
import { MemberPage } from "../../components/MemberPage.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { today } from "../../data/public/people.ts";
import { whoFaults } from "../../data/public/join.ts";
import { goCustomer } from "../../state/customer.ts";
import { useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { JoinDepartments } from "./JoinDepartments.tsx";
import { JoinPay } from "./JoinPay.tsx";
import { JoinSent } from "./JoinSent.tsx";
import { JoinWho } from "./JoinWho.tsx";
import { joinForm, pricesOf } from "./joinState.ts";
import { Steps } from "./parts.tsx";

export default function Join({ port, rest }: MemberProps) {
  const { t } = useI18n();
  const { draft, sent } = useStore(joinForm, (s) => s);
  const read = useAsync(() => pricesOf(port), [port]);
  if (rest === "sent" && sent !== null) return <JoinSent port={port} sent={sent} />;
  const step = rest === "2" ? 2 : rest === "3" ? 3 : 1;
  // An address that was opened without the steps before it begins at the first. Only the parent's yes may be given later on.
  const ready = Object.keys(whoFaults(draft, today(port))).every((at) => at === "promise");
  if (step === 1 || !ready) return <JoinWho port={port} />;
  if (read.status !== "ready")
    return (
      <MemberPage title={t(step === 2 ? "mb.join.depts" : "mb.join.pay")} onBack={() => goCustomer("join", step === 2 ? null : "2")}>
        <Steps now={step} of={3} />
        {read.status === "loading" ? <Loading /> : <NotRead error={read.error} onRetry={read.reload} />}
      </MemberPage>
    );
  return step === 2 ? <JoinDepartments port={port} prices={read.value} /> : <JoinPay port={port} prices={read.value} />;
}
