/**
 * What stands above the club in the demo and is no part of it: whose eyes it is seen through, the stories, how it looks,
 * a new start; and under it the story on show, one step at a time.
 *
 * Demo build only.
 */
import { useEffect, useState, type ReactNode } from "react";

import type { IconName } from "../components/icons.ts";
import { Sheet } from "../components/Sheet.tsx";
import { Btn, Choose, classes, Icon, IconBtn, Initials } from "../components/ui.tsx";
import { TEAM, type StaffKey } from "../data/sample/team.ts";
import { useI18n } from "../i18n/index.tsx";
import { useCustomer } from "../state/customer.ts";
import { tell, useStaff } from "../staff/state.ts";
import { clockLabel, isDone, isOwn, lookAs, nameOf, ownEyes, setLook, setTheme, stage, startOver, stepNow, takeStep, tellStory, theClub, useStage, type Look } from "./stage.ts";
import { STORIES, storyOf, type Eyes, type Story } from "./stories.ts";
import { demoWord, type DemoWord } from "./words.ts";

export function useDemoWords(): (key: DemoWord, values?: Record<string, string>) => string {
  const { locale } = useI18n();
  return (key, values) => demoWord(locale, key, values);
}
/** Around everything of the demo's own: the app's look, its light and its reading direction. */
export function Own({ className, children }: { className?: string; children: ReactNode }) {
  const { locale, dir } = useI18n();
  const theme = useStaff((s) => s.theme);
  return (
    <div className={classes("jy of dm", className)} data-theme={theme} dir={dir} lang={locale}>
      {children}
    </div>
  );
}
function useWho(eyes: Eyes): { name: string; role: string; icon: IconName | null } {
  const { t } = useI18n();
  const w = useDemoWords();
  if (eyes.side === "staff") return { name: nameOf(eyes)!, role: t(`role.${TEAM.find((p) => p.key === eyes.id)!.role as "board"}`), icon: null };
  if (eyes.as === "site") return { name: w("demo.you"), role: w("demo.role.site"), icon: "globe" };
  return { name: isOwn(eyes) ? w("demo.you") : nameOf(eyes)!, role: w("demo.role.member"), icon: "user-round" };
}
const Face = ({ name, icon, size }: { name: string; icon: IconName | null; size: number }) =>
  icon === null ? <Initials name={name} size={size} /> : <span className="dm-face" style={{ width: size, height: size }}><Icon name={icon} /></span>;

export function Bar() {
  const w = useDemoWords();
  const eyes = useStage((s) => s.eyes);
  const who = useWho(eyes);
  return (
    <section className="dm-bar" data-side={eyes.side} aria-label={w("demo.bar")}>
      <span className="dm-mark">{w("demo.bar")}</span>
      <button type="button" className="dm-who" aria-haspopup="dialog" aria-label={w("demo.whose", { name: who.name, role: who.role })} onClick={() => stage.set({ open: "who" })}>
        <Face name={who.name} icon={who.icon} size={32} />
        <span className="dm-name">
          <b><bdi>{who.name}</bdi></b>
          <span>{who.role}</span>
        </span>
        <Icon name="chevron-down" />
      </button>
      <span className="grow" />
      <button type="button" className="dm-act" aria-haspopup="dialog" onClick={() => stage.set({ open: "stories" })}>
        <span className="dm-pic"><Icon name="list-checks" size={20} /></span>
        <span>{w("demo.stories")}</span>
      </button>
      <button type="button" className="dm-act dm-small" aria-haspopup="dialog" aria-label={w("demo.look")} onClick={() => stage.set({ open: "look" })}>
        <Icon name="sliders-horizontal" size={20} />
        <span aria-hidden="true">{w("demo.look")}</span>
      </button>
      <button type="button" className="dm-act dm-small" aria-label={w("demo.again")} onClick={() => void startOver().then(() => tell(w("demo.againDone")))}>
        <Icon name="rotate-ccw" size={20} />
        <span aria-hidden="true">{w("demo.again")}</span>
      </button>
    </section>
  );
}

