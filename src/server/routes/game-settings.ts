// The settings given to a game by default, and its workarounds.
import { GAME_SETTINGS, WORKAROUND_FAMILIES, WORKAROUND_ID, cleanLaunchArgs } from "../worker.ts";
import { EVERY_GAME, EVERY_GAME_SETTINGS } from "../api/input.ts";
import { DEFAULTS_TABLES, SELECT, json, log, validId } from "../console/common.ts";
import { remove } from "./votes.ts";
import { player } from "./players.ts";

/** Everything the app is told about the games, for the chosen set: the settings with the day each was given. */
export async function listDefaults(url, env) {
  const table = DEFAULTS_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const rows = (await env.DB.prepare(`SELECT app_id AS appId, setting, value, updated FROM ${table} ORDER BY app_id, setting`).all()).results;
  // The words a setting takes, or "text" for one that takes a text.
  return json(200, { settings: Object.fromEntries(Object.entries(GAME_SETTINGS).map(([name, values]) => [name, values instanceof Set ? [...values] : "text"])), games: rows });
}

/** Gives a game a setting for the app, or takes it away with a null value: the app and the site read it at once, for every player. */
export async function setDefault(message, env, _table, environment) {
  const table = DEFAULTS_TABLES[environment];
  if (!validId(message.appId) && !(message.appId === EVERY_GAME && EVERY_GAME_SETTINGS.has(message.setting))) return json(400, { error: "bad appId" });
  if (typeof message.setting !== "string" || !Object.hasOwn(GAME_SETTINGS, message.setting)) return json(400, { error: "bad setting" });
  if (message.value === null || message.value === undefined) {
    await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND setting = ?`).bind(message.appId, message.setting).run();
    log("game-default-clear", { env: environment, appId: message.appId, setting: message.setting });
    return json(200, { ok: true });
  }
  // The arguments are a text typed here: its spaces are tidied before the check. An empty one is a value ("no argument at all"); taking the setting away is a null.
  const value = message.setting === "launch_args" ? cleanLaunchArgs(message.value) : message.value;
  if (typeof value !== "string" || !GAME_SETTINGS[message.setting].has(value)) return json(400, { error: "bad value" });
  const today = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(`INSERT INTO ${table} (app_id, setting, value, updated) VALUES (?, ?, ?, ?) ON CONFLICT (app_id, setting) DO UPDATE SET value = excluded.value, updated = excluded.updated`)
    .bind(message.appId, message.setting, value, today).run();
  log("game-default-set", { env: environment, appId: message.appId, setting: message.setting, value });
  return json(200, { ok: true });
}

const workaroundTables = (environment) => environment === "test" ? ["workarounds_test", "game_workarounds_test"] : environment === "prod" ? ["workarounds", "game_workarounds"] : null;

/** The workarounds of the chosen set and the games each is on for. */
export async function listWorkarounds(url, env) {
  const tables = workaroundTables(url.searchParams.get("env"));
  if (!tables) return json(400, { error: "bad env" });
  const workarounds = (await env.DB.prepare(`SELECT id, name_en, name_fr, text_en, text_fr, updated FROM ${tables[0]} ORDER BY id`).all()).results;
  const games = (await env.DB.prepare(`SELECT app_id AS appId, id, family, updated FROM ${tables[1]} ORDER BY app_id, id, family`).all()).results;
  return json(200, { workarounds, games });
}

/** Describes a workaround, or changes its words. Its effect is the app's: an id the app does not know is shown to nobody. */
export async function saveWorkaround(message, env, _table, environment) {
  const [table] = workaroundTables(environment);
  if (typeof message.id !== "string" || !WORKAROUND_ID.test(message.id)) return json(400, { error: "bad id" });
  const words = [["name_en", 80], ["name_fr", 80], ["text_en", 400], ["text_fr", 400]].map(([key, most]: [string, number]) => {
    const text: string = typeof message[key] === "string" ? message[key].trim() : "";
    return text.length > 0 && text.length <= most ? text : null;
  });
  if (words.includes(null)) return json(400, { error: "every text is needed" });
  await env.DB.prepare(`INSERT INTO ${table} (id, name_en, name_fr, text_en, text_fr, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name_en = excluded.name_en, name_fr = excluded.name_fr, text_en = excluded.text_en, text_fr = excluded.text_fr, updated = excluded.updated`)
    .bind(message.id, ...words, new Date().toISOString().slice(0, 10)).run();
  log("workaround-save", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Takes a workaround away, with the games it was on for. */
export async function removeWorkaround(message, env, _table, environment) {
  const [table, games] = workaroundTables(environment);
  if (typeof message.id !== "string" || !WORKAROUND_ID.test(message.id)) return json(400, { error: "bad id" });
  await env.DB.prepare(`DELETE FROM ${games} WHERE id = ?`).bind(message.id).run();
  await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(message.id).run();
  log("workaround-remove", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Switches a described workaround on or off for a game on one family of device. */
export async function setGameWorkaround(message, env, _table, environment) {
  const [table, games] = workaroundTables(environment);
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (typeof message.id !== "string" || !WORKAROUND_ID.test(message.id)) return json(400, { error: "bad id" });
  if (!WORKAROUND_FAMILIES.has(message.family)) return json(400, { error: "bad family" });
  if (message.on !== true) {
    await env.DB.prepare(`DELETE FROM ${games} WHERE app_id = ? AND id = ? AND family = ?`).bind(message.appId, message.id, message.family).run();
  } else {
    if (!(await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ?`).bind(message.id).all()).results.length) return json(400, { error: "unknown workaround" });
    await env.DB.prepare(`INSERT INTO ${games} (app_id, id, family, updated) VALUES (?, ?, ?, ?) ON CONFLICT (app_id, id, family) DO NOTHING`)
      .bind(message.appId, message.id, message.family, new Date().toISOString().slice(0, 10)).run();
  }
  log("game-workaround-set", { env: environment, appId: message.appId, id: message.id, family: message.family, on: message.on === true });
  return json(200, { ok: true });
}
