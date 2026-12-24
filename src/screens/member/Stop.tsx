/** "It was not me": opened from the mail about a new account. It names four figures and a day, and does one thing. */
import type { MemberProps } from "../../app/memberScreens.ts";
import { MemberPage } from "../../components/MemberPage.tsx";
import { Next } from "../../components/club.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Mono } from "../../components/ui.tsx";
import { dayOf } from "../../data/public/people.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";
import { Read, Why, WriteTo } from "./parts.tsx";

export default function Stop({ port }: MemberProps) {
  const { t, rich } = useI18n();
  const held = port.holds("mandate");
  const read = useAsync(async () => (held ? ((await port.rows("mandate", { limit: 1 }))[0] ?? null) : null), [port, held]);
  const row = read.status === "ready" ? read.value : null;
  if (read.status === "ready" && row === null)
    return <MemberPage title={t("mb.link.ended")}><p>{t("mb.stop.gone")}</p><p>{t("mb.stop.bank")}</p><p>{rich("mb.stop.write", { m: <WriteTo port={port} /> })}</p></MemberPage>;
  return (
    <MemberPage title={t(row === null || row["state"] === "active" ? "mb.stop.title" : "mb.stop.done")}>
      <Read of={read}>{() => <Shown port={port} row={row!} onDone={read.reload} />}</Read>
    </MemberPage>
  );
}
function Shown({ port, row, onDone }: { port: PublicPort; row: Row; onDone: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const last = <b><bdi dir="ltr">… {str(row["last4"]) ?? ""}</bdi></b>;
  const signed = dayOf(row["signed_on"]);
  if (row["state"] !== "active")
    return (
      <>
        <div role="status"><Why icon="check">{rich("mb.stop.doneSub", { a: last })}</Why></div>
        <p>{t("mb.stop.next")}</p>
        <p>{t("mb.stop.bank")}</p>
        <p>{rich("mb.stop.write", { m: <WriteTo port={port} /> })}</p>
      </>
    );
  const stop = () => void saving.run(async () => {
    await port.change("mandate", String(row["id"]), { state: "ended" });
    onDone();
  });
  return (
    <>
      <p className="mb-lead">{signed === null ? rich("mb.stop.sub", { a: last }) : rich("mb.stop.subOn", { a: last, d: <b>{f.date(signed)}</b> })}</p>
      <p>{t("mb.owe.mandate")} <Mono>{str(row["reference"]) ?? ""}</Mono></p>
      <Failed saving={saving} onRetry={stop} />
      <Next busy={saving.busy} icon="ban" line={t("mb.stop.line")} onPress={stop}>{t("mb.stop.go")}</Next>
      <p>{t("mb.stop.wasMe")}</p>
    </>
  );
}
