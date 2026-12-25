/** How the members see the club: a look, a colour, a logo, beside a page that wears them already. The office's own pages stay as they are. */
import { useRef, useState } from "react";

import { Dep, Next } from "../../components/club.tsx";
import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Icon, TextField } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { clubColour, clubStyle, DARK } from "../../lib/clubColour.ts";
import { today } from "../../staff/port.ts";
import { refresh } from "../../staff/enter.ts";
import { change, saveClub } from "../../staff/ports/office.ts";
import type { PaneProps } from "./panes.tsx";
import { Office, Part, saved, Trouble } from "./parts.tsx";

const LOOKS = ["jersey", "soft", "poster"] as const;
const MOST = 2_000_000;
export default function Look({ port, club, drafts, onDraft, onBack }: PaneProps & { onBack: () => void }) {
  const { t, rich } = useI18n();
  const saving = useSaving();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<"office.look.tooBig" | "office.look.noPicture" | null>(null);
  const [whole, setWhole] = useState(false);
  const now = { ...club.row, ...drafts };
  const look = LOOKS.find((l) => l === now["page_look"]) ?? "jersey";
  const typed = str(now["color"]) ?? "";
  const colour = clubColour(typed);
  const hex = /^#/.test(typed.trim()) ? typed.trim() : `#${typed.trim()}`;
  const logo = port.fileUrl(now["logo"]);
  const wrong = typed.trim() !== "" && colour === null;
  const moved = ["page_look", "color", "logo"].filter((c) => c in drafts && String(drafts[c] ?? "") !== String(club.row?.[c] ?? ""));
  const save = () => void saving.run(async () => {
    const patch: Row = Object.fromEntries(moved.map((c) => [c, c === "color" ? (typed.trim() === "" ? null : hex) : drafts[c]]));
    if (club.row === null) await saveClub(port, patch);
    else await change(port, "settings", club.row, patch);
    onDraft({ page_look: undefined, color: undefined, logo: undefined });
    setName(null);
    await refresh(port);
    saved(t("office.look.live"));
  });
  const take = (picked: File | undefined) => {
    if (picked === undefined) return;
    const why = !/^image\/(png|jpeg|webp|svg\+xml)$/.test(picked.type) ? "office.look.noPicture" : picked.size > MOST ? "office.look.tooBig" : null;
    setProblem(why);
    if (why === null) void saving.run(async () => { onDraft({ logo: await port.upload("settings", "logo", picked, picked.name, club.row === null ? undefined : String(club.row["id"])) }); setName(picked.name); });
  };
  const phone = <Phone port={port} club={club} look={look} colour={typed} logo={logo} />;
  return (
    <Office
      title={t("office.look.title")}
      say={t("office.look.say")}
      onBack={onBack}
      className="o-lookpage"
      act={<>
        {moved.length === 0 ? <p className="row"><Icon name="check" /><span>{t("office.look.isLive")}</span></p> : <Next icon="check" line={t("office.look.then")} busy={saving.busy} onPress={() => (wrong ? undefined : save())}>{t("office.look.go")}</Next>}
        <Btn wide icon="external-link" onClick={() => setWhole(true)}>{t("office.look.preview")}</Btn>
        {moved.length === 0 ? null : <p className="mut">{t("office.look.only")}</p>}
        <Trouble saving={saving} onRetry={save} />
      </>}
    >
      <div className="o-look">
        <div className="col" style={{ gap: 36 }}>
          <Part title={t("office.look.look")}>
            <div role="radiogroup" aria-label={t("office.look.look")} className="rows">
              {LOOKS.map((l) => (
                <label key={l} className="row o-radio">
                  <input type="radio" name="look" checked={l === look} onChange={() => onDraft({ page_look: l })} />
                  <span><b>{t(`office.look.${l}`)}</b><br /><span className="mut">{t(`office.look.${l}Sub`)}</span></span>
                </label>
              ))}
            </div>
          </Part>
          <Part title={t("office.look.colour")}>
            <div className="col" style={{ paddingTop: 14, gap: 10 }}>
              <div className="row" style={{ alignItems: "flex-end" }}><span className="o-swatch" style={{ background: colour === null ? "transparent" : hex }} /><div style={{ width: 170 }}><TextField label={t("office.look.typed")} placeholder="#1b2f7a" maxLength={7} value={typed} onChange={(e) => onDraft({ color: e.target.value })} /></div></div>
              {wrong ? <p className="row" role="status" style={{ color: "var(--danger-fg)" }}><Icon name="circle-alert" /><span>{t("office.look.wrong")}</span></p> : colour === null ? <p>{t("office.look.none")}</p> : colour.moved ? <div className="row"><span className="o-swatch" style={{ background: colour.shown }} /><p>{rich("office.look.moved", { a: hex, c: colour.shown })}</p></div> : <p>{t(colour.ink === DARK ? "office.look.staysDark" : "office.look.staysWhite")}</p>}
              <p className="mut">{t("office.look.wears")}</p>
            </div>
          </Part>
          <Part title={t("office.look.logo")}>
            <div className="row wrap" style={{ paddingTop: 14 }}>
              {logo === null ? <span className="o-logo none"><Icon name="file-up" size={24} /></span> : <img className="o-logo" src={logo} alt={t("office.look.logo")} />}
              <span className="grow">{name ?? t(logo === null ? "office.look.noLogo" : "office.look.hasLogo")}</span>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="vh" tabIndex={-1} aria-hidden="true" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
              <Btn icon="file-up" busy={saving.busy} onClick={() => file.current?.click()}>{t(logo === null ? "office.look.pick" : "office.look.other")}</Btn>
              {logo === null ? null : <Btn kind="quiet" onClick={() => { onDraft({ logo: null }); setName(null); }}>{t("office.look.off")}</Btn>}
            </div>
            {problem === null ? <p className="mut" style={{ paddingTop: 10 }}>{t("office.look.logoSay")}</p> : <p role="status" style={{ paddingTop: 10, color: "var(--danger-fg)" }}>{t(problem)}</p>}
          </Part>
        </div>
        <div className="o-phone">{phone}</div>
      </div>
      {whole ? <Sheet title={t("office.look.preview")} onClose={() => setWhole(false)}><div className="o-phone in">{phone}</div></Sheet> : null}
    </Office>
  );
}

