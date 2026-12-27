// Which games use Steam's own online functions: what the answers say (a column of their history) and what the reports show (`steam_online_reports`), read by the console only. Only a yes is ever said: a game that no answer names may well use them.
import { STEAM_ONLINE } from "../../shared/vote.ts";
import { HISTORY } from "./answers-write.ts";
import { compareNumbers } from "./engines.ts";

/** The table of what the reports show, by the table of the answers and of the reports of a set. The names come from here and from nowhere else. */
export const STEAM_ONLINE_TABLES = { votes: "steam_online_reports", votes_test: "steam_online_reports_test", reports: "steam_online_reports", reports_test: "steam_online_reports_test" };
/** The player of a line whose report is gone: it no longer says who it came from. */
const NOBODY = "";
/** The most lines of a game and a function kept once their reports are gone: past it, the ones not seen for the longest go. */
export const MAX_UNNAMED_LINES = 60;
/** The most builds of a game kept from the reports of one player: past it, the ones not seen for the longest go, never the one just received. */
export const MAX_PLAYER_BUILDS = 20;

/** What a line that is there already becomes: its days widen, nothing else changes. */
export const STEAM_ONLINE_AGAIN = `ON CONFLICT (app_id, voter, build, code) DO UPDATE SET first_seen = MIN(first_seen, excluded.first_seen), last_seen = MAX(last_seen, excluded.last_seen)
  WHERE first_seen > excluded.first_seen OR last_seen < excluded.last_seen`;

/** Keeps what a report shows, for its player and the build it names. Never on the answer of the player, which may be about another build. Throws on a database without migration 0051. */
export async function saveReportSteamOnline(env, reports, appId: number, voter: string, build: string, codes: string[]) {
  const table = STEAM_ONLINE_TABLES[reports];
  const today = new Date().toISOString().slice(0, 10);
  for (const code of STEAM_ONLINE.filter((one) => codes.includes(one))) {
    await env.DB.prepare(`INSERT INTO ${table} (app_id, voter, build, code, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?) ${STEAM_ONLINE_AGAIN}`).bind(appId, voter, build, code, today, today).run();
  }
  await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND voter = ? AND build <> ? AND build NOT IN (SELECT build FROM ${table} WHERE app_id = ? AND voter = ? AND build <> ? GROUP BY build ORDER BY MAX(last_seen) DESC LIMIT ${MAX_PLAYER_BUILDS - 1})`)
    .bind(appId, voter, build, appId, voter, build).run();
}

/**
 * Takes the player off every line whose report is gone, too old or removed by hand: the game, the build, the function and the days stay, those of several players become one line. The hash of a player is never
 * kept here longer than their report. Never throws: the reports are gone already, and the next one that arrives does it again.
 */
export async function unnameSteamOnline(env, reports) {
  const table = STEAM_ONLINE_TABLES[reports];
  const gone = `voter <> '${NOBODY}' AND NOT EXISTS (SELECT 1 FROM ${reports} AS kept WHERE kept.app_id = ${table}.app_id AND kept.voter = ${table}.voter)`;
  try {
    // Together: a line is not lost between the two.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO ${table} (app_id, voter, build, code, first_seen, last_seen) SELECT app_id, '${NOBODY}', build, code, MIN(first_seen), MAX(last_seen) FROM ${table} WHERE ${gone} GROUP BY app_id, build, code ${STEAM_ONLINE_AGAIN}`),
      env.DB.prepare(`DELETE FROM ${table} WHERE ${gone}`),
      env.DB.prepare(`DELETE FROM ${table} WHERE voter = '${NOBODY}' AND (app_id, build, code) IN (SELECT app_id, build, code FROM (SELECT app_id, build, code, ROW_NUMBER() OVER (PARTITION BY app_id, code ORDER BY last_seen DESC, first_seen DESC) AS place
        FROM ${table} WHERE voter = '${NOBODY}') WHERE place > ${MAX_UNNAMED_LINES})`),
    ]);
  } catch (error) {
    // A database without migration 0051 has nothing of what the reports show.
    if (!/no such table/i.test(String(error))) console.log(JSON.stringify({ steamOnline: "unname-failed", error: String(error) }));
  }
}

/**
 * Adds what the answer says of the game to its line of the history, the one just written or renewed: a yes said before stays. A database that has not had migration 0049 has no such column:
 * nothing is kept, and the answer is never lost for it.
 */
