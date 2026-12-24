/**
 * To the payment provider and back. Its page is another website. How things stand is asked at Adminium: a page that comes
 * back says nothing about money by itself.
 */
import { useEffect, useRef, useState } from "react";

import { Say } from "../../components/ui.tsx";
import { Failed } from "../../components/saving.tsx";
import { payingOf, type BillDoor, type Paying } from "../../data/public/owe.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { pack } from "../../lib/pieces.tsx";
import { useSigned } from "./parts.tsx";

const ASK_EVERY = 4_000;
export interface PayingOf {
  /** Whether this club takes cards and PayPal at all; null until it is known. */
  can: boolean | null;
  now: Paying;
  pay: () => void;
  saving: ReturnType<typeof useSigned>;
}
export function usePaying(port: PublicPort, door: BillDoor, id: string | null, onMoved: () => void): PayingOf {
  const saving = useSigned();
  const [can, setCan] = useState<boolean | null>(null);
  const [now, setNow] = useState<Paying>("none");
  const moved = useRef(onMoved);
  moved.current = onMoved;
  useEffect(() => {
    let live = true;
    void port.canPay().then((yes) => live && setCan(yes), () => live && setCan(false));
    return () => {
      live = false;
    };
  }, [port]);
  useEffect(() => {
    if (id === null) return undefined;
    let live = true;
    let was: Paying | null = null;
    const look = () => {
      if (document.visibilityState === "hidden") return;
      void payingOf(port, door, id).then((next) => {
        if (!live) return;
        setNow(next);
        // The money is in: the row says so, and is read again.
        if (next === "paid" && was !== "paid") moved.current();
        was = next;
      });
    };
    look();
    // Only a payment on its way is watched.
    const timer = setInterval(() => (was === "confirming" || was === "open" ? look() : undefined), ASK_EVERY);
    window.addEventListener("focus", look);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", look);
    };
  }, [port, door, id]);
  const pay = () =>
    void saving.run(async () => {
      if (id === null) return;
      const url = await port.pay(door, id);
      if (url === "") return moved.current();
      pack();
      window.location.assign(url);
    });
  return { can, now, pay, saving };
}
/** What there is to say about a payment: on its way, or not finished. */
export function PayingSays({ of }: { of: PayingOf }) {
  const { t } = useI18n();
  return (
    <>
      {of.now === "confirming" ? <Say tone="info" icon="hourglass" title={t("mb.pay.onItsWay")}>{t("mb.pay.onItsWaySub")}</Say> : null}
      {of.now === "failed" || of.now === "expired" ? <Say tone="warn" icon="circle-x" title={t("mb.pay.notDone")}>{t("mb.pay.notDoneSub")}</Say> : null}
      <Failed saving={of.saving} onRetry={of.pay}>{t("mb.pay.away")}</Failed>
    </>
  );
}
