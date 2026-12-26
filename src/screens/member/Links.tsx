/** The links between a parent and a child: a parent says "that's me", the office looks, and a child of age decides anew. */
import { useState } from "react";

import { Failed } from "../../components/saving.tsx";
import { Btn, Say, TextField } from "../../components/ui.tsx";
import { checkDays } from "../../data/public/people.ts";
import { asksForCode, isRefusal, type FamilyLink, type PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useNames, useSigned } from "./parts.tsx";

/** Does it at once, or after six digits from a mail that was just sent, when the last ones were typed too long ago. */
export function useProved(port: PublicPort, onDone: () => void) {
  const saving = useSigned();
  const [wants, setWants] = useState<{ work: () => Promise<void> } | null>(null);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const ask = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      if (!asksForCode(error)) throw error;
      await port.sendCode();
      setWants({ work });
      return;
    }
    setWants(null);
    onDone();
  };
  const run = (work: () => Promise<void>) => void saving.run(() => ask(work));
  const enter = () => {
    const digits = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) return setWrong(true);
    setWrong(false);
    void saving.run(async () => {
      const right = await port.proveMailbox(digits).catch((error: unknown) => {
        if (isRefusal(error) && error.status < 500 && error.status !== 429 && error.status !== 401) return false;
        throw error;
      });
      if (!right) return setWrong(true);
      await ask(wants!.work);
    });
  };
  return { saving, run, wants: wants !== null, code, setCode, wrong, enter };
}
export function CodeField({ of }: { of: ReturnType<typeof useProved> }) {
  const { t } = useI18n();
  if (!of.wants) return null;
  return (
    <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); of.enter(); }}>
      <p>{t("mb.code.sub")}</p>
      <div className="mb-code"><TextField label={t("mb.sign.code")} mono inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={of.code} onChange={(e) => of.setCode(e.target.value)} error={of.wrong ? t("mb.sign.codeWrong") : undefined} /></div>
      <div><Btn kind="main" type="submit" busy={of.saving.busy}>{t("mb.goOn")}</Btn></div>
    </form>
  );
}
/** Children the club has named this person a parent of, and who can't be seen yet. */
export function WaitingLinks({ port, links, onDone }: { port: PublicPort; links: readonly FamilyLink[]; onDone: () => void }) {
  const { t } = useI18n();
  const names = useNames();
  const proved = useProved(port, onDone);
  const mine = links.filter((l) => !l.proved);
  const theirs = links.filter((l) => l.proved && !l.checked);
  const called = (list: readonly FamilyLink[]) => names(list.map((l) => l.name));
  return (
    <>
      {mine.length === 0 ? null : (
        <section className="col">
          <h2>{t("mb.link.ask", { k: called(mine) })}</h2>
          <p>{t("mb.link.askSub", { n: checkDays(port) })}</p>
          <CodeField of={proved} />
          <Failed saving={proved.saving} />
          {proved.wants ? null : <div><Btn kind="main" busy={proved.saving.busy} onClick={() => proved.run(async () => { for (const l of mine) await port.prove(l.id); })}>{t("mb.link.yes")}</Btn></div>}
        </section>
      )}
      {theirs.length === 0 ? null : <Say tone="n" icon="hourglass" title={t("mb.link.checking", { k: called(theirs) })}>{t("mb.link.checkingSub", { n: checkDays(port) })}</Say>}
    </>
  );
}
/** Somebody of age, and the parents who still see their page: they may go on, or it ends. */
export function ParentLinks({ port, links, onDone }: { port: PublicPort; links: readonly FamilyLink[]; onDone: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const proved = useProved(port, onDone);
  const open = links.filter((l) => !l.ended);
  if (open.length === 0) return <p style={{ paddingTop: 12 }}>{t("mb.parents.none")}</p>;
  return (
    <ul className="rows">
      {open.map((l) => (
        <li key={l.id} className="col">
          <p>{l.endsUnlessAgreed === null ? rich("mb.parents.sees", { name: <b><bdi>{l.name}</bdi></b> }) : rich("mb.parents.until", { name: <b><bdi>{l.name}</bdi></b>, d: <b>{f.date(l.endsUnlessAgreed)}</b> })}</p>
          <div className="row wrap" style={{ gap: 8 }}>
            {l.endsUnlessAgreed === null ? null : <Btn busy={proved.saving.busy} aria-label={t("mb.parents.mayGoOnLabel", { name: l.name })} onClick={() => proved.run(() => port.accept(l.id))}>{t("mb.parents.mayGoOn")}</Btn>}
            <Btn busy={proved.saving.busy} aria-label={t("mb.parents.endLabel", { name: l.name })} onClick={() => proved.run(() => port.end(l.id))}>{t("mb.parents.end")}</Btn>
          </div>
        </li>
      ))}
      {proved.wants || proved.saving.failed ? <li><CodeField of={proved} /><Failed saving={proved.saving} /></li> : null}
    </ul>
  );
}
