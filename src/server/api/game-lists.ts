// The lists the app reads about games: incompatible ones, default settings, messages.
import { codesOf } from "../services/device_names.ts";
import { EVERY_GAME, EVERY_GAME_SETTINGS, GAME_SETTINGS, WORKAROUND_FAMILIES, WORKAROUND_ID } from "./input.ts";
import { reply } from "./reply.ts";

/** The games confirmed as incompatible, and the reasons they name (title and explanation in each language). Nothing about any player. */
export async function incompatibleList(env, table, reasonsTable, withDevices) {
  let games;
  let reasons;
  try {
    games = (await env.DB.prepare(`SELECT app_id AS appId, name, reason, devices FROM ${table} ORDER BY app_id, reason`).all()).results;
    reasons = (await env.DB.prepare(`SELECT id, kind, title_en, title_fr, text_en, text_fr FROM ${reasonsTable} ORDER BY id`).all()).results;
  } catch {
    return reply(500, { error: "not read" });
  }
  // An app that asks with ?v=2 knows two fields: "kind" of a reason (blocks, the game cannot run, or warns, it runs and the player is told) and the "devices" a game is limited to
  // (none means every device). An older app knows neither and takes every line as incompatible everywhere, so it is given only the lines that are exactly that: a reason that
  // blocks, for every device. What warns, or is limited to some devices, is left out for it. The "v" of the answer stays 1 for both, which is the one the older apps accept.
  const everywhere = (g) => !g.devices && reasons.some((r) => r.id === g.reason && r.kind !== "warns");
  const shown = withDevices ? games : games.filter(everywhere);
  const used = new Set(shown.map((g) => g.reason));
  const byId = Object.fromEntries(reasons.filter((r) => withDevices || used.has(r.id)).map((r) => [r.id, withDevices
    ? { kind: r.kind, title: { en: r.title_en, fr: r.title_fr }, text: { en: r.text_en, fr: r.text_fr } }
    : { title: { en: r.title_en, fr: r.title_fr }, text: { en: r.text_en, fr: r.text_fr } }]));
  const listed = shown.map((g) => withDevices
    ? { appId: g.appId, name: g.name, reason: g.reason, devices: g.devices ? g.devices.split(",") : [], codes: g.devices ? codesOf(g.devices.split(",")) : [] }
    : { appId: g.appId, name: g.name, reason: g.reason });
  return reply(200, { v: 1, reasons: byId, games: listed }, { "cache-control": "public, max-age=300" });
}

/** What the developer told the app about each game: `{ "804530": { "passthrough": "on", "launch_args": "-vrmode oculus" } }`. Nothing about any player; a setting this version does not know is left out. */
export async function gameDefaults(env, table, environment) {
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT app_id AS appId, setting, value FROM ${table} ORDER BY app_id, setting`).all()).results;
  } catch {
    return reply(500, { error: "not read" });
  }
  const games = {};
  // What holds for every game stands beside the games, not among them: an app from before it passes over it.
  const every = {};
  for (const row of rows) {
    if (!GAME_SETTINGS[row.setting]?.has(row.value)) continue;
    if (row.appId !== EVERY_GAME) (games[row.appId] ??= {})[row.setting] = row.value;
    else if (EVERY_GAME_SETTINGS.has(row.setting)) every[row.setting] = row.value;
  }
  const workarounds = await addWorkarounds(env, environment === "test" ? "_test" : "", games);
  if (workarounds === null) return reply(500, { error: "not read" });
  return reply(200, { v: 1, ...every, ...(Object.keys(workarounds).length ? { workarounds } : {}), games }, { "cache-control": "public, max-age=300" });
}

/**
 * The workarounds with their words, and in [games] the ones switched on for each game, as a comma separated text for each family (`workarounds_meta`, `workarounds_pico`):
 * new keys with text values, which an app from before them passes over. Only a described workaround is published. A database without the tables says none.
 */
async function addWorkarounds(env, suffix, games) {
  const told = {};
  try {
    for (const row of (await env.DB.prepare(`SELECT id, name_en, name_fr, text_en, text_fr FROM workarounds${suffix} ORDER BY id`).all()).results) {
      if (WORKAROUND_ID.test(row.id)) told[row.id] = { name_en: row.name_en, name_fr: row.name_fr, text_en: row.text_en, text_fr: row.text_fr };
    }
    for (const row of (await env.DB.prepare(`SELECT app_id AS appId, id, family FROM game_workarounds${suffix} ORDER BY app_id, family, id`).all()).results) {
      if (!Object.hasOwn(told, row.id) || !WORKAROUND_FAMILIES.has(row.family)) continue;
      const game = (games[row.appId] ??= {});
      const key = `workarounds_${row.family}`;
      game[key] = game[key] ? `${game[key]},${row.id}` : row.id;
    }
  } catch (error) {
    // A database without the tables says none. Any other failure is told apart: a list without them would replace the good one in the app for as long as it is kept.
    if (/no such table/i.test(String(error?.message))) return {};
    return null;
  }
  return told;
}

/**
 * The messages shown on the page of a game, apart from its compatibility: one line for each message, with the game, its tone, the devices it holds for (none: every device, and
 * the model codes of the named devices, so the app keeps no list of names) and its title and text in each language. A game with a message is neither incompatible nor flagged.
 * Nothing about any player.
 */
export async function noticesList(env, table) {
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT app_id AS appId, id, name, tone, devices, title_en, title_fr, text_en, text_fr FROM ${table} ORDER BY app_id, id`).all()).results;
  } catch {
    // A database that did not run migration 0030 has no such table: nothing to say, never an error that stops the app.
    return reply(200, { v: 1, notices: [] }, { "cache-control": "public, max-age=300" });
  }
  const notices = rows.map((row) => ({
    appId: row.appId,
    id: row.id,
    name: row.name,
    tone: row.tone === "info" ? "info" : "warning",
    devices: row.devices ? row.devices.split(",") : [],
    codes: row.devices ? codesOf(row.devices.split(",")) : [],
    title: { en: row.title_en, fr: row.title_fr },
    text: { en: row.text_en, fr: row.text_fr },
  }));
  return reply(200, { v: 1, notices }, { "cache-control": "public, max-age=300" });
}
