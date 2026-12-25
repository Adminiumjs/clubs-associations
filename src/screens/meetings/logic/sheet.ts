/**
 * The minutes as text. A sheet is kept as plain lines that anybody can read without the app: a line that starts with `#` is a
 * heading, `##` an item, `>` a wording that is quoted, `~` somebody who signs. What was signed is shown from these lines alone,
 * so nothing that is changed later in the club's rows changes a word of it.
 */
export type Block =
  | { kind: "club" | "title" | "text" | "quote"; text: string }
  | { kind: "item"; no: string; title: string }
  | { kind: "sign"; name: string; as: string };

const line = (text: string): string => text.replace(/\s*\n\s*/g, " ").trim();
/** What somebody typed never turns into a heading or a signature by its first letter. */
const plain = (text: string): string => (/^[#>~\\]/.test(text) ? `\\${text}` : text);
const lines = (text: string): string[] => text.split("\n").map((x) => x.trim()).filter((x) => x !== "");

export function toText(blocks: readonly Block[]): string {
  return blocks.flatMap((b): string[] => {
    if (b.kind === "title") return [`# ${line(b.text)}`];
    if (b.kind === "item") return [`## ${b.no} ${line(b.title)}`];
    if (b.kind === "sign") return [`~ ${line(b.name).replaceAll("|", "/")} | ${line(b.as)}`];
    if (b.kind === "quote") return lines(b.text).map((x) => `> ${x}`);
    return lines(b.text).map(plain);
  }).join("\n");
}
export function fromText(text: string): Block[] {
  const all = lines(text);
  return all.map((x, i): Block => {
    const item = /^## (\S+) (.*)$/.exec(x);
    if (item !== null) return { kind: "item", no: item[1]!, title: item[2]! };
    if (x.startsWith("# ")) return { kind: "title", text: x.slice(2) };
    if (x.startsWith("> ")) return { kind: "quote", text: x.slice(2) };
    const sign = /^~ (.*?) \| (.*)$/.exec(x);
    if (sign !== null) return { kind: "sign", name: sign[1]!, as: sign[2]! };
    return { kind: i === 0 && all[1]?.startsWith("# ") === true ? "club" : "text", text: x.replace(/^\\/, "") };
  });
}

// ── the draft: what somebody adds to an item, before anything is signed ──
/** Kept by the number of the item, which does not change any more once everybody was invited. "0" is the whole of a second sheet. */
export function notesOf(draft: string | null): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (draft ?? "").split(/^(?=## )/m)) {
    const found = /^## (\S+)\n([\s\S]*)$/.exec(part);
    if (found !== null && found[2]!.trim() !== "") out.set(found[1]!, found[2]!.trim().replace(/^\\/gm, ""));
  }
  return out;
}
export function withNote(draft: string | null, no: string, text: string): string | null {
  const all = notesOf(draft);
  if (text.trim() === "") all.delete(no);
  else all.set(no, text.trim());
  const list = [...all].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => `## ${k}\n${v.replace(/^(?=[#\\])/gm, "\\")}`);
  return list.length === 0 ? null : list.join("\n\n");
}

// ── a change of the statutes: the wording of today and the new one ──
export interface Wording { old: string; new: string }
/** The quoted lines of an item: the last ones are the new wording, the ones before them today's. A line after today's alone waits for the new one. Without any, the whole text is the new one. */
export function wordingOf(text: string | null): Wording {
  const groups: string[][] = [];
  let open = false;
  for (const x of lines(text ?? "")) {
    if (x.startsWith("> ")) {
      if (!open) groups.push([]);
      groups.at(-1)!.push(x.slice(2));
    }
    open = x.startsWith("> ");
  }
  if (groups.length === 0) return { old: "", new: (text ?? "").trim() };
  if (groups.length === 1 && !open) return { old: groups[0]!.join("\n"), new: "" };
  return { old: groups.length > 1 ? groups[0]!.join("\n") : "", new: groups.at(-1)!.join("\n") };
}
/** Everybody who is invited reads both; a part that is new, or is to go, says so in the other half. */
export const isWhole = (w: Wording): boolean => w.old.trim() !== "" && w.new.trim() !== "";
export function wordingText(w: Wording, words: { today: string; proposed: string }): string | null {
  const quote = (text: string) => lines(text).map((x) => `> ${x}`).join("\n");
  if (w.new.trim() === "" && w.old.trim() === "") return null;
  return [...(w.old.trim() === "" ? [] : [words.today, quote(w.old)]), words.proposed, ...(w.new.trim() === "" ? [] : [quote(w.new)])].join("\n");
}

/** Last year's items for this year's meeting: every year named in a title moves on with it. */
export const nextYears = (title: string, by: number): string => title.replace(/\b20\d\d\b/g, (y) => String(Number(y) + by));
