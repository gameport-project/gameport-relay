// The answers for one game, and what the console adds, changes or removes of them.
import DEVICE_RESOLUTIONS from "../../../device_resolutions.json" with { type: "json" };
import type { VoteFields } from "../../shared/vote.ts";
import { DEVICE_CHOICES, deviceName as nameOf, knownModel } from "../services/device_names.ts";
import { ISSUE_SET, keptIssues } from "../services/issues.ts";
import { notifyVote } from "../services/notify.ts";
import { CONTEXTS, HISTORY, LAUNCHES, RUN_FIGURES, deviceName, readTurns, thisHour, voterHash, withRunColumns } from "../worker.ts";
import { CONTACT_TABLES, DEVICES, LABEL_TABLES, SELECT, TABLES, VERDICTS, json, log, validFixedIn, validId, validVoter } from "../console/common.ts";
import { contextLines, launchAnswers, launchLines, withContext, withLaunch } from "../db/answers.ts";
import { gameAdvice } from "../db/advice.ts";
import { STEAM_ONLINE_TABLES, steamOnlineBuilds, steamOnlineCounts } from "../db/steam-online.ts";
import { enginesOf } from "../db/engines.ts";
import { forget } from "./reports.ts";
import { player } from "./players.ts";
import { groupName, newestRelease, version } from "./versions-and-devices.ts";

/** Reads a vote's fields from a message, checks each one, and refuses what is not exactly known. Returns {fields} or {error}. */
export function checkVote(message, { partial }) {
  const fields: VoteFields = {};
  if (message.verdict !== undefined) {
    if (!VERDICTS.has(message.verdict)) return { error: "bad verdict" };
    fields.verdict = message.verdict;
  } else if (!partial) return { error: "bad verdict" };
  if (message.device !== undefined) {
    if (!DEVICES.has(message.device)) return { error: "bad device" };
    fields.device = message.device;
  } else if (!partial) return { error: "bad device" };
  if (message.offline !== undefined) {
    if (typeof message.offline !== "boolean") return { error: "bad offline" };
    fields.offline = message.offline;
  }
  return { fields };
}

/**
 * Every measured run of the set, for the page of the performances: for each player's current answer that carries how steady the game was, those seconds, the headset, and the figures of
 * their latest run of the game on that family of device when they sent some. Nothing says which player a line is.
 */
