/**
 * The life of each row: which move is allowed, from where, by whom and on which condition, and the ones Adminium makes by
 * itself when a day has passed. A page only offers what stands here; it decides nothing.
 */
import { BOARD } from "./role-keys.ts";

type Word = Record<string, unknown>;
const is = (column: string, eq: string | number) => ({ column, eq });
const to = (state: string, ...conditions: Word[]) => ({ to: state, requires: { where: conditions } });
/** By night, before anybody is up. */
const NIGHT = "03:00";
const life = (initial: string, moves: Record<string, unknown[]>, more: Word = {}): Word => ({ column: "state", initial, moves, ...more });

/** So long after the board's decision somebody may object, and the board may take it back. */
export const OBJECT_DAYS = 28;

export const STATES: Record<string, Word> = {
  // Active is Adminium's to write, once both proofs are there; coming of age ends it.
  // Let in again it starts from nothing: both proofs are asked for anew, whoever does it and by whichever door.
  guardian_links: life("waiting", { waiting: ["active", "ended"], active: ["waiting", "ended"], ended: [{ to: "waiting", undo: true, clears: ["guardian_proved_at", "child_accepted_at", "office_confirmed_at", "ended_at", "ended_by", "of_age_asked_at"] }] }),
  // One way, and back the whole way: a list that is being taken back takes no more rows in.
  imports: life("writing", { writing: ["done", "undoing"], done: ["undoing"], undoing: ["undone"], undone: [] }, { children: { import_parts: { via: "import_id", createIn: ["writing"] } } }),
  consents: life("given", { given: ["withdrawn"], withdrawn: [] }),
  photo_noes: life("stands", { stands: ["taken_back"], taken_back: [] }),
  members: life(
    "active",
    {
      active: ["leaving", { to: "struck", roles: [BOARD] }, { to: "excluded", roles: [BOARD] }, "died"],
      // Whoever has given notice can still be struck off before the last day.
      // Whoever stays after all has no last day: from one the club would count the years until their papers go.
      leaving: ["left", { to: "active", undo: true, clears: ["leaves_on"] }, { to: "struck", roles: [BOARD] }, { to: "excluded", roles: [BOARD] }, "died"],
      left: [],
      // The board thinks better of it, within the four weeks for objecting: the same membership, with the same number.
      struck: [{ to: "active", undo: true, roles: [BOARD], clears: ["leaves_on", "left_reason", "board_reason", "told_on", "told_how"], requires: { time: { before: { column: "leaves_on", time: "00:00", plus: { days: OBJECT_DAYS + 1 } } } } }],
      excluded: [],
      died: [],
    },
    { timed: [{ from: "leaving", to: "left", at: { column: "leaves_on", time: NIGHT, plus: { days: 1 } } }] },
  ),
  applications: life("new", { new: ["accepted", "refused"], accepted: [], refused: [] }),
  notices: life("new", { new: ["confirmed", "withdrawn"], confirmed: ["withdrawn"], withdrawn: [] }),
  fee_runs: life(
    "writing",
    {
      writing: [to("checked", is("complete", 1))],
      checked: [to("writing", is("looked", 0)), to("announced", is("ready", 1))],
      announced: [to("closed", is("unsent", 0))],
      closed: [],
    },
    // Told is told: the term, the day and the sum of a run stay as they were announced. Only the days of its bank file may still move.
    { lock: { when: ["announced", "closed"], except: ["file_from", "file_until", "file_last_call"] }, children: { fee_run_parts: { via: "run_id", createIn: ["writing"] }, dues: { via: "run_id", createIn: ["writing", "announced", "closed"], changeIn: ["writing", "announced", "closed"] } } },
  ),
  bills: life(
    "draft",
    {
      draft: [{ to: "announced", requires: { linked: [{ via: "run_id", where: [is("state", "announced")] }] } }],
      // While money lies on it, it is given back first, or set against another bill.
      announced: [to("cancelled", is("in_file", 0), is("holds_money", 0))],
      cancelled: [],
    },
    // A bill that went out is never thrown away: it is cancelled, and stays with its number.
    { lock: { when: ["announced", "cancelled"], except: ["due_on", "way", "cancel_reason", "told_again_at", "posted_on"] }, children: { dues: { via: "bill_id", changeIn: ["draft", "cancelled"] }, debit_lines: { via: "bill_id", createIn: ["announced"] } } },
  ),
  refunds: life("noted", { noted: ["paid", "dropped"], paid: [], dropped: [] }),
  mandates: life(
    "active",
    { active: ["ended", "lapsed"], ended: [], lapsed: [] },
    { supersedes: { by: "payer_id", from: ["active"], to: "ended" }, timed: [{ from: "active", to: "lapsed", at: { column: "lapses_on", time: NIGHT } }] },
  ),
  debit_files: life(
    "made",
    { made: ["sent", to("withdrawn", is("still_sent", 0))], sent: [to("booked", is("still_sent", 0)), to("withdrawn", is("still_sent", 0))], booked: [], withdrawn: [] },
    { children: { debit_lines: { via: "file_id", createIn: ["made"] } } },
  ),
  debit_lines: life("sent", { sent: ["booked", "refused", "withdrawn"], booked: ["returned"], refused: [], returned: [], withdrawn: [] }),
  trainings: life("planned", { planned: ["held", "cancelled"], held: [], cancelled: [{ to: "planned", undo: true, clears: ["why"], requires: { time: { before: { column: "starts_at" } } } }] }),
  meetings: life(
    "planned",
    {
      planned: [{ to: "invited", requires: { children: { agenda_items: 1 } } }, "called_off"],
      invited: ["held", "called_off"],
      held: ["signed"],
      signed: [],
      called_off: [],
    },
    // Whoever was invited read the agenda: it stays. What the meeting itself takes in is added below it. Once the minutes are signed, who was there and what was decided stay as they are.
    { lock: { when: ["signed"] }, children: { agenda_items: { via: "meeting_id", createIn: ["planned", "invited"], changeIn: ["planned"] }, meeting_people: { via: "meeting_id", lock: true }, results: { via: "meeting_id", lock: true } } },
  ),
  minutes: life("draft", { draft: ["signed"], signed: [] }, { lock: { when: ["signed"] } }),
  donations: life("received", { received: [to("returned", is("receipted", 0))], returned: [] }, { create: { requires: { where: [{ column: "amount", gt: 0 }] } } }),
  // Shut once it is issued, with its gifts; only a withdrawn one lets go of them, so that each can stand on a new one.
  receipts: life(
    "making",
    { making: [{ to: "issued", requires: { children: { receipt_lines: 1 } } }, "withdrawn"], issued: ["withdrawn"], withdrawn: [] },
    { lock: { when: ["issued", "withdrawn"], except: ["reason"] }, children: { receipt_lines: { via: "receipt_id", lock: true, release: { when: ["withdrawn"], columns: ["donation_id"] } } } },
  ),
  book_years: life(
    "open",
    { open: ["checking"], checking: ["open", { to: "closed", roles: [BOARD], requires: { where: [is("unsorted", 0), is("wrong_year", 0)] } }], closed: [] },
    { lock: { when: ["closed"] }, children: { entries: { via: "year_id", lock: true }, entry_slips: { via: "year_id", lock: true }, book_months: { via: "year_id", lock: true }, year_balances: { via: "year_id", lock: true } } },
  ),
  // Its days are never moved, open or not: a month pushed over another would take that one's lines.
  book_months: life(
    "open",
    { open: [to("closed", is("unsorted", 0))], closed: [] },
    { lock: { when: ["open", "closed"], except: ["held"] }, create: { requires: { where: [is("in_place", 1)] } }, children: { entries: { via: "month_id", createIn: ["open"], changeIn: ["open"] } } },
  ),
};
