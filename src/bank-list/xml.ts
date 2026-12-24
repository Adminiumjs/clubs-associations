/**
 * A small XML reader for files from outside. It knows elements, attributes, text, CDATA and comments, and nothing that
 * can reach out or blow up: a DOCTYPE is refused, so there are no entities of the file's own, inside or outside, and
 * nothing is ever fetched. Size, depth and the number of elements are limited, and it doesn't call itself, so no depth
 * can break it.
 */

export interface Node {
  /** the name without its prefix; an element of another vocabulary is called "{other}name" */
  name: string;
  attributes: Record<string, string>;
  children: Node[];
  text: string;
}

export class XmlFault extends Error {}

const MOST_DEPTH = 60;
const MOST_NODES = 600_000;
const MOST_ATTRIBUTES = 40;
const NAME = /[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?/y;
const ATTRIBUTE = /\s+([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const SIGNS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function readText(raw: string): string {
  if (!raw.includes("&")) return raw;
  return raw.replace(/&([^;&]{0,12})(;?)/g, (_, name: string, end: string) => {
    if (end === "") throw new XmlFault("entity");
    if (Object.hasOwn(SIGNS, name)) return SIGNS[name]!;
    const code = /^#x[0-9a-f]{1,6}$/i.test(name) ? Number.parseInt(name.slice(2), 16) : /^#\d{1,7}$/.test(name) ? Number(name.slice(1)) : -1;
    const fits = code === 9 || code === 10 || code === 13 || (code >= 0x20 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff));
    if (!fits) throw new XmlFault("entity");
    return String.fromCodePoint(code);
  });
}

/** Reads a whole document; returns its first element and the vocabulary (namespace) that belongs to it. */
export function readXml(source: string): { root: Node; vocabulary: string } {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  let at = 0;
  let nodes = 0;
  let root: Node | null = null;
  let vocabulary = "";
  // What each prefix stands for, one entry for each open element; most elements share the one of their parent.
  const open: { node: Node; tag: string; spaces: Map<string, string> }[] = [];

  while (at < text.length) {
    const inside = open.at(-1);
    if (text[at] !== "<") {
      let end = text.indexOf("<", at);
      if (end < 0) end = text.length;
      const raw = text.slice(at, end);
      if (inside) inside.node.text += readText(raw);
      else if (raw.trim() !== "") throw new XmlFault("text outside");
      at = end;
    } else if (text.startsWith("<!--", at)) {
      const end = text.indexOf("-->", at + 4);
      if (end < 0) throw new XmlFault("comment");
      at = end + 3;
    } else if (text.startsWith("<![CDATA[", at)) {
      const end = text.indexOf("]]>", at + 9);
      if (end < 0 || !inside) throw new XmlFault("cdata");
      inside.node.text += text.slice(at + 9, end);
      at = end + 3;
    } else if (text.startsWith("<!", at)) {
      throw new XmlFault("doctype");
    } else if (text.startsWith("<?", at)) {
      const end = text.indexOf("?>", at + 2);
      if (end < 0) throw new XmlFault("instruction");
      at = end + 2;
    } else if (text[at + 1] === "/") {
      const end = text.indexOf(">", at);
      if (end < 0 || !inside || text.slice(at + 2, end).trimEnd() !== inside.tag) throw new XmlFault("end");
      open.pop();
      at = end + 1;
    } else {
      if (root && !inside) throw new XmlFault("second root");
      NAME.lastIndex = at + 1;
      const tag = NAME.exec(text)?.[0];
      if (tag === undefined) throw new XmlFault("name");
      at += 1 + tag.length;
      const attributes: Record<string, string> = Object.create(null) as Record<string, string>;
      let spaces = inside?.spaces ?? new Map<string, string>();
      for (let count = 0; ; count += 1) {
        ATTRIBUTE.lastIndex = at;
        const found = ATTRIBUTE.exec(text);
        if (!found) break;
        const name = found[1]!;
        if (count >= MOST_ATTRIBUTES || spaces.size > MOST_ATTRIBUTES) throw new XmlFault("too much");
        if (name in attributes) throw new XmlFault("attribute twice");
        const value = readText(found[2] ?? found[3] ?? "");
        attributes[name] = value;
        if (name === "xmlns" || name.startsWith("xmlns:")) spaces = new Map(spaces).set(name.slice(6), value);
        at = ATTRIBUTE.lastIndex;
      }
      while (/\s/.test(text[at] ?? "")) at += 1;
      const empty = text[at] === "/";
      if (text[empty ? at + 1 : at] !== ">") throw new XmlFault("tag");
      at += empty ? 2 : 1;

      nodes += 1;
      if (nodes > MOST_NODES || open.length >= MOST_DEPTH) throw new XmlFault("too much");
      const colon = tag.indexOf(":");
      const own = spaces.get(colon < 0 ? "" : tag.slice(0, colon)) ?? "";
      if (!root) vocabulary = own;
      const node: Node = { name: own === vocabulary ? tag.slice(colon + 1) : `{other}${tag}`, attributes, children: [], text: "" };
      if (inside) inside.node.children.push(node);
      else root = node;
      if (!empty) open.push({ node, tag, spaces });
    }
  }
  if (!root || open.length > 0) throw new XmlFault("not closed");
  return { root, vocabulary };
}

export const all = (node: Node | undefined, name: string): Node[] => node?.children.filter((child) => child.name === name) ?? [];

/** The first element down a path such as "Acct/Id/IBAN". */
export function first(node: Node | undefined, path: string): Node | undefined {
  let at = node;
  for (const name of path.split("/")) at = at?.children.find((child) => child.name === name);
  return at;
}

export const textAt = (node: Node | undefined, path: string): string | null => first(node, path)?.text.trim() || null;
