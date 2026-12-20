// The messages of the developer to one player: written here (the console only), read and declined by the app (see api/requests.ts).
import { REQUEST_SET_TABLES, json, log, validId, validVoter } from "../console/common.ts";
import { MAX_REQUESTS_GIVEN, dropRequestsCache, stamp } from "../db/requests.ts";

/** The longest a message is, in characters, once cleaned. */
export const MAX_REQUEST_TEXT = 200;
/** How long a message waits for its player, in days. */
export const REQUEST_DAYS = new Set([3, 7, 14]);
/** The most messages the console lists for one player. */
const MAX_LISTED = 50;

/** A message as plain text: control characters (line breaks included) become a space, the ends are trimmed. Null when what is left is not 1 to 200 characters. Nothing is interpreted, so nothing else is removed. */
export function cleanRequestText(raw) {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/ {2,}/g, " ").trim();
  return text.length >= 1 && text.length <= MAX_REQUEST_TEXT ? text : null;
}

/** The state a message is shown in: a pending one whose time ran out is expired, whatever the line says. */
const stateOf = (row, now) => (row.state === "pending" && row.expires <= now ? "expired" : row.state);

/** The messages of one player, newest first, each with its state. A database without migration 0042 says so instead of failing. */
export async function listRequests(url, env) {
  const table = REQUEST_SET_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const voter = url.searchParams.get("voter");
  if (!validVoter(voter)) return json(400, { error: "bad voter" });
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT id, app_id AS appId, text, created, expires, state, answered_at AS answeredAt FROM ${table} WHERE voter = ? ORDER BY id DESC LIMIT ${MAX_LISTED}`).bind(voter).all()).results;
  } catch {
    return json(200, { requests: [], missingTable: true });
  }
  const now = stamp();
  return json(200, { requests: rows.map((row) => ({ ...row, state: stateOf(row, now) })) });
}

/** Writes a message to a player for a game. At most three wait at once for the same player and game (the app shows three). */
export async function createRequest(message, env, _table, environment) {
  const table = REQUEST_SET_TABLES[environment];
  if (!validVoter(message.voter)) return json(400, { error: "bad voter" });
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (!REQUEST_DAYS.has(message.days)) return json(400, { error: "bad days" });
  const text = cleanRequestText(message.text);
  if (!text) return json(400, { error: "bad text" });
  const now = new Date();
  try {
    const [waiting] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE voter = ? AND app_id = ? AND state = 'pending' AND expires > ?`).bind(message.voter, message.appId, stamp(now)).all()).results;
    if (waiting.n >= MAX_REQUESTS_GIVEN) return json(409, { error: "too many waiting" });
    await env.DB.prepare(`INSERT INTO ${table} (voter, app_id, text, created, expires) VALUES (?, ?, ?, ?, ?)`)
      .bind(message.voter, message.appId, text, stamp(now), stamp(new Date(now.getTime() + message.days * 86_400_000))).run();
  } catch {
    return json(503, { error: "migration 0042 not applied", missingTable: true });
  }
  await dropRequestsCache(table);
  log("request-create", { env: environment, appId: message.appId, days: message.days });
  return json(200, { ok: true });
}

/** Takes back a message that still waits: it ends now, and the app no longer shows it. */
export async function cancelRequest(message, env, _table, environment) {
  const table = REQUEST_SET_TABLES[environment];
  if (!Number.isInteger(message.id) || message.id < 1) return json(400, { error: "bad id" });
  let found;
  try {
    const now = stamp();
    const [row] = (await env.DB.prepare(`SELECT id, app_id AS appId FROM ${table} WHERE id = ? AND state = 'pending'`).bind(message.id).all()).results;
    if (!row) return json(404, { error: "no such waiting message" });
    found = row;
    await env.DB.prepare(`UPDATE ${table} SET state = 'expired', expires = ? WHERE id = ? AND state = 'pending'`).bind(now, message.id).run();
  } catch {
    return json(503, { error: "migration 0042 not applied", missingTable: true });
  }
  await dropRequestsCache(table);
  log("request-cancel", { env: environment, appId: found.appId, id: message.id });
  return json(200, { ok: true });
}
