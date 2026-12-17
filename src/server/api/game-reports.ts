// What the players said of one game, for its details.
import { COUNTED_MODEL, deviceName as nameOf } from "../services/device_names.ts";
import { PUBLIC_ISSUE_SET } from "../services/issues.ts";
import { compareVersions, fixedSince, parseVersion, turnsOf } from "../services/turns.ts";
import { MIN_PERF_PLAYERS, MIN_PERF_SECONDS, performanceByTarget } from "./input.ts";
import { HISTORY, modelCodenames } from "../db/answers-write.ts";
import { REPORT_LINES, summary } from "./summary.ts";
import { reply } from "./reply.ts";
import { vote } from "./vote.ts";
import { admin } from "./admin.ts";

/** The turns (see turns.js) of one game, or of every game when [appId] is null, from the history of the answers of the set. */
export async function readTurns(env, table, appId) {
  const history = HISTORY[table];
  const only = appId === null ? "" : " AND h.app_id = ?";
  const bind = (statement) => (appId === null ? statement : statement.bind(appId));
  const lines = (await bind(env.DB.prepare(
    `SELECT h.app_id AS appId, h.voter, h.device, h.verdict, h.app FROM ${history} h WHERE EXISTS (SELECT 1 FROM ${history} o WHERE o.app_id = h.app_id AND o.voter = h.voter AND o.id <> h.id)${only} ORDER BY h.app_id, h.voter, h.id`,
  )).all()).results;
  const last = (await bind(env.DB.prepare(
    `SELECT h.app_id AS appId, h.voter, h.device, CASE WHEN h.fixed IS NULL THEN h.verdict ELSE 'works' END AS verdict, h.app FROM ${table} h WHERE 1 = 1${only}`,
  )).all()).results;
  return turnsOf(lines, last);
}

/**
 * What the details of one game list: one line for each model, answer and version of GamePort, with how many players said it (a fixed vote counts as "works"), what the players of
 * a line ticked as going wrong, and, for a line that does not work, the version from which it may be solved (the turn of its kind of device). The newest version first, then the most
 * said, and a game keeps at most REPORT_LINES of them. A vote added by hand in the console has no version. Without the model column (before migration 0013) the model is left out
 * and the lines are only by kind of device. Asked for one game only when its details are opened, so the summary every app reads stays small. Nothing about any player.
 */
export async function gameReports(env, table, appId) {
  const codenames = await modelCodenames(env, table);
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT device, COALESCE(${COUNTED_MODEL}, '') AS model, app AS version, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict, CASE WHEN fixed IS NULL THEN issues END AS issues FROM ${table} WHERE app_id = ?`).bind(appId).all()).results;
  } catch {
    try {
      rows = (await env.DB.prepare(`SELECT device, '' AS model, app AS version, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict, CASE WHEN fixed IS NULL THEN issues END AS issues FROM ${table} WHERE app_id = ?`).bind(appId).all()).results;
    } catch {
      try {
        rows = (await env.DB.prepare(`SELECT device, '' AS model, app AS version, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict, NULL AS issues FROM ${table} WHERE app_id = ?`).bind(appId).all()).results;
      } catch {
        return reply(500, { error: "not read" });
      }
    }
  }
  let turns = {};
  try {
    turns = (await readTurns(env, table, appId)).get(appId) ?? {};
  } catch {
    // No history yet.
  }
  const grouped = new Map();
  for (const row of rows) {
    const key = [row.device, row.model, row.version, row.verdict].join("\u0000");
    const line = grouped.get(key) ?? { device: row.device, model: row.model, version: row.version, verdict: row.verdict, n: 0, issues: {} };
    line.n += 1;
    for (const code of String(row.issues ?? "").split(",")) if (PUBLIC_ISSUE_SET.has(code)) line.issues[code] = (line.issues[code] ?? 0) + 1;
    grouped.set(key, line);
  }
  // How steadily each line ran the game, for the players who sent their numbers (nothing before migration 0020): a line shows a figure only from MIN_PERF_PLAYERS of them.
  try {
    const perfRows = (await env.DB.prepare(`SELECT device, COALESCE(${COUNTED_MODEL}, '') AS model, app AS version, CASE WHEN fixed IS NULL THEN verdict ELSE 'works' END AS verdict, perf_seconds AS seconds, perf_held AS held, perf_target AS target FROM ${table} WHERE app_id = ? AND perf_seconds >= ?`).bind(appId, MIN_PERF_SECONDS).all()).results;
    const byLine = new Map();
    for (const row of perfRows) {
      const key = [row.device, row.model, row.version, row.verdict].join("\u0000");
      byLine.set(key, [...(byLine.get(key) ?? []), row]);
    }
    for (const [key, list] of byLine) {
      const figures = performanceByTarget(list);
      if (figures.length && grouped.has(key)) grouped.get(key).perf = figures;
    }
  } catch {
    // No performance columns yet.
  }
  const reports = [...grouped.values()]
    // The newest version first (a line without a version, or with one that is not one, last), then the most said.
    .sort((a, b) => Number(Boolean(parseVersion(b.version))) - Number(Boolean(parseVersion(a.version))) || (compareVersions(b.version, a.version) ?? 0) || b.n - a.n || a.device.localeCompare(b.device) || a.model.localeCompare(b.model))
    .slice(0, REPORT_LINES)
    .map((line) => {
      const name = line.model ? nameOf(line.model, codenames.get(line.model), line.device) : null;
      const since = fixedSince(line, turns);
      return {
        device: line.device,
        ...(line.model ? { model: line.model } : {}),
        ...(name ? { name } : {}),
        verdict: line.verdict,
        ...(line.version && line.version !== "admin" ? { version: line.version } : {}),
        n: line.n,
        ...(Object.keys(line.issues).length ? { issues: line.issues } : {}),
        ...(since ? { fixedSince: since } : {}),
        ...(line.perf ? { perf: line.perf } : {}),
      };
    });
  return reply(200, { v: 1, appId, reports, ...(Object.keys(turns).length ? { turns } : {}) }, { "cache-control": "public, max-age=300" });
}
