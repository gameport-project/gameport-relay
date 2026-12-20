// The messages of the developer to a player, as the app sees them: it reads its own, and may decline one. It never writes anything else, and it never learns of another player's.
import { MAX_REQUESTS_GIVEN, dropRequestsCache, pendingRequests, stamp } from "../db/requests.ts";
import { voterHash } from "./input.ts";
import { reply } from "./reply.ts";

const VOTER_ID = /^[0-9a-f]{32}$/;
const REQUEST_ID = /^[1-9]\d{0,9}$/;

const limited = async (request, env, name: string) => {
  if (!env.LIMITER) return false;
  const { success } = await env.LIMITER.limit({ key: `${name}:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
  return !success;
};

/** GET /requests?voter=<id>: the pending, unexpired messages of this player (three at most), as plain text. Anything else is an empty list. */
export async function requestsOf(request, env, table: string, ctx) {
  if (await limited(request, env, "requests")) return reply(429, { error: "too many requests" });
  const id = new URL(request.url).searchParams.get("voter");
  if (typeof id !== "string" || !VOTER_ID.test(id)) return reply(400, { error: "bad voter" });
  const voter = await voterHash(id, env.VOTER_SALT);
  let rows = [];
  try {
    rows = await pendingRequests(env, table, ctx);
  } catch {
    // No table of messages yet: nothing to say.
  }
  const now = stamp();
  // The set is cached for five minutes: the expiry is checked again here.
  const mine = rows.filter((row) => row.voter === voter && row.expires > now).slice(0, MAX_REQUESTS_GIVEN);
  return reply(200, { requests: mine.map((row) => ({ id: row.id, appId: row.appId, text: String(row.text), expiresAt: row.expires })) }, { "cache-control": "no-store" });
}

/** POST /requests/decline?voter=<id>&id=<n>: the player turns a message down. Only the message of this player changes, and the answer is the same whether or not there was one to change. */
export async function declineRequest(request, env, table: string) {
  if (await limited(request, env, "requests-decline")) return reply(429, { error: "too many requests" });
  const params = new URL(request.url).searchParams;
  const id = params.get("voter");
  const number = params.get("id");
  if (typeof id !== "string" || !VOTER_ID.test(id)) return reply(400, { error: "bad voter" });
  if (typeof number !== "string" || !REQUEST_ID.test(number) || Number(number) > 2_147_483_647) return reply(400, { error: "bad id" });
  const voter = await voterHash(id, env.VOTER_SALT);
  try {
    await env.DB.prepare(`UPDATE ${table} SET state = 'declined', answered_at = ? WHERE id = ? AND voter = ? AND state = 'pending'`).bind(stamp(), Number(number), voter).run();
    await dropRequestsCache(table);
  } catch {
    // No table of messages yet: nothing to decline.
  }
  return reply(204);
}
