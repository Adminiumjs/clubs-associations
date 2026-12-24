/**
 * Signing in without the link at hand: a mail with a link and six digits, to the address the club knows. The page never says
 * whether it knows one. After half an hour it asks again, with the address still there until the tab closes.
 */
import { useState } from "react";

import { MemberPage } from "../../components/MemberPage.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Next } from "../../components/club.tsx";
import { Btn, Say, TextField } from "../../components/ui.tsx";
import { isMail } from "../../data/public/join.ts";
import { clubName } from "../../data/public/people.ts";
import { isRefusal, isTooOften, type PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { carry } from "../../lib/pieces.tsx";
import { goCustomer } from "../../state/customer.ts";
import { createStore, useStore } from "../../state/store.ts";
import { LinkTo } from "./parts.tsx";

const asked = createStore<{ email: string; sent: boolean }>({ email: "", sent: false });
carry<{ email: string; sent: boolean }>("member-sign-in", () => (asked.get().email === "" ? undefined : asked.get()), (kept) => asked.set(kept));

/** `over`: somebody was signed in for half an hour. */
export function SignIn({ port, over = false, onDone }: { port: PublicPort; over?: boolean; onDone: () => void }) {
  const { t, locale, rich } = useI18n();
  const { email, sent } = useStore(asked, (s) => s);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState<"mail" | "code" | null>(null);
  const saving = useSaving();
  const digits = code.replace(/\s/g, "");
  const send = () => {
    if (!isMail(email)) return setWrong("mail");
    setWrong(null);
    void saving.run(async () => {
      await port.sendLink(email.trim(), locale);
      asked.set({ sent: true });
      setCode("");
    });
  };
  const enter = () => {
    if (!/^\d{6}$/.test(digits)) return setWrong("code");
    setWrong(null);
    void saving.run(async () => {
      const ok = await port.enterCode(email.trim(), digits).catch((error: unknown) => {
        if (isRefusal(error) && error.status < 500 && error.status !== 429) return false;
        throw error;
      });
      if (!ok) return setWrong("code");
      asked.set({ sent: false });
      onDone();
    });
  };
  const said = isTooOften(saving.error) ? t("mb.sign.often") : isRefusal(saving.error) && saving.error.status === 503 ? t("mb.sign.away") : undefined;
  return (
    <MemberPage title={t(sent ? "mb.sign.look" : "mb.sign.title")}>
      {sent ? (
        <>
          <p>{rich("mb.sign.sent", { a: <b><bdi dir="ltr">{email.trim()}</bdi></b> })}</p>
          <form className="mb-col" noValidate onSubmit={(e) => { e.preventDefault(); enter(); }}>
            <div className="mb-code"><TextField label={t("mb.sign.code")} mono inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} error={wrong === "code" ? t("mb.sign.codeWrong") : undefined} /></div>
            <Failed saving={saving} onRetry={enter}>{said}</Failed>
            <Next slim busy={saving.busy} onPress={enter}>{t("mb.sign.enter")}</Next>
            <Btn onClick={() => { asked.set({ sent: false }); setWrong(null); saving.clear(); }}>{t("mb.sign.again")}</Btn>
          </form>
          <p className="sm mut">{t("mb.sign.none")}</p>
        </>
      ) : (
        <>
          {over ? <Say tone="info" icon="clock-alert" title={t("mb.sign.over")}>{t("mb.sign.overSub")}</Say> : null}
          <form className="mb-col" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
            <p>{t("mb.sign.sub", { club: clubName(port) })}</p>
            <TextField label={t("mb.mail")} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => asked.set({ email: e.target.value })} error={wrong === "mail" ? t("mb.fault.mail") : undefined} />
            <Failed saving={saving} onRetry={send}>{said}</Failed>
            <Next slim icon="mail" busy={saving.busy} onPress={send}>{t("mb.sign.send")}</Next>
          </form>
          {over ? null : <section><ul className="rule rows"><li style={{ padding: 0 }}><LinkTo icon="user-plus" view="join">{t("mb.sign.join", { club: clubName(port) })}</LinkTo></li></ul></section>}
        </>
      )}
    </MemberPage>
  );
}
export const goHome = (): void => goCustomer("home");