/** One page of the members' side in what is chosen now. Only to look at: nothing in it can be pressed. */
function Phone({ port, club, look, colour, logo }: { port: PaneProps["port"]; club: PaneProps["club"]; look: string; colour: string; logo: string | null }) {
  const { t, dir, locale } = useI18n();
  const f = useFormat();
  const on = today(port);
  const born = `${Number(on.slice(0, 4)) - 11}-05-14`;
  const rules = (club.tables.fee_rules ?? []).filter((r) => (str(r["to_on"])?.slice(0, 10) ?? "9999") >= on);
  const departments = (club.tables.departments ?? []).filter((d) => yes(d["active"])).slice(0, 4);
  const price = (d: Row) => num(rules.find((r) => r["for_what"] === "department" && r["department_id"] === d["id"])?.["amount"]);
  const base = num(rules.find((r) => r["for_what"] === "club")?.["amount"]) ?? 0;
  const ticked = departments[2] ?? departments.at(-1);
  const sum = base + (ticked === undefined ? 0 : (price(ticked) ?? 0));
  const name = str(club.row?.["short_name"]) ?? str(club.row?.["club_name"]) ?? t("app.name");
  const child = t("office.look.child");
  return (
    <div inert aria-hidden="true" className="jy customer o-page" data-side="customer" data-theme="light" data-look={look} dir={dir} lang={locale} style={clubStyle(colour)}>
      <div className="row o-page-bar"><Icon name="arrow-left" size={20} />{logo === null ? null : <img src={logo} alt="" style={{ height: 28, maxWidth: 60, objectFit: "contain" }} />}<b className="grow wide-name">{name}</b><Icon name="globe" size={18} /><b>{locale.slice(0, 2).toUpperCase()}</b></div>
      <div className="o-page-main">
        <div className="o-page-way"><span className="done" /><span className="now" /><span /></div>
        <p><b>{t("office.look.step")}</b></p>
        <h2 style={{ fontSize: 26 }}>{t("office.look.which")}</h2>
        <p>{t("office.look.tick")}</p>
        <h3 style={{ fontSize: 23 }}>{child} <span className="mut" style={{ fontSize: 16, fontWeight: 400, fontFamily: "var(--font-body)" }}>{t("office.look.born", { year: born.slice(0, 4), n: ageOn(born, on) })}</span></h3>
        <ul className="rule rows">
          {departments.map((d) => <li key={String(d["id"])} className="row"><span className="grow"><Dep department={d} /></span>{price(d) === null ? null : <span className="tnum">{f.money(price(d)!)}</span>}<span className={d === ticked ? "o-box on" : "o-box"}>{d === ticked ? <Icon name="check" size={16} /> : null}</span></li>)}
        </ul>
      </div>
      <div className="o-page-foot"><b style={{ fontSize: 14, textTransform: "uppercase" }}>{t("office.look.for", { year: on.slice(0, 4) })}</b><p className="o-page-sum">{f.money(sum)}</p><div className="next slim"><span className="go">{t("office.look.goOn")}</span><Icon name="arrow-right" size={22} /></div></div>
    </div>
  );
}