export async function performance(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT app_id AS appId, voter, device, model, codename, updated, perf_seconds AS perfSeconds, perf_held AS perfHeld, perf_target AS perfTarget FROM ${table} WHERE perf_seconds > 0 ORDER BY app_id, updated`).all()).results;
  } catch {
    return json(200, { lines: [], resolutions: DEVICE_RESOLUTIONS });
  }
  const runs = new Map();
  try {
    const found = (await withRunColumns((columns) => env.DB.prepare(`SELECT app_id AS appId, voter, device AS family, ${columns.map(([column, key]) => `${column} AS ${key}`).join(", ")} FROM ${RUN_FIGURES[table]} ORDER BY id`).all())).results;
    for (const { appId, voter, family, ...figures } of found) runs.set(`${appId} ${voter} ${family}`, Object.fromEntries(Object.entries(figures).filter(([, value]) => value !== null)));
  } catch {
    // No table for it yet.
  }
  return json(200, {
    resolutions: DEVICE_RESOLUTIONS,
    lines: rows.map(({ voter, model, codename, ...row }) => {
      const run = runs.get(`${row.appId} ${voter} ${row.device}`);
      return { ...row, deviceName: groupName(row.device, model, codename), ...(run ? { run } : {}) };
    }),
  });
}

export async function list(url, env) {
  const table = TABLES[url.searchParams.get("env")];
  const appId = Number(url.searchParams.get("appId"));
  if (!table) return json(400, { error: "bad env" });
  if (!validId(appId)) return json(400, { error: "bad appId" });
  const labels = LABEL_TABLES[url.searchParams.get("env")];
  const contacts = CONTACT_TABLES[url.searchParams.get("env")];
  const readVotes = (perf, discord) => env.DB.prepare(
    `SELECT v.app_id AS appId, v.voter, v.verdict, v.app, v.game, v.device, v.offline, v.updated, v.voted_at AS votedAt, v.fixed, v.fixed_in AS fixedIn, v.issues, v.model, v.codename, v.report_state AS reportState, ` +
    `${perf ? "v.perf_seconds AS perfSeconds, v.perf_held AS perfHeld, v.perf_target AS perfTarget, " : ""}` +
    // The name shown for a player is the one the developer gave, and when there is none the Discord name the player typed: the developer's wins, since that is the one corrected.
    `${discord ? "COALESCE(l.label, c.discord)" : "l.label"} AS label FROM ${table} v ` +
    `LEFT JOIN ${labels} l ON l.voter = v.voter ${discord ? `LEFT JOIN ${contacts} c ON c.voter = v.voter ` : ""}WHERE v.app_id = ? ORDER BY v.updated DESC, v.voter`,
  ).bind(appId).all();
  // A database that has not had migration 0020 has no numbers of performance to show, and one that has not had 0022 has no Discord names: the answers are read without them.
  let rows;
  let failure;
  for (const [perf, discord] of [[true, true], [true, false], [false, false]]) {
    try {
      rows = (await readVotes(perf, discord)).results;
      break;
    } catch (error) {
      failure = error;
    }
  }
  if (!rows) throw failure;
  // Every answer of each player for the game, oldest first, for the players who gave more than one: what the console shows as their trail. Nothing before the history exists.
  let trails = new Map();
  let synth = {};
  try {
    const lines = (await env.DB.prepare(`SELECT voter, verdict, app, game, device, updated, voted_at AS votedAt, issues FROM ${HISTORY[table]} WHERE app_id = ? ORDER BY id`).bind(appId).all()).results;
    for (const line of lines) trails.set(line.voter, [...(trails.get(line.voter) ?? []), line]);
    trails = new Map([...trails].filter(([, trail]) => trail.length > 1));
    // How many players went from "does not work" to "works" (whatever the version), and the turns by kind of device.
    const moved = [...trails.values()].filter((trail) => trail.some((line, i) => line.verdict === "works" && trail.slice(0, i).some((before) => before.verdict !== "works"))).length;
    synth = { moved, turns: (await readTurns(env, table, appId)).get(appId) ?? {} };
  } catch {
    trails = new Map();
  }
  // What the run measured, sent with the answer when the player agreed (migration 0031): the latest line of each player for the game. A database without the table shows none.
  const runs = new Map();
  try {
    const lines = (await withRunColumns((columns) => env.DB.prepare(`SELECT voter, ${columns.map(([column, key]) => `${column} AS ${key}`).join(", ")} FROM ${RUN_FIGURES[TABLES[url.searchParams.get("env")]]} WHERE app_id = ? ORDER BY id`).bind(appId).all())).results;
    for (const { voter, ...figures } of lines) runs.set(voter, Object.fromEntries(Object.entries(figures).filter(([, value]) => value !== null)));
  } catch {
    // No table for it yet.
  }
  const lines = await launchLines(env, table, "v.app_id = ?", [appId]);
  const votes = withContext(withLaunch(rows, lines), await contextLines(env, table, "v.app_id = ?", [appId]));
  const named = votes.map((row) => ({ ...row, deviceName: nameOf(row.model, row.codename, row.device) }));
  return json(200, { synth, advice: await gameAdvice(env, url.searchParams.get("env"), appId, named), steamOnline: await steamOnlineCounts(env, table, appId), steamOnlineBuilds: await steamOnlineBuilds(env, table, appId), engines: await enginesOf(env, table, appId), deviceChoices: DEVICE_CHOICES, launches: launchAnswers(votes, lines), votes: named.map((row) => ({ ...row, ...(runs.has(row.voter) ? { run: runs.get(row.voter) } : {}), offline: row.offline === 1, ...(trails.has(row.voter) ? { trail: trails.get(row.voter).map(({ voter, ...line }) => line) } : {}) })) });
}

export async function add(message, env, table, environment, ctx, origin) {
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  const { fields, error } = checkVote(message, { partial: false });
  if (error) return json(400, { error });
  // A vote of its own, as if a player had sent it: a random id that nobody keeps, hashed with the same salt.
  const random = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const voter = await voterHash(random, env.VOTER_SALT);
  const today = new Date().toISOString().slice(0, 10);
  const offline = fields.offline === true && fields.verdict === "works" ? 1 : 0;
  // The version of GamePort the vote is told to come from, typed by the developer; when none is given it is the newest release seen (never "admin", unless there is no release yet).
  if (message.app !== undefined && (typeof message.app !== "string" || !/^[0-9A-Za-z._-]{1,32}$/.test(message.app))) return json(400, { error: "bad app" });
  // What the developer says went wrong, from the same fixed list as the app's: only for an answer that says something did.
  if (message.issues !== undefined && (!Array.isArray(message.issues) || message.issues.some((code) => typeof code !== "string" || !ISSUE_SET.has(code)))) return json(400, { error: "bad issues" });
  // An answer that works keeps only "no_controls" (the game works, the controls do not), as the app's does.
  const issues = keptIssues(fields.verdict, message.issues ?? []);
  const app = message.app || (await newestRelease(env, table)) || "admin";
  await env.DB.prepare(`INSERT INTO ${HISTORY[table]} (app_id, voter, verdict, app, game, device, offline, updated, voted_at, issues, model, codename) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(message.appId, voter, fields.verdict, app, null, fields.device, offline, today, thisHour(), issues.length ? issues.join(",") : null, deviceName(message.model), deviceName(message.codename)).run();
  log("add", { env: environment, appId: message.appId, voter, verdict: fields.verdict, device: fields.device });
  // Told like a player's vote, so the channel can be tried from here; it says the version typed here, or the newest release when none, where a player's says the version of GamePort.
  notifyVote(env, ctx, origin, { appId: message.appId, verdict: fields.verdict, device: fields.device, offline: offline === 1, app, issues }, environment, voter);
  return json(200, { voter });
}

