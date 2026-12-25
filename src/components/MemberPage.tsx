/** A page of the members' side: its heading, an arrow back where there is one, and its own words below. */
import { useEffect, useRef, type ReactNode } from "react";

import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { isOwnScreen } from "../skin/kit.tsx";
import { useCustomer } from "../state/customer.ts";
import { Empty, IconBtn } from "./ui.tsx";

/** The page somebody lands on takes no focus; the ones they go on to do, where the link they pressed is gone. */
let landed: string | null = null;
let placed: string | null = null;
export function MemberPage({ title, onBack, children }: { title: ReactNode; onBack?: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const { view, rest } = useCustomer((s) => s);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const here = `${view}/${rest ?? ""}`;
    if (landed !== null && (landed !== here || placed === here) && document.activeElement === document.body) {
      head.current?.focus();
      placed = here;
    }
    landed = here;
  }, [view, rest]);
  return (
    <main id="main" className="m-main" tabIndex={-1} {...(isOwnScreen(view) ? { "data-kit-rules-main": "" } : {})}>
      <header className="m-head">
        {onBack === undefined ? null : <IconBtn icon="arrow-left" size={24} quiet label={t("common.back")} onClick={onBack} />}
        <h1 ref={head} tabIndex={-1}>{title}</h1>
      </header>
      {children}
    </main>
  );
}
/** What stands on a page until it is built. */
export function UnbuiltPage({ title }: { title: MessageKey }) {
  const { t } = useI18n();
  return <MemberPage title={t(title)}><Empty>{t("common.notYet")}</Empty></MemberPage>;
}
