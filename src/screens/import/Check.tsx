/** What the check found, the faults first, and the questions about the whole list. Nothing is saved while somebody answers. */
import { useId, useState, type ReactNode } from "react";

import { Btn, classes, Icon, Pick, Say, SelectField, TextField } from "../../components/ui.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { bareWords } from "./logic/fields.ts";
import { change, type List } from "./desk.ts";
import { seenAs, UNKNOWN, type Answers, type Case, type Checked, type Fault, type FaultKind, type Question, type SumOut } from "./logic/check.ts";
import type { Club } from "../../staff/ports/import.ts";

const DAY = /^(19|20)\d\d-\d\d-\d\d$/;
const SHOWN = 8;
/** "23–26", "14, 17, 21 …": where to look in the spreadsheet. */
export function linesText(lines: readonly number[], { comma, gap }: { comma: string; gap: string }, most = 4): string {
  const runs: [number, number][] = [];
  for (const line of [...new Set(lines)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last !== undefined && last[1] === line - 1) last[1] = line;
    else runs.push([line, line]);
  }
  const shown = runs.slice(0, most).map(([a, b]) => (a === b ? String(a) : `${String(a)}–${String(b)}`));
  return `${shown.join(comma)}${runs.length > most ? `${gap}…` : ""}`;
}