export async function saveSteamOnline(env, table, voter, checked) {
  if (!checked.steamOnline?.length) return;
  const history = HISTORY[table];
  try {
    const [line] = (await env.DB.prepare(`SELECT id, steam_online AS said FROM ${history} WHERE app_id = ? AND voter = ? ORDER BY id DESC LIMIT 1`).bind(checked.appId, voter).all()).results;
    if (!line) return;
    const before = String(line.said ?? "").split(",");
    const said = STEAM_ONLINE.filter((code) => before.includes(code) || checked.steamOnline.includes(code)).join(",");
    if (said !== line.said) await env.DB.prepare(`UPDATE ${history} SET steam_online = ? WHERE id = ?`).bind(said, line.id).run();
  } catch {
    // No column for it yet.
  }
}

/**
 * Reads the yes of the answers and of the reports together: [sqlOf] makes the query from the lines of both, {app_id, voter, said, build, first_seen, last_seen, source}. A database without
 * migration 0051 gives those of the answers alone, and one without 0049 gives nothing.
 */
async function readSaid(env, table, appId: number | null, sqlOf: (lines: string) => string) {
  const only = appId === null ? "" : " AND app_id = ?";
  const answers = `SELECT app_id, voter, steam_online AS said, COALESCE(game, '') AS build, COALESCE(first_day, updated) AS first_seen, updated AS last_seen, 'vote' AS source FROM ${HISTORY[table]} WHERE steam_online IS NOT NULL${only}`;
  const reports = `SELECT app_id, voter, code AS said, build, first_seen, last_seen, 'report' AS source FROM ${STEAM_ONLINE_TABLES[table]} WHERE true${only}`;
  for (const from of [[answers, reports], [answers]]) {
    try {
      return (await env.DB.prepare(sqlOf(from.join(" UNION ALL "))).bind(...(appId === null ? [] : from.map(() => appId))).all()).results;
    } catch {
      // One of the two is not there yet.
    }
  }
  return [];
}

/**
 * For each game (only [appId] when given) with at least one yes: how many different players are known to have given one for each function, in an answer (whatever it was) or in a report. A line
 * that no longer names its player may be of one already counted: it makes the count one when nobody else is known, and never adds to it. Empty before the migrations.
 */
export async function steamOnlineCounts(env, table, appId: number | null = null) {
  const counts = STEAM_ONLINE.map((code) => {
    const yes = `instr(',' || said || ',', ',${code},') > 0`;
    return `MAX(COUNT(DISTINCT CASE WHEN ${yes} THEN NULLIF(voter, '${NOBODY}') END), MAX(${yes})) AS ${code}`;
  }).join(", ");
  return readSaid(env, table, appId, (lines) => `SELECT app_id AS appId, ${counts} FROM (${lines}) GROUP BY app_id ORDER BY COUNT(DISTINCT NULLIF(voter, '${NOBODY}')) DESC, app_id`);
}

/** The most builds of a game told for one function: the newest ones. */
export const MAX_BUILDS = 30;

/**
 * For each function a game was seen using, the builds of the game it was seen in, the days, and where it is known from ("vote", "report" or "vote,report"): the newest build first, and last what
 * names no build. Empty before the migrations.
 */
export async function steamOnlineBuilds(env, table, appId: number) {
  const rows = await readSaid(env, table, appId, (lines) => `SELECT said, build, source, MIN(first_seen) AS firstSeen, MAX(last_seen) AS lastSeen FROM (${lines}) GROUP BY said, build, source ORDER BY source DESC`);
  const builds = {};
  for (const code of STEAM_ONLINE) {
    const lines = new Map();
    for (const { said, ...row } of rows.filter((row) => row.said.split(",").includes(code))) {
      const same = lines.get(row.build);
      lines.set(row.build, same ? {
        build: row.build, source: same.source.includes(row.source) ? same.source : `${same.source},${row.source}`,
        firstSeen: row.firstSeen < same.firstSeen ? row.firstSeen : same.firstSeen, lastSeen: row.lastSeen > same.lastSeen ? row.lastSeen : same.lastSeen,
      } : row);
    }
    if (lines.size) builds[code] = [...lines.values()].sort((a, b) => Number(!a.build) - Number(!b.build) || compareNumbers(b.build, a.build) || b.lastSeen.localeCompare(a.lastSeen)).slice(0, MAX_BUILDS);
  }
  return builds;
}
