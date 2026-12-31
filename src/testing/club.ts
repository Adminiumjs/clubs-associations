/**
 * A SMALL CLUB ON A REAL SERVER, for the tests that act in it as its people do: board, treasurer, secretary, a head of
 * department, two trainers, somebody for child protection, an auditor and whoever sets it up, each signed in with their own
 * role; and members, parents and strangers at the public doors. The Super Admin's session sets the club up and proves
 * nothing: what a role may do is tried as that role.
 *
 * On a Monday morning in January of the server's own clock. Each file has a club of its own.
 */
import { afterAll, beforeAll, expect, vi } from "vitest";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";

import { livePublic } from "../data/public/live.ts";
import type { PublicPort } from "../data/public/port.ts";
import { named as withName } from "../lib/names.ts";
import { KEY } from "../manifest/build.ts";
import { monthRows } from "../screens/book/logic/entries.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { addOnBundle, appBundle, boot, Caller, missing, missingAddOns, ok, solve, until, type Bundle, type Engine, type Reply, type Server } from "./contract-harness.ts";
import { FILES, type FileName } from "./files.ts";

/** Why it can't run here, or null. */
export const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
export const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 7241);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
export const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
/** Monday 11 January 2027, 09:40 in Berlin. */
export const NOW = Date.parse("2027-01-11T08:40:00Z");
export const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];
export const ZONE = "Europe/Berlin";
export type Row = Record<string, unknown>;
export type Child = Row & { children?: Record<string, readonly (Row & { children?: Record<string, readonly Row[]> })[]> };
export type StaffKey = "board" | "treasurer" | "secretary" | "head" | "trainer" | "trainer2" | "child" | "auditor" | "setup";
const ROLE: Record<StaffKey, string> = { board: "Board", treasurer: "Treasurer", secretary: "Secretary", head: "Head of department", trainer: "Trainer", trainer2: "Trainer", child: "Child protection", auditor: "Auditor", setup: "Set-up" };
const TWO_FACTORS: ReadonlySet<StaffKey> = new Set(["board", "treasurer", "secretary", "child", "setup"]);
export const EVERYBODY = Object.keys(ROLE) as StaffKey[];
export interface Mail { to: string; subject: string; text: string; html?: string }
/** Whose browser key: the club's page, or one row's private link. */
export type KeyName = "customer" | "bill" | "mandate" | "decision";
/** Numbers made for examples: their check digits are right and no bank has them. */
export const IBANS = ["DE89370400440532013000", "DE02120300000000202051", "DE02500105170137075030", "AT611904300234573201"] as const;

export interface ClubOptions {
  /** Add-ons installed beside the app, from `ADD_ONS_REPO`. */
  addOns?: readonly string[];
  /** As it is right after it was installed: no name, no member, no fee. People can sign in, and that is all. */
  bare?: boolean;
  /** With `bare`: the members' page is switched on all the same. */
  page?: boolean;
  /** Paid online on the service that is only rehearsed. */
  online?: boolean;
  /** Adminium's own currency, where it isn't the euro. */
  currency?: string;
  /** The app as it is installed; without it, this checkout's. */
  app?: Bundle;
  /** Whom this file needs signed in; everybody when left out. */
  staff?: readonly StaffKey[];
}

// Clocks are moved and mails waited for: thirty seconds are not enough for a whole story.
vi.setConfig({ testTimeout: 300_000 });

