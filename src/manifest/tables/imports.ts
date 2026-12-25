/**
 * A list of members brought in from a spreadsheet: which rows came with it, so that a save sent again finds the first one's rows
 * and the whole of it can be taken back. The sheet itself is never kept: `sheet` and `plan` are fingerprints, which tell the same
 * list from another one and say nothing about anybody on it.
 */
import { at, choice, createdAt, fk, id, int, opt, pressKey, staffUser, stampNow, stampWho, table, text, who, type Column, type Table } from "../columns.ts";

export const IMPORT_STATES = { writing: "Being brought in", done: "Brought in", undoing: "Being taken back", undone: "Taken back|list" };
export const IMPORTS: Table = table("imports", "List brought in", "Lists brought in", [
  id,
  createdAt,
  choice("state", "State", IMPORT_STATES, { default: "writing", tones: { writing: "info", done: "pos", undoing: "warn", undone: "neutral" } }),
  text("sheet", 64, "Fingerprint of the list"),
  text("plan", 64, "Fingerprint of what is saved"),
  int("people_wanted", "People on the list"),
  // Set while one is under way, and unique: two people never bring in two lists at the same time.
  text("under_way", 8, "Under way", { ...opt, unique: true }),
  staffUser("started_by", "Started by", { ...opt, maxLength: 36, rules: who("create") }),
  text("started_name", 120, "Brought in by", { ...opt, rules: { ...stampWho, personal: false } }),
  at("done_at", "Brought in|day", { ...opt, rules: stampNow("state", ["done"]) }),
  at("undone_at", "Taken back|list, day", { ...opt, rules: stampNow("state", ["undone"]) }),
  pressKey,
]);
export const IMPORT_PARTS: Table = table(
  "import_parts",
  "Part of a list",
  "Parts of a list",
  [id, createdAt, fk("import_id", "imports", "List"), choice("what", "What", { people: "People", households: "Households", members: "Members", mandates: "Mandates" }), int("part_no", "Part"), pressKey],
  { unique: [["import_id", "what", "part_no"]] },
);
/** On every row that came with a list: the part it came in. */
export const FROM_LIST: Column = fk("import_part_id", "import_parts", "Came with a list", true);
