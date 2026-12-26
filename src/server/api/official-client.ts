// The runs where Valve's own Steam client, turned on by the player for a game, did not connect: received, counted, and told to the developer when several devices say it.
import { DEVICES, deviceKind, deviceName, validAppVersion, voterHash } from "./input.ts";
import { reply } from "./reply.ts";
import { notifyOfficialClient } from "../services/notify.ts";

/** The table of each set. The names come from here and from nowhere else. */
export const OFFICIAL_CLIENT_TABLES = { prod: "official_client_failures", test: "official_client_failures_test" };
/** "ended_early": the game's process only ended right after the client started. Kept apart, it never makes an alert. */
export const OFFICIAL_CLIENT_REASONS = new Set(["download_failed", "refused", "no_answer", "not_started", "ended_early"]);
/** So many different devices on one day (UTC) with the same build of the client make an alert: one for a build and a day. */
export const ALERT_DEVICES = 3;
/** The most alerts of one day, whatever the builds: made-up builds cannot fill the channel. */
const MAX_ALERTS_A_DAY = 3;
export const OFFICIAL_CLIENT_DAYS = 30;
const MAX_BODY_BYTES = 512;
const FIELDS = new Set(["v", "appId", "reason", "result", "build", "app", "device", "model", "codename", "once"]);

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Checks a message from the app. Returns {event} with only the known fields, or {error}. A field that is not in the list is refused: nothing about a player can come in by mistake. */
export function validateOfficialClient(message) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object" };
  if (Object.keys(message).some((key) => !FIELDS.has(key))) return { error: "unknown field" };
  if (message.v !== 1) return { error: "unknown version" };
  if (!Number.isInteger(message.appId) || message.appId < 1 || message.appId > 2_000_000_000) return { error: "bad appId" };
  if (!OFFICIAL_CLIENT_REASONS.has(message.reason)) return { error: "bad reason" };
  if (!Number.isInteger(message.result) || message.result < 0 || message.result > 999) return { error: "bad result" };
  if (typeof message.build !== "string" || !/^[0-9a-f]{12}$/.test(message.build)) return { error: "bad build" };
  if (!validAppVersion(message.app)) return { error: "bad app version" };
  if (!DEVICES.has(message.device)) return { error: "bad device" };
  if (typeof message.once !== "string" || !/^[0-9a-f]{32}$/.test(message.once)) return { error: "bad once" };
  const model = deviceName(message.model);
  return {
    event: {
      appId: message.appId, reason: message.reason, result: message.result, build: message.build, app: message.app, once: message.once,
      device: deviceKind(message.device, model), model, codename: deviceName(message.codename), uncertain: message.reason === "ended_early" ? 1 : 0,
    },
  };
}

/** Keeps one line for a device, a game, a build and a day: the same said again changes nothing. */
export async function officialClient(request, env, environment, ctx) {
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `official-client:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) return reply(429, { error: "too many messages" });
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply(413, { error: "too large" });
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return reply(400, { error: "not json" });
  }
  const { event, error } = validateOfficialClient(message);
  if (error) return reply(400, { error });
  const table = OFFICIAL_CLIENT_TABLES[environment];
  const day = dayOf(Date.now());
  let added;
  try {
    const once = await voterHash(event.once, env.VOTER_SALT);
    added = (await env.DB.prepare(`INSERT INTO ${table} (day, build, uncertain, once, app_id, reason, result, app, device, model, codename) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING app_id`)
      .bind(day, event.build, event.uncertain, once, event.appId, event.reason, event.result, event.app, event.device, event.model, event.codename).all()).results.length > 0;
  } catch {
    // A database without the table: the app keeps the message and tries again.
    return reply(500, { error: "not saved" });
  }
  if (added && !event.uncertain) {
    try {
      await alertOnce(request, env, environment, table, day, event.build, ctx);
    } catch (failure) {
      // The line is saved: the app has nothing to send again.
      console.log(JSON.stringify({ officialClient: "alert-failed", error: String(failure).slice(0, 120) }));
    }
  }
  return reply(204);
}

/** The alert already sent is looked at first (one line), and the devices are counted no further than the threshold: a day with many failures costs no more reading. */
async function alertOnce(request, env, environment, table, day, build, ctx) {
  if ((await env.DB.prepare("SELECT day FROM official_client_alerts WHERE env = ? AND day = ? AND build = ?").bind(environment, day, build).all()).results.length) return;
  const devices = (await env.DB.prepare(`SELECT DISTINCT once FROM ${table} WHERE day = ? AND build = ? AND uncertain = 0 LIMIT ${ALERT_DEVICES}`).bind(day, build).all()).results.length;
  if (devices < ALERT_DEVICES) return;
  // Written before the message goes: of two calls at the same moment, only the one that writes the line sends it.
  const mine = (await env.DB.prepare(`INSERT INTO official_client_alerts (env, day, build) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM official_client_alerts WHERE env = ? AND day = ?) < ${MAX_ALERTS_A_DAY} ON CONFLICT DO NOTHING RETURNING day`)
    .bind(environment, day, build, environment, day).all()).results.length;
  if (!mine) return;
  const lines = (await env.DB.prepare(`SELECT app_id AS appId, reason, result, app, device, model, codename FROM ${table} WHERE day = ? AND build = ? AND uncertain = 0 LIMIT 20`).bind(day, build).all()).results;
  await notifyOfficialClient(env, ctx, new URL(request.url).origin, { day, build, devices, lines }, environment);
}

/** Removes the lines older than OFFICIAL_CLIENT_DAYS. Run every day; without the tables there is nothing to do. */
export async function tidyOfficialClient(env, now = Date.now()) {
  if (!env.DB) return;
  const cutoff = dayOf(now - OFFICIAL_CLIENT_DAYS * 86_400_000);
  try {
    for (const table of Object.values(OFFICIAL_CLIENT_TABLES)) await env.DB.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(cutoff).run();
    for (const environment of Object.keys(OFFICIAL_CLIENT_TABLES)) await env.DB.prepare("DELETE FROM official_client_alerts WHERE env = ? AND day < ?").bind(environment, cutoff).run();
  } catch (error) {
    if (!/no such table/i.test(String((error as any)?.message))) console.log(JSON.stringify({ officialClient: "tidy-failed", error: String(error).slice(0, 120) }));
  }
}
