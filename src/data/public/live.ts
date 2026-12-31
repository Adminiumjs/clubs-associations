/** The members' port on a live Adminium: a public client for each browser key, made when its first door is asked. */
import { createPublicClient, pictureUrl, PublicApiError, type HeldSession, type PublicClient, type PublicConfig, type PublicGuardianLink, type TreeRows } from "@adminiumjs/public-client";
import type { CustomerConfig } from "@adminiumjs/public-client/config";
import { frameStore } from "@adminiumjs/public-client/frame";

import { APP_KEY } from "../../surface-nav.ts";
import { codeOf, idOf, str, type Row } from "../rows.ts";
import { keyOf, refOf } from "./doors.ts";
import { LEGAL_KINDS, Refused, SIGNED_OUT, type Door, type DoorQuery, type FamilyLink, type KeyName, type PublicPort } from "./port.ts";

/** The most rows a door gives at once. */
const PAGE = 100;
/** A save that got no answer, or was told to wait, is sent again by itself: after so many milliseconds, with the same key. */
export const AGAIN = [2_000, 5_000, 15_000] as const;
/** The keys whose way in is a link in a mail. */
const BY_LINK = ["bill", "mandate", "decision"] as const;

/** What a stranger reads too. */
const OPEN_TO_ALL: ReadonlySet<Door> = new Set<Door>(["settings", "departments", "groups", "slots", "kinds", "fees", "steps", "join"]);

const said = (error: unknown): never => {
  if (error instanceof PublicApiError) throw new Refused(error.status, error.code, error.message, (error as { params?: Record<string, unknown> }).params ?? {});
  throw error;
};
const below = (children: Record<string, readonly Row[]> | undefined): TreeRows | undefined => (children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, rows]) => [ref, rows.map((values) => ({ values }))])));
/** A key is text everywhere in this app, as it stands in an address. */
const keyed = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]));
const linkOf = (one: PublicGuardianLink): FamilyLink => ({
  id: one.id, person: one.person.key, name: one.person.name ?? "", reaches: one.reaches, ended: one.ended, proved: one.guardianProved, checked: one.officeConfirmed, endsUnlessAgreed: one.endsUnlessAgreed ?? null,
});