export async function change(message, env, table, environment) {
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (!validVoter(message.voter)) return json(400, { error: "bad voter" });
  const { fields, error } = checkVote(message, { partial: true });
  if (error) return json(400, { error });
  if (message.fixed !== undefined && typeof message.fixed !== "boolean") return json(400, { error: "bad fixed" });
  if (message.fixedIn !== undefined && !validFixedIn(message.fixedIn)) return json(400, { error: "bad fixedIn" });
  // A precise device: a model the relay can name (a headset, or a device of Google Play's list), or null to forget the model. Its codename goes with it, so the name shown is the one picked.
  if (message.model !== undefined && message.model !== null && !knownModel(message.model)) return json(400, { error: "bad model" });
  const [row] = (await env.DB.prepare(`${SELECT(table)} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).all()).results;
  if (!row) return json(404, { error: "no such vote" });
  const verdict = fields.verdict ?? row.verdict;
  const device = fields.device ?? row.device;
  const model = message.model !== undefined ? message.model : row.model;
  const codename = message.model !== undefined ? null : row.codename;
  // The problems ticked by the player only go with an answer that says it fails: an answer made "works" from the console loses them, or it would count as "works with problems".
  // The one that stays is "no_controls", which an answer "works" may carry (the game works, the controls do not).
  const issues = verdict === "works" ? keptIssues(verdict, String(row.issues ?? "").split(",")).join(",") || null : row.issues;
  // "Worked offline" only means something for a vote that says it worked.
  const offline = verdict === "works" && (fields.offline ?? row.offline === 1) ? 1 : 0;
  let fixed = row.fixed;
  let fixedIn = row.fixedIn;
  if (message.fixed === true) fixed = row.fixed ?? new Date().toISOString().slice(0, 10);
  if (message.fixed === false) { fixed = null; fixedIn = null; }
  if (message.fixedIn !== undefined && fixed !== null) fixedIn = message.fixedIn;
  // The change is to the last answer of the player, the one that counts; the answers before it are left as they were.
  const history = HISTORY[table];
  await env.DB.prepare(`UPDATE ${history} SET verdict = ?, device = ?, offline = ?, fixed = ?, fixed_in = ?, issues = ?, model = ?, codename = ? WHERE id = (SELECT MAX(id) FROM ${history} WHERE app_id = ? AND voter = ?)`)
    .bind(verdict, device, offline, fixed, fixedIn, issues, model, codename, message.appId, message.voter).run();
  log("change", { env: environment, appId: message.appId, voter: message.voter, before: { verdict: row.verdict, device: row.device, fixed: row.fixed }, after: { verdict, device, fixed } });
  return json(200, { ok: true });
}

export async function remove(message, env, table, environment) {
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (!validVoter(message.voter)) return json(400, { error: "bad voter" });
  const [row] = (await env.DB.prepare(`${SELECT(table)} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).all()).results;
  if (!row) return json(404, { error: "no such vote" });
  // Every answer of the player for the game goes, not only the last: a vote removed (spam, a test) must not count in the history either.
  await env.DB.prepare(`DELETE FROM ${HISTORY[table]} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).run();
  try {
    await env.DB.prepare(`DELETE FROM ${LAUNCHES[table]} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).run();
  } catch {
    // No table for the arguments yet (migration 0033).
  }
  try {
    await env.DB.prepare(`DELETE FROM ${CONTEXTS[table]} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).run();
  } catch {
    // No table for the context yet (migration 0037).
  }
  try {
    await env.DB.prepare(`DELETE FROM ${STEAM_ONLINE_TABLES[table]} WHERE app_id = ? AND voter = ?`).bind(message.appId, message.voter).run();
  } catch {
    // No table for what the reports show yet (migration 0051).
  }
  log("remove", { env: environment, appId: message.appId, voter: message.voter, was: { verdict: row.verdict, device: row.device, fixed: row.fixed } });
  return json(200, { ok: true });
}