const titled = (story: Story): DemoWord => `demo.${story.id}.title` as DemoWord;
/** The words of a step: `demo.run.1`. */
function useStepWords(story: Story): (n: number) => string {
  const { t } = useI18n();
  const w = useDemoWords();
  return (n) => {
    const step = story.steps[n]!;
    return w(`demo.${story.id}.${String(n + 1)}` as DemoWord, step.press === undefined ? {} : { press: t(step.press) });
  };
}
export function Strip() {
  const w = useDemoWords();
  const { story: id } = useStage((s) => s);
  const story = storyOf(id);
  // Where the member or the board has got to is read again as they walk through the pages.
  useCustomer((s) => s.view);
  useStaff((s) => `${s.view}/${String(s.version)}`);
  return story === null ? null : <StoryStrip key={story.id} story={story} label={w(titled(story))} />;
}
function StoryStrip({ story, label }: { story: Story; label: string }) {
  const w = useDemoWords();
  const say = useStepWords(story);
  const [all, setAll] = useState(false);
  const now = stepNow();
  if (now === null) return null;
  const { n, of, done, opened, there } = now;
  const [round, last] = [story.id === "round", n === of - 1];
  const open = (i: number) => void takeStep(i);
  return (
    <section className="dm-strip" aria-label={label} data-done={done && !last && story.steps[n]!.done !== undefined}>
      <div className="dm-say">
        <p className="dm-head">
          <b>{round && n === 0 && !done ? w("demo.hello") : label}</b>
          <span className="dm-dots" role="img" aria-label={w("demo.step", { n: String(n + 1), of: String(of) })}>
            {story.steps.map((_, i) => <i key={i} className={classes(isDone(i) && "on", i === n && "now")} />)}
          </span>
          <span className="dm-clock"><Icon name="clock" size={16} />{clockLabel()}</span>
        </p>
        <p className="dm-text" role="status">
          {done && opened ? <Icon name="circle-check" size={20} /> : <b className="dm-no">{n + 1}</b>}
          <span>{say(n)}{done && opened && story.steps[n]!.done !== undefined && !last ? <b className="dm-done"> {w("demo.done")}</b> : null}</span>
        </p>
      </div>
      <div className="dm-do">
        {!opened ? <Btn kind="main" onClick={() => open(n)}>{w("demo.show")}</Btn>
          : done ? (last ? <Btn kind="main" onClick={() => stage.set({ open: "stories" })}>{w("demo.other")}</Btn> : <Btn kind="main" onClick={() => open(n + 1)}>{w("demo.next")}</Btn>)
          : <>{there ? null : <Btn kind="main" onClick={() => open(n)}>{w("demo.back")}</Btn>}{last ? null : <Btn kind="quiet" onClick={() => open(n + 1)}>{w("demo.skip")}</Btn>}</>}
        <IconBtn icon={all ? "chevron-up" : "chevron-down"} quiet label={w("demo.all")} aria-expanded={all} onClick={() => setAll(!all)} />
        <IconBtn icon="x" quiet label={w("demo.close")} onClick={() => stage.set({ story: null })} />
      </div>
      {all ? (
        <div className="dm-all">
          <ol>
            {story.steps.map((step, i) => {
              const over = isDone(i) && (step.done !== undefined || stage.get().seen.includes(i));
              return (
                <li key={i}>
                  <button type="button" aria-current={i === n ? "step" : undefined} data-done={over} onClick={() => { setAll(false); open(i); }}>
                    {over ? <Icon name="check" size={22} /> : <b className="dm-no">{i + 1}</b>}
                    <span className="grow">{say(i)}{over ? <span className="mut"> · {w("demo.done").toLocaleLowerCase()}</span> : null}</span>
                    <Icon name="chevron-right" size={20} />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mut">{w("demo.foot")}</p>
        </div>
      ) : null}
    </section>
  );
}

/** Everybody the club can be looked at as. */
function WhoSheet() {
  const { t } = useI18n();
  const w = useDemoWords();
  const eyes = useStage((s) => s.eyes);
  const here = (e: Eyes): boolean => JSON.stringify(e) === JSON.stringify(eyes);
  const one = (e: Eyes, name: string, sub: string, icon: IconName | null) => (
    <li key={JSON.stringify(e)}>
      <button type="button" aria-current={here(e) ? "true" : undefined} onClick={() => void lookAs(e)}>
        <Face name={name} icon={icon} size={36} />
        <span className="dm-name">
          <b><bdi>{name}</bdi></b>
          <span>{sub}</span>
        </span>
        {here(e) ? <Icon name="check" size={20} /> : null}
      </button>
    </li>
  );
  const own = ownEyes();
  const member = (name: string, sub: DemoWord) => one({ side: "member", as: "person", id: String(theClub().person(name)["id"]) }, name, w(sub), "user-round");
  return (
    <Sheet title={w("demo.pick.title")} onClose={() => stage.set({ open: null })}>
      <p className="mut">{w("demo.pick.sub")}</p>
      <h3>{w("demo.pick.members")}</h3>
      <ul className="dm-people">
        {member("Selin Brandt", "demo.do.selin")}
        {member("Irina Petrov", "demo.do.irina")}
        {member("Dirk Naumann", "demo.do.dirk")}
        {own === null ? null : one(own, w("demo.you"), w("demo.do.own"), "id-card")}
        {one({ side: "member", as: "site" }, w("demo.role.site"), w("demo.do.site"), "globe")}
      </ul>
      <h3>{w("demo.pick.team")}</h3>
      <ul className="dm-people">{TEAM.map((p) => one({ side: "staff", id: p.key as StaffKey }, p.name, `${t(`role.${p.role as "board"}`)} · ${w(`demo.do.${p.key}` as DemoWord)}`, null))}</ul>
    </Sheet>
  );
}
function StoriesSheet() {
  const w = useDemoWords();
  const story = useStage((s) => s.story);
  return (
    <Sheet title={w("demo.stories")} onClose={() => stage.set({ open: null })}>
      <p className="mut">{w("demo.stories.sub")}</p>
      <ul className="dm-people dm-stories">
        {STORIES.map((s) => (
          <li key={s.id}>
            <button type="button" aria-current={story === s.id ? "true" : undefined} onClick={() => void tellStory(s.id)}>
              <span className="dm-face"><Icon name={s.icon} size={20} /></span>
              <span className="dm-name">
                <b>{w(titled(s))}</b>
                <span>{w(`demo.${s.id}.sub` as DemoWord)}</span>
              </span>
              <Icon name="chevron-right" size={20} />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
const LOOKS: readonly Look[] = ["jersey", "soft", "poster", "pennant"];
function LookSheet() {
  const { t } = useI18n();
  const w = useDemoWords();
  const { look, eyes } = useStage((s) => s);
  const theme = useStaff((s) => s.theme);
  const outside = eyes.side === "member";
  return (
    <Sheet title={w("demo.look")} onClose={() => stage.set({ open: null })}>
      <Choose label={w("demo.look.light")} value={theme} onPick={setTheme} list={[{ value: "light", label: t("staff.light"), icon: "sun" }, { value: "dark", label: t("staff.dark"), icon: "moon" }]} />
      <Choose label={w("demo.look.page")} value={look} stack onPick={(next) => void setLook(next).then(() => (outside ? undefined : lookAs({ side: "member", as: "person", id: String(theClub().person("Selin Brandt")["id"]) })))} list={LOOKS.map((value) => ({ value, label: w(`demo.look.${value}`), sub: w(`demo.look.${value}Sub`) }))} />
    </Sheet>
  );
}
/** Said for a few seconds when a link would have led out of the page: to the phone, a mail, a bank. */
function Out() {
  const w = useDemoWords();
  const out = useStage((s) => s.out);
  useEffect(() => {
    if (out === 0) return;
    const timer = setTimeout(() => stage.set({ out: 0 }), 6_000);
    return () => clearTimeout(timer);
  }, [out]);
  return <p className="dm-out" role="status">{out === 0 ? null : <span>{w("demo.out")}</span>}</p>;
}
export function Sheets() {
  const open = useStage((s) => s.open);
  return <><Out />{open === "who" ? <WhoSheet /> : open === "stories" ? <StoriesSheet /> : open === "look" ? <LookSheet /> : null}</>;
}
