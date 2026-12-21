// What players say of the controllers of a game: received, and told back.
import { DEVICES, MAX_CONTROLLER_BODY_BYTES, MAX_CONTROLLER_MAPPINGS, validateController, voterHash } from "./input.ts";
import { CONTROLLER_HISTORY } from "../db/tables.ts";
import { thisHour } from "../db/answers-write.ts";
import { reply } from "./reply.ts";

/**
 * Keeps a player's feedback on the controllers: one current line for each game, player and family of device (the last send replaces the one before, so a player who changed their
 * mapping counts only for the current one), and every send is a line of the history. The player is stored as the same short hash as the votes. Nothing else about them is kept.
 */
export async function controllers(request, env, table) {
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `controllers:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) return reply(429, { error: "too many answers" });
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_CONTROLLER_BODY_BYTES) return reply(413, { error: "too large" });
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return reply(400, { error: "not json" });
  }
  const { feedback, error } = validateController(message);
  if (error) return reply(400, { error });
  const voter = await voterHash(feedback.voter, env.VOTER_SALT);
  const now = thisHour();
  const values = [feedback.appId, voter, feedback.device, feedback.mapping, feedback.preset ?? null, feedback.answer, feedback.app, now];
  try {
    await env.DB.prepare(`INSERT INTO ${table} (app_id, voter, device, mapping, preset, answer, app, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (app_id, voter, device) DO UPDATE SET mapping = excluded.mapping, preset = excluded.preset, answer = excluded.answer, app = excluded.app, updated = excluded.updated`).bind(...values).run();
    await env.DB.prepare(`INSERT INTO ${CONTROLLER_HISTORY[table]} (app_id, voter, device, mapping, preset, answer, app, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values).run();
  } catch {
    // What the database said stays here: the app only learns that it was not saved.
    return reply(500, { error: "not saved" });
  }
  return reply(200, { ok: true });
}

/**
 * The mappings of one game that players found working, for one family of device: for each, how many players' last answer was works, partly or not (a player counts only for their current
 * mapping). The most confirmed first, at most [limit], only those with at least one "works". Nothing about any player. Shared with the console. When players answered the same exact mapping
 * with different `preset` values, the one shown is a named preset first (the greatest of faces, dpad_vertical, dpad_horizontal by name), then `auto`, then null.
 * The console passes [everyAnswer] to see the ones nobody found working too.
 */
export async function controllerMappings(env, table, appId, device, limit = MAX_CONTROLLER_MAPPINGS, everyAnswer = false) {
  const rows = (await env.DB.prepare(`SELECT mapping, COALESCE(MAX(CASE WHEN preset <> 'auto' THEN preset END), MAX(preset)) AS preset, SUM(answer = 'works') AS works, SUM(answer = 'partial') AS partial, SUM(answer = 'fails') AS fails, GROUP_CONCAT(DISTINCT app) AS apps FROM ${table} WHERE app_id = ? AND device = ? GROUP BY mapping ${everyAnswer ? "" : "HAVING SUM(answer = 'works') >= 1"} ORDER BY works DESC, partial DESC, fails ASC, mapping LIMIT ?`).bind(appId, device, limit).all()).results;
  // The console also learns which versions of GamePort gave each mapping: the automatic split changes from one version to the next, so two lines named "automatic" can differ only by that.
  return rows.map((row) => ({ mapping: row.mapping, preset: row.preset ?? null, works: row.works, partial: row.partial, fails: row.fails, ...(everyAnswer ? { apps: String(row.apps ?? "").split(",").filter(Boolean) } : {}) }));
}

export async function gameControllers(env, table, appId, device) {
  if (!DEVICES.has(device)) return reply(400, { error: "bad device" });
  let mappings;
  try {
    mappings = await controllerMappings(env, table, appId, device);
  } catch {
    return reply(500, { error: "not read" });
  }
  return reply(200, { v: 1, mappings }, { "cache-control": "public, max-age=60" });
}
