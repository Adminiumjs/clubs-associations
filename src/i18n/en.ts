/** The English words, and the type of every key: what a page falls back to when a language has no word. */
import book from "../../translations/book/en-US.json" with { type: "json" };
import importing from "../../translations/import/en-US.json" with { type: "json" };
import meetings from "../../translations/meetings/en-US.json" with { type: "json" };
import member from "../../translations/member/en-US.json" with { type: "json" };
import money from "../../translations/money/en-US.json" with { type: "json" };
import office from "../../translations/office/en-US.json" with { type: "json" };
import shared from "../../translations/shared/en-US.json" with { type: "json" };
import sport from "../../translations/sport/en-US.json" with { type: "json" };

export const EN = { ...shared, ...member, ...office, ...money, ...meetings, ...book, ...sport, ...importing } as const;
export type MessageKey = keyof typeof EN;
