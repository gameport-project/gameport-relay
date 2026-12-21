// The players: one player's page, the list of those with a name, giving a name.
import { topPlayersOf } from "../services/stats.ts";
import { deviceName as nameOf } from "../services/device_names.ts";
import { HISTORY, deviceName } from "../worker.ts";
import { CONTACT_TABLES, LABEL_TABLES, REPORT_TABLES, SELECT, TABLES, checkLabel, json, log, validVoter } from "../console/common.ts";
import { list } from "./votes.ts";
import { contextLines, launchLines, withContext, withLaunch } from "../db/answers.ts";
import { reportRows } from "./reports.ts";
import { groupName } from "./versions-and-devices.ts";

/** Everything one player sent: their votes on every game, their reports, and the name given to them. */
export async function player(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const voter = url.searchParams.get("voter");
  if (!validVoter(voter)) return json(400, { error: "bad voter" });
  const votes = (await env.DB.prepare(`${SELECT(table)} WHERE voter = ? ORDER BY updated DESC, app_id`).bind(voter).all()).results;
  const reports = await reportRows(environment, " WHERE r.voter = ?", [voter], env);
  // The answers of the player for each game, oldest first, for the games where they gave more than one: the page shows the transition (✗ 0.9.1 → ✓ 0.9.4-alpha.13). Nothing before the history exists.
  const trails = new Map();
  try {
    const lines = (await env.DB.prepare(`SELECT app_id AS appId, verdict, app, game, device, updated, voted_at AS votedAt, issues FROM ${HISTORY[table]} WHERE voter = ? ORDER BY id`).bind(voter).all()).results;
    for (const { appId, ...line } of lines) trails.set(appId, [...(trails.get(appId) ?? []), line]);
    for (const [appId, trail] of trails) if (trail.length < 2) trails.delete(appId);
  } catch {
    trails.clear();
  }
  const [named] = (await env.DB.prepare(`SELECT label FROM ${LABEL_TABLES[environment]} WHERE voter = ?`).bind(voter).all()).results;
  // With no name from the developer, the Discord name the player typed stands in for it; the developer's name wins.
  let shown = named?.label ?? null;
  if (!shown) {
    try {
      const [typed] = (await env.DB.prepare(`SELECT discord FROM ${CONTACT_TABLES[environment]} WHERE voter = ?`).bind(voter).all()).results;
      shown = typed?.discord ?? null;
    } catch {
      // No table for it yet (migration 0022).
    }
  }
  const launched = withContext(withLaunch(votes, await launchLines(env, table, "v.voter = ?", [voter])), await contextLines(env, table, "v.voter = ?", [voter]));
  return json(200, { voter, label: shown, votes: launched.map((row) => ({ ...row, offline: row.offline === 1, deviceName: nameOf(row.model, row.codename, row.device), ...(trails.has(row.appId) ? { trail: trails.get(row.appId) } : {}) })), reports });
}

/** The name shown for each of [voters]: the developer's, else the Discord name the player typed. A Map of hash to name, with no entry for a player who has neither. */
export async function namesOf(environment, voters, env) {
  const names = new Map();
  if (!voters.length) return names;
  const marks = voters.map(() => "?").join(",");
  const read = async (table, column) => {
    try {
      for (const row of (await env.DB.prepare(`SELECT voter, ${column} AS name FROM ${table} WHERE voter IN (${marks})`).bind(...voters).all()).results) if (!names.has(row.voter)) names.set(row.voter, row.name);
    } catch {
      // No such table yet (migration 0022).
    }
  };
  await read(LABEL_TABLES[environment], "label");
  await read(CONTACT_TABLES[environment], "discord");
  return names;
}

/**
 * The page of the players: those the developer can name (a name given in the console, or the Discord name the player typed), by name, each with the devices they use, how many
 * different games they answered, how those games split (work, work offline only, do not work), how many answers they sent over time and how many reports.
 */
export async function playersList(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  // Every name there is, the developer's first: one read of each table, so no list of players has to be bound (a query takes few values).
  const names = new Map();
  for (const [source, column] of [[LABEL_TABLES[environment], "label"], [CONTACT_TABLES[environment], "discord"]]) {
    try {
      for (const row of (await env.DB.prepare(`SELECT voter, ${column} AS name FROM ${source}`).all()).results) if (row.name && !names.has(row.voter)) names.set(row.voter, row.name);
    } catch {
      // No such table yet (migration 0022).
    }
  }
  const latest = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, device, model, codename, fixed, issues FROM ${table}`).all()).results.filter((row) => names.has(row.voter));
  const countBy = async (query) => {
    const counts = new Map();
    try {
      for (const row of (await env.DB.prepare(query).all()).results) counts.set(row.voter, row.n);
    } catch {
      // Nothing to count yet.
    }
    return counts;
  };
  const answers = await countBy(`SELECT voter, COUNT(*) AS n FROM ${HISTORY[table]} GROUP BY voter`);
  const reports = await countBy(`SELECT voter, COUNT(*) AS n FROM ${REPORT_TABLES[environment]} GROUP BY voter`);
  const nameOfRow = (row) => groupName(row.device, row.model, row.codename);
  const players = topPlayersOf(latest, [], [], Infinity, nameOfRow)
    .map((row) => ({ ...row, label: names.get(row.voter), answers: answers.get(row.voter) ?? 0, reports: reports.get(row.voter) ?? 0 }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }) || (a.voter < b.voter ? -1 : 1));
  return json(200, { players });
}

/** Gives a player a name (or takes it away with an empty one). The name stays in the developer's database and in the console: it is not written in the journal. */
export async function setLabel(message, env, _table, environment) {
  const labels = LABEL_TABLES[environment];
  if (!validVoter(message.voter)) return json(400, { error: "bad voter" });
  if (message.label === null || message.label === undefined || (typeof message.label === "string" && message.label.trim() === "")) {
    await env.DB.prepare(`DELETE FROM ${labels} WHERE voter = ?`).bind(message.voter).run();
    log("player-label-clear", { env: environment, voter: message.voter });
    return json(200, { ok: true, label: null });
  }
  const label = checkLabel(message.label);
  if (!label) return json(400, { error: "bad label" });
  const today = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(`INSERT INTO ${labels} (voter, label, updated) VALUES (?, ?, ?) ON CONFLICT (voter) DO UPDATE SET label = excluded.label, updated = excluded.updated`)
    .bind(message.voter, label, today).run();
  log("player-label-set", { env: environment, voter: message.voter });
  return json(200, { ok: true, label });
}