/** What the tab kept of a session; nothing when it is over, or is none. */
function heldIn(text: string | null): HeldSession | null {
  try {
    const held = JSON.parse(text ?? "null") as HeldSession | null;
    return typeof held?.token === "string" && held.expiresAt > Date.now() ? held : null;
  } catch {
    return null;
  }
}
interface Options { framed?: boolean; fetchImpl?: typeof fetch; wait?: (ms: number) => Promise<unknown>; /** So many milliseconds what was read counts as read: going round the pages of a family asks for the same rows again and again. */ keep?: number }
/** Null when the page has no key to ask with. */
export async function livePublic(config: Pick<CustomerConfig, "baseUrl" | "publishableKey" | "publicKeys" | "rehearsal">, { framed = false, fetchImpl, keep = 0, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: Options = {}): Promise<PublicPort | null> {
  const send: typeof fetch = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  const clients = new Map<KeyName, PublicClient>();
  const configs = new Map<KeyName, PublicConfig>();
  /** One more for each child, on the same session: every request of it says whom it is for. */
  const children = new Map<string, PublicClient>();
  // A tab that is loaded again, or comes back from the pay page, keeps who signed in and the row it was opened on: in this tab only.
  const store = frameStore();
  const kept = (key: KeyName) => `${APP_KEY}-link-${key}`;
  const SIGNED_IN = `${APP_KEY}-signed-in`;
  let session = heldIn(store.get(SIGNED_IN));
  const made = (options: Parameters<typeof createPublicClient>[0]): PublicClient => {
    const next = createPublicClient(options);
    if (next === null) throw new Refused(404, "PUBLIC_KEY_MISSING", "this page has no key to ask with");
    return next;
  };
  /** Somebody of the club who rehearses paying: Adminium gives their own token to them alone, and a payment is then a trial. */
  const csrfToken = () => config.rehearsal?.csrfToken;
  const client = (key: KeyName): PublicClient => {
    const there = clients.get(key);
    if (there !== undefined) return there;
    const next = made({
      baseUrl: config.baseUrl, publishableKey: (key === "customer" ? config.publishableKey : config.publicKeys?.[key]) ?? "", humanCheck: { claim: true }, framed, fetch: send, csrfToken,
      ...(key === "customer"
        ? {
            onSessionChange: (held: HeldSession | null) => {
              session = held;
              if (held === null) store.remove(SIGNED_IN);
              else store.set(SIGNED_IN, JSON.stringify(held));
              children.clear();
            },
            ...(session === null ? {} : { session }),
          }
        : {}),
    });
    clients.set(key, next);
    return next;
  };
  const forChild = (child: string): PublicClient => {
    const there = children.get(child);
    if (there !== undefined) return there;
    const next = made({
      baseUrl: config.baseUrl, publishableKey: config.publishableKey, framed,
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("x-adminium-public-for", child);
        return send(input, { ...init, headers });
      },
      ...(session === null ? {} : { session }),
    });
    children.set(child, next);
    return next;
  };
  if (config.publishableKey === "") return null;
  const site = await client("customer").config();
  configs.set("customer", site);
  const offset = site.now === undefined ? 0 : Date.parse(site.now) - Date.now();

  const open = async (key: KeyName, token: string): Promise<boolean> => {
    // A sign-in link by mail is one thing, the link a row carries another.
    const opened = await (key === "customer" ? client(key).openLink(token).then((home) => home !== false) : client(key).openShared(token).then((how) => how === "opened")).catch((error: unknown) => {
      if (error instanceof PublicApiError && error.status < 500 && error.status !== 429) return false;
      return said(error);
    });
    if (!opened) return false;
    if (key !== "customer") store.set(kept(key), token);
    configs.set(key, await client(key).config().catch(said));
    return true;
  };
  /** What was opened lasts half an hour; then every door behind it answers as if it had never been there. */
  const over = (error: unknown): boolean => error instanceof PublicApiError && ["PUBLIC_REF_NOT_FOUND", "PUBLIC_CLAIM_REQUIRED"].includes(error.code);
  /** Whether whoever signed in still is: asked at their own row, which is theirs as long as they are. */
  const signedOut = async (): Promise<boolean> => {
    const at = client("customer");
    if (!at.isClaimed()) return true;
    try {
      return (await at.list<Row>(refOf("me"), { limit: 1 })).data.length === 0;
    } catch (error) {
      return over(error);
    }
  };
  /**
   * A page left open for longer opens its private link once more by itself, and asks again. Signing in by mail is repeated for
   * nobody: what is theirs is said to be over, and what a stranger may read is read as a stranger.
   */
  const still = async <T>(door: Door, child: string | null | undefined, run: (at: PublicClient) => Promise<T>): Promise<T> => {
    const key = keyOf(door);
    const about = child !== null && child !== undefined;
    const held = clients.get("customer")?.isClaimed() === true;
    try {
      return await run(about ? forChild(child) : client(key));
    } catch (error) {
      if (!over(error)) return said(error);
      if (key !== "customer") {
        const token = store.get(kept(key));
        if (token === null || !(await open(key, token))) return said(error);
        return run(client(key)).catch(said);
      }
      if (held && !(await signedOut())) return said(error);
      if (held) await client(key).signOut().catch(() => undefined);
      if (about || !OPEN_TO_ALL.has(door)) throw new Refused(401, SIGNED_OUT, "Signed out after half an hour.");
      return held ? run(client(key)).catch(said) : said(error);
    }
  };

  /** What was read a moment ago. Whatever changes something, or who is asking, lets go of all of it. */
  const known = new Map<string, { at: number; rows: Promise<Row[]> }>();
  const fresh = async <T>(work: Promise<T>): Promise<T> => {
    known.clear();
    return work.finally(() => known.clear());
  };
  const rows = async (door: Door, query: DoorQuery = {}): Promise<Row[]> => {
    if (keep === 0) return read(door, query);
    const key = JSON.stringify([door, query, session?.token ?? null]);
    const there = known.get(key);
    if (there !== undefined && Date.now() - there.at < keep) return [...(await there.rows)];
    const one = { at: Date.now(), rows: read(door, query) };
    known.set(key, one);
    one.rows.catch(() => { if (known.get(key) === one) known.delete(key); });
    return [...(await one.rows)];
  };
  const read = async (door: Door, { where = [], order, limit = Number.POSITIVE_INFINITY, child }: DoorQuery = {}): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const ask = Math.min(PAGE, limit - out.length);
      const { data } = await still(door, child, (at) => at.list<Row>(refOf(door), { limit: ask, offset: out.length, ...(order === undefined ? {} : { order }), ...(where.length === 0 ? {} : { where: { and: [...where] } as never }) }));
      out.push(...data.map(keyed));
      if (data.length < ask || out.length >= limit) return out;
    }
  };
  const [company = {}] = await rows("settings").catch((error: unknown) => {
    // A page that may not read them says nothing of the club; anything else is a fault, and is heard.
    if (error instanceof Refused) return [] as Row[];
    throw error;
  });
  for (const key of BY_LINK) {
    const token = store.get(kept(key));
    if (token !== null && config.publicKeys?.[key] !== undefined && !(await open(key, token).catch(() => true))) store.remove(kept(key));
  }
  await client("customer").resume().catch(() => false);
  const family = () => client("customer").family;
  /** Where whoever is signed in gets their sign-in mails. */
  const mailbox = async (): Promise<{ email: string; language: string | null }> => {
    const [me] = await rows("me");
    return { email: str(me?.["sign_in_email"]) ?? "", language: str(me?.["language"]) };
  };

  /** What this page prints beside every sum. */
  const shown = codeOf(site.currency) ?? codeOf(company["currency"]) ?? "EUR";
  /** A payment is asked in the currency of the club's settings: where that is another one than the page prints, nothing is paid. */
  const asksAsShown = (settings: Row | undefined): boolean => (codeOf(settings?.["currency"]) ?? shown) === shown;

  return {
    source: "live",
    now: () => Date.now() + offset,
    zone: () => site.timezone,
    currency: () => shown,
    company: () => company,
    // Where Adminium does not say: yes, and its own answers decide.
    has: (part) => site.modules?.includes(part) ?? true,
    rows,
    row: async (door, id, whom) => (await rows(door, whom)).find((r) => String(r["id"]) === id) ?? null,
    picture: (door, row, column) => {
      const site = configs.get(keyOf(door));
      const id = idOf(row["id"]);
      return site === undefined || id === null ? null : pictureUrl(config.baseUrl, site, refOf(door), id, column, row[column]);
    },
    make: (door, values, { children: under, clientKey, child } = {}) => fresh((async () => {
      const all = clientKey === undefined ? values : { ...values, client_key: clientKey };
      const save = () => still(door, child, async (at) => (under === undefined ? at.create<Row>(refOf(door), all) : (await at.createTree<Row>(refOf(door), { values: all, children: below(under)! })).data));
      for (let tries = 0; ; tries += 1) {
        try {
          return keyed(await save());
        } catch (error) {
          // Only a save that carries a key may be sent twice: the second finds the first one's row.
          const status = error instanceof Refused ? error.status : 0;
          const lost = status === 0 || status === 429 || status >= 500;
          if (clientKey === undefined || !lost || tries === AGAIN.length) throw error;
          await wait(AGAIN[tries]!);
        }
      }
    })()),
    change: async (door, id, patch, whom) => keyed(await fresh(still(door, whom?.child, (at) => at.update<Row>(refOf(door), id, patch)))),
    family: async () => {
      const { following, followedBy } = await family().links().catch(said);
      return { children: following.map(linkOf), parents: followedBy.map(linkOf) };
    },
    prove: async (link) => void (await fresh(family().prove(link)).catch(said)),
    accept: async (link) => void (await fresh(family().accept(link)).catch(said)),
    end: async (link) => void (await fresh(family().end(link)).catch(said)),
    // Whoever came by a mail's link is asked by another of the same mails: Adminium sends its short codes only to people who were
    // looked up. Not told as `fresh`: the page stays as it is, with what somebody was doing.
    sendCode: async () => {
      const { email, language } = await mailbox();
      await client("customer").requestLink({ email, ...(language === null ? {} : { lang: language }) }).catch(said);
    },
    proveMailbox: async (code) => (await client("customer").verifyLinkCode({ email: (await mailbox()).email, code }).catch(said)).ok,
    open: (key, token) => fresh(open(key, token)),
    holds: (key) => clients.get(key)?.isClaimed() ?? false,
    sendLink: async (email, lang) => void (await client("customer").requestLink({ email, lang }).catch(said)),
    openSignIn: (token) => fresh(open("customer", token)),
    enterCode: async (email, code) => (await fresh(client("customer").verifyLinkCode({ email, code })).catch(said)).ok,
    signOut: async () => {
      await fresh(client("customer").signOut()).catch(said);
      for (const key of BY_LINK) store.remove(kept(key));
    },
    canPay: async () => asksAsShown(company) && (await client(clients.has("bill") ? "bill" : "customer").payments.available().catch(() => ({ online: false }))).online,
    pay: async (door, id) => {
      // Read anew, never from what the page keeps: the settings may have changed since it was opened.
      if (!asksAsShown((await read("settings"))[0])) throw new Refused(409, "OTHER_CURRENCY", "Payments are asked in another currency than this page shows.");
      return (await fresh(still(door, null, (at) => at.payments.start(refOf(door), id)))).payUrl;
    },
    payment: async (door, id) => (await fresh(still(door, null, (at) => at.payments.state(refOf(door), id)))).state,
    myData: async () => (await client("customer").downloadMyData().catch(said)).blob,
    legal: async () => {
      const { version, publishedAt, texts } = await client("customer").legal().catch(said);
      return { version, publishedAt, texts: Object.fromEntries(LEGAL_KINDS.flatMap((kind) => (texts[kind] === undefined ? [] : [[kind, { body: texts[kind].body, language: texts[kind].language ?? null }]]))) };
    },
  };
}
