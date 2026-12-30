// The answers as they are read from the database, with what each was cast with.
import { answerColumns, playerName, withContacts } from "./named.ts";
import { deviceName as nameOf } from "../services/device_names.ts";
import { answerKindOf } from "../services/issues.ts";
import { CONTEXTS, LAUNCHES, UNKNOWN_LAUNCH, deviceName } from "../worker.ts";
import { CONTACT_TABLES, LABEL_TABLES, MAX_GROUP_VOTES, MAX_HISTORY_LINES, SELECT, TABLES } from "../console/common.ts";
import { player } from "../routes/players.ts";
import { version } from "../routes/versions-and-devices.ts";

/**
 * The last answer of the player of each line of [alias], as the alias v: read through the history with one lookup by line. Joining the view of the last answers instead makes the database read the
 * whole history again for every line, tens of thousands of rows for a few dozen lines.
 */
export function latestOf(table, alias) {
  const history = table === "votes_test" ? "vote_history_test" : "vote_history";
  return `${history} v ON v.id = (SELECT MAX(id) FROM ${history} WHERE app_id = ${alias}.app_id AND voter = ${alias}.voter)`;
}

/**
 * The arguments of the answers that match [where] (about the alias v of the votes), one line per answer that said them, oldest first. Only the lines of a player who still has an answer
 * for the game. A database that has not had migration 0033 has none.
 */
export async function launchLines(env, table, where, binds) {
  try {
    const rows = (await env.DB.prepare(
      `SELECT l.app_id AS appId, l.voter, l.voted_at AS votedAt, l.app, l.device, l.verdict, l.args, l.source FROM ${LAUNCHES[table]} l JOIN ${latestOf(table, "l")} ` +
      `WHERE ${where} ORDER BY l.id DESC LIMIT ${MAX_HISTORY_LINES}`,
    ).bind(...binds).all()).results;
    return rows.reverse();
  } catch {
    return [];
  }
}

/**
 * What the device and the game were like at the answers that match [where] (about the alias v of the votes): the line of each player and game. A database that has not had migration 0037 has none.
 */
export async function contextLines(env, table, where, binds) {
  // A database that has not had migration 0053 has no driver, one without 0046 no options: the rest is read without them.
  for (const options of ["c.options, c.driver, c.driver_version AS driverVersion, c.driver_asked AS driverAsked, c.driver_reverted AS driverReverted, ", "c.options, ", ""]) {
    try {
      return (await env.DB.prepare(
        `SELECT c.app_id AS appId, c.voter, c.os, c.sdk, c.os_build AS osBuild, c.patch, c.up_to_date AS upToDate, c.free_mb AS freeMb, c.ram_mb AS ramMb, c.hz, c.cpu, c.gpu, c.run_s AS runSeconds, ${options}c.updated AS savedAt ` +
        `FROM ${CONTEXTS[table]} c JOIN ${latestOf(table, "c")} WHERE ${where}`,
      ).bind(...binds).all()).results;
    } catch {
      // Tried again without the options, then given up.
    }
  }
  return [];
}

/** Gives each vote the context it was cast with, as `context`: the line of its player and game, when it was saved on the day of the answer or after, never one from before it. */
export function withContext(votes, lines) {
  const by = new Map<string, any>(lines.map(({ appId, voter, savedAt, ...line }) => [`${appId} ${voter}`, { savedAt, line }]));
  return votes.map((vote) => {
    const found = by.get(`${vote.appId} ${vote.voter}`);
    if (!found || found.savedAt.slice(0, 10) < vote.updated) return vote;
    const context = Object.fromEntries(Object.entries(found.line).filter(([, value]) => value !== null));
    if (context.upToDate !== undefined) context.upToDate = context.upToDate === 1;
    return Object.keys(context).length ? { ...vote, context } : vote;
  });
}

/**
 * Gives each vote the arguments it was cast with, as `launch`: the last line of its player and game, when it is of the same version of GamePort and not older than the answer. Else
 * nothing: the answer that counts came without them (an older app, or added by hand), and what an earlier one said is not told as its own.
 */
export function withLaunch(votes, lines) {
  const last = new Map<string, any>(lines.map((line) => [`${line.appId} ${line.voter}`, line]));
  return votes.map((vote) => {
    const line = last.get(`${vote.appId} ${vote.voter}`);
    return line && line.source !== UNKNOWN_LAUNCH && line.app === vote.app && line.votedAt.slice(0, 10) >= vote.updated ? { ...vote, launch: { args: line.args, source: line.source } } : vote;
  });
}

/**
 * What the table of the arguments of one game counts: one entry for each player and arguments, with the last answer they gave with them, so a player who failed without an argument and
 * works with it shows on both lines. The answer that counts is told as it is now (the console may have changed it, and one marked as fixed counts as works); without arguments of its
 * own it goes under null, as the lines of the answers that said none do. Empty when no answer of the game ever said any. No player is named.
 */
export function launchAnswers(votes, lines) {
  if (!lines.length) return [];
  const entries = new Map();
  const put = (voter, args, device, verdict) => entries.set(JSON.stringify([voter, args]), { args, device, verdict });
  for (const line of lines) put(line.voter, line.source === UNKNOWN_LAUNCH ? null : line.args, line.device, line.verdict);
  // A player's current answer says "works_controls" for "it works, but not the controls"; an older line of the launches carries no issues and stays as its verdict.
  for (const vote of votes) put(vote.voter, vote.launch?.args ?? null, vote.device, answerKindOf(vote));
  return [...entries.values()];
}

/** The answers that match [where] (about the alias v), newest first, each with the name of its player: the developer's, else the Discord name the player typed. */
export async function votesWhere(environment, where, binds, env) {
  const table = TABLES[environment];
  const rows = await withContacts((withContact) => {
    const name = playerName(environment, "v", withContact);
    return env.DB.prepare(`SELECT ${answerColumns("v")}, ${name.column} FROM ${table} v ${name.joins}WHERE ${where} ORDER BY v.updated DESC, v.app_id, v.voter LIMIT ${MAX_GROUP_VOTES}`).bind(...binds).all();
  });
  return withContext(withLaunch(rows, await launchLines(env, table, where, binds)), await contextLines(env, table, where, binds)).map((row) => ({ ...row, label: row.label ?? null, offline: row.offline === 1, deviceName: nameOf(row.model, row.codename, row.device) }));
}
