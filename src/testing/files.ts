/** Every contract file, and by its place here the twelve ports it takes from `CONTRACT_PORT_BASE`, four a database. A new file goes last. */
export const FILES = ["base", "first-day", "blockers", "roles", "doors", "keeping", "install", "large", "office", "money", "meetings", "book", "sport", "member", "import", "large-meeting", "mails", "year", "emptied", "transfers", "settling", "cash", "billing", "silent-mail", "switched-off", "needed-again", "parents", "to-whom", "reach", "sample-out", "erased", "late", "twice", "currency"] as const;
export type FileName = (typeof FILES)[number];
