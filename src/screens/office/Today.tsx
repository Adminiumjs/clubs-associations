/** Today: what waits, the oldest first, each thing with its one step. Nothing is kept here: what is done is gone by itself. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Next, NextTo, Way, type Step } from "../../components/club.tsx";
import { useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { hrefOf } from "../../app/address.ts";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { today } from "../../staff/port.ts";
import { confirmNotice, nameOf, outNow } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Handover, passing } from "./Handover.tsx";
import { mailto, Office, registerOf, saved, ToBtn, Trouble } from "./parts.tsx";
import { readClub } from "./panes.tsx";
import { openSteps } from "./SetUp.tsx";
import { nextDay, readToday, runWay, waiting, type Waits } from "./today.ts";

export default function Today({ port }: ScreenProps) {
  const words = useI18n();
  const { t } = words;
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => readToday(port, await registerOf(port, version)), [port, version]));
  useEvery(5 * 60_000, read.reload);
  const saving = useSaving();
  // Whoever sets the club up is told of the steps still open, before the page says that nothing waits.
  const setsUp = mayOpen(port.me(), port, "setup");
  const first = useKept(useAsync(async () => (setsUp ? openSteps(await readClub(port), port) : []), [port, version, setsUp]));
  const on = today(port);
  const me = port.me();
  const title = <>{t("nav.today")}<span className="o-comma">{words.comma}</span> <bdi className="d">{f.day(on)}</bdi></>;
  if (read.status === "loading") return <Office title={title}><Loading /></Office>;
  if (read.status === "error") return <Office title={title}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const rows = read.value;
  const list = waiting(port, rows, words, f);
  const office = me.roles.includes("board") || me.roles.includes("secretary");
  const both = office && me.roles.includes("treasurer");
  const stands = me.roles.includes("treasurer") ? runWay(rows, on) : null;
  const passes = me.roles.includes("board") ? passing(rows.terms, rows.offices, rows.all, on) : [];
  const next = nextDay(port, rows);
  const empty = rows.all.members.length === 0;

  const open = first.status === "ready" ? first.value.length : 0;

  const does = (item: Waits) => saving.run(async () => {
    if (item.act.notice !== undefined) {
      await confirmNotice(port, item.act.notice);
      saved(t("office.today.confirmed", { name: nameOf(rows.all.people.get(String(item.act.notice["person_id"]))), day: f.dayYear(String(item.act.notice["last_day"])) }));
    } else if (item.act.groups !== undefined) {
      await port.updateMany("group_members", item.act.groups, outNow(port));
      saved(t("office.today.goneDone"));
    }
  });
  const button = (item: Waits, first: boolean) => {
    const { label, icon, go, mail } = item.act;
    // The club's colour is for one step on the page: a hand-over under way has it already.
    const red = first && passes.length === 0;
    if (mail !== undefined) return <a className={red ? "next slim" : "btn w"} href={mailto([mail])}>{red ? <span className="go"><span>{label}</span><Icon name={icon} size={24} /></span> : <><Icon name={icon} /><span>{label}</span></>}</a>;
    if (go !== undefined) return red ? <NextTo slim icon={icon} href={hrefOf(go[0], go[1] ?? null)} onGo={() => goStaff(go[0], go[1] ?? null)}>{label}</NextTo> : <ToBtn wide icon={icon} view={go[0]} rest={go[1] ?? null}>{label}</ToBtn>;
    return red ? <Next slim icon={icon} busy={saving.busy} onPress={() => void does(item)}>{label}</Next> : <Btn wide icon={icon} disabled={saving.busy} onClick={() => void does(item)}>{label}</Btn>;
  };
  const steps: Step[] = stands === null ? [] : [
    { name: t("office.today.wayChecked") }, { name: t("office.today.waySecond") },
    { name: t("run.announce"), ...(stands.run["announced_at"] == null ? {} : { under: f.day(String(stands.run["announced_at"])) }) },
    { name: t("run.file"), under: t("office.today.until", { day: f.day(String(stands.run["file_until"])) }) }, { name: t("run.booked"), under: f.day(String(stands.run["due_on"])) },
  ];
  const way = stands === null ? null : { ...stands, steps, at: steps[Math.min(stands.now, steps.length - 1)]! };
  return (
    <Office title={title} say={list.length === 0 ? undefined : both ? t("office.today.both") : t("office.today.count", { n: list.length })}>
      {way === null ? null : (
        <div className="col" style={{ gap: 6 }}>
          <Way label={str(way.run["title"]) ?? t("nav.run")} now={way.now} steps={way.steps} />
          {/* A phone has no room for five names: only the one the run stands at is written out. */}
          <p className="o-way" aria-hidden="true"><b>{way.at.name}</b> <span className="mut">{way.at.under}</span></p>
        </div>
      )}
      {passes.map((p) => <Handover key={String(p.term["id"])} port={port} of={p} />)}
      <Trouble saving={saving} />
      {list.length > 0 ? (
        <ol className="rule rows o-wait">
          {list.map((item, i) => (
            <li key={item.key}>
              <span className="o-since">{item.since}</span>
              <div>
                <p><b>{item.title}</b></p>
                {item.sub === undefined ? null : <p style={{ marginTop: 4 }}>{item.sub}</p>}
              </div>
              {button(item, i === 0)}
            </li>
          ))}
        </ol>
      ) : passes.length > 0 ? null : (
        <div className="rule row" style={{ paddingTop: 18, gap: 14, alignItems: "flex-start" }}>
          <Icon name={open > 0 ? "list-checks" : "check"} size={30} />
          <div>
            <p style={{ fontSize: 21 }}><b>{open > 0 ? t("office.today.steps", { n: open }) : t("office.today.nothing")}</b></p>
            {open > 0 ? <p style={{ marginTop: 10 }}><ToBtn view="setup" icon="arrow-right">{t("nav.setup")}</ToBtn></p> : null}
            {next === null ? null : <p style={{ marginTop: 4 }}>{t("office.today.next", { day: f.day(next.at), what: next.what })}</p>}
          </div>
        </div>
      )}
      {empty && office ? (
        <section className="col" style={{ maxWidth: 440 }}>
          <p>{t("office.today.empty")}</p>
          {list.length > 0 ? <div><ToBtn view="members" rest="new" icon="plus">{t("office.today.emptyGo")}</ToBtn></div> : <NextTo line={t("office.today.emptyLine")} href={hrefOf("members", "new")} onGo={() => goStaff("members", "new")} icon="plus">{t("office.today.emptyGo")}</NextTo>}
        </section>
      ) : null}
    </Office>
  );
}
