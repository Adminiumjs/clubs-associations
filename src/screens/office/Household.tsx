/** Who belongs together, who pays for whom, and how the price comes about. Somebody without a household has this page too, under `p` and their number. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { billState, Dep, Facts, Next, Patch, StateChip } from "../../components/club.tsx";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Choose, Icon, Say, SelectField, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { byId, idOf, str, type Row } from "../../data/rows.ts";
import { ageOn, fromCents, termAt } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { named } from "../../lib/names.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { addHousehold, ageOf, countAgain, holds, intoHousehold, isHere, nameOf, outOfHousehold, payerOf, paysFor, paysForAll, priceByHand, priceOf, signInWith, type AsWhat, type Priced, type Register } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Paying } from "./Paying.tsx";
import { Ask, Deps, FindPerson, Line, Office, Part, PersonSheet, registerOf, saved, To, ToBtn, Trouble } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const euros = (cents: number) => Number(fromCents(cents));
interface Home { all: Register; household: Row | null; people: Row[]; members: Row[]; priced: Priced | null; rules: Row[]; bills: Row[]; term: string }

async function readHome(port: StaffPort, all: Register, rest: string): Promise<Home | null> {
  const alone = rest.startsWith("p") ? rest.slice(1) : null;
  const household = alone === null ? (all.households.get(rest) ?? null) : (all.householdOf.get(alone) ?? null);
  const ids = household === null ? (alone === null ? [] : [alone]) : all.householdPeople.filter((h) => h["household_id"] === household["id"]).map((h) => String(h["person_id"]));
  const people = ids.map((id) => all.people.get(id)).filter((p) => p !== undefined).sort((a, b) => (day(a["born_on"]) ?? "").localeCompare(day(b["born_on"]) ?? ""));
  if (household === null && people.length === 0) return null;
  const members = people.flatMap((p) => all.members.filter((m) => isHere(m) && m["person_id"] === p["id"]));
  const on = today(port);
  const term = termAt("year", on, Number(all.club["year_starts_month"] ?? 1));
  const payers = [...new Set(members.flatMap((m) => payerOf(all, m, on) ?? []))];
  const [priced, rules, bills] = await Promise.all([
    members.length === 0 ? null : priceOf(port, household, members.map((m) => String(m["id"])), term), port.me().can("fee_rules", "read") ? port.rows("fee_rules", { order: "position.asc" }) : [],
    payers.length === 0 || !port.me().can("bills", "read") ? [] : port.rows("bills", { where: [{ column: "payer_id", op: "in", value: payers }, { column: "state", op: "eq", value: "announced" }] }),
  ]);
  // Without a fee sheet there is no price to show, and nought would look like one.
  return { all, household, people, members, priced: rules.length === 0 ? null : priced, rules, bills, term };
}

export default function Household({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => readHome(port, await registerOf(port, version), rest ?? ""), [port, version, rest]));
  const back = () => goStaff("members");
  if (read.status === "loading") return <Office title={t("office.member.household")} onBack={back}><Loading /></Office>;
  if (read.status === "error") return <Office title={t("office.member.household")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  if (read.value === null) return <Office title={t("office.member.household")} onBack={back}><div className="rule col" style={{ paddingTop: 18 }}><p>{t("office.home.nobody")}</p><p><ToBtn view="members">{t("office.list.back")}</ToBtn></p></div></Office>;
  return <One port={port} home={read.value} back={back} />;
}

function One({ port, home, back }: { port: StaffPort; home: Home; back: () => void }) {
  const { t, list, gap, comma } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { all, household, people, members, priced, rules, bills, term } = home;
  const on = today(port);
  const me = port.me();
  // The office keeps the family; the treasurer says who pays and what the household costs, and no more.
  const writes = me.can("household_people", "update");
  const picks = me.can("members", "update");
  const [asks, setAsks] = useState<Row | null>(null);
  const [sheet, setSheet] = useState<"price" | "add" | { person: Row } | { out: Row } | null>(null);
  const first = (p: unknown) => { const row = all.people.get(String(p)); return str(row?.["first_name"]) ?? nameOf(row); };
  const payers = [...new Set(members.flatMap((m) => payerOf(all, m, on) ?? []))];
  const without = members.filter((m) => payerOf(all, m, on) === null);
  const lines = (priced?.lines ?? []).filter((l) => l.kind === "fee");
  const total = lines.reduce((n, l) => n + l.amount, 0);
  const bounced = payers.map((p) => all.people.get(p)).filter((p) => p !== undefined).filter((p) => p["bounced_at"] != null && p["no_mail_since"] == null);
  const addresses = [...new Set(people.flatMap((p) => str(p["street"]) ?? []))];
  const name = household === null ? nameOf(people[0]) : (str(household["name"]) ?? "");
  const byHand = household !== null && idOf(household["price_rule_id"]) !== null && (day(household["price_until"]) ?? "9999") >= on;
  const single = members.length === 1 && payers.length === 1 && payers[0] === String(members[0]!["person_id"]);
  const say = members.length === 0 ? t("office.home.noMember") : single ? t("office.home.single") : `${t(priced === null ? "office.home.memberWord" : "office.home.members", { n: members.length })}${gap}${without.length > 0 ? t("office.home.without", { n: without.length }) : t("office.home.payers", { n: payers.length })}`;
  const bill = (p: string) => bills.filter((b) => idOf(b["payer_id"]) === p).sort((a, b) => String(b["due_on"]).localeCompare(String(a["due_on"])))[0];
  const hands = household !== null && me.can("households", "update") && priced !== null;
  const does = (work: () => Promise<unknown>, words?: ReactNode) => void saving.run(async () => { await work(); saved(words); });
  return (
    <Office
      title={name}
      no={priced === null ? String(members.length) : f.money(euros(total))}
      size={priced === null ? 150 : 104}
      say={say}
      note={priced === null || members.length === 0 ? undefined : <span className="mut">{t("office.home.for", { term })}</span>}
      onBack={back}
      side={<Facts rows={[
        [t("office.home.address"), addresses.length === 0 ? "–" : <bdi key="a">{addresses.join(comma)}</bdi>],
        ...payers.map((p): [ReactNode, ReactNode] => { const b = bill(p); return [payers.length === 1 ? t("office.home.bill") : t("office.home.billOf", { name: first(p) }), b === undefined ? <span key="n" className="mut">{t("office.member.noBill")}</span> : <StateChip key="b" of="bills" state={billState(b, on)} />]; }),
      ]} />}
      act={<>
        {without.length > 0 && picks ? <Next line={t("office.member.noPayer")} onPress={() => setAsks(without[0]!)}>{t("office.member.choosePayer")}</Next> : null}
        {writes ? <Btn wide icon="user-plus" onClick={() => setSheet("add")}>{t("office.home.add")}</Btn> : null}
        {hands ? <><Btn wide onClick={() => setSheet("price")}>{t("office.home.byHand")}</Btn><p className="mut sm">{t("office.home.byHandSub")}</p></> : null}
        {writes ? null : <p className="mut">{t(picks ? "office.home.paysOnly" : "office.home.readOnly")}</p>}
      </>}
    >
      {without.length > 0 ? <Say tone="danger" icon="circle-alert" title={t("office.home.nobodyPays", { name: list(without.map((m) => first(m["person_id"]))) })}>{t("office.home.nobodyPaysSub")}</Say> : null}
      {byHand ? <Say tone="n" icon="pencil" title={t("office.home.hand")} act={me.can("households", "update") ? <Btn busy={saving.busy} onClick={() => does(() => countAgain(port, household), t("office.saved"))}>{t("office.home.endNow")}</Btn> : undefined}>{day(household["price_until"]) === null ? t("office.home.handOpen") : t("office.home.handUntil", { day: f.date(day(household["price_until"])!) })}</Say> : null}
      {bounced.map((p) => <Say key={String(p["id"])} tone="warn" icon="mail-x" title={t("office.home.bounced", { name: nameOf(p), day: f.date(String(p["bounced_at"])) })} act={me.can("people", "update") && writes ? <Btn onClick={() => setSheet({ person: p })}>{t("office.home.newMail")}</Btn> : undefined}>{t("office.home.bouncedSub")}</Say>)}
      <Part title={t("office.home.together")}>
        <table className="tbl o-home" aria-label={t("office.home.together")}>
          <thead><tr><th scope="col">{t("office.col.number")}</th><th scope="col">{t("office.col.name")}</th><th scope="col">{t("office.col.born")}</th><th scope="col">{t("office.col.department")}</th><th scope="col">{t("office.home.paidBy")}</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const m = members.find((x) => x["person_id"] === p["id"]);
              const payer = m === undefined ? null : payerOf(all, m, on);
              const departments = m === undefined ? [] : (all.inDepartments.get(String(m["id"])) ?? []).filter((d) => holds(d, on)).map((d) => all.departments.get(String(d["department_id"]))).filter((d) => d !== undefined);
              return (
                <tr key={String(p["id"])}>
                  <td>{m === undefined ? <span className="mut">–</span> : <Patch no={m["number_seq"]} small />}</td>
                  <td>{m === undefined ? <Btn kind="quiet" onClick={() => setSheet({ person: p })}>{first(p["id"])}</Btn> : <To view="member" rest={String(m["id"])} className="o-link"><b><bdi>{first(p["id"])}</bdi></b></To>}</td>
                  <td>{str(p["birth_year"]) ?? "–"}</td>
                  <td>{m === undefined ? <span className="mut">{t("office.home.notMember")}</span> : <Deps list={departments} />}</td>
                  <td>
                    {m === undefined ? null : payer === null && !picks ? <span className="row bad"><Icon name="circle-alert" size={20} />{t("office.home.nobodyWord")}</span>
                      : picks ? <button type="button" className="btn o-pays" aria-expanded={asks === m} onClick={() => setAsks(asks === m ? null : m)}>{payer === null ? <span className="row bad"><Icon name="circle-alert" size={20} />{t("office.home.nobodyWord")}</span> : <bdi>{nameOf(all.people.get(payer))}</bdi>}<Icon name="chevron-down" size={20} /></button> : <bdi>{nameOf(all.people.get(payer!))}</bdi>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {asks === null ? null : <WhoPays key={String(asks["id"])} port={port} home={home} member={asks} onClose={() => setAsks(null)} />}
      </Part>
      <Trouble saving={saving} />
      {priced === null || lines.length === 0 ? null : (
        <Part title={t("office.home.how")}><Price home={home} payers={payers} first={first} by={byHand ? household : null} /></Part>
      )}
      {priced === null && members.length > 0 ? <p className="mut">{t(me.can("fee_rules", "read") && rules.length === 0 ? "office.home.noFees" : "office.home.noSums")}</p> : null}
      <Paying port={port} payers={payers.map((p) => all.people.get(p)).filter((p) => p !== undefined)} />
      {people.length > 1 && writes && household !== null ? <p className="row wrap">{people.map((p) => <Btn key={String(p["id"])} kind="quiet" onClick={() => setSheet({ out: p })}>{t("office.home.outName", { name: first(p["id"]) })}</Btn>)}</p> : null}
      {sheet === "price" ? <ByHand port={port} household={household!} rules={rules} onClose={() => setSheet(null)} /> : null}
      {sheet === "add" ? <AddSheet port={port} home={home} onClose={() => setSheet(null)} /> : null}
      {sheet !== null && typeof sheet === "object" && "person" in sheet ? <PersonSheet port={port} all={all} person={sheet.person} onClose={() => setSheet(null)} /> : null}
      {sheet !== null && typeof sheet === "object" && "out" in sheet ? (
        <Ask title={t("office.home.outTitle", { name: first(sheet.out["id"]) })} go={t("office.home.outGo")} saving={saving} onClose={() => setSheet(null)}
          onGo={() => void saving.run(async () => { const place = all.householdPeople.find((h) => h["person_id"] === sheet.out["id"])!; await outOfHousehold(port, place); saved(t("office.saved")); setSheet(null); })}>
          <p>{t("office.home.outSay")}</p>
        </Ask>
      ) : null}
    </Office>
  );
}

/** Three presses: whose payer, who, and yes. */
function WhoPays({ port, home, member, onClose }: { port: StaffPort; home: Home; member: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const { all, household, people, members, bills } = home;
  const on = today(port);
  // Somebody new comes in at the office, with their address for signing in.
  const adds = port.me().can("household_people", "update");
  const now = payerOf(all, member, on);
  const person = String(member["person_id"]);
  const name = str(all.people.get(person)?.["first_name"]) ?? nameOf(all.people.get(person));
  const adults = [...new Set([...people.filter((p) => (ageOf(p, on) ?? 99) >= 18).map((p) => String(p["id"])), ...members.flatMap((m) => payerOf(all, m, on) ?? [])])];
  const [to, setTo] = useState<string | null>(null);
  const [form, setForm] = useState({ first: "", last: "", mail: "", street: "", zip: "", town: "" });
  const [found, setFound] = useState<string | null>(null);
  const [everybody, setEverybody] = useState(false);
  const [made, setMade] = useState<Row | null>(null);
  const who = to === "other" ? found : to;
  const theirName = who === null ? form.first.trim() || form.last.trim() : (str(all.people.get(who)?.["first_name"]) ?? nameOf(all.people.get(who)));
  const off = to === null || (to === "other" && found === null && form.last.trim() === "") || (who !== null && who === now && !everybody);
  const save = () => void saving.run(async () => {
    let payer = who ?? (made === null ? null : String(made["id"]));
    if (payer === null) {
      const row = await port.save("people", named({ first_name: form.first.trim() || null, last_name: form.last.trim(), email: form.mail.trim() || null, sign_in_email: await signInWith(port, form.mail), street: form.street.trim() || null, zip: form.zip.trim() || null, town: form.town.trim() || null }));
      setMade(row);
      payer = String(row["id"]);
    }
    if (everybody && household !== null) await paysForAll(port, household, members, payer);
    else await paysFor(port, member, household, payer);
    saved(t("office.pays.done", { name: theirName }));
    onClose();
  });
  const billed = now !== null && bills.some((b) => idOf(b["payer_id"]) === now);
  const field = (c: keyof typeof form) => ({ value: form[c], autoComplete: "off", onChange: (e: { target: { value: string } }) => setForm({ ...form, [c]: e.target.value }) });
  return (
    <div className="o-open" role="region" aria-label={t("office.pays.title", { name })}>
      <h2 style={{ fontSize: 20 }}>{t("office.pays.title", { name })}</h2>
      <Choose label={<span className="vh">{t("office.pays.title", { name })}</span>} cols={Math.min(3, adults.length + 1)} value={to} onPick={setTo} list={[
        ...adults.map((p) => ({ value: p, label: nameOf(all.people.get(p)), ...(p === now ? { sub: t("office.pays.now") } : p === person ? { sub: t("office.pays.self") } : {}) })), { value: "other", label: t("office.same.no") },
      ]} />
      {to !== "other" ? null : found !== null ? <div className="row wrap"><Line icon="check">{nameOf(all.people.get(found))}</Line><Btn kind="quiet" onClick={() => setFound(null)}>{t("office.new.payerOther")}</Btn></div> : (
        <>
          <FindPerson all={all} label={t("office.new.payerFind")} not={[person]} onPick={(p) => setFound(String(p["id"]))} />
          {!adds ? null : <><h3>{t("office.parent.new")}</h3>
          <div className="o-cols">
            <TextField label={t("office.f.first")} maxLength={80} {...field("first")} /><TextField label={t("office.f.last")} maxLength={80} {...field("last")} />
            <div className="wide"><TextField label={t("office.f.mail")} type="email" maxLength={254} {...field("mail")} /></div>
            <div className="wide"><TextField label={t("office.f.street")} maxLength={120} {...field("street")} /></div>
            <TextField label={t("office.f.zip")} maxLength={12} {...field("zip")} /><TextField label={t("office.f.town")} maxLength={80} {...field("town")} />
          </div></>}
        </>
      )}
      {to !== null && household !== null && members.length > 1 ? <Tick on={everybody} onChange={setEverybody} label={t("office.pays.everybody")} /> : null}
      {to === null || off ? null : <p>{billed ? t("office.pays.billed", { old: str(all.people.get(now!)?.["first_name"]) ?? nameOf(all.people.get(now!)), name: theirName }) : t("office.pays.next", { name: theirName })}</p>}
      <Trouble saving={saving} onRetry={save} />
      <div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={off} onClick={save}>{theirName === "" || off ? t("common.save") : t("office.pays.go", { name: theirName })}</Btn><Btn onClick={onClose}>{t("office.notNow")}</Btn></div>
    </div>
  );
}

/** Line by line, a column for each payer: the single prices, the price of the household, the departments, and the sum. */
function Price({ home: { all, members, priced, rules }, payers, first, by }: { home: Home; payers: readonly string[]; first: (p: unknown) => string; by: Row | null }) {
  const { t, list, gap, quote, comma } = useI18n();
  const f = useFormat();
  const signIns = new Map([...all.people.values()].flatMap((p) => (str(p["user_id"]) === null ? [] : [[String(p["user_id"]), nameOf(p)] as const])));
  const lines = priced!.lines.filter((l) => l.kind === "fee");
  const rule = byId(rules);
  const person = (memberId: string | null) => first(members.find((m) => String(m["id"]) === memberId)?.["person_id"]);
  const money = (cents: number) => <span className="d" style={{ fontWeight: 700 }}>{f.money(euros(cents))}</span>;
  // Whom the household's own price covers; everything else is each one's own.
  const taken = (priced!.price?.options ?? []).filter((o) => o.taken);
  const isShared = (l: (typeof lines)[number]) => l.code === priced!.price?.code && taken.some((o) => l.memberId !== null && o.members.includes(l.memberId));
  const shared = lines.filter(isShared);
  const rest = lines.filter((l) => !isShared(l));
  const sum = (some: typeof lines, of: (l: (typeof lines)[number]) => number, p: string) => some.filter((l) => l.payerId === p).reduce((n, l) => n + of(l), 0);
  const cells = (some: typeof lines, of: (l: (typeof lines)[number]) => number) => payers.map((p) => <td key={p} className="end">{some.some((l) => l.payerId === p) ? money(sum(some, of, p)) : null}</td>);
  const pays = shared.reduce((n, l) => n + l.amount, 0);
  const name = list(taken.map((o) => str(rule.get(o.ruleId)?.["name"]) ?? o.code));
  return (
    <div className="tbl-in">
      <table className="tbl" aria-label={t("office.home.how")}>
        {payers.length > 1 ? <thead><tr><th scope="col"><span className="vh">{t("office.home.what")}</span></th>{payers.map((p) => <th key={p} scope="col" className="end"><bdi>{nameOf(all.people.get(p))}</bdi></th>)}</tr></thead> : null}
        <tbody>
          {shared.length === 0 ? null : (
            <>
              <tr><td>{t("office.home.singles", { sum: f.money(euros(shared.reduce((n, l) => n + (l.single ?? l.amount), 0))) })}<br /><span className="mut">{list(shared.map((l) => `${person(l.memberId)} ${f.money(euros((l.single ?? l.amount)))}`))}</span></td>{cells(shared, (l) => (l.single ?? l.amount))}</tr>
              <tr>
                <td><b>{by !== null ? t("office.home.handPrice", { sum: f.money(euros(pays)) }) : t("office.home.wins", { name, sum: f.money(euros(pays)) })}</b><br /><span className="mut">{by === null ? t("office.home.sharedWay") : <>{signIns.has(String(by["price_by"])) ? t("office.home.setBy", { name: signIns.get(String(by["price_by"]))! }) : null}{gap}{day(by["price_until"]) === null ? null : t("office.home.until", { day: f.date(day(by["price_until"])!) })}{gap}<bdi>{quote(str(by["price_reason"]) ?? "")}</bdi></>}</span></td>
                {cells(shared, (l) => l.amount)}
              </tr>
            </>
          )}
          {rest.map((l) => {
            const r = rule.get(l.ruleId);
            const department = all.departments.get(String(r?.["department_id"]));
            const words = `${str(r?.["name"]) ?? l.code}${members.length > 1 ? `${comma}${person(l.memberId)}` : ""}`;
            return <tr key={`${l.payerId}-${String(l.memberId)}-${l.ruleId}`}><td>{department === undefined ? words : <Dep department={department}>{members.length > 1 ? `${comma}${person(l.memberId)}` : null}</Dep>}</td>{payers.map((p) => <td key={p} className="end">{p === l.payerId ? money(l.amount) : null}</td>)}</tr>;
          })}
        </tbody>
        <tfoot><tr style={{ borderTop: "3px solid var(--fg)" }}><td><b>{payers.length > 1 ? t("office.home.bills", { n: payers.length }) : t("office.home.sum")}</b></td>{cells(lines, (l) => l.amount)}</tr></tfoot>
      </table>
    </div>
  );
}

function ByHand({ port, household, rules, onClose }: { port: StaffPort; household: Row; rules: readonly Row[]; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const choices = rules.filter((r) => r["for_what"] === "household" && (day(r["to_on"]) ?? "9999") >= today(port));
  const [rule, setRule] = useState(idOf(household["price_rule_id"]) ?? (choices.length === 1 ? String(choices[0]!["id"]) : null));
  const [reason, setReason] = useState(str(household["price_reason"]) ?? "");
  const [until, setUntil] = useState(day(household["price_until"]) ?? `${today(port).slice(0, 4)}-12-31`);
  const save = () => void saving.run(async () => { await priceByHand(port, household, rule!, reason, until || null); saved(t("office.saved")); onClose(); });
  return (
    <Ask title={t("office.home.byHand")} go={t("common.save")} saving={saving} onGo={save} onClose={onClose} off={rule === null || reason.trim() === ""}>
      {choices.length === 0 ? <p>{t("office.home.noPrice")}</p> : <Choose stack label={t("office.home.whichPrice")} value={rule} onPick={setRule} list={choices.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "", sub: f.money(Number(r["amount"])) }))} />}
      <TextArea label={t("office.home.why")} maxLength={200} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      <TextField label={t("office.home.goodUntil")} type="date" min={today(port)} value={until} onChange={(e) => setUntil(e.target.value)} hint={t("office.home.goodHint")} />
    </Ask>
  );
}
function AddSheet({ port, home: { all, household, people }, onClose }: { port: StaffPort; home: Home; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const on = today(port);
  const [who, setWho] = useState<Row | null>(null);
  const [as, setAs] = useState<AsWhat>("adult");
  const born = (p: Row): AsWhat => { const b = day(p["born_on"]); return b !== null && ageOn(b, on) < 18 ? "child" : "adult"; };
  const other = who === null ? undefined : all.householdOf.get(String(who["id"]));
  const save = () => void saving.run(async () => {
    const id = String(who!["id"]);
    if (household !== null) await intoHousehold(port, String(household["id"]), [{ id, as }]);
    else {
      const mine = String(people[0]!["id"]);
      const member = all.members.find((m) => isHere(m) && String(m["person_id"]) === mine);
      const payer = (member === undefined ? null : payerOf(all, member, on)) ?? (as === "adult" ? id : mine);
      if (other !== undefined) await intoHousehold(port, String(other["id"]), [{ id: mine, as: born(people[0]!) }]);
      else goStaff("household", String((await addHousehold(port, str(people[0]!["last_name"]) ?? "", payer, [{ id: mine, as: born(people[0]!) }, { id, as }]))["id"]));
    }
    saved(t("office.saved"));
    onClose();
  });
  return (
    <Ask title={t("office.home.add")} go={t("office.home.addGo")} saving={saving} onGo={save} onClose={onClose} off={who === null}>
      <p>{t("office.home.addSay")}</p>
      {who === null ? <FindPerson all={all} label={t("office.home.addFind")} not={people.map((p) => String(p["id"]))} onPick={(p) => { setWho(p); setAs(born(p)); }} /> : <div className="row wrap"><Line icon="check">{nameOf(who)}</Line><Btn kind="quiet" onClick={() => setWho(null)}>{t("office.same.no")}</Btn></div>}
      {who === null ? null : <SelectField label={t("office.home.as")} hint={t("office.home.asHint")} value={as} onChange={(e) => setAs(e.target.value as AsWhat)} options={[{ value: "adult", label: t("office.home.adult") }, { value: "child", label: t("office.home.childAs") }]} />}
      {other !== undefined && household !== null ? <p className="mut">{t("office.home.moves", { name: str(other["name"]) ?? "" })}</p> : null}
      <p><ToBtn view="members" rest="new" icon="plus">{t("office.home.addNew")}</ToBtn></p>
    </Ask>
  );
}
