// The engines of the games and their versions, by build of the game: what the reports show (`game_engines`) and what the answers say (a column of their history), read by the console only.
import { cleanBuild } from "../../shared/engine.ts";
import type { Engine } from "../../shared/engine.ts";
import { HISTORY } from "./answers-write.ts";

/** The table of each set, by the table of its answers and of its reports. The names come from here and from nowhere else. */
export const ENGINE_TABLES = { votes: "game_engines", votes_test: "game_engines_test", reports: "game_engines", reports_test: "game_engines_test" };
/** The most lines kept from the reports of one game: past it, the ones not seen for the longest go. */
export const MAX_REPORT_LINES = 60;
/** The most lines read from the answers about one game: those most players give come first. */
export const MAX_VOTE_LINES = 20;
/** How many different players must say the same of a build when no report does: anyone can send one made-up answer. */
export const CONFIRMING_PLAYERS = 2;

/** Adds a line, or widens the days of the one that says the same. Values: game, build, engine, version, first day, last day. */
export const engineUpsert = (table) => `INSERT INTO ${table} (app_id, build, engine, version, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (app_id, build, engine, version) DO UPDATE SET first_seen = MIN(first_seen, excluded.first_seen), last_seen = MAX(last_seen, excluded.last_seen)
  WHERE first_seen > excluded.first_seen OR last_seen < excluded.last_seen`;

/** Keeps the engine read in a report. A database without migration 0050 keeps nothing, and the report is not lost for it. */
export async function saveReportEngine(env, reports, appId: number, build: string, engine: Engine) {
  const table = ENGINE_TABLES[reports];
  const today = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare(engineUpsert(table)).bind(appId, cleanBuild(build), engine.name, engine.version ?? "", today, today).run();
    await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND (build, engine, version) NOT IN (SELECT build, engine, version FROM ${table} WHERE app_id = ? ORDER BY last_seen DESC, first_seen DESC LIMIT ${MAX_REPORT_LINES})`).bind(appId, appId).run();
  } catch {
    // No table for it yet.
  }
}

/** Keeps the engine an answer names on its line of the history, the one just written or renewed. A database without migration 0050 keeps nothing, and the answer is never lost for it. */
export async function saveVoteEngine(env, table, voter, checked) {
  if (!checked.engine) return;
  const history = HISTORY[table];
  try {
    await env.DB.prepare(`UPDATE ${history} SET engine = ? WHERE id = (SELECT MAX(id) FROM ${history} WHERE app_id = ? AND voter = ?)`)
      .bind([checked.engine.name, checked.engine.version].filter(Boolean).join(" "), checked.appId, voter).run();
  } catch {
    // No column for it yet.
  }
}

/** Which of two builds is the later one, by the numbers in their names; 0 when the numbers do not tell. */
export function compareNumbers(a: string, b: string) {
  const [x, y] = [a, b].map((text) => (text.match(/\d+/g) ?? []).map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
  return 0;
}

/**
 * The lines of every game (only [appId] when given), the newest build first and the lines without a build last, each with where it comes from. `confirmed`: a report shows it, or several players
 * said it. `current` marks one line a game: the newest that is confirmed, or the newest of all when none is. A line that only names the engine is left out when another, at least as sure, gives
 * its version. Empty before the migration.
 */
export async function enginesOf(env, table, appId: number | null = null) {
  const only = appId === null ? [] : [appId];
  const read = async (sql) => {
    try {
      return (await env.DB.prepare(sql).bind(...only).all()).results;
    } catch {
      return [];
    }
  };
  const shown = await read(`SELECT app_id AS appId, build, engine AS name, version, first_seen AS firstSeen, last_seen AS lastSeen FROM ${ENGINE_TABLES[table]}${appId === null ? "" : " WHERE app_id = ?"}`);
  const said = await read(`SELECT * FROM (SELECT app_id AS appId, COALESCE(game, '') AS build, engine, COUNT(DISTINCT voter) AS players, MIN(COALESCE(first_day, updated)) AS firstSeen, MAX(updated) AS lastSeen,
    ROW_NUMBER() OVER (PARTITION BY app_id ORDER BY COUNT(DISTINCT voter) DESC, MAX(updated) DESC, game, engine) AS place
    FROM ${HISTORY[table]} WHERE engine IS NOT NULL${appId === null ? "" : " AND app_id = ?"} GROUP BY app_id, COALESCE(game, ''), engine) WHERE place <= ${MAX_VOTE_LINES}`);
  const lines = new Map();
  const keyOf = (row) => [row.appId, row.build, row.name, row.version].join(" ");
  for (const row of shown) lines.set(keyOf(row), { ...row, source: "report", confirmed: true });
  for (const { engine, players, place, ...row } of said) {
    const [name, version = ""] = engine.split(" ");
    const key = keyOf({ ...row, name, version });
    const same = lines.get(key);
    if (same) Object.assign(same, { source: "vote,report", firstSeen: row.firstSeen < same.firstSeen ? row.firstSeen : same.firstSeen, lastSeen: row.lastSeen > same.lastSeen ? row.lastSeen : same.lastSeen });
    else lines.set(key, { ...row, name, version, source: "vote", confirmed: players >= CONFIRMING_PLAYERS });
  }
  const versioned = new Set();
  for (const row of lines.values()) if (row.version) versioned.add(`${row.appId} ${row.name}`).add(`${row.appId} ${row.name} ${row.confirmed}`);
  const kept = [...lines.values()].filter((row) => row.version || !versioned.has(`${row.appId} ${row.name}${row.confirmed ? " true" : ""}`))
    .sort((a, b) => a.appId - b.appId || Number(!a.build) - Number(!b.build) || compareNumbers(b.build, a.build) || b.firstSeen.localeCompare(a.firstSeen) || compareNumbers(b.version, a.version));
  const current = new Map();
  for (const row of kept) if (!current.has(row.appId) || (row.confirmed && !current.get(row.appId).confirmed)) current.set(row.appId, row);
  return kept.map((row) => ({ ...row, current: current.get(row.appId) === row }));
}
