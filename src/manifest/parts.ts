/**
 * The parts a club switches on and off. What belongs to one says so (`module`): its tables are then written by nobody, its
 * mails are not queued and its public doors answer as if they were not there. Members, departments and fees are always on.
 */
import { l } from "./labels.ts";

export const SPORT = "sport";
export const HOURS = "hours";
export const MEETINGS = "meetings";
export const GIFTS = "gifts";
export const BOOK = "book";
export const PART_IDS = [SPORT, HOURS, MEETINGS, GIFTS, BOOK] as const;

const part = (id: string, label: string) => ({ id, label: l(label), default: "on" });
export const MODULES = [part(SPORT, "Training"), part(HOURS, "Helping and hours"), part(MEETINGS, "General meeting"), part(GIFTS, "Gifts and receipts"), part(BOOK, "Cash book")];
export type PartKey = (typeof PART_IDS)[number];
