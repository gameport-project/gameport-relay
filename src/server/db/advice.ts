// What the developer already set for the games, and the suggestions made from the answers.
import { adviceOf } from "../services/advice.ts";
import { CONTEXTS } from "../worker.ts";
import { DEFAULTS_TABLES, TABLES } from "../console/common.ts";
import { withContext } from "./answers.ts";

/** What is set for the games of the set [environment] (only [appId] when given): appId -> {meta, pico, defaults}. Null when it cannot be read: without it, nothing can be suggested. */
async function listedOf(env, environment, appId) {
  const where = appId ? " WHERE app_id = ?" : "";
  const binds = appId ? [appId] : [];
  const games = new Map<number, any>();
  const own = (id) => games.get(id) ?? games.set(id, { meta: new Set(), pico: new Set(), defaults: {} }).get(id);
  try {
    for (const row of (await env.DB.prepare(`SELECT app_id AS appId, id, family FROM ${environment === "test" ? "game_workarounds_test" : "game_workarounds"}${where}`).bind(...binds).all()).results) own(row.appId)[row.family]?.add(row.id);
    for (const row of (await env.DB.prepare(`SELECT app_id AS appId, setting, value FROM ${DEFAULTS_TABLES[environment]}${where}`).bind(...binds).all()).results) own(row.appId).defaults[row.setting] = row.value;
  } catch {
    return null;
  }
  return own;
}

/** The suggestions for the game [appId], from its answers as the page of the game shows them (with their context). */
export async function gameAdvice(env, environment, appId, votes) {
  if (!votes.some((vote) => vote.context?.options !== undefined)) return [];
  const own = await listedOf(env, environment, appId);
  return own ? adviceOf(appId, votes, own(appId)) : [];
}

/** The suggestions of every game worth showing on the home. [latest]: the last answer of each player and game, already read, each with its deviceName. The options are read in one pass, with no join. */
export async function homeAdvice(env, environment, latest) {
  let lines;
  try {
    lines = (await env.DB.prepare(`SELECT app_id AS appId, voter, options, updated AS savedAt FROM ${CONTEXTS[TABLES[environment]]} WHERE options IS NOT NULL`).all()).results;
  } catch {
    // Migration 0046 not run yet.
    return [];
  }
  const said = new Set(lines.map((line) => line.appId));
  if (!said.size) return [];
  const own = await listedOf(env, environment, null);
  if (!own) return [];
  const byGame = new Map<number, any[]>();
  for (const vote of withContext(latest.filter((row) => said.has(row.appId)), lines)) byGame.set(vote.appId, [...(byGame.get(vote.appId) ?? []), vote]);
  return [...byGame].flatMap(([appId, votes]) => adviceOf(appId, votes, own(appId))).filter((one) => one.home)
    .sort((a, b) => Number(b.solid) - Number(a.solid) || b.players - a.players || a.appId - b.appId).slice(0, 50);
}
