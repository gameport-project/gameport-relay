// What the site and the app read of every game at once.
import { COUNTED_MODEL, deviceName as nameOf } from "../services/device_names.ts";
import { PUBLIC_ISSUE_SET } from "../services/issues.ts";
import { MIN_PERF_PLAYERS, MIN_PERF_SECONDS, performanceByTarget } from "./input.ts";
import { modelCodenames } from "../db/answers-write.ts";
import { reply } from "./reply.ts";
import { vote } from "./vote.ts";
import { readTurns } from "./game-reports.ts";
import { recentFrom, staleOf, trendOf } from "../services/trend.ts";

/** How many lines of reports (model, answer, version of GamePort) the summary gives for one game. */
export const REPORT_LINES = 24;

const summaryQuery = (table) => `SELECT app_id AS appId, device, SUM(verdict = 'works') AS works, SUM(verdict = 'offline_only') AS offlineOnly, SUM(verdict = 'fails') AS fails, SUM(verdict = 'works' AND offline = 1) AS worksOffline FROM (SELECT app_id, device, offline, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict FROM ${table}) GROUP BY app_id, device ORDER BY app_id, device`;

/** The totals per game, nothing about any player. The compatibility file is built from this. */
export async function summary(env, table) {
  let rows;
  let fixes;
  try {
    rows = (await env.DB.prepare(summaryQuery(table)).all()).results;
    fixes = (await env.DB.prepare(`SELECT DISTINCT app_id AS appId, device, fixed AS day, fixed_in AS version FROM ${table} WHERE fixed IS NOT NULL ORDER BY app_id, device, fixed, fixed_in`).all()).results;
  } catch {
    return reply(500, { error: "not read" });
  }
  // One game, with its totals and the same totals for each kind of device: "it works on a Quest" is not "it works on a phone".
  const byGame = new Map();
  for (const row of rows) {
    const game = byGame.get(row.appId) ?? { appId: row.appId, works: 0, offlineOnly: 0, fails: 0, worksOffline: 0, devices: {} };
    game.works += row.works;
    game.offlineOnly += row.offlineOnly;
    game.fails += row.fails;
    game.worksOffline += row.worksOffline;
    game.devices[row.device] = { works: row.works, offlineOnly: row.offlineOnly, fails: row.fails, worksOffline: row.worksOffline };
    byGame.set(row.appId, game);
  }
  // The players whose last answer is "it works" with a problem of controls, for the game and each kind of device: a "works" that the console counts apart, which a fixed answer is not any more.
  // Nothing to count before the migration of the issues.
  try {
    const controlRows = (await env.DB.prepare(`SELECT app_id AS appId, device, COUNT(*) AS n FROM ${table} WHERE verdict = 'works' AND fixed IS NULL AND (',' || issues || ',') LIKE '%,no_controls,%' GROUP BY app_id, device`).all()).results;
    for (const row of controlRows) {
      const game = byGame.get(row.appId);
      if (!game) continue;
      game.worksControls = (game.worksControls ?? 0) + row.n;
      if (game.devices[row.device]) game.devices[row.device].worksControls = row.n;
    }
  } catch {
    // No issues column yet.
  }
  // What players ticked as going wrong, counted for the game and for each kind of device: the votes that are still a problem only (a fixed one counts as "works", and so does "works but not the
  // controls", which the console counts apart).
  // A database that has not had the migration of the issues yet has none to count: the summary is the same as before.
  let issueRows = [];
  try {
    // With the model when the database has it (migration 0013), to count the problems for each model too.
    try {
      issueRows = (await env.DB.prepare(`SELECT app_id AS appId, device, ${COUNTED_MODEL} AS model, issues FROM ${table} WHERE fixed IS NULL AND verdict <> 'works' AND issues IS NOT NULL AND issues <> ''`).all()).results;
    } catch {
      issueRows = (await env.DB.prepare(`SELECT app_id AS appId, device, issues FROM ${table} WHERE fixed IS NULL AND verdict <> 'works' AND issues IS NOT NULL AND issues <> ''`).all()).results;
    }
  } catch {
    issueRows = [];
  }
  for (const row of issueRows) {
    const game = byGame.get(row.appId);
    if (!game) continue;
    for (const code of String(row.issues).split(",")) {
      if (!PUBLIC_ISSUE_SET.has(code)) continue;
      game.issues = { ...game.issues, [code]: (game.issues?.[code] ?? 0) + 1 };
      const device = game.devices[row.device];
      if (device) device.issues = { ...device.issues, [code]: (device.issues?.[code] ?? 0) + 1 };
    }
  }
  // The models the votes came from, for the game and each kind of device: how many said it works, partly works or fails (a fixed vote counts as "works"). Nothing to count before the migration of the models.
  try {
    const modelRows = (await env.DB.prepare(`SELECT app_id AS appId, device, model, SUM(verdict = 'works') AS works, SUM(verdict = 'offline_only') AS offlineOnly, SUM(verdict = 'fails') AS fails FROM (SELECT app_id, device, ${COUNTED_MODEL} AS model, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict FROM ${table} WHERE model IS NOT NULL AND model <> '') GROUP BY app_id, device, model ORDER BY app_id, device, model`).all()).results;
    const codenames = await modelCodenames(env, table);
    for (const row of modelRows) {
      const device = byGame.get(row.appId)?.devices[row.device];
      if (device) (device.models ??= {})[row.model] = { works: row.works, offlineOnly: row.offlineOnly, fails: row.fails, ...(nameOf(row.model, codenames.get(row.model), row.device) ? { name: nameOf(row.model, codenames.get(row.model), row.device) } : {}) };
    }
  } catch {
    // No model column yet.
  }
  // How many of the players of each model said it works but not the controls (counted in "works" above, as for the kind of device). Nothing to count before the migrations of the issues and the models.
  try {
    const controlModels = (await env.DB.prepare(`SELECT appId, device, model, COUNT(*) AS n FROM (SELECT app_id AS appId, device, ${COUNTED_MODEL} AS model, verdict, fixed, issues FROM ${table} WHERE model IS NOT NULL AND model <> '') WHERE verdict = 'works' AND fixed IS NULL AND (',' || issues || ',') LIKE '%,no_controls,%' GROUP BY appId, device, model`).all()).results;
    for (const row of controlModels) {
      const counted = byGame.get(row.appId)?.devices?.[row.device]?.models?.[row.model];
      if (counted) counted.worksControls = row.n;
    }
  } catch {
    // No issues or model column yet.
  }
  // How steadily each model ran the game, for the players who sent their numbers: for each frame rate the screens asked for, how many players and the middle player's share of the
  // seconds that held it. A frame rate shows only from MIN_PERF_PLAYERS of them. Nothing to read before migration 0020.
  try {
    const perfRows = (await env.DB.prepare(`SELECT app_id AS appId, device, ${COUNTED_MODEL} AS model, perf_seconds AS seconds, perf_held AS held, perf_target AS target FROM ${table} WHERE perf_seconds >= ? AND model IS NOT NULL AND model <> ''`).bind(MIN_PERF_SECONDS).all()).results;
    const byModel = new Map();
    for (const row of perfRows) {
      const key = [row.appId, row.device, row.model].join("\u0000");
      byModel.set(key, [...(byModel.get(key) ?? []), row]);
    }
    for (const list of byModel.values()) {
      const model = byGame.get(list[0].appId)?.devices[list[0].device]?.models?.[list[0].model];
      const figures = performanceByTarget(list);
      if (model && figures.length) model.perf = figures;
    }
  } catch {
    // No performance columns yet.
  }
  // The problems ticked for each model, next to its counts.
  for (const row of issueRows) {
    const model = row.model ? byGame.get(row.appId)?.devices[row.device]?.models?.[row.model] : null;
    if (!model) continue;
    for (const code of String(row.issues).split(",")) {
      if (PUBLIC_ISSUE_SET.has(code)) model.issues = { ...model.issues, [code]: (model.issues?.[code] ?? 0) + 1 };
    }
  }
  // From which version a game works after it did not, which version still works and from which it broke, for each kind of device: read in the history of the answers (nothing
  // before migration 0019). Only versions, nothing about any player.
  try {
    const found = await readTurns(env, table, null);
    for (const [appId, turns] of found) {
      const game = byGame.get(appId);
      if (!game) continue;
      for (const [device, turn] of Object.entries(turns)) if (game.devices[device]) game.devices[device].turn = turn;
    }
  } catch {
    // No history yet.
  }
  // Whether a game works better or worse lately, for each kind of device: the answers given on the newest releases of GamePort against the older ones. Said only with enough answers on each side.
  try {
    const answers = (await env.DB.prepare(`SELECT app_id AS appId, device, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict, app AS version FROM ${table}`).all()).results;
    const since = recentFrom(answers.map((row) => row.version));
    const byKind = new Map();
    for (const row of answers) {
      const key = `${row.appId}\u0000${row.device}`;
      byKind.set(key, [...(byKind.get(key) ?? []), row]);
    }
    for (const [key, list] of byKind) {
      const [appId, device] = key.split("\u0000");
      const trend = trendOf(list, since);
      const kind = byGame.get(Number(appId))?.devices?.[device];
      if (trend && kind) kind.trend = trend;
      const stale = staleOf(list, since);
      if (stale && kind) kind.stale = stale;
    }
  } catch {
    // No such column yet.
  }
  // The day a problem was solved, and in which version when it is known: shown on the site, and counted as "works" above.
  for (const fix of fixes) {
    const game = byGame.get(fix.appId);
    if (!game) continue;
    (game.fixes ??= []).push(fix.version ? { device: fix.device, day: fix.day, version: fix.version } : { device: fix.device, day: fix.day });
  }
  return reply(200, { v: 1, games: [...byGame.values()] }, { "cache-control": "public, max-age=300" });
}
