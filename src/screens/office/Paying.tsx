/** How each payer pays: by debit once a sheet is signed, else by transfer. The account is typed in here and never shown again. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Btn, TextField } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addMonths, checkIban } from "../../sepa/index.ts";
import { today, type StaffPort } from "../../staff/port.ts";
import { askToSign, nameOf, paperMandate } from "../../staff/ports/office.ts";
import { Ask, Part, saved, Trouble } from "./parts.tsx";

/** A sheet nobody has debited by for three years is no longer good. */
const GOOD_MONTHS = 36;

export function Paying({ port, payers }: { port: StaffPort; payers: readonly Row[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [types, setTypes] = useState<Row | null>(null);
  const me = port.me();
  const may = me.can("mandates", "create") && me.can("people", "update");
  if (payers.length === 0) return null;
  return (
    <Part title={t("office.paying.title")}>
      <ul className="rows">
        {payers.map((p) => {
          const debit = yes(p["has_mandate"]);
          const asked = str(p["mandate_asked_at"]);
          return (
            <li key={String(p["id"])} className="o-pay">
              <span><b><bdi>{nameOf(p)}</bdi></b><br />{debit ? t("office.paying.debit") : t("office.paying.transfer")}{!debit && asked !== null ? <span className="mut"> {t("office.paying.asked", { day: f.date(asked) })}</span> : null}</span>
              {may ? <span className="row wrap">
                {!debit && str(p["email"]) !== null ? <Btn icon="mail" busy={saving.busy} onClick={() => void saving.run(async () => { await askToSign(port, p); saved(t("office.paying.askedNow", { name: nameOf(p) })); })}>{t("office.paying.ask")}</Btn> : null}
                <Btn icon="pencil" onClick={() => setTypes(p)}>{debit ? t("office.paying.other") : t("office.paying.sheet")}</Btn>
              </span> : null}
            </li>
          );
        })}
      </ul>
      <Trouble saving={saving} />
      {types === null ? null : <Sheet port={port} payer={types} onClose={() => setTypes(null)} />}
    </Part>
  );
}

function Sheet({ port, payer, onClose }: { port: StaffPort; payer: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const on = today(port);
  const [holder, setHolder] = useState(nameOf(payer));
  const [iban, setIban] = useState("");
  const [signed, setSigned] = useState(on);
  const [tried, setTried] = useState(false);
  const is = checkIban(iban);
  const badIban = is.ok ? undefined : is.fault === "empty" ? t("office.set.need") : is.fault === "country" ? t("office.set.ibanWrong") : t("office.set.ibanTypo");
  const badDay = signed === "" ? t("office.set.need") : signed > on ? t("office.paying.future") : addMonths(signed, GOOD_MONTHS) < on ? t("office.paying.old") : undefined;
  const save = () => {
    setTried(true);
    if (!is.ok || badDay !== undefined || holder.trim() === "") return;
    void saving.run(async () => {
      await paperMandate(port, payer, { holder: holder.trim(), iban: is.iban, last4: is.last4, signedOn: signed });
      saved(t("office.paying.done", { name: nameOf(payer) }));
      onClose();
    });
  };
  return (
    <Ask title={t("office.paying.sheetTitle", { name: nameOf(payer) })} go={t("common.save")} saving={saving} onGo={save} onClose={onClose}>
      <p>{yes(payer["has_mandate"]) ? t("office.paying.sayOther") : t("office.paying.say")}</p>
      <TextField label={t("office.paying.holder")} maxLength={70} autoComplete="off" value={holder} onChange={(e) => setHolder(e.target.value)} error={tried && holder.trim() === "" ? t("office.set.need") : undefined} />
      <TextField label={t("office.paying.iban")} maxLength={42} autoComplete="off" spellCheck={false} hint={t("office.paying.ibanHint")} value={iban} onChange={(e) => setIban(e.target.value)} error={tried ? badIban : undefined} />
      <TextField label={t("office.paying.signed")} type="date" max={on} value={signed} onChange={(e) => setSigned(e.target.value)} error={tried ? badDay : undefined} />
    </Ask>
  );
}
