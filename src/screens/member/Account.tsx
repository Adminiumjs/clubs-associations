/** "Me": the account the fees come from, where letters go, how somebody signs in, and what is theirs to take along. */
import { useState, type ReactNode } from "react";

import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Account as AccountLine } from "../../components/club.tsx";
import { Failed } from "../../components/saving.tsx";
import { Btn, Icon, Say, TextField, Tick } from "../../components/ui.tsx";
import { accountFaults, earliestDebit, isOpen, readOwing, useAccount as takeAccount, type AccountFault, type NewAccount, type Owing } from "../../data/public/owe.ts";
import { takeAlong } from "../../data/public/my-data.ts";
import { clubMail, dayOf, today, type Family } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { dueAfterNotice, mandateLapsesOn } from "../../sepa/days.ts";
import { customer, goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { CodeField, useProved } from "./Links.tsx";
import { LinkTo, lookAtFirstFault, Opens, Read, Ref, Sample, Sect, Signed, useSigned, Wrong } from "./parts.tsx";

export default function Account({ port }: MemberProps) {
  const { t } = useI18n();
  return <Signed port={port} title={t("mb.me.title")}>{(family, reload) => <Mine port={port} family={family} again={reload} />}</Signed>;
}
/** What stood here before the change, said once more after it. */
interface Changed { old: Row | null; bills: { id: string; what: string; amount: number; was: string; now: string }[] }

function Mine({ port, family, again }: { port: PublicPort; family: Family; again: () => void }) {
  const { t } = useI18n();
  const read = useAsync(() => readOwing(port), [port]);
  const [changed, setChanged] = useState<Changed | null>(null);
  return (
    <MemberPage title={t("mb.me.title")}>
      <Read of={read}>
        {(owing) => (
          <div className="mb-two half">
            <div className="mb-col">
              {changed === null ? null : <Noted changed={changed} />}
              <InFile owing={owing} changed={changed !== null} />
              <Now port={port} owing={owing} old={changed?.old ?? null} />
              {changed === null ? <NewOne port={port} family={family} owing={owing} onDone={(what) => { setChanged(what); read.reload(); again(); }} /> : <div><Btn onClick={() => setChanged(null)}>{t("mb.me.another")}</Btn></div>}
            </div>
            <div className="mb-col">
              <Address port={port} me={family.me} onDone={again} />
              {port.has("hours") && str(family.me["email"]) !== null ? <Helping port={port} me={family.me} onDone={again} /> : null}
              <SignsIn port={port} />
              <Rare port={port} leaves={family.people.length > 0} />
            </div>
          </div>
        )}
      </Read>
    </MemberPage>
  );
}
function Now({ port, owing, old }: { port: PublicPort; owing: Owing; old: Row | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const m = owing.mandate;
  const signed = dayOf(m?.["signed_on"]);
  // Three years after the last debit; from the signature where there was none yet. A day that is over says nothing.
  const lapses = dayOf(m?.["lapses_on"]) ?? (signed === null ? null : mandateLapsesOn(signed));
  return (
    <Sect title={t("mb.me.from")}>
      <div style={{ paddingTop: 14 }}>
        <AccountLine last={m?.["last4"]}>
          {m === null ? t("mb.me.fromNone") : <>{t("mb.owe.mandate")} <Ref>{str(m["reference"]) ?? ""}</Ref>{signed === null ? null : <><br />{t("mb.me.since", { d: f.date(signed) })}</>}</>}
        </AccountLine>
        {lapses === null || lapses <= today(port) ? null : <p className="sm mut" style={{ paddingTop: 10 }}>{t("mb.me.lapses", { d: f.date(lapses) })}</p>}
        {old === null ? null : <p className="sm mut" style={{ paddingTop: 10 }}>{rich("mb.me.until", { a: <bdi dir="ltr">… {str(old["last4"]) ?? ""}</bdi>, r: <Ref>{str(old["reference"]) ?? ""}</Ref> })}</p>}
      </div>
    </Sect>
  );
}
function InFile({ owing, changed }: { owing: Owing; changed: boolean }) {
  const { t, gap } = useI18n();
  const f = useFormat();
  const there = owing.bills.filter((b) => b.standing === "in_file");
  if (there.length === 0) return null;
  return <Say tone="warn" icon="lock" title={t(changed ? "mb.me.inFile" : "mb.me.inFileNow")}>{there.map((b) => t("mb.me.inFileSub", { m: f.money(b.open), d: f.day(b.due) })).join(gap)}</Say>;
}
/** After the press: when the next money is taken, since a bank wants notice of a new account. */
function Noted({ changed }: { changed: Changed }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [one] = changed.bills;
  return (
    <section className="col">
      <div className="rule mb-done" role="status"><Icon name="check" size={28} /><h2 style={{ fontSize: 26 }}>{t("mb.me.noted")}</h2></div>
      {changed.bills.length === 1 && one !== undefined ? (
        <p className="mb-lead">{one.now === one.was ? rich("mb.me.sameDay", { m: f.money(one.amount), a: <b>{f.day(one.now)}</b> }) : rich("mb.me.later", { m: f.money(one.amount), a: <b>{f.day(one.now)}</b>, b: f.day(one.was) })}</p>
      ) : changed.bills.length > 1 ? (
        <>
          <dl className="mb-dl rule">{changed.bills.map((b) => <div key={b.id}><dt><b>{b.what}</b><br /><span className="mut">{t("mb.me.about", { d: f.day(b.now) })}</span></dt><dd>{f.money(b.amount)}</dd></div>)}</dl>
          <p>{t("mb.me.allNew")}</p>
        </>
      ) : null}
      <p>{t("mb.me.notice")}</p>
    </section>
  );
}
function NewOne({ port, family, owing, onDone }: { port: PublicPort; family: Family; owing: Owing; onDone: (what: Changed) => void }) {
  const { t } = useI18n();
  const me = str(family.me["name"]) ?? "";
  const [a, setA] = useState<NewAccount>({ iban: "", holder: me, tick: false });
  const [tried, setTried] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const saving = useSigned();
  const day = today(port);
  const faults = tried ? accountFaults(a) : [];
  const bad = faults.find((x): x is Extract<AccountFault, `iban.${string}`> => x.startsWith("iban."));
  const type = (patch: Partial<NewAccount>) => {
    setA((x) => ({ ...x, ...patch }));
    setMade(null);
  };
  const use = () => {
    setTried(true);
    if (accountFaults(a).length > 0) return lookAtFirstFault();
    void saving.run(async () => {
      await takeAccount(port, String(family.me["id"]), a, made, setMade);
      const earliest = Math.max(num(owing.club["first_after_days"]) ?? 0, 0) > 0 ? dueAfterNotice(day, num(owing.club["first_after_days"])!) : earliestDebit(day);
      const open = owing.bills.filter((b) => isOpen(b) && b.standing !== "in_file" && b.row["way"] === "debit");
      onDone({ old: owing.mandate, bills: open.map((b) => ({ id: b.id, what: t("mb.bill.no", { n: str(b.row["number_seq"]) ?? "" }), amount: b.open, was: b.due, now: b.due >= earliest ? b.due : earliest })) });
    });
  };
  return (
    <Sect title={t("mb.me.new")}>
      <form className="mb-form" noValidate onSubmit={(e) => { e.preventDefault(); use(); }}>
        <TextField label={t("mb.iban")} mono autoComplete="off" autoCapitalize="characters" spellCheck={false} value={a.iban} onChange={(e) => type({ iban: e.target.value })} error={bad === undefined ? undefined : t(bad === "iban.country" ? "mb.me.abroad" : (`mb.fault.${bad}` as MessageKey))} />
        <TextField label={t("mb.holder")} autoComplete="off" value={a.holder} onChange={(e) => type({ holder: e.target.value, tick: false })} error={faults.includes("holder") ? t("mb.fault.missing") : undefined} hint={a.holder.trim() !== "" && a.holder.trim().toLowerCase() !== me.toLowerCase() ? t("mb.holderOther", { name: a.holder.trim() }) : undefined} />
        <div className={faults.includes("tick") ? "mb-bad" : undefined}>
          <Tick on={a.tick} onChange={(tick) => type({ tick })} label={t("mb.mandate")} />
          <Sample />
          {faults.includes("tick") ? <Wrong>{t("mb.fault.mandate")}</Wrong> : null}
        </div>
        <Failed saving={saving} onRetry={use} />
        <Btn kind="main" size="big" wide type="submit" busy={saving.busy}>{t("mb.me.use")}</Btn>
      </form>
    </Sect>
  );
}
const FIELDS = [["street", "mb.street", "street-address"], ["zip", "mb.zip", "postal-code"], ["town", "mb.town", "address-level2"], ["phone", "mb.phone", "tel"]] as const;
type Where = Record<(typeof FIELDS)[number][0], string>;
function Address({ port, me, onDone }: { port: PublicPort; me: Row; onDone: () => void }) {
  const { t } = useI18n();
  const saving = useSigned();
  const now = (): Where => ({ street: str(me["street"]) ?? "", zip: str(me["zip"]) ?? "", town: str(me["town"]) ?? "", phone: str(me["phone"]) ?? "" });
  const [typed, setTyped] = useState<Where | null>(null);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);
  const lacks = (field: keyof Where) => tried && field !== "phone" && typed?.[field].trim() === "";
  const save = () => {
    setTried(true);
    if (typed === null || [typed.street, typed.zip, typed.town].some((x) => x.trim() === "")) return lookAtFirstFault();
    void saving.run(async () => {
      await port.change("me", String(me["id"]), { street: typed.street.trim(), zip: typed.zip.trim(), town: typed.town.trim(), phone: typed.phone.trim() === "" ? null : typed.phone.trim() });
      setTyped(null);
      setSaved(true);
      onDone();
    });
  };
  const input = ([field, label, auto]: (typeof FIELDS)[number]) => <TextField key={field} label={t(label)} autoComplete={auto} type={field === "phone" ? "tel" : "text"} value={typed![field]} onChange={(e) => setTyped({ ...typed!, [field]: e.target.value })} error={lacks(field) ? t("mb.fault.missing") : undefined} />;
  const at = now();
  return (
    <Sect title={t("mb.me.letters")}>
      {typed === null ? (
        <div className="col" style={{ paddingTop: 12 }}>
          <p><b><bdi>{str(me["name"]) ?? ""}</bdi></b><br /><bdi>{at.street === "" ? t("mb.me.noAddress") : at.street}</bdi><br /><bdi>{`${at.zip} ${at.town}`.trim()}</bdi>{at.phone === "" ? null : <><br /><bdi dir="ltr">{at.phone}</bdi></>}</p>
          {saved ? <p className="mb-why" role="status"><Icon name="check" size={22} /><span>{t("mb.me.addressSaved")}</span></p> : null}
          <div><Btn onClick={() => { setTyped(now()); setTried(false); setSaved(false); }}>{t("mb.me.changeAddress")}</Btn></div>
        </div>
      ) : (
        <form className="mb-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          {input(FIELDS[0])}
          <div className="mb-pair zip">{input(FIELDS[1])}{input(FIELDS[2])}</div>
          {input(FIELDS[3])}
          <Failed saving={saving} onRetry={save} />
          <div className="row wrap" style={{ gap: 10 }}><Btn kind="main" type="submit" busy={saving.busy}>{t("mb.me.saveAddress")}</Btn><Btn onClick={() => setTyped(null)}>{t("common.cancel")}</Btn></div>
        </form>
      )}
    </Sect>
  );
}
/** A mail that asks for help needs a yes, and in the EU a press in a mail of its own; a no holds at once. */
function Helping({ port, me, onDone }: { port: PublicPort; me: Row; onDone: () => void }) {
  const { t } = useI18n();
  const saving = useSigned();
  const [waits, setWaits] = useState(false);
  const on = yes(me["help_ok"]);
  const say = (help: boolean) =>
    void saving.run(async () => {
      const now = await port.change("me", String(me["id"]), { help_ok: help });
      setWaits(help && !yes(now["help_ok"]));
      onDone();
    });
  return (
    <Sect title={t("mb.me.help")}>
      <div className="col" style={{ paddingTop: 12 }}>
        <p>{t(on ? "mb.me.helpOn" : "mb.me.helpAsk")}</p>
        {waits && !on ? <p className="mb-why" role="status"><Icon name="mail" size={22} /><span>{t("mb.me.helpMail")}</span></p> : <div><Btn busy={saving.busy} onClick={() => say(!on)}>{t(on ? "mb.me.helpNo" : "mb.me.helpYes")}</Btn></div>}
        <Failed saving={saving} />
      </div>
    </Sect>
  );
}
function SignsIn({ port }: { port: PublicPort }) {
  const { t } = useI18n();
  const mail = clubMail(port);
  return (
    <Sect title={t("mb.me.signIn")}>
      <div className="col" style={{ paddingTop: 12 }}>
        <p>{t("mb.me.signInSub")}</p>
        {mail === null ? null : <div><a className="btn" href={`mailto:${mail}?subject=${encodeURIComponent(t("mb.me.askSubject"))}`}><Icon name="mail" /><span>{t("mb.me.ask")}</span></a></div>}
      </div>
    </Sect>
  );
}
function Rare({ port, leaves }: { port: PublicPort; leaves: boolean }) {
  const { t } = useI18n();
  const saving = useSigned();
  const out = () =>
    void saving.run(async () => {
      await port.signOut();
      customer.set({});
      goCustomer("home");
    });
  // The whole of it is given out only with a code typed a short while ago: a phone left lying open does not hand it to the next.
  const data = useProved(port, () => undefined);
  const take = () =>
    data.run(async () => {
      const mine = await takeAlong(port);
      const file = URL.createObjectURL(mine.file);
      const a = document.createElement("a");
      a.href = file;
      a.download = mine.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(file), 60_000);
    });
  const rows: ReactNode[] = [
    ...(leaves ? [<LinkTo key="leave" icon="log-out" view="leave">{t("mb.home.leave")}</LinkTo>] : []),
    <Opens key="data" icon="download" onPress={take}>{t("mb.me.data")}</Opens>,
    <Opens key="out" icon="lock" onPress={out}>{t("mb.me.out")}</Opens>,
  ];
  return <section><ul className="rule rows mb-links">{rows.map((row, i) => <li key={i}>{row}</li>)}</ul><CodeField of={data} /><Failed saving={data.saving} /><Failed saving={saving} /></section>;
}
