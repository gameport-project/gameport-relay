// The messages of the developer to a player (migration 0042): what the app reads, what closes them, and the small cache of the pending ones.

/** The table of messages each set goes with. The names come from here and from nowhere else. */
export const REQUEST_TABLES = { votes: "player_requests", votes_test: "player_requests_test" };
/** How many messages the app is given at most, and how many a player can have pending for one game. */
export const MAX_REQUESTS_GIVEN = 3;
/** The pending messages of a whole set are kept this long in the cache of the data centre: a new message, a decline or an answer shows to the app at most this late. */
export const REQUESTS_CACHE_SECONDS = 300;
/** The most that is read (the pending messages of every player, all at once): the set is small, this is a bound and not a page. */
const MAX_PENDING_READ = 1000;

/** A moment as the messages keep it: UTC, to the second, `YYYY-MM-DDTHH:MM:SSZ`. */
export const stamp = (date = new Date()) => `${date.toISOString().slice(0, 19)}Z`;

const store = () => (typeof caches === "undefined" ? null : (caches as any).default);
const keyOf = (table: string) => new Request(`https://requests.cache.invalid/${table}`);

/** Forgets the cached set of a table, in this data centre: the next read of the app asks the database. The other data centres keep theirs until it expires. */
export async function dropRequestsCache(table: string) {
  try {
    await store()?.delete(keyOf(table));
  } catch {
    // The copy expires by itself.
  }
}

/**
 * Every message still pending and not expired, of every player: one small indexed query (state, expires), kept in the cache of the data centre for five minutes, so the app asking for its
 * own messages never costs a read of the database. The caller keeps the lines of its own player.
 */
export async function pendingRequests(env, table: string, ctx?) {
  const cache = store();
  const key = keyOf(table);
  if (cache) {
    try {
      const kept = await cache.match(key);
      if (kept) return (await kept.json()) as any[];
    } catch {
      // Read again.
    }
  }
  const rows = (await env.DB.prepare(`SELECT id, voter, app_id AS appId, text, expires FROM ${table} WHERE state = 'pending' AND expires > ? ORDER BY id LIMIT ${MAX_PENDING_READ}`).bind(stamp()).all()).results;
  if (cache) {
    const copy = new Response(JSON.stringify(rows), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${REQUESTS_CACHE_SECONDS}` } });
    try {
      if (ctx?.waitUntil) ctx.waitUntil(cache.put(key, copy)); else await cache.put(key, copy);
    } catch {
      // Not kept: the next call asks again.
    }
  }
  return rows;
}

/** A vote or a report of [voter] for [appId] closes the messages that wait for it. One indexed UPDATE (voter, app_id); a database without migration 0042 changes nothing and never fails the upload. */
export async function answerRequests(env, votes: string, voter: string, appId: number) {
  const table = REQUEST_TABLES[votes];
  if (!table) return;
  try {
    const now = stamp();
    const done = await env.DB.prepare(`UPDATE ${table} SET state = 'answered', answered_at = ? WHERE voter = ? AND app_id = ? AND state = 'pending' AND created <= ?`).bind(now, voter, appId, now).run();
    // The cached copy still holds what was just closed: it goes (in this data centre; elsewhere it expires within the five minutes).
    if (done?.meta?.changes !== 0) await dropRequestsCache(table);
  } catch {
    // No table of messages yet.
  }
}