/** A day that counts once it is a whole one: while a year is typed the field holds "0002". */
function DayAnswer({ label, value, onDay, unknown }: { label: string; value: string | undefined; onDay: (day: string) => void; unknown?: string }) {
  const [typed, setTyped] = useState(value === undefined || value === UNKNOWN ? "" : value);
  return (
    <div className="im-day">
      <TextField label={label} type="date" value={typed} onChange={(e) => { setTyped(e.target.value); if (DAY.test(e.target.value)) onDay(e.target.value); }} />
      {unknown === undefined ? null : <Pick size="plain" on={value === UNKNOWN} onPick={() => { setTyped(""); onDay(UNKNOWN); }}>{unknown}</Pick>}
    </div>
  );
}
/** Who, how much, and why no bill is made of it: before the list comes in, and again when it is in. */
export function SumsOut({ sums }: { sums: readonly SumOut[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="im-other">
        {(all ? sums : sums.slice(0, SHOWN)).map((s, i) => (
          <li key={i}>
            <span className="ln">{s.line}</span><b>{s.name === "" ? t("import.noName") : <bdi>{s.name}</bdi>}</b><span className="grow">{t(`import.sums.${s.why}`)}</span><b className="m">{s.cents === null ? <bdi>{s.text}</bdi> : f.money(s.cents / 100)}</b>
          </li>
        ))}
      </ul>
      {sums.length > SHOWN ? <p style={{ paddingBlock: 8 }}><Btn kind="quiet" onClick={() => setAll(!all)}>{all ? t("import.check.fewer") : t("import.check.more", { n: sums.length - SHOWN })}</Btn></p> : null}
    </>
  );
}
export function Ask({ question, list, sums = [] }: { question: Question; list: List; sums?: readonly SumOut[] }) {
  const { t } = useI18n();
  const { answers } = list;
  const answer = (patch: Answers) => change({ answers: { ...answers, ...patch } });
  const { kind, n, example } = question;
  if (kind === "homes") {
    const both = <><Btn aria-pressed={answers.homes === "address"} className={classes(answers.homes === "address" && "on")} onClick={() => answer({ homes: "address" })}>{t("import.q.homesMake")}</Btn><Btn aria-pressed={answers.homes === "single"} className={classes(answers.homes === "single" && "on")} onClick={() => answer({ homes: "single" })}>{t("import.q.homesSingle")}</Btn></>;
    return <Say tone={question.answered ? "n" : "warn"} icon="users" title={t("import.q.homes")} act={<span className="row wrap">{both}</span>}>{t("import.q.homesSub", { n })}</Say>;
  }
  if (kind === "sumsOut")
    return (
      <div className="col" style={{ gap: 0 }}>
        <div className="im-ask"><p>{t("import.q.sumsOut", { n })}</p><Pick size="plain" on={question.answered} onPick={() => answer({ sumsOut: seenAs(sums) })}>{t("import.q.sumsOutSeen")}</Pick></div>
        <SumsOut sums={sums} />
      </div>
    );
  const by = (value: boolean, label: MessageKey, patch: Answers) => <Pick size="plain" on={value} onPick={() => answer(patch)}>{t(label)}</Pick>;
  return (
    <div className="im-ask">
      <p>{t(`import.q.${kind}`, { n, e: example })}</p>
      {kind === "month" ? <div className="row wrap">{by(answers.monthFirst === false, "import.q.dayFirst", { monthFirst: false })}{by(answers.monthFirst === true, "import.q.monthFirst", { monthFirst: true })}</div>
        : kind === "thousands" ? <div className="row wrap">{by(answers.thousands === true, "import.q.thousandsAre", { thousands: true })}{by(answers.thousands === false, "import.q.thousandsNot", { thousands: false })}</div>
        : kind === "minus" ? <div className="row wrap">{by(answers.minus === "owes", "import.q.owes", { minus: "owes" })}{by(answers.minus === "credit", "import.q.credit", { minus: "credit" })}</div>
          : kind === "sumTwice" ? <div className="row wrap">{by(answers.sumTwice === "once", "import.q.once", { sumTwice: "once" })}{by(answers.sumTwice === "both", "import.q.both", { sumTwice: "both" })}</div>
            : <DayAnswer label={t(`import.q.${kind}Label`)} value={answers[kind]} unknown={t(kind === "proofUntil" ? "import.q.noProof" : "import.q.nobody")} onDay={(day) => answer({ [kind]: day })} />}
    </div>
  );
}

/** What a proposal does has another name where the fault is another one: a button never says no more than "yes". */
const OWN: Partial<Record<FaultKind, Partial<Record<string, MessageKey>>>> = {
  bad_born: { without: "import.way.noBirthday" }, maybe_here: { new: "import.way.another" }, payer_unknown: { make: "import.way.addPayer" }, home_no_payer: { own: "import.way.each" },
  proof_health: { none: "import.way.noLess" }, proof_ended: { none: "import.way.full" }, other_money: { none: "import.way.noSum" }, bad_reference: { new: "import.way.newRef" },
  mail_shared: { right: "import.way.shared" }, mail_taken: { right: "import.way.mailOnly" }, credit: { none: "import.way.leave" },
  bad_balance: { none: "import.way.noOpen" }, bad_mail: { without: "import.way.noMail" },
};
const CASES = 50;
export function Faults({ checked, list, club }: { checked: Checked; list: List; club: Club }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const open = checked.faults.filter((x) => !x.settled);
  const sorted = [...open, ...checked.faults.filter((x) => x.settled)];
  const loose = open.filter((x) => !x.out);
  if (sorted.length === 0) return <p className="row" style={{ paddingBlock: 14 }}><Icon name="check" size={22} /><span>{t("import.check.none")}</span></p>;
  return (
    <>
      <ul className="im-faults">{(all ? sorted : sorted.slice(0, SHOWN)).map((x) => <OneFault key={x.id} fault={x} list={list} club={club} />)}</ul>
      <p className="li row wrap" style={{ paddingBlock: 12 }}>
        {sorted.length > SHOWN ? <Btn kind="quiet" onClick={() => setAll(!all)}>{all ? t("import.check.fewer") : t("import.check.more", { n: sorted.length - SHOWN })}</Btn> : null}
        {loose.length > 2 ? <Btn icon="check" onClick={() => change({ ways: { ...list.ways, ...Object.fromEntries(loose.map((x) => [x.id, x.way])) } })}>{t("import.check.all", { n: loose.length })}</Btn> : null}
      </p>
    </>
  );
}

function OneFault({ fault, list, club }: { fault: Fault; list: List; club: Club }) {
  const words = useI18n();
  const { t } = words;
  const f = useFormat();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [again, setAgain] = useState(false);
  const { cases, kind, field, ways, way } = fault;
  const [first] = cases;
  if (first === undefined) return null;
  const one = cases.length === 1;
  const names = new Map([...club.kinds, ...club.departments, ...list.sheet.rows.flat().filter((x) => x !== "" && x.length < 60).map((name) => ({ name }))].reverse().map((x) => [bareWords(x.name), x.name]));
  const wayText = (w: string): string => (w.startsWith("is:") ? t("import.way.is", { name: names.get(w.slice(3)) ?? w.slice(3) }) : DAY.test(w) ? t("import.way.since", { d: f.dayYear(w) }) : t(OWN[kind]?.[w] ?? (`import.way.${w}` as MessageKey), { v: fault.value }));
  const take = (w: string) => { change({ ways: { ...list.ways, [fault.id]: w } }); setAgain(false); };
  const here = ways.filter((w) => w.startsWith("is:"));
  const plain = ways.filter((w) => !w.startsWith("is:") && (w !== "out" || again));
  const shown = (c: Case): ReactNode => {
    const cell = kind === "mandate_old" || kind === "twice" ? (DAY.test(c.cell) ? f.dayYear(c.cell) : null) : c.cell === "–" ? null : c.cell;
    if (kind === "proof_health") return t("import.field.proof");
    const label = field === null ? null : t(`import.field.${field}`);
    if (cell === null) return label === null || kind === "no_name" ? "—" : t("import.cell.empty", { f: label });
    return label === null || kind === "bad_born" || kind === "mail_taken" ? <bdi>{cell}</bdi> : t("import.cell.is", { f: label, c: cell });
  };
  // One case of these names somebody, or counts something of its own.
  const named = ["twice", "mail_shared", "split_home", "two_accounts"].includes(kind);
  const sentence = (named && !one ? `import.f.${kind}Many` : `import.f.${kind}`) as MessageKey;
  const params = { n: !one ? cases.length : kind === "mail_shared" ? first.lines.length : kind === "split_home" ? Number(first.who) : 1, who: first.who ?? "", v: fault.value, f: field === null ? "" : t(`import.field.${field}`), d: DAY.test(first.cell) ? f.dayYear(first.cell) : first.cell };
  const settled = fault.settled && !again;
  // Told, not asked: a red sentence is for what is wrong, not for what is so.
  const calm = ["mail_shared", "mail_taken", "new_department", "new_kind", "split_home", "free", "credit", "name_long"].includes(kind);
  return (
    <li className={classes(settled && "done")}>
      <span className="ln" title={t("import.lines")}><span className="vh">{t("import.lines")} </span>{linesText(cases.flatMap((c) => c.lines), words, 2)}</span>
      <b className="who">{one ? <bdi>{first.name === "" ? t("import.noName") : first.name}</bdi> : t("import.rows", { n: cases.length })}</b>
      <div className="what">
        {one || (fault.value !== "" && kind !== "bad_tick") ? <span className="cell">{fault.value === "" || fault.value === "?" || kind === "bad_tick" ? shown(first) : <bdi>{fault.value}</bdi>}</span> : null}
        <b className={classes("said", !calm && !settled && "bad")}>{t(sentence, params)}</b>
        {one ? null : <Btn kind="quiet" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{t(open ? "import.check.hide" : "import.check.show", { n: cases.length })}</Btn>}
      </div>
      <div className="do">
        {settled ? (
          <p className="row"><Icon name="check" size={20} /><span className="grow">{wayText(way)}</span>{ways.length > 1 ? <Btn kind="quiet" onClick={() => setAgain(true)}>{t("import.col.change")}</Btn> : null}</p>
        ) : (
          <>
            {plain.map((w, i) => <Btn key={w} kind={i === 0 ? "plain" : "quiet"} onClick={() => take(w)}>{wayText(w)}</Btn>)}
            {here.length === 0 ? null : here.length <= 2 ? here.map((w) => <Btn key={w} kind="quiet" onClick={() => take(w)}>{wayText(w)}</Btn>) : (
              <SelectField label={t("import.way.isOne")} value={way.startsWith("is:") ? way : ""} onChange={(e) => { if (e.target.value !== "") take(e.target.value); }} options={[{ value: "", label: t("import.way.choose") }, ...here.map((w) => ({ value: w, label: names.get(w.slice(3)) ?? w.slice(3) }))]} />
            )}
            {kind === "no_joined" ? <DayAnswer label={t("import.way.sinceDay")} value={undefined} onDay={take} /> : null}
          </>
        )}
        {one && field !== null ? <Retype line={first.lines[0]!} fault={fault} list={list} name={first.name} /> : null}
      </div>
      {!open || one ? null : (
        <ul className="cases" id={id}>
          {cases.slice(0, CASES).map((c) => (
            <li key={c.lines.join()}>
              <span className="ln">{linesText(c.lines, words, 2)}</span><b><bdi>{c.name === "" ? t("import.noName") : c.name}</bdi></b><span className="grow">{shown(c)}</span>
              {field === null ? null : <Retype line={c.lines[0]!} fault={fault} list={list} name={c.name} />}
            </li>
          ))}
          {cases.length > CASES ? <li className="mut">{t("import.check.rest", { n: cases.length - CASES })}</li> : null}
        </ul>
      )}
    </li>
  );
}
/** The cell typed anew, for this list alone: the file itself stays as it is. */
function Retype({ line, fault, list, name }: { line: number; fault: Fault; list: List; name: string }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState<string | null>(null);
  const field = fault.field!;
  const label = t(`import.field.${field}`);
  if (typed === null) return <Btn kind="quiet" icon="pencil" aria-label={t("import.retypeWho", { f: label, name: name === "" ? String(line) : name })} onClick={() => setTyped(list.edits[`${String(line)}/${field}`] ?? "")}>{t("import.retype")}</Btn>;
  return (
    <form className="im-retype" onSubmit={(e) => { e.preventDefault(); if (typed.trim() !== "") change({ edits: { ...list.edits, [`${String(line)}/${field}`]: typed.trim() } }); setTyped(null); }}>
      <TextField label={label} hint={field === "payer" ? t("import.retypePayer") : undefined} autoFocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      <Btn type="submit">{t("import.retypeDo")}</Btn>
    </form>
  );
}
