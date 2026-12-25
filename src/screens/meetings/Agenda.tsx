/** The items of a meeting. Before anybody is invited they are moved by their handle, or with the arrow keys; afterwards they stand. */
import { useRef, useState, type PointerEvent } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Btn, Chip, classes, Icon } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { missingIn, putInOrder } from "../../staff/ports/meetings.ts";
import { changed } from "../../staff/state.ts";
import { Sect } from "../money/parts.tsx";
import { kindText, Trouble, wordFor } from "./parts.tsx";
import { fromText, wordingOf } from "./logic/sheet.ts";

const moved = (list: readonly string[], from: number, to: number): string[] => {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
};
export function Agenda({ port, items, edit, locked = false, onEdit }: { port: StaffPort; items: readonly Row[]; edit: boolean; locked?: boolean; onEdit?: (item: Row | "new") => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const list = useRef<HTMLUListElement>(null);
  /** The order while it is being changed: by hand first, saved when let go. */
  const [order, setOrder] = useState<string[] | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const by = new Map(items.map((i) => [String(i["id"]), i]));
  const ids = items.map((i) => String(i["id"]));
  const now = order !== null && order.length === ids.length && order.every((id) => by.has(id)) ? order : ids;
  const missing = new Set(missingIn(items).map((i) => String(i["id"])));
  const keep = (next: readonly string[]) => void saving.run(async () => {
    try {
      await putInOrder(port, next.map((id) => by.get(id)!));
    } finally {
      changed();
      setOrder(null);
    }
  });
  const step = (id: string, by: number) => {
    const at = now.indexOf(id);
    const to = at + by;
    if (saving.busy || to < 0 || to >= now.length) return;
    const next = moved(now, at, to);
    setOrder(next);
    keep(next);
  };
  const drag = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (held !== id || list.current === null) return;
    const rows = [...list.current.children];
    const over = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    const at = now.indexOf(id);
    const to = over < 0 ? rows.length - 1 : over > at ? over - 1 : over;
    if (to !== at) setOrder(moved(now, at, to));
  };
  const drop = () => {
    setHeld(null);
    if (order !== null && order.join() !== ids.join()) keep(order);
    else setOrder(null);
  };
  const under = (item: Row): string | null => {
    if (item["kind"] === "statutes") return missing.has(String(item["id"])) ? null : wordingOf(str(item["text"])).old === "" ? t("gm.i.withNew") : t("gm.i.withBoth");
    return firstLine(str(item["text"]));
  };
  return (
    <Sect id="gm-items" title={t("gm.items", { n: items.length, word: wordFor(t, items.length) })} right={edit && onEdit !== undefined ? <Btn icon="plus" onClick={() => onEdit("new")}>{t("gm.addItem")}</Btn> : locked ? <Chip icon="lock">{t("gm.locked")}</Chip> : undefined}>
      <Trouble saving={saving} />
      <ul className="gm-items" ref={list}>
        {now.map((id, i) => {
          const item = by.get(id)!;
          const title = str(item["title"]) ?? "";
          return (
            <li key={id} className={classes(edit && "ed", held === id && "held")}>
              {edit ? (
                <button type="button" className="gm-grip" aria-label={t("gm.moveItem", { n: i + 1, title })} disabled={saving.busy}
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setHeld(id); }} onPointerMove={(e) => drag(e, id)} onPointerUp={drop} onPointerCancel={drop}
                  onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); step(id, e.key === "ArrowUp" ? -1 : 1); } }}>
                  <Icon name="grip-vertical" size={20} />
                </button>
              ) : null}
              <b className="no">{i + 1}</b>
              <div className="what">
                <b><bdi>{title}</bdi></b>
                {missing.has(id) ? <p className="bad">{t("gm.i.missing")}</p> : under(item) === null ? null : <p className="gm-under"><bdi>{under(item)}</bdi></p>}
                {yes(item["late"]) ? <p className="mut">{t("gm.i.late")}</p> : null}
              </div>
              <span className="kind">{kindText(t, item)}</span>
              {edit && onEdit !== undefined ? <span className="do">{missing.has(id) ? <Btn onClick={() => onEdit(item)}>{t("gm.i.addWording")}</Btn> : <Btn kind="quiet" aria-label={t("gm.i.changeWho", { title })} onClick={() => onEdit(item)}>{t("gm.i.change")}</Btn>}</span> : null}
            </li>
          );
        })}
      </ul>
      {items.length === 0 ? <p className="rule mut" style={{ paddingTop: 12 }}>{t("gm.noItems")}</p> : null}
    </Sect>
  );
}
const firstLine = (text: string | null): string | null => {
  const first = text === null ? undefined : fromText(text).find((b) => b.kind === "text" || b.kind === "quote");
  return first !== undefined && "text" in first ? first.text : null;
};