/** Opens the club before the file's tests and closes it after. Call it inside a `describe`, once for each database. */
export function clubOn(engine: Engine, file: FileName, options: ClubOptions = {}) {
  const port = PORT_BASE + FILES.indexOf(file) * 12 + (["sqlite", "postgres", "mysql"] as const).indexOf(engine as "sqlite") * 4;
  const base = `http://127.0.0.1:${String(port)}`;
  let booted: Server | null = null;
  const up = (): Server => {
    if (booted === null) throw new Error("the server is not up yet");
    return booted;
  };
  /** The Super Admin of the server. */
  const root = new Caller(base, { origin: base });
  let connectionId = "";
  let ids: Record<string, string> = {};
  let clock = NOW;
  let setAt = Date.now();
  /** The server's clock. */
  const now = () => clock + (Date.now() - setAt);
  const iso = (at: number) => new Date(at).toISOString();
  let turn: Promise<unknown> = Promise.resolve();
  /** One move of the clock after the other, and never back. */
  const later = (at: number): Promise<void> => {
    const mine = turn.then(async () => {
      const far = at - now() > 3 * HOUR;
      if (at < now() - 5_000) return;
      await up().setClock(at);
      [clock, setAt] = [at, Date.now()];
      // A day's sign-in is over by then; whoever else is needed signs in again (`again`).
      if (far) await root.signIn(ADMIN.email, ADMIN.password);
    });
    turn = mine.catch(() => undefined);
    return mine;
  };

  const url = (ref: string) => {
    if (ids[ref] === undefined) throw new Error(`the app has no table "${ref}" here`);
    return `/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref])}`;
  };
  const rows = async (ref: string, caller: Caller = root): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const page = ok(await caller.get<{ data: Row[] }>(`${url(ref)}?limit=200&offset=${String(out.length)}`)).data;
      out.push(...page);
      if (page.length < 200) return out;
    }
  };
  const row = async (ref: string, id: unknown, caller: Caller = root): Promise<Row> => ok(await caller.get<{ data: Row }>(`${url(ref)}/${String(id)}`)).data;
  const named = (children?: Record<string, readonly Child[]>): Record<string, unknown> | undefined =>
    children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, list]) => [ref, list.map(({ children: below, ...values }) => ({ values, ...(below === undefined ? {} : { children: named(below as Record<string, readonly Child[]>) }) }))]));
  /** One save: a row, with the rows under it when there are any. */
  const save = (caller: Caller, ref: string, values: Row, children?: Record<string, readonly Child[]>, clientKey?: string): Promise<Reply<{ data: Row }>> =>
    caller.post<{ data: Row }>(url(ref), { values, ...(children === undefined ? {} : { children: named(children) }), ...(clientKey === undefined ? {} : { clientKey }) });
  const change = (caller: Caller, ref: string, id: unknown, values: Row, from?: string): Promise<Reply<{ data: Row }>> => caller.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values, ...(from === undefined ? {} : { from }) });
  const make = async (ref: string, values: Row, children?: Record<string, readonly Child[]>, caller: Caller = root): Promise<Row> => ok(await save(caller, ref, ref === "people" ? withName(values) : values, children), 201).data;
  const set = async (ref: string, id: unknown, values: Row, caller: Caller = root): Promise<Row> => ok(await change(caller, ref, id, values)).data;
  const find = async (ref: string, fits: (r: Row) => boolean, caller: Caller = root): Promise<Row> => {
    const found = (await rows(ref, caller)).find(fits);
    if (found === undefined) throw new Error(`no such row in ${ref}`);
    return found;
  };

  // ── mails ──
  // Written to `club-proof.dev`: Adminium sends nothing to an address kept for examples. All of it ends in the post box of this bench.
  const mails = async (to?: string): Promise<Mail[]> => {
    const list = (await (await fetch(`${up().sink}/messages`)).json()) as (Omit<Mail, "to"> & { to: unknown })[];
    const all = list.map((m) => ({ ...m, to: Array.isArray(m.to) ? m.to.map(String).join(",") : String(m.to) }));
    return to === undefined ? all : all.filter((m) => m.to.toLowerCase().includes(to.toLowerCase()));
  };
  /** Every message the app queued of a kind, for one row or for all. */
  const told = async (kind: string, link: Row = {}): Promise<Row[]> => (await rows("messages")).filter((m) => m["kind"] === kind && Object.entries(link).every(([k, v]) => String(m[k]) === String(v)));
  /** So many mails of a kind have left: until then no clock goes on, or a notice is weeks late and its bill in no bank file. */
  const left = (kind: string, n: number): Promise<true> => until(async () => ((await told(kind)).filter((m) => m["accepted_at"] != null).length >= n ? true : null), `${String(n)} mails: ${kind}`, 120_000, 500);

  // ── strangers, members and parents ──
  let keys: Record<string, string> = {};
  /** A browser at one of the three keys; with a private link it opens that row's session first. */
  const visitor = async (key: KeyName = "customer", link?: string, rehearses = false) => {
    let session: string | null = null;
    // Each from an address of their own: Adminium counts what one visitor does in an hour.
    const from = `10.${Array.from({ length: 3 }, () => String(1 + Math.floor(Math.random() * 250))).join(".")}`;
    const ask = async <T = Row>(method: string, path: string, body?: unknown, more: Record<string, string> = {}): Promise<Reply<{ data: T }>> => {
      for (let n = 0; ; n += 1) {
        const res = await fetch(`${base}/api/v1/public/${path}`, {
          method,
          headers: { authorization: `Bearer ${keys[key]!}`, origin: base, "x-visitor": from, ...(session === null ? {} : { "x-adminium-public-session": session }), ...(rehearses ? root.sessionHeaders(method) : {}), ...(body === undefined ? {} : { "content-type": "application/json" }), ...more },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const words = await res.text();
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(words);
        } catch {
          // a file
        }
        const error = (parsed as { error?: { code?: string; details?: Record<string, unknown> } } | null)?.error;
        // Adminium counts requests by the minute: past them, the server's clock moves on by one.
        if (res.status === 429 && error?.code === "PUBLIC_RATE_LIMITED" && n < 4) {
          await later(now() + 61_000);
          continue;
        }
        return { status: res.status, body: parsed as { data: T }, code: error?.code, details: error?.details ?? {} };
      }
    };
    const proof = async (purpose = "write"): Promise<Record<string, string>> => {
      const { data } = ok(await ask<{ id: string; salt: string; difficulty: number }>("GET", `challenge?purpose=${purpose}`));
      return { "x-adminium-proof": `${data.id}.${solve(data.salt, data.difficulty)}` };
    };
    const open = async (token: string) => {
      const reply = await ask<{ session: string }>("POST", "claim/token", { token });
      if (reply.status === 200) session = reply.body.data.session;
      return reply;
    };
    if (link !== undefined) ok(await open(link));
    const person = {
      ask,
      proof,
      open,
      signedIn: () => session !== null,
      hold: (token: string | null) => void (session = token),
      list: async (ref: string, query = "limit=100"): Promise<Row[]> => {
        const reply = await ask<Row[]>("GET", `records/${ref}?${query}`);
        return reply.status === 200 ? reply.body.data : [];
      },
      make: async (ref: string, values: Row, children?: Record<string, Row[]>, more: Row = {}) =>
        ask<Row>("POST", `records/${ref}`, { values, ...(children === undefined ? {} : { children: Object.fromEntries(Object.entries(children).map(([k, list]) => [k, list.map((v) => ({ values: v }))])) }), ...more }, await proof()) as Promise<Reply<{ data: Row; link?: { token: string } }>>,
      change: (ref: string, id: unknown, values: Row) => ask<Row>("PATCH", `records/${ref}/${String(id)}`, { values }),
    };
    return person;
  };
  /** To Adminium's own pay page, in the tab of whoever rehearses: "succeeds" pays there and then. What is returned finishes it. */
  const checkout = async (key: KeyName, ref: string, id: unknown, link: string) => {
    const page = await visitor(key, link, true);
    const challenge = ok(await page.ask<{ id: string; salt: string; difficulty: number }>("GET", "challenge?purpose=pay-start")).data;
    const started = await page.ask<{ payUrl: string }>("POST", "payments/start", { ref, id: String(id) }, { "x-adminium-proof": `${challenge.id}.${solve(challenge.salt, challenge.difficulty)}` });
    if (started.status !== 200) return { reply: started, finish: async () => started as Reply };
    const token = new URL(started.body.data.payUrl, base).pathname.split("/").filter((p) => p !== "").at(-1)!;
    const sum = ok(await root.get<{ data?: { id: string; salt: string; difficulty: number } } & { id: string; salt: string; difficulty: number }>(`/pay/api/${token}/challenge`));
    const c = sum.data ?? sum;
    const go = async (path: string, body: unknown, more: Record<string, string> = {}): Promise<Reply<Record<string, string>>> => {
      const res = await fetch(`${base}${path}`, { method: "POST", headers: { origin: base, "content-type": "application/json", ...root.sessionHeaders("POST"), ...more }, body: JSON.stringify(body) });
      const parsed = (await res.json()) as Record<string, string> & { error?: { code: string } };
      return { status: res.status, body: parsed, code: parsed.error?.code, details: {} };
    };
    const opened = await go(`/pay/api/${token}/checkout`, { source: "demo" }, { "x-adminium-proof": `${c.id}.${solve(c.salt, c.difficulty)}` });
    if (opened.status !== 200) return { reply: opened as Reply, finish: async () => opened as Reply };
    const attempt = new URL(opened.body["url"]!, base).pathname.split("/").at(-1)!;
    return {
      reply: opened as Reply,
      attempt,
      finish: async (action = "succeeds"): Promise<Reply> => {
        const done = await go(`/pay/api/demo/${attempt}`, { action });
        if (done.status === 200 && done.body["back"] !== undefined) await root.get(`/pay/api/back/${done.body["back"].split("/").at(-1)!.split("?")[0]!}`);
        return done as Reply;
      },
    };
  };
  /** Signed in by the link in the mail, as a member is. */
  const member = async (email: string) => {
    const page = await visitor();
    const before = (await mails(email)).length;
    ok(await page.ask("POST", "claim/link", { email, lang: "en-US" }, await page.proof("claim")), 202);
    const mail = await until(async () => (await mails(email)).slice(before).find((m) => /#[A-Za-z0-9_-]{20,}/.test(m.text)), `the sign-in mail for ${email}`, 60_000, 250);
    const signed = await page.ask<{ session: string }>("POST", "claim/link/verify", { token: /#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]! });
    page.hold(ok(signed).data.session);
    return page;
  };

  // ── staff ──
  const staff: Record<StaffKey, { caller: Caller; id: string; email: string; password: string; secret: string | null }> = {} as never;
  const hire = async (who: StaffKey) => {
    const roles = ok(await root.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
    const role = roles.find((r) => r.name === ROLE[who]);
    if (role === undefined) throw new Error(`no role "${ROLE[who]}" among ${roles.map((r) => r.name).join(", ")}`);
    const email = `${who}.${engine}@club-proof.dev`;
    const invited = ok(await root.post<{ invite: { token: string }; user: { id: string } }>("/api/v1/users", { email, name: `${who} person`, roleIds: [role.id] }), 201);
    const password = `${crypto.randomUUID()}Aa1!`;
    ok(await new Caller(base, { origin: base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
    const caller = new Caller(base, { origin: base });
    await caller.signInToScreens(email, password, KEY);
    const secret = TWO_FACTORS.has(who) ? await caller.setUpSecondFactor(password, now()) : null;
    staff[who] = { caller, id: invited.user.id, email, password, secret };
  };

  /** The same person the next day, or after half an hour away: signed in once more. */
  const again = async (who: StaffKey): Promise<void> => {
    const { caller, email, password, secret } = staff[who];
    if (secret === null) await caller.signInToScreens(email, password, KEY);
    else await caller.signInWithCode(email, password, secret, now(), KEY);
  };

  // ── the club ──
  const at: Record<"settings" | "active" | "supporter" | "swimming" | "football" | "dolphins" | "sharks" | "minis" | "bank" | "online" | "fees" | "gifts" | "year" | "base" | "family" | "swim" | "joining", Row> = {} as never;
  let made = 0;
  /** An address of this club's own: Adminium counts sign-ins and mails by address. */
  const mailbox = (who: string): string => `${who}.${file}.${engine}@club-proof.dev`;
  /** A person who is a member, with an address when `mail` names one. */
  const join = async (first: string, last: string, born: string, more: { mail?: string; person?: Row; member?: Row } = {}): Promise<{ person: Row; member: Row }> => {
    const address = more.mail === undefined ? {} : { email: mailbox(more.mail), sign_in_email: mailbox(more.mail) };
    const person = await make("people", { first_name: first, last_name: last, born_on: born, birth_year: Number(born.slice(0, 4)), ...address, ...more.person });
    const member = await make("members", { person_id: person["id"], kind_id: at.active["id"], joined_on: "2020-01-01", ...more.member });
    return { person, member };
  };
  /** A signed mandate, and the person pays by it from now on. */
  const mandate = async (person: Row, more: Row = {}): Promise<Row> => {
    made += 1;
    const iban = IBANS[made % IBANS.length]!;
    const row = await make("mandates", { payer_id: person["id"], old_reference: `TSV-${String(made)}`, typed_holder: person["name"], typed_iban: iban, typed_last4: iban.slice(-4), signed_on: "2026-01-01", last_used_on: "2026-07-01", how: "paper", ...more });
    await set("people", person["id"], { mandate_id: row["id"] });
    return row;
  };
  /** The staff port of the app itself, as the pages of this person hold it. */
  const portOf = async (who: StaffKey): Promise<StaffPort> => {
    const { caller } = staff[who];
    const load = async () => parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)));
    return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
  };

  /** The members' page answers, as once somebody has switched it on. */
  const openPage = async (): Promise<void> => {
    ok(await root.put("/api/v1/public-api", { enabled: true }));
    ok(await root.put("/api/v1/privacy/notice", { businessName: "TSV Ahornfeld", noticeUrl: "https://example.com/privacy" }));
    const doc = ok(await new Caller(base).get<{ publishableKey: string; publicKeys?: Record<string, string> }>(`/apps/${KEY}/customer/surface-config.json`));
    keys = { ...doc.publicKeys, customer: doc.publishableKey };
  };

  beforeAll(async () => {
    booted = await boot(engine, port, `clb_${file.replaceAll("-", "_")}_${engine}${SUFFIX}`, { CONTRACT_NOW: String(NOW) });
    [clock, setAt] = [NOW, Date.now()];
    await root.signIn(ADMIN.email, ADMIN.password);
    await later(NOW);
    connectionId = ok(await root.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
    ok(await root.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: options.currency ?? "EUR" }));
    const upload = async (kind: "apps" | "add-ons", b: Bundle) => {
      const reply = await root.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(b.integrity)}`, b.buffer);
      expect([200, 201], `${b.key}: ${JSON.stringify(reply.body).slice(0, 1500)}`).toContain(reply.status);
    };
    const beside = (options.addOns ?? []).map(addOnBundle);
    for (const b of beside) await upload("add-ons", b);
    const app = options.app ?? appBundle();
    await upload("apps", app);
    const body = { key: app.key, version: app.version, connectionId };
    const { plan } = ok(await root.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body));
    expect(plan.installable, JSON.stringify({ ...plan, create: undefined, references: undefined }).slice(0, 3000)).toBe(true);
    const installed = ok(await root.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: beside.map(({ key, version }) => ({ key, version })) }));
    expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
    const schema = ok(await root.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
    ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX) ).map((t) => [t.name.slice(PREFIX.length), t.id]));
    ok(await root.put("/api/v1/settings/email", { publicOrigin: base }));
    const people = options.staff ?? EVERYBODY;
    if (options.bare === true) {
      for (const who of people) await hire(who);
      if (options.page === true) await openPage();
      return void (await later(now() + 31_000));
    }
    await openPage();
    for (const who of people) await hire(who);

    at.bank = await make("accounts", { name: "Bank", kind: "bank" });
    at.online = await make("accounts", { name: "Paid online", kind: "provider" });
    at.fees = await make("categories", { name: "Fees", area: "purpose", way: "in" });
    at.gifts = await make("categories", { name: "Gifts", area: "purpose", way: "in" });
    at.year = await make("book_years", { name: "2027", from_on: "2027-01-01", to_on: "2027-12-31" });
    for (const m of monthRows("2027-01-01", "2027-12-31")) await make("book_months", { year_id: at.year["id"], ...m });
    const club = {
      club_name: "TSV Ahornfeld 1921", street: "Am Sportplatz 1", zip: "12345", town: "Ahornfeld", country: "DE", email: mailbox("club"), phone: "030 0000 42", office_email: mailbox("office"), treasurer_email: mailbox("money"), board_email: mailbox("board"),
      creditor_name: "TSV Ahornfeld", creditor_id: "DE98ZZZ09999999999", creditor_iban: IBANS[0], bank_name: "Musterbank",
      open_year_id: at.year["id"], dues_category_id: at.fees["id"], gifts_category_id: at.gifts["id"], main_account_id: at.bank["id"], online_account_id: at.online["id"],
    };
    const [found] = await rows("settings");
    at.settings = found === undefined ? await make("settings", club) : await set("settings", found["id"], club);
    at.active = await make("member_kinds", { name: "Active" });
    at.supporter = await make("member_kinds", { name: "Supporter", counts_for_association: false });
    at.swimming = await make("departments", { name: "Swimming" });
    at.football = await make("departments", { name: "Football" });
    at.dolphins = await make("groups", { department_id: at.swimming["id"], name: "Dolphins", born_from: 2016, born_to: 2019 });
    at.sharks = await make("groups", { department_id: at.swimming["id"], name: "Sharks" });
    at.minis = await make("groups", { department_id: at.football["id"], name: "Minis" });
    at.base = await make("fee_rules", { code: "base", name: "Base fee", for_what: "club", every: "half", amount: "60.00", from_on: "2026-01-01" });
    at.family = await make("fee_rules", { code: "family", name: "Family price", for_what: "household", replaces_code: "base", every: "half", amount: "120.00", from_on: "2026-01-01" });
    at.swim = await make("fee_rules", { code: "swim", name: "Swimming", for_what: "department", department_id: at.swimming["id"], every: "half", amount: "24.00", from_on: "2026-01-01" });
    at.joining = await make("fee_rules", { code: "join", name: "Joining fee", for_what: "joining", every: "once", amount: "15.00", from_on: "2026-01-01" });
    if (staff.head !== undefined) await make("department_staff", { department_id: at.swimming["id"], user_id: staff.head.id });
    if (staff.trainer !== undefined) await make("group_staff", { group_id: at.dolphins["id"], user_id: staff.trainer.id });
    if (staff.trainer2 !== undefined) await make("group_staff", { group_id: at.minis["id"], user_id: staff.trainer2.id });
    if (staff.auditor !== undefined) await make("auditors", { year_id: at.year["id"], user_id: staff.auditor.id });
    if (options.online === true) {
      ok(await root.post("/api/v1/payments/apps/switch", { connectionId, appKey: KEY, enabled: true }));
      ok(await root.put("/api/v1/payments/rehearsal", { on: true }));
    }
    // Adminium reads which rows an app has made for it at most every 30 seconds: a club opens later than that.
    await later(now() + 31_000);
  }, 600_000);
  afterAll(async () => {
    const odd = booted?.log().split("\n").filter((line) => /"level":(50|60)|could not be (made|heard|sent)/.test(line)) ?? [];
    if (odd.length > 0) console.warn(engine, "errors in the server's log:", odd.length, odd.slice(0, 4).join("\n").slice(0, 3000));
    await booted?.stop();
  });
  /** The port of the members' page itself, in a tab of its own; `rehearses`: of somebody who may try a payment. */
  const inBrowser = async (run: (page: PublicPort) => Promise<void>, { rehearses = false, keep = 0 } = {}): Promise<void> => {
    const tab = new Map<string, string>();
    const store = { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) };
    vi.stubGlobal("window", { sessionStorage: store, localStorage: store, location: new URL(base) });
    try {
      const { publishableKey, publicKeys = {} } = ok(await new Caller(base).get<{ publishableKey: string; publicKeys?: Record<string, string> }>(`/apps/${KEY}/customer/surface-config.json`));
      await run((await livePublic({ baseUrl: base, publishableKey, publicKeys }, { fetchImpl: (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), ...(rehearses ? root.sessionHeaders(init?.method ?? "GET") : {}), origin: base } }), keep }))!);
    } finally {
      vi.unstubAllGlobals();
    }
  };
  return {
    base, server: up, inBrowser, root, at, staff, now, iso, later, url, rows, row, find, save, change, make, set, mails, told, left, visitor, checkout, member, hire, again, portOf, mailbox, join, mandate,
    ids: () => ids, connection: () => connectionId, keys: () => keys, until,
  };
}
export type Club = ReturnType<typeof clubOn>;
export { missingAddOns, ok, until };
