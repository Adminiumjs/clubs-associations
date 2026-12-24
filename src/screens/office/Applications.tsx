/** Who asked to join: the ones who wait first, and what became of the others as long as it is kept. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { StateChip } from "../../components/club.tsx";
import { useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { byId, groupBy, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { listOf, nameOf } from "../../staff/ports/office.ts";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Deps, Office, Part, To, ToBtn } from "./parts.tsx";

export default function Applications({ port }: ScreenProps) {
  const { t, list } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const [applications, people, departments, page] = await Promise.all([port.rows("applications", { order: "id.desc" }), port.rows("application_people"), port.rows("departments"), port.customerPage().catch(() => null)]);
    return { applications, people: groupBy(people, "application_id"), departments: byId(departments), page };
  }, [port, version]));
  const [copied, setCopied] = useState(false);
  const title = t("nav.applications");
  if (read.status === "loading") return <Office title={title}><Loading /></Office>;
  if (read.status === "error") return <Office title={title}><NotRead error={read.error} onRetry={read.reload} /></Office>;
  const { applications, people, departments, page } = read.value;
  const open = applications.filter((a) => a["state"] === "new").reverse();
  const closed = applications.filter((a) => a["state"] !== "new");
  const link = page?.url == null ? null : `${page.url.replace(/\/$/, "")}/join`;
  const row = (a: Row) => {
    const who = people.get(String(a["id"])) ?? [];
    const names = list(who.map((p) => nameOf(p)));
    const wanted = [...new Set(who.flatMap((p) => listOf(p["departments_wanted"])))].map((d) => departments.get(d)).filter((d) => d !== undefined);
    return (
      <li key={String(a["id"])} className="o-asked">
        <span className="mut">{f.date(String(a["created_at"]))}</span>
        <div><p><To view="application" rest={String(a["id"])} className="o-link"><b style={{ fontSize: 19 }}><bdi>{nameOf(a) || names || t("office.app.emptied")}</bdi></b></To></p>{names === "" || names === nameOf(a) ? null : <p><bdi>{names}</bdi></p>}</div>
        <div>{wanted.length === 0 ? null : <Deps list={wanted} />}</div>
        <StateChip of="applications" state={a["state"]} />
      </li>
    );
  };
  return (
    <Office title={title} say={open.length === 0 ? t("office.app.none") : t("office.app.count", { n: open.length })}
      side={
        <Part title={t("office.app.how")} small>
          <div className="col" style={{ paddingTop: 12 }}>
            {link === null ? <p>{t("office.app.noPage")}</p> : <><p>{t("office.app.page")}</p><p style={{ overflowWrap: "anywhere" }}><a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, "")}</a></p><Btn icon={copied ? "check" : "copy"} onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => undefined)}>{t(copied ? "office.write.copied" : "office.app.copy")}</Btn></>}
            <p>{t("office.app.paper")}</p>
            <ToBtn view="members" rest="new" icon="plus">{t("office.app.paperGo")}</ToBtn>
          </div>
        </Part>
      }>
      {open.length === 0 ? <div className="rule row" style={{ paddingTop: 18 }}><Icon name="check" size={24} /><p>{t("office.app.noneSub")}</p></div> : <ul className="rule rows">{open.map(row)}</ul>}
      {closed.length === 0 ? null : <Part title={t("office.app.closed")} small><ul className="rows">{closed.slice(0, 50).map(row)}</ul><p className="mut" style={{ paddingTop: 10 }}>{t("office.app.kept")}</p></Part>}
    </Office>
  );
}
