// The numbers of the home, and what players said of the controllers of a game.
import { adoptionOf, dailyOf, daysEndingOn, devicesOf, evolutionOf, recentChanges, topGamesOf, topPlayersOf, versionsOf } from "../services/stats.ts";
import { loadDeclaredNames, unlistedHeadsets } from "../services/device_names.ts";
import { compareVersions } from "../services/turns.ts";
import { HISTORY, WORKS_CODE, controllerMappings } from "../worker.ts";
import { CONSOLE_MAPPINGS, CONTROLLER_TABLES, MAX_HISTORY_LINES, REPORT_TABLES, SELECT, TABLES, json, validId } from "../console/common.ts";
import { homeAdvice } from "../db/advice.ts";
import { steamOnlineCounts } from "../db/steam-online.ts";
import { list } from "./votes.ts";
import { namesOf, player } from "./players.ts";
import { groupName, version } from "./versions-and-devices.ts";

/**
 * What players said about the controllers of one game, for each family of device: how many players' last answer was works, partly or not, how many answered "the game works, but not the
 * controls" in their vote, and the mappings most confirmed. Nothing about any player. A database that has not had migration 0029 answers with no feedback.
 */
export async function controllersOf(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const appId = Number(url.searchParams.get("appId"));
  if (!validId(appId)) return json(400, { error: "bad appId" });
  const feedback = CONTROLLER_TABLES[environment];
  const devices = {};
  const own = (device) => (devices[device] ??= { works: 0, partial: 0, fails: 0, auto: { works: 0, partial: 0, fails: 0 }, chosen: { works: 0, partial: 0, fails: 0 }, noControls: 0, mappings: [] });
  // A vote marked as fixed counts as "works" and carries no problem; an old "does not work" that only ticked the controls stays "does not work" and is not counted here.
  try {
    for (const row of (await env.DB.prepare(`SELECT device, COUNT(*) AS n FROM ${table} WHERE app_id = ? AND verdict = 'works' AND fixed IS NULL AND instr(',' || COALESCE(issues, '') || ',', ',${WORKS_CODE},') > 0 GROUP BY device`).bind(appId).all()).results) own(row.device).noControls = row.n;
  } catch {
    // No column of the issues yet.
  }
  try {
    // GamePort's own split (preset auto) apart from the mappings the players chose, to see whether the automatic one is right.
    for (const row of (await env.DB.prepare(`SELECT device, COALESCE(preset = 'auto', 0) AS auto, SUM(answer = 'works') AS works, SUM(answer = 'partial') AS partial, SUM(answer = 'fails') AS fails FROM ${feedback} WHERE app_id = ? GROUP BY device, COALESCE(preset = 'auto', 0)`).bind(appId).all()).results) {
      const device = own(row.device);
      Object.assign(row.auto ? device.auto : device.chosen, { works: row.works, partial: row.partial, fails: row.fails });
      device.works += row.works;
      device.partial += row.partial;
      device.fails += row.fails;
    }
    for (const device of Object.keys(devices)) devices[device].mappings = await controllerMappings(env, feedback, appId, device, CONSOLE_MAPPINGS, true);
  } catch {
    // No table for it yet.
  }
  return json(200, { devices });
}

/** The numbers of the console's home for one set: the days, the games that work, the best players and games, the devices, the versions in use and the changes of the week. */
export async function home(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  await loadDeclaredNames(env);
  const history = HISTORY[table];
  const today = new Date().toISOString().slice(0, 10);
  const days = daysEndingOn(today, 62);
  // The day a line began is `first_day`; a database that has not had migration 0023 has none, and `updated` (moved forward by a renewed answer) stands in.
  const readLines = (day) => env.DB.prepare(`SELECT app_id AS appId, voter, verdict, app, game, device, model, codename, ${day} AS updated, fixed, issues FROM ${history} ORDER BY id LIMIT ${MAX_HISTORY_LINES}`).all();
  let lines;
  try {
    lines = (await readLines("COALESCE(first_day, updated)")).results;
  } catch {
    lines = (await readLines("updated")).results;
  }
  const latest = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, device, model, codename, fixed, issues, updated FROM ${table}`).all()).results;
  let reports = [];
  let waiting = 0;
  try {
    reports = (await env.DB.prepare(`SELECT voter, substr(updated, 1, 10) AS day FROM ${REPORT_TABLES[environment]}`).all()).results;
    waiting = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${REPORT_TABLES[environment]} WHERE handled IS NULL`).all()).results[0].n;
  } catch {
    // No reports table to read.
  }
  const nameOfRow = (row) => groupName(row.device, row.model, row.codename);
  const top = topPlayersOf(latest, lines, reports.map((row) => row.voter), 8, nameOfRow);
  const devices = devicesOf(latest, nameOfRow);
  const lastDays = days.slice(-31);
  // The games that work or not, day by day: for every device, and for each of the biggest ones on its own (the picker of the page).
  const evolutionByDevice = {};
  for (const device of devices.slice(0, 8)) evolutionByDevice[device.name] = evolutionOf(lines.filter((line) => nameOfRow(line) === device.name), lastDays);
  // The same by kind of device ("kind:quest"), the way the list of games on the left filters: the two then agree.
  for (const kind of [...new Set(lines.map((line) => line.device).filter(Boolean))].slice(0, 6)) evolutionByDevice[`kind:${kind}`] = evolutionOf(lines.filter((line) => line.device === kind), lastDays);
  const names = await namesOf(environment, top.map((row) => row.voter), env);
  // How many games have feedback on their controllers, and how many players answered it, and how many of them judged GamePort's automatic split (preset auto) or a mapping they chose (a player who did both counts in both).
  let controllers = { games: 0, players: 0, auto: 0, chosen: 0 };
  try {
    const [row] = (await env.DB.prepare(`SELECT COUNT(DISTINCT app_id) AS games, COUNT(DISTINCT voter) AS players, COUNT(DISTINCT CASE WHEN preset = 'auto' THEN voter END) AS auto, COUNT(DISTINCT CASE WHEN preset IS NULL OR preset <> 'auto' THEN voter END) AS chosen FROM ${CONTROLLER_TABLES[environment]}`).all()).results;
    controllers = { games: row.games, players: row.players, auto: row.auto, chosen: row.chosen };
  } catch {
    // No table for it yet.
  }
  return json(200, {
    controllers,
    advice: await homeAdvice(env, environment, latest.map((row) => ({ ...row, deviceName: nameOfRow(row) }))),
    steamOnline: await steamOnlineCounts(env, table),
    unnamed: unlistedHeadsets(latest),
    today,
    daily: dailyOf(lines, reports.map((row) => row.day), days),
    evolution: evolutionOf(lines, lastDays),
    evolutionByDevice,
    // The share of the players seen in the last 7, 14 and 31 days who are on each version.
    adoption: Object.fromEntries([7, 14, 31].map((window) => [window, adoptionOf(lines, compareVersions, days[days.length - window]).slice(0, 24)])),
    topPlayers: top.map((row) => ({ ...row, label: names.get(row.voter) ?? null })),
    topGames: topGamesOf(latest),
    devices,
    versions: versionsOf(lines, days[days.length - 31], compareVersions),
    // The same for the last 7, 14 and 31 days: the buttons of the card of the versions.
    versionsByWindow: Object.fromEntries([7, 14, 31].map((window) => [window, versionsOf(lines, days[days.length - window], compareVersions)])),
    changes: recentChanges(lines, days[days.length - 7]),
    waiting,
  });
}
