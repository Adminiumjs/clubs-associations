/** One office passes from one person to the next: a short list on Today, each step ticked by whoever did it, with the day. */
import { Next } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Btn, classes, Icon } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { today, type StaffPort } from "../../staff/port.ts";
import { nameOf, type Register } from "../../staff/ports/office.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useStaff } from "../../staff/state.ts";
import { mailto, saved, Trouble } from "./parts.tsx";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
/** Who does what: with the money six steps, without it three. */
const MONEY = ["role", "second", "files", "bank", "run", "back"] as const;
const PLAIN = ["role", "papers", "back"] as const;
type Step = (typeof MONEY)[number] | (typeof PLAIN)[number];
interface Done { at: string; by: string }
export interface HandoverRow { money?: boolean; steps?: Partial<Record<Step, Done>> }
const read = (v: unknown): HandoverRow => ((typeof v === "string" && v !== "" ? JSON.parse(v) : v) ?? {}) as HandoverRow;

export interface Passing { term: Row; office: Row; from: Row; to: Row }
/** Terms that began this half-year in an office somebody else held who signs in here: they have something to hand over. */
export function passing(terms: readonly Row[], offices: readonly Row[], all: Register, on: string): Passing[] {
  const back = `${on.slice(0, 7)}-01`;
  const since = new Date(Date.parse(`${back}T00:00:00Z`) - 183 * 86_400_000).toISOString().slice(0, 10);
  return terms.flatMap((term): Passing[] => {
    if (term["handed_over_on"] != null || day(term["from_on"])! < since) return [];
    const before = terms.filter((x) => x["office_id"] === term["office_id"] && x["person_id"] !== term["person_id"] && day(x["from_on"])! < day(term["from_on"])!).sort((a, b) => String(b["from_on"]).localeCompare(String(a["from_on"])))[0];
    const [office, from, to] = [offices.find((o) => o["id"] === term["office_id"]), all.people.get(String(before?.["person_id"])), all.people.get(String(term["person_id"]))];
    return office === undefined || from === undefined || to === undefined || idOf(from["user_id"]) === null ? [] : [{ term, office, from, to }];
  });
}

export function Handover({ port, of: { term, office, from, to } }: { port: StaffPort; of: Passing }) {
  const { t, gap, comma } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const version = useStaff((s) => s.version);
  const at = read(term["handover"]);
  const [a, b] = [str(from["first_name"]) ?? nameOf(from), str(to["first_name"]) ?? nameOf(to)];
  // Whether files are with the bank, and what of a run is open, is asked of the bills: the board reads no bank file.
  const bills = useAsync(async () => (at.money === true && port.me().can("bills", "read") ? port.rows("bills", { where: [{ column: "state", op: "eq", value: "announced" }] }) : []), [port, version, at.money]);
  const open = bills.status === "ready" ? bills.value.filter((x) => (num(x["in_file"]) ?? 0) > 0).length : null;
  const unpaid = bills.status === "ready" ? bills.value.filter((x) => !yes(x["is_paid"])).length : 0;
  const steps: readonly Step[] = at.money === true ? MONEY : PLAIN;
  const done = (step: Step): Done | "itself" | null => at.steps?.[step] ?? (step === "files" && open === 0 ? "itself" : null);
  const current = steps.find((s) => done(s) === null && s !== "files");
  const count = steps.filter((s) => done(s) !== null).length;
  const keep = (next: HandoverRow, over = false) => saving.run(async () => {
    await port.update("office_terms", String(term["id"]), { handover: next, ...(over ? { handed_over_on: today(port) } : {}) });
    saved();
  });
  const press = (step: Step) => {
    const all = { ...at.steps, [step]: { at: today(port), by: port.me().name } };
    void keep({ ...at, steps: all }, steps.every((s) => all[s] !== undefined || done(s) !== null));
  };
  const title = <h2 style={{ fontSize: 30, paddingBottom: 6 }}>{t("office.hand.title", { a, b, office: str(office["name"]) ?? "" })}</h2>;
  if (at.money === undefined)
    return (
      <section>
        {title}
        <div className="rule col" style={{ paddingTop: 14 }}>
          <p>{t("office.hand.money", { office: str(office["name"]) ?? "" })}</p>
          <div className="row wrap">
            <Btn busy={saving.busy} onClick={() => void keep({ ...at, money: true })}>{t("office.hand.moneyYes")}</Btn>
            <Btn busy={saving.busy} onClick={() => void keep({ ...at, money: false })}>{t("office.hand.moneyNo")}</Btn>
          </div>
          <Trouble saving={saving} />
        </div>
      </section>
    );
  const word = (step: Step, what: "" | "Sub" | "Go") => t(`office.hand.${step}${what}` as MessageKey, { a, b, n: step === "files" ? (open ?? 0) : unpaid });
  return (
    <section>
      {title}
      <p style={{ paddingBottom: 14, fontSize: 18 }}>{t("office.hand.since", { day: f.day(day(term["from_on"])!) })}{gap}{count === 0 ? t("office.hand.begin") : t("office.hand.count", { n: count, of: steps.length })}</p>
      <ol className="rule rows o-hand">
        {steps.map((step) => {
          const [is, now] = [done(step), step === current];
          const mail = step === "second" ? str(to["email"]) : null;
          return (
            <li key={step} aria-current={now ? "step" : undefined}>
              <span className={classes("box", is !== null && "on")} role="img" aria-label={t(is !== null ? "office.hand.done" : "office.hand.open")}>{is !== null ? <Icon name="check" size={20} /> : null}</span>
              <div>
                <p><b>{word(step, "")}</b></p>
                <p className="mut">{step === "files" ? t(open === 0 ? "office.hand.filesNone" : "office.hand.filesSome", { n: open ?? 0, b }) : word(step, "Sub")}</p>
              </div>
              <div className="end">
                {is !== null ? (
                  <><span className="good">{t("office.hand.done")}</span>{is === "itself" ? null : <><br />{is.by}{comma}{f.day(is.at)}</>}</>
                ) : step === "files" ? (
                  <span className="mut">{t("office.hand.itself")}</span>
                ) : now ? (
                  <Next slim icon="check" busy={saving.busy} onPress={() => press(step)}>{word(step, "Go")}</Next>
                ) : (
                  <Btn wide disabled={saving.busy} onClick={() => press(step)}>{word(step, "Go")}</Btn>
                )}
                {is === null && step === "role" ? <a className="o-link" href="/settings/team" target="_top">{t("office.hand.team")}</a> : null}
                {is === null && mail !== null ? <a className="o-link" href={mailto([mail])}>{t("office.hand.remind", { b })}</a> : null}
              </div>
            </li>
          );
        })}
      </ol>
      <Trouble saving={saving} />
    </section>
  );
}
