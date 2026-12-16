// The developer's console: a page and a few routes to see, add, change, mark as fixed and remove the votes, for the real totals and for the test ones.
//
// It is for one person, and everything about it is shut by default:
//  - Cloudflare Access stands in front of /console and decides who may come in (see README.md). The relay does not trust that alone: every request must carry the
//    signed token Access adds, and the relay checks its signature, its audience, its issuer, its end date and, when set, the e-mail address it was made for.
//  - A request that writes must come from the page itself (same origin, a header no other site can add, a JSON body).
//  - What a route reads and writes is chosen by the route, from two names written here, never from a message.
// Without the three secrets (ACCESS_TEAM, ACCESS_AUD, ADMIN_EMAIL), nothing here answers: every route is a 404, as if it did not exist.

import { changesOf } from "./changes.js";
import { adoptionOf, dailyOf, daysEndingOn, devicesOf, evolutionOf, recentChanges, topGamesOf, topPlayersOf, versionsOf } from "./stats.js";
import { compareVersions } from "./turns.js";
import { DEVICE_CHOICES, deviceName as nameOf, knownModel, searchModels } from "./device_names.js";
import { ISSUE_SET, keptIssues } from "./issues.js";
import { consolePage } from "./console_page.js";
import { notifyVote } from "./notify.js";
import DEVICE_RESOLUTIONS from "./device_resolutions.json" with { type: "json" };
import { CONTEXTS, GAME_SETTINGS, WORKAROUND_FAMILIES, WORKAROUND_ID, HISTORY, LAUNCHES, RUN_FIGURES, UNKNOWN_LAUNCH, WORKS_CODE, cleanLaunchArgs, controllerMappings, deviceName, readReport, readTurns, thisHour, voterHash, withRunColumns } from "./worker.js";

const VERDICTS = new Set(["works", "offline_only", "fails"]);
const DEVICES = new Set(["quest", "pico", "phone", "tablet", "other"]);
const MAX_APP_ID = 2_000_000_000;
const MAX_BODY_BYTES = 4096;
// The two sets of votes the console reaches. The names come from here and from nowhere else.
const TABLES = { prod: "votes", test: "votes_test" };
// The technical reports a player's app sent after "it did not work", for the same two sets.
const REPORT_TABLES = { prod: "reports", test: "reports_test" };
// The votes each set of reports goes with: a report and the vote of the same player for the same game share the app and the hashed player.
const VOTE_OF_REPORTS = { reports: "votes", reports_test: "votes_test" };
const MAX_REPORTS_LISTED = 200;
// The libraries a player chose to send with a report (see migration 0028), for the same two sets, and the tables of parts each kind of zip is cut into. The names come from here and nowhere else.
const LIBRARY_TABLES = { prod: "libraries", test: "libraries_test" };
const PART_TABLES = { reports: "report_parts", reports_test: "report_parts_test", libraries: "library_parts", libraries_test: "library_parts_test" };
const KINDS = ["report", "libraries"];
/** The table of one kind of zip ("report" or "libraries") in one set, or null when the kind or the set is not one. */
const zipTable = (environment, kind = "report") => (kind === "libraries" ? LIBRARY_TABLES : kind === "report" ? REPORT_TABLES : {})[environment] ?? null;
/** How many reports a page of the list holds, and the most it can be asked for. */
const REPORTS_PAGE = 50;
const MAX_REPORTS_PAGE = 200;
/** The ages (in days) the console can clear reports of. */
const PURGE_DAYS = new Set([7, 14, 30]);
// The names the developer gives to players (a Discord name, say), for the same two sets: the player stays a short hash everywhere else.
const LABEL_TABLES = { prod: "player_labels", test: "player_labels_test" };
const MAX_LABEL = 40;
// The Discord name each player typed in the app, for the same two sets: shown as the player's name when the developer gave none. Only the console reads it.
const CONTACT_TABLES = { prod: "player_contacts", test: "player_contacts_test" };
// The games confirmed as incompatible, for the same two sets.
const INCOMPATIBLE_TABLES = { prod: { games: "incompatible", reasons: "incompatible_reasons" }, test: { games: "incompatible_test", reasons: "incompatible_reasons_test" } };
// The messages shown on the page of a game, apart from its compatibility (see migration 0030), for the same two sets.
const NOTICE_TABLES = { prod: "game_notices", test: "game_notices_test" };
const NOTICE_TONES = new Set(["warning", "info"]);
// The feedback of players on the controllers (see migration 0029), for the same two sets.
const CONTROLLER_TABLES = { prod: "controller_feedback", test: "controller_feedback_test" };
// The console groups the same mapping across the families of device and ranks them, so it reads far more of them than the app is given.
const CONSOLE_MAPPINGS = 50;
// What the developer tells the app about each game, for the same two sets (see GAME_SETTINGS in worker.js).
const DEFAULTS_TABLES = { prod: "game_defaults", test: "game_defaults_test" };
const HEADER = "x-gameport-console";

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const notFound = () => new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: { "content-type": "application/json" } });

const b64url = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(text.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const decode = (part) => JSON.parse(new TextDecoder().decode(b64url(part)));

let cachedKeys = { at: 0, keys: [] };

/** The public keys Cloudflare signs the tokens with: kept ten minutes. The tests give them in ACCESS_JWKS instead. */
async function signingKeys(env, now) {
  if (env.ACCESS_JWKS) return JSON.parse(env.ACCESS_JWKS).keys;
  if (now - cachedKeys.at < 600_000 && cachedKeys.keys.length) return cachedKeys.keys;
  const answer = await fetch(`https://${env.ACCESS_TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!answer.ok) return [];
  cachedKeys = { at: now, keys: (await answer.json()).keys ?? [] };
  return cachedKeys.keys;
}

/** True when the request carries a valid token from Cloudflare Access, made for this application and for the developer's address. */
export async function isSignedIn(request, env, now = Date.now()) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = decode(parts[0]);
    const payload = decode(parts[1]);
    if (header.alg !== "RS256") return false;
    const jwk = (await signingKeys(env, now)).find((key) => key.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), signed))) return false;
    const seconds = Math.floor(now / 1000);
    const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audience.includes(env.ACCESS_AUD)) return false;
    if (payload.iss !== `https://${env.ACCESS_TEAM}.cloudflareaccess.com`) return false;
    if (typeof payload.exp !== "number" || payload.exp <= seconds) return false;
    if (typeof payload.nbf === "number" && payload.nbf > seconds + 60) return false;
    return typeof payload.email === "string" && payload.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase();
  } catch {
    return false;
  }
}

/** Reads a vote's fields from a message, checks each one, and refuses what is not exactly known. Returns {fields} or {error}. */
export function checkVote(message, { partial }) {
  const fields = {};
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

const validId = (appId) => Number.isInteger(appId) && appId >= 1 && appId <= MAX_APP_ID;
const validVersion = (version) => typeof version === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}(-alpha\.\d{1,5})?$/.test(version);
const MAX_GROUP_VOTES = 1000;
const MAX_HISTORY_LINES = 20000;
// A device is known by its name; the spellings (model and codename) that share it are few.
const MAX_DEVICE_SPELLINGS = 30;
const validDeviceName = (name) => typeof name === "string" && /^[\w %.\-:]{1,80}$/.test(name);
// A page of a whole kind of device is asked as "kind:quest".
const DEVICE_KINDS = new Set(["quest", "pico", "phone", "tablet", "other"]);
const validVoter = (voter) => typeof voter === "string" && /^[0-9a-f]{12}$/.test(voter);
/** A name for a player: one line of text, no markup and no control character. Returns the trimmed text, or null. */
const checkLabel = (text) => {
  if (typeof text !== "string") return null;
  const label = text.trim();
  return label.length >= 1 && label.length <= MAX_LABEL && !/[\u0000-\u001f\u007f<>]/.test(label) ? label : null;
};
const validFixedIn = (text) => text === null || (typeof text === "string" && /^[0-9A-Za-z._ -]{1,32}$/.test(text));

const SELECT = (table) => `SELECT app_id AS appId, voter, verdict, app, game, device, offline, updated, fixed, fixed_in AS fixedIn, issues, model, codename, report_state AS reportState FROM ${table}`;

function log(action, detail) {
  // The journal of what was changed: Cloudflare keeps the logs of the relay. Nothing about the person is in it.
  console.log(JSON.stringify({ console: action, ...detail }));
}

async function body(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return { error: "too large", status: 413 };
  try {
    const message = JSON.parse(text);
    if (message === null || typeof message !== "object" || Array.isArray(message)) return { error: "not an object", status: 400 };
    return { message };
  } catch {
    return { error: "not json", status: 400 };
  }
}

/** A request that writes comes from the console's own page: its own origin, a header another site cannot add, and a JSON body. */
function fromThePage(request) {
  if (request.headers.get(HEADER) !== "1") return false;
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return false;
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}

/**
 * The arguments of the answers that match [where] (about the alias v of the votes), one line per answer that said them, oldest first. Only the lines of a player who still has an answer
 * for the game. A database that has not had migration 0033 has none.
 */
async function launchLines(env, table, where, binds) {
  try {
    const rows = (await env.DB.prepare(
      `SELECT l.app_id AS appId, l.voter, l.voted_at AS votedAt, l.app, l.device, l.verdict, l.args, l.source FROM ${LAUNCHES[table]} l JOIN ${table} v ON v.app_id = l.app_id AND v.voter = l.voter ` +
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
async function contextLines(env, table, where, binds) {
  try {
    return (await env.DB.prepare(
      `SELECT c.app_id AS appId, c.voter, c.os, c.sdk, c.os_build AS osBuild, c.patch, c.up_to_date AS upToDate, c.free_mb AS freeMb, c.ram_mb AS ramMb, c.hz, c.cpu, c.gpu, c.run_s AS runSeconds, c.updated AS savedAt ` +
      `FROM ${CONTEXTS[table]} c JOIN ${table} v ON v.app_id = c.app_id AND v.voter = c.voter WHERE ${where}`,
    ).bind(...binds).all()).results;
  } catch {
    return [];
  }
}

/** Gives each vote the context it was cast with, as `context`: the line of its player and game, when it was saved on the day of the answer or after, never one from before it. */
function withContext(votes, lines) {
  const by = new Map(lines.map(({ appId, voter, savedAt, ...line }) => [`${appId} ${voter}`, { savedAt, line }]));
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
function withLaunch(votes, lines) {
  const last = new Map(lines.map((line) => [`${line.appId} ${line.voter}`, line]));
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
function launchAnswers(votes, lines) {
  if (!lines.length) return [];
  const entries = new Map();
  const put = (voter, args, device, verdict) => entries.set(JSON.stringify([voter, args]), { args, device, verdict });
  for (const line of lines) put(line.voter, line.source === UNKNOWN_LAUNCH ? null : line.args, line.device, line.verdict);
  for (const vote of votes) put(vote.voter, vote.launch?.args ?? null, vote.device, vote.fixed ? "works" : vote.verdict);
  return [...entries.values()];
}

/**
 * Every measured run of the set, for the page of the performances: for each player's current answer that carries how steady the game was, those seconds, the headset, and the figures of
 * their latest run of the game on that family of device when they sent some. Nothing says which player a line is.
 */
async function performance(url, env) {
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

async function list(url, env) {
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
  return json(200, { synth, deviceChoices: DEVICE_CHOICES, launches: launchAnswers(votes, lines), votes: votes.map((row) => ({ ...row, ...(runs.has(row.voter) ? { run: runs.get(row.voter) } : {}), offline: row.offline === 1, deviceName: nameOf(row.model, row.codename, row.device), ...(trails.has(row.voter) ? { trail: trails.get(row.voter).map(({ voter, ...line }) => line) } : {}) })) });
}

async function add(message, env, table, environment, ctx, origin) {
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

async function change(message, env, table, environment) {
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

async function remove(message, env, table, environment) {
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
  log("remove", { env: environment, appId: message.appId, voter: message.voter, was: { verdict: row.verdict, device: row.device, fixed: row.fixed } });
  return json(200, { ok: true });
}

// What Steam says of an app that is not in the catalog (a demo, a game without an Android version): kept an hour, in the memory of the relay.
const appNames = new Map();
const NAME_TTL_MS = 3_600_000;

/**
 * The name of an app, from Steam's public store. Only a number reaches the address, so nothing else can be asked. An answer that has a name is kept an hour;
 * one that has none (Steam refused, was slow or does not know the app) is not kept, so the next look asks again, and says why in `why`.
 */
async function appInfo(url) {
  const id = Number(url.searchParams.get("id"));
  if (!validId(id)) return json(400, { error: "bad id" });
  const kept = appNames.get(id);
  if (kept && Date.now() - kept.at < NAME_TTL_MS) return json(200, kept.info);
  const nothing = (why) => json(200, { id, name: null, type: null, image: null, why });
  let answer;
  try {
    answer = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic&cc=us&l=english`, {
      headers: { "user-agent": "gameport-relay", accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return nothing("steam did not answer");
  }
  if (!answer.ok) return nothing(`steam answered ${answer.status}`);
  let data;
  try {
    data = (await answer.json())[String(id)];
  } catch {
    return nothing("steam did not answer with data");
  }
  if (!data || !data.success || !data.data || typeof data.data.name !== "string") return nothing("steam does not know this app");
  const image = typeof data.data.header_image === "string" && /^https:\/\/[a-z0-9.-]+\.steamstatic\.com\//.test(data.data.header_image) ? data.data.header_image : null;
  const info = { id, name: data.data.name.slice(0, 200), type: typeof data.data.type === "string" ? data.data.type : null, image };
  appNames.set(id, { at: Date.now(), info });
  return json(200, info);
}

const appPrices = new Map();

/**
 * The price of an app on Steam's store, in euros, for the Steam button of the console: what it costs now, what it cost before when it is on sale, and the
 * discount. Only a number reaches the address. An answer is kept an hour; when Steam does not answer, nothing is said and the next look asks again.
 */
async function appPrice(url) {
  const id = Number(url.searchParams.get("id"));
  if (!validId(id)) return json(400, { error: "bad id" });
  const kept = appPrices.get(id);
  if (kept && Date.now() - kept.at < NAME_TTL_MS) return json(200, kept.price);
  const nothing = { id, free: false, price: null, before: null, discount: 0 };
  try {
    const answer = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic,price_overview&cc=fr&l=english`, {
      headers: { "user-agent": "gameport-relay", accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    const data = answer.ok ? (await answer.json())[String(id)] : null;
    if (!data || !data.success || !data.data) return json(200, nothing);
    const overview = data.data.price_overview;
    const text = (value) => (typeof value === "string" && value.length <= 24 ? value : null);
    const discount = Number.isInteger(overview?.discount_percent) ? overview.discount_percent : 0;
    const price = {
      id,
      free: data.data.is_free === true,
      price: text(overview?.final_formatted),
      before: discount > 0 ? text(overview?.initial_formatted) : null,
      discount,
    };
    appPrices.set(id, { at: Date.now(), price });
    return json(200, price);
  } catch {
    return json(200, nothing);
  }
}

/**
 * The reports of a game, or the latest ones of every game when no game is given, the ones not handled first, a page at a time (`limit` and `offset`): the libraries a player sent come in the same
 * list, each line saying its `kind` ("report" or "libraries"). Not the zips: those are downloaded one by one. Each report carries the answer of the same player for the same game (it may have
 * changed since the report was sent), and the answer is null when the player has no vote. `unhandled` counts every report still waiting in the set, `waiting` how many wait for each game,
 * `total` how many lines match, not only the ones listed.
 */
async function listReports(url, env) {
  const environment = url.searchParams.get("env");
  const table = REPORT_TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const given = url.searchParams.get("appId");
  const appId = given === null ? null : Number(given);
  if (appId !== null && !validId(appId)) return json(400, { error: "bad appId" });
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || REPORTS_PAGE, 1), MAX_REPORTS_PAGE);
  const offset = Math.max(Math.floor(Number(url.searchParams.get("offset"))) || 0, 0);
  const where = appId === null ? "" : " WHERE r.app_id = ?";
  const binds = appId === null ? [] : [appId];
  const { rows, withLibraries } = await reportPage(environment, where, binds, env, limit, offset);
  const tables = withLibraries ? [table, LIBRARY_TABLES[environment]] : [table];
  const count = async (sql) => (await Promise.all(tables.map((t) => env.DB.prepare(sql.replaceAll("$T", t)).all()))).flatMap((r) => r.results);
  const unhandled = (await count("SELECT COUNT(*) AS n FROM $T WHERE handled IS NULL")).reduce((sum, row) => sum + row.n, 0);
  const waiting = {};
  for (const row of await count("SELECT app_id AS appId, COUNT(*) AS n FROM $T WHERE handled IS NULL GROUP BY app_id")) waiting[row.appId] = (waiting[row.appId] ?? 0) + row.n;
  const total = (await Promise.all(tables.map((t) => env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} r${where}`).bind(...binds).all()))).reduce((sum, r) => sum + r.results[0].n, 0);
  return json(200, { unhandled, waiting, total, offset, hasMore: offset + rows.length < total, reports: rows });
}

/** What every line of the list is read from: the reports, and the libraries when the database has them, each marked with its kind. */
const zipLines = (environment, withLibraries) =>
  `(SELECT id, app_id, voter, app, device, size, updated, handled, 'report' AS kind FROM ${REPORT_TABLES[environment]}` +
  (withLibraries ? ` UNION ALL SELECT id, app_id, voter, app, device, size, updated, handled, 'libraries' AS kind FROM ${LIBRARY_TABLES[environment]}` : "") + ")";

/** The reports that match [where], newest first, the ones not handled before the others: each with the answer and the device of the same player for the same game, the player and the name given to them. */
async function reportRows(environment, where, binds, env) {
  return (await reportPage(environment, where, binds, env, MAX_REPORTS_LISTED, 0)).rows;
}

/**
 * One page of those lines, and whether the libraries were part of it: a database that has not had migration 0028 (the libraries) or 0022 (the Discord names) answers with what it has.
 */
async function reportPage(environment, where, binds, env, limit, offset) {
  const votes = VOTE_OF_REPORTS[REPORT_TABLES[environment]];
  const labels = LABEL_TABLES[environment];
  const contacts = CONTACT_TABLES[environment];
  // The name is the one the developer gave, else the Discord name the player typed.
  const statementFor = (withContact, withLibraries) => env.DB.prepare(
    `SELECT r.id, r.kind, r.app_id AS appId, r.voter, ${withContact ? "COALESCE(l.label, c.discord)" : "l.label"} AS label, r.app, r.device, v.model, v.codename, r.size, r.updated, r.handled, v.verdict, v.offline FROM ${zipLines(environment, withLibraries)} r ` +
    `LEFT JOIN ${votes} v ON v.app_id = r.app_id AND v.voter = r.voter LEFT JOIN ${labels} l ON l.voter = r.voter ${withContact ? `LEFT JOIN ${contacts} c ON c.voter = r.voter` : ""}${where} ` +
    `ORDER BY r.handled IS NOT NULL, r.updated DESC, r.id DESC LIMIT ${limit} OFFSET ${offset}`,
  );
  const readRows = async (withContact, withLibraries) => (await (binds.length ? statementFor(withContact, withLibraries).bind(...binds) : statementFor(withContact, withLibraries)).all()).results;
  let rows;
  let withLibraries = true;
  try {
    rows = await readRows(true, true);
  } catch {
    withLibraries = false;
    try {
      rows = await readRows(true, false);
    } catch {
      rows = await readRows(false, false);
    }
  }
  return { withLibraries, rows: rows.map((row) => ({ ...row, label: row.label ?? null, deviceName: nameOf(row.model, row.codename, row.device), verdict: row.verdict ?? null, offline: row.verdict === null || row.verdict === undefined ? null : row.offline === 1 })) };
}

/** Everything one player sent: their votes on every game, their reports, and the name given to them. */
async function player(url, env) {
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

/** The answers that match [where] (about the alias v), newest first, each with the name of its player: the developer's, else the Discord name the player typed. */
async function votesWhere(environment, where, binds, env) {
  const table = TABLES[environment];
  const labels = LABEL_TABLES[environment];
  const contacts = CONTACT_TABLES[environment];
  const read = (withContact) => env.DB.prepare(
    `SELECT v.app_id AS appId, v.voter, v.verdict, v.app, v.game, v.device, v.offline, v.updated, v.fixed, v.fixed_in AS fixedIn, v.issues, v.model, v.codename, v.report_state AS reportState, ` +
    `${withContact ? "COALESCE(l.label, c.discord)" : "l.label"} AS label FROM ${table} v LEFT JOIN ${labels} l ON l.voter = v.voter ${withContact ? `LEFT JOIN ${contacts} c ON c.voter = v.voter ` : ""}` +
    `WHERE ${where} ORDER BY v.updated DESC, v.app_id, v.voter LIMIT ${MAX_GROUP_VOTES}`,
  ).bind(...binds).all();
  let rows;
  try {
    rows = (await read(true)).results;
  } catch {
    rows = (await read(false)).results;
  }
  return withContext(withLaunch(rows, await launchLines(env, table, where, binds)), await contextLines(env, table, where, binds)).map((row) => ({ ...row, label: row.label ?? null, offline: row.offline === 1, deviceName: nameOf(row.model, row.codename, row.device) }));
}

/**
 * What players said about the controllers of one game, for each family of device: how many players' last answer was works, partly or not, how many answered "the game works, but not the
 * controls" in their vote, and the mappings most confirmed. Nothing about any player. A database that has not had migration 0029 answers with no feedback.
 */
async function controllersOf(url, env) {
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
async function home(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const history = HISTORY[table];
  const today = new Date().toISOString().slice(0, 10);
  const days = daysEndingOn(today, 62);
  // The day a line began is `first_day`; a database that has not had migration 0023 has none, and `updated` (moved forward by a renewed answer) stands in.
  const readLines = (day) => env.DB.prepare(`SELECT app_id AS appId, voter, verdict, app, game, device, model, codename, ${day} AS updated, fixed FROM ${history} ORDER BY id LIMIT ${MAX_HISTORY_LINES}`).all();
  let lines;
  try {
    lines = (await readLines("COALESCE(first_day, updated)")).results;
  } catch {
    lines = (await readLines("updated")).results;
  }
  const latest = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, device, model, codename, fixed FROM ${table}`).all()).results;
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

/** The name shown for each of [voters]: the developer's, else the Discord name the player typed. A Map of hash to name, with no entry for a player who has neither. */
async function namesOf(environment, voters, env) {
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
async function playersList(url, env) {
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
  const latest = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, device, model, codename, fixed FROM ${table}`).all()).results.filter((row) => names.has(row.voter));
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

/** The moves of the players between two versions of GamePort among the lines of the history that match [where]; none when the database has no history yet. */
async function changesWhere(environment, where, binds, env) {
  try {
    const lines = (await env.DB.prepare(`SELECT app_id AS appId, voter, verdict, app, game FROM ${HISTORY[TABLES[environment]]} WHERE ${where} ORDER BY app_id, voter, id LIMIT ${MAX_HISTORY_LINES}`).bind(...binds).all()).results;
    return changesOf(lines);
  } catch {
    return [];
  }
}

/** The newest release (test builds left out) among the versions of the answers kept: what a vote added without a version is told to come from. Null when there is none. */
async function newestRelease(env, table) {
  try {
    const rows = (await env.DB.prepare(`SELECT DISTINCT app FROM ${HISTORY[table]}`).all()).results;
    return rows.map((row) => row.app).filter((app) => !app.includes("-alpha") && compareVersions(app, app) === 0).sort((a, b) => compareVersions(b, a))[0] ?? null;
  } catch {
    return null;
  }
}

/** The newest release of GamePort the relay has seen answers from (never an alpha): what the console puts in the version of a vote added by hand. */
async function newestReleaseOf(url, env) {
  const environment = url.searchParams.get("env");
  if (!TABLES[environment]) return json(400, { error: "bad env" });
  return json(200, { version: await newestRelease(env, TABLES[environment]) });
}

/** Every answer and every report that came from one version of GamePort: the page of a version, the same shape as the page of a player. */
async function version(url, env) {
  const environment = url.searchParams.get("env");
  if (!TABLES[environment]) return json(400, { error: "bad env" });
  const app = url.searchParams.get("app");
  if (!validVersion(app)) return json(400, { error: "bad version" });
  const votes = await votesWhere(environment, "v.app = ?", [app], env);
  const reports = await reportRows(environment, " WHERE r.app = ?", [app], env);
  // The moves of the players who answered on this version: those who arrived on it from an older one, and those who went on from it to a newer one.
  const history = HISTORY[TABLES[environment]];
  const changes = (await changesWhere(environment, `(app_id, voter) IN (SELECT app_id, voter FROM ${history} WHERE app = ?)`, [app], env)).filter((change) => change.from === app || change.to === app);
  return json(200, { app, votes, reports, changes });
}

/** What a device is called on its page: its name when the list knows it, else its model, else the kind of device. The console groups the same way. */
const groupName = (device, model, codename) => nameOf(model, codename, device) ?? (model || device);

/**
 * Every answer and every report that came from one device (a headset, say), or from a whole kind of device when the name is "kind:quest": the devices that carry the same name are one,
 * whatever model or codename each one reports. `choices` lists the kinds and the devices of the set, for the page's own list to switch from one to another.
 */
async function deviceGroup(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const name = url.searchParams.get("name");
  if (!validDeviceName(name)) return json(400, { error: "bad name" });
  const seen = (await env.DB.prepare(`SELECT DISTINCT device, model, codename FROM ${table}`).all()).results;
  const choices = {
    kinds: [...new Set(seen.map((row) => row.device).filter(Boolean))],
    devices: [...new Map(seen.map((row) => [groupName(row.device, row.model, row.codename), row.device])).entries()].map(([device, kind]) => ({ name: device, kind })),
  };
  if (name.startsWith("kind:")) {
    const kind = name.slice(5);
    if (!DEVICE_KINDS.has(kind)) return json(400, { error: "bad name" });
    const votes = await votesWhere(environment, "v.device = ?", [kind], env);
    const reports = await reportRows(environment, " WHERE r.device = ?", [kind], env);
    return json(200, { name, votes, reports, changes: await changesWhere(environment, "device = ?", [kind], env), choices });
  }
  const same = seen.filter((row) => groupName(row.device, row.model, row.codename) === name).slice(0, MAX_DEVICE_SPELLINGS);
  if (!same.length) return json(200, { name, votes: [], reports: [], changes: [], choices });
  const matches = (device, model, codename) => same.map(() => `(${device} = ? AND ${model} IS ? AND ${codename} IS ?)`).join(" OR ");
  const binds = same.flatMap((row) => [row.device, row.model ?? null, row.codename ?? null]);
  const votes = await votesWhere(environment, `(${matches("v.device", "v.model", "v.codename")})`, binds, env);
  const reports = await reportRows(environment, ` WHERE (${matches("r.device", "v.model", "v.codename")})`, binds, env);
  const changes = await changesWhere(environment, `(${matches("device", "model", "codename")})`, binds, env);
  return json(200, { name, votes, reports, changes, choices });
}

/** Gives a player a name (or takes it away with an empty one). The name stays in the developer's database and in the console: it is not written in the journal. */
async function setLabel(message, env, _table, environment) {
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

/** Marks a report (or the libraries a player sent) as handled (the day), or as waiting again. */
async function handleReport(message, env, _table, environment) {
  const kind = message.kind ?? "report";
  const table = KINDS.includes(kind) ? zipTable(environment, kind) : null;
  if (!table) return json(400, { error: "bad kind" });
  if (!Number.isInteger(message.id) || message.id < 1) return json(400, { error: "bad id" });
  if (typeof message.handled !== "boolean") return json(400, { error: "bad handled" });
  const [row] = (await env.DB.prepare(`SELECT id, app_id AS appId, handled FROM ${table} WHERE id = ?`).bind(message.id).all()).results;
  if (!row) return json(404, { error: "no such report" });
  const day = message.handled ? (row.handled ?? new Date().toISOString().slice(0, 10)) : null;
  await env.DB.prepare(`UPDATE ${table} SET handled = ? WHERE id = ?`).bind(day, message.id).run();
  log("report", { env: environment, kind, id: message.id, appId: row.appId, handled: day });
  return json(200, { ok: true });
}

/** Removes one report, or the libraries of one player, with the parts of its zip. There is no way back. */
async function removeReport(message, env, _table, environment) {
  const kind = message.kind ?? "report";
  const table = KINDS.includes(kind) ? zipTable(environment, kind) : null;
  if (!table) return json(400, { error: "bad kind" });
  if (!Number.isInteger(message.id) || message.id < 1) return json(400, { error: "bad id" });
  const [row] = (await env.DB.prepare(`SELECT id, app_id AS appId FROM ${table} WHERE id = ?`).bind(message.id).all()).results;
  if (!row) return json(404, { error: "no such report" });
  await forget(env, table, "id = ?", [message.id]);
  log("report-remove", { env: environment, kind, id: message.id, appId: row.appId });
  return json(200, { ok: true });
}

/** Deletes the lines of [table] that match [where], and the parts of their zips first (the parts are found through the lines). A table of parts that does not exist yet has nothing to forget. */
async function forget(env, table, where, binds) {
  try {
    await env.DB.prepare(`DELETE FROM ${PART_TABLES[table]} WHERE report_id IN (SELECT id FROM ${table} WHERE ${where})`).bind(...binds).run();
  } catch {
    // No table of parts yet.
  }
  await env.DB.prepare(`DELETE FROM ${table} WHERE ${where}`).bind(...binds).run();
}

/** The day [days] days before today, as the reports are dated (YYYY-MM-DD): a report of that day or later is kept. */
const dayBefore = (days, now = new Date()) => new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);

/**
 * Removes every report and every library sent more than [days] days ago (7, 14 or 30), in one set. Without `confirm` it only counts them, so the console can say how many before it asks.
 * The answers are not touched.
 */
async function purgeReports(message, env, _table, environment) {
  if (!PURGE_DAYS.has(message.days)) return json(400, { error: "bad days" });
  const cutoff = dayBefore(message.days);
  const tables = [REPORT_TABLES[environment], LIBRARY_TABLES[environment]];
  const counts = {};
  for (const table of tables) {
    try {
      counts[table] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE updated < ?`).bind(cutoff).all()).results[0].n;
    } catch {
      // The libraries are not there yet (migration 0028): there are none to remove.
      counts[table] = 0;
    }
  }
  const count = Object.values(counts).reduce((sum, n) => sum + n, 0);
  if (message.confirm !== true) return json(200, { ok: true, count, removed: false });
  for (const table of tables) if (counts[table] > 0) await forget(env, table, "updated < ?", [cutoff]);
  log("report-purge", { env: environment, days: message.days, count });
  return json(200, { ok: true, count, removed: true });
}

/** One report, or the libraries of a player, as the zip file it is, to be saved. */
async function downloadReport(url, env) {
  const kind = url.searchParams.get("kind") ?? "report";
  const table = KINDS.includes(kind) ? zipTable(url.searchParams.get("env"), kind) : null;
  const id = Number(url.searchParams.get("id"));
  if (!table) return json(400, { error: "bad env" });
  if (!Number.isInteger(id) || id < 1) return json(400, { error: "bad id" });
  const found = await readReport(env, table, id);
  if (!found) return json(404, { error: "no such report" });
  // Taking the zip, from the console or from the link of the Discord message, is what handles a report: the day it was first taken stays.
  try {
    await env.DB.prepare(`UPDATE ${table} SET handled = ? WHERE id = ? AND handled IS NULL`).bind(new Date().toISOString().slice(0, 10), id).run();
  } catch (error) {
    log("report-handled-failed", { env: url.searchParams.get("env"), kind, id, error: String(error) });
  }
  const name = `gameport-${kind === "libraries" ? "libraries" : "report"}-${found.appId}-${id}.zip`;
  return new Response(found.bytes, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

const LANGUAGES = ["en", "fr"];
/** A title or an explanation: text in each language, written for any reader, so no semicolon and no line break. */
function checkTexts(value, max) {
  if (value === null || typeof value !== "object") return null;
  const out = {};
  for (const language of LANGUAGES) {
    const text = typeof value[language] === "string" ? value[language].trim() : "";
    if (!text || text.length > max || /[;\n\r<>]/.test(text)) return null;
    out[language] = text;
  }
  return out;
}

const validReasonId = (id) => typeof id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id.length <= 40;

/** The reasons (with how many games name each) and the games on the list, for the chosen set. */
async function listIncompatible(url, env) {
  const tables = INCOMPATIBLE_TABLES[url.searchParams.get("env")];
  if (!tables) return json(400, { error: "bad env" });
  const reasons = (await env.DB.prepare(`SELECT r.id, r.kind, r.title_en, r.title_fr, r.text_en, r.text_fr, (SELECT COUNT(*) FROM ${tables.games} g WHERE g.reason = r.id) AS uses FROM ${tables.reasons} r ORDER BY r.id`).all()).results;
  const games = (await env.DB.prepare(`SELECT app_id AS appId, name, reason, devices, updated FROM ${tables.games} ORDER BY name, reason`).all()).results;
  return json(200, {
    reasons: reasons.map((r) => ({ id: r.id, kind: r.kind, title: { en: r.title_en, fr: r.title_fr }, text: { en: r.text_en, fr: r.text_fr }, uses: r.uses })),
    games: games.map((g) => ({ ...g, devices: g.devices ? g.devices.split(",") : [] })),
  });
}

/** The devices a game is limited to: a list of kinds and model names, each short and plain, or nothing for every device. Null when it is not that. */
function checkDevices(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 8) return null;
  const names = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    const name = item.trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length > 40 || !/^[A-Za-z0-9][A-Za-z0-9 .+\-]*$/.test(name)) return null;
    if (!names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return names;
}

/** Adds a reason, or changes its texts: every game that names it shows the new texts at once. */
async function setReason(message, env, _table, environment) {
  const tables = INCOMPATIBLE_TABLES[environment];
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const title = checkTexts(message.title, 80);
  if (!title) return json(400, { error: "bad title" });
  const text = checkTexts(message.text, 400);
  if (!text) return json(400, { error: "bad text" });
  const kind = message.kind === undefined ? "blocks" : message.kind;
  if (kind !== "blocks" && kind !== "warns") return json(400, { error: "bad kind" });
  await env.DB.prepare(`INSERT INTO ${tables.reasons} (id, kind, title_en, title_fr, text_en, text_fr) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, title_en = excluded.title_en, title_fr = excluded.title_fr, text_en = excluded.text_en, text_fr = excluded.text_fr`)
    .bind(message.id, kind, title.en, title.fr, text.en, text.fr).run();
  log("reason-set", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Removes a reason that no game names any more. */
async function removeReason(message, env, _table, environment) {
  const tables = INCOMPATIBLE_TABLES[environment];
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const [used] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tables.games} WHERE reason = ?`).bind(message.id).all()).results;
  if (used.n > 0) return json(409, { error: "games still name this reason" });
  await env.DB.prepare(`DELETE FROM ${tables.reasons} WHERE id = ?`).bind(message.id).run();
  log("reason-remove", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Adds a game to the incompatible list with one of the reasons, or changes its reason. */
async function setIncompatible(message, env, _table, environment) {
  const tables = INCOMPATIBLE_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  const name = typeof message.name === "string" ? message.name.trim() : "";
  if (!name || name.length > 200 || /[<>]/.test(name)) return json(400, { error: "bad name" });
  if (!validReasonId(message.reason)) return json(400, { error: "bad reason" });
  const [known] = (await env.DB.prepare(`SELECT id FROM ${tables.reasons} WHERE id = ?`).bind(message.reason).all()).results;
  if (!known) return json(400, { error: "unknown reason" });
  const devices = checkDevices(message.devices);
  if (!devices) return json(400, { error: "bad devices" });
  const today = new Date().toISOString().slice(0, 10);
  // A game has one line for each reason, with its own devices. "was" is the reason this line had before, when it is changed: that line is taken off right after.
  if (message.was !== undefined && !validReasonId(message.was)) return json(400, { error: "bad previous reason" });
  const steps = [env.DB.prepare(`INSERT INTO ${tables.games} (app_id, name, reason, devices, updated) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (app_id, reason) DO UPDATE SET name = excluded.name, devices = excluded.devices, updated = excluded.updated`)
    .bind(message.appId, name, message.reason, devices.join(","), today)];
  if (message.was !== undefined && message.was !== message.reason) steps.push(env.DB.prepare(`DELETE FROM ${tables.games} WHERE app_id = ? AND reason = ?`).bind(message.appId, message.was));
  steps.push(env.DB.prepare(`UPDATE ${tables.games} SET name = ? WHERE app_id = ?`).bind(name, message.appId));
  // One after the other, the new line first: a failure in between leaves a line too many, never one too few.
  for (const step of steps) await step.run();
  log("incompatible-set", { env: environment, appId: message.appId, name, reason: message.reason, devices });
  return json(200, { ok: true });
}

/** Takes a game off the incompatible list, or only one of its reasons when one is given: from then on the app and the site no longer say so. */
async function removeIncompatible(message, env, _table, environment) {
  const tables = INCOMPATIBLE_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (message.reason !== undefined && !validReasonId(message.reason)) return json(400, { error: "bad reason" });
  const where = message.reason === undefined ? { sql: "app_id = ?", args: [message.appId] } : { sql: "app_id = ? AND reason = ?", args: [message.appId, message.reason] };
  const [row] = (await env.DB.prepare(`SELECT name FROM ${tables.games} WHERE ${where.sql}`).bind(...where.args).all()).results;
  if (!row) return json(404, { error: "not on the list" });
  await env.DB.prepare(`DELETE FROM ${tables.games} WHERE ${where.sql}`).bind(...where.args).run();
  log("incompatible-remove", { env: environment, appId: message.appId, name: row.name, reason: message.reason });
  return json(200, { ok: true });
}

/** The messages shown on the page of a game, for the chosen set. Nothing to do with the compatibility list: a game with a message is neither incompatible nor flagged. */
async function listNotices(url, env) {
  const table = NOTICE_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT app_id AS appId, id, name, tone, devices, title_en, title_fr, text_en, text_fr, updated FROM ${table} ORDER BY name, id`).all()).results;
  } catch {
    // The database did not run migration 0030 yet: the page says so instead of failing.
    return json(200, { notices: [], missingTable: true });
  }
  return json(200, {
    notices: rows.map((r) => ({ appId: r.appId, id: r.id, name: r.name, tone: r.tone, devices: r.devices ? r.devices.split(",") : [], title: { en: r.title_en, fr: r.title_fr }, text: { en: r.text_en, fr: r.text_fr }, updated: r.updated })),
  });
}

/** Adds a message to a game, or changes it. The same id changes the words without showing the message again; another id is a new message, shown again to everyone. */
async function setNotice(message, env, _table, environment) {
  const table = NOTICE_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  const name = typeof message.name === "string" ? message.name.trim() : "";
  if (!name || name.length > 200 || /[<>]/.test(name)) return json(400, { error: "bad name" });
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const tone = message.tone === undefined ? "warning" : message.tone;
  if (!NOTICE_TONES.has(tone)) return json(400, { error: "bad tone" });
  const devices = checkDevices(message.devices);
  if (!devices) return json(400, { error: "bad devices" });
  const title = checkTexts(message.title, 80);
  if (!title) return json(400, { error: "bad title" });
  const text = checkTexts(message.text, 400);
  if (!text) return json(400, { error: "bad text" });
  if (message.was !== undefined && !validReasonId(message.was)) return json(400, { error: "bad previous id" });
  const today = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(`INSERT INTO ${table} (app_id, id, name, tone, devices, title_en, title_fr, text_en, text_fr, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (app_id, id) DO UPDATE SET name = excluded.name, tone = excluded.tone, devices = excluded.devices, title_en = excluded.title_en, title_fr = excluded.title_fr,
      text_en = excluded.text_en, text_fr = excluded.text_fr, updated = excluded.updated`)
    .bind(message.appId, message.id, name, tone, devices.join(","), title.en, title.fr, text.en, text.fr, today).run();
  // Changing the id of a message: the line it had before is taken off right after the new one is in, so a failure in between leaves one too many, never one too few.
  if (message.was !== undefined && message.was !== message.id) await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND id = ?`).bind(message.appId, message.was).run();
  log("notice-set", { env: environment, appId: message.appId, name, id: message.id, tone, devices });
  return json(200, { ok: true });
}

/** Takes a message off a game: from then on the app no longer says it. */
async function removeNotice(message, env, _table, environment) {
  const table = NOTICE_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const [row] = (await env.DB.prepare(`SELECT name FROM ${table} WHERE app_id = ? AND id = ?`).bind(message.appId, message.id).all()).results;
  if (!row) return json(404, { error: "no such message" });
  await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND id = ?`).bind(message.appId, message.id).run();
  log("notice-remove", { env: environment, appId: message.appId, name: row.name, id: message.id });
  return json(200, { ok: true });
}

// What is new since the console was last opened on it. The votes are told apart by the hour the relay saved them; a vote saved before that hour existed has no time, and
// is told apart by its day instead. The games are told apart by day, and come from the catalog, which the page reads itself: the relay only keeps the day last seen.
const SEEN_VOTES = { prod: "votes-prod", test: "votes-test" };

/** The start of the next hour: a vote is stamped with the hour it was saved in, so everything saved up to now is before it. A vote saved in the rest of this very hour is shown at the following visit only. */
const nextHour = (now) => thisHour(new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000 + 3_600_000));

async function seenAt(env, name, first) {
  const [row] = (await env.DB.prepare("SELECT at FROM console_seen WHERE name = ?").bind(name).all()).results;
  if (row) return row.at;
  // The first time, nothing is new: the start is now, so the whole history does not show up as news.
  await env.DB.prepare("INSERT OR IGNORE INTO console_seen (name, at) VALUES (?, ?)").bind(name, first).run();
  return first;
}

async function news(url, env) {
  const environment = url.searchParams.get("env");
  const table = TABLES[environment];
  if (!table) return json(400, { error: "bad env" });
  const now = new Date();
  const votesSince = await seenAt(env, SEEN_VOTES[environment], nextHour(now));
  const gamesSince = await seenAt(env, "games", now.toISOString().slice(0, 10));
  const rows = (await env.DB.prepare(`SELECT app_id AS appId, COUNT(*) AS n, SUM(verdict = 'works') AS works, SUM(verdict = 'offline_only') AS offlineOnly, SUM(verdict = 'fails') AS fails
    FROM ${table} WHERE (voted_at IS NOT NULL AND voted_at >= ?) OR (voted_at IS NULL AND updated > ?) GROUP BY app_id ORDER BY n DESC, app_id`)
    .bind(votesSince, votesSince.slice(0, 10)).all()).results;
  return json(200, {
    votesSince, gamesSince,
    votes: { count: rows.reduce((sum, r) => sum + r.n, 0), works: rows.reduce((s, r) => s + r.works, 0), offlineOnly: rows.reduce((s, r) => s + r.offlineOnly, 0), fails: rows.reduce((s, r) => s + r.fails, 0), games: rows },
  });
}

/** Marks the news of one list as seen, from now: the votes of this set, or the games. */
async function seen(message, env, _table, environment) {
  const now = new Date();
  if (message.what === "votes") await env.DB.prepare("INSERT INTO console_seen (name, at) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET at = excluded.at").bind(SEEN_VOTES[environment], nextHour(now)).run();
  else if (message.what === "games") await env.DB.prepare("INSERT INTO console_seen (name, at) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET at = excluded.at").bind("games", now.toISOString().slice(0, 10)).run();
  else return json(400, { error: "bad what" });
  return json(200, { ok: true });
}

/** Everything the app is told about the games, for the chosen set: the settings with the day each was given. */
async function listDefaults(url, env) {
  const table = DEFAULTS_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const rows = (await env.DB.prepare(`SELECT app_id AS appId, setting, value, updated FROM ${table} ORDER BY app_id, setting`).all()).results;
  // The words a setting takes, or "text" for one that takes a text.
  return json(200, { settings: Object.fromEntries(Object.entries(GAME_SETTINGS).map(([name, values]) => [name, values instanceof Set ? [...values] : "text"])), games: rows });
}

/** Gives a game a setting for the app, or takes it away with a null value: the app and the site read it at once, for every player. */
async function setDefault(message, env, _table, environment) {
  const table = DEFAULTS_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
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
async function listWorkarounds(url, env) {
  const tables = workaroundTables(url.searchParams.get("env"));
  if (!tables) return json(400, { error: "bad env" });
  const workarounds = (await env.DB.prepare(`SELECT id, name_en, name_fr, text_en, text_fr, updated FROM ${tables[0]} ORDER BY id`).all()).results;
  const games = (await env.DB.prepare(`SELECT app_id AS appId, id, family, updated FROM ${tables[1]} ORDER BY app_id, id, family`).all()).results;
  return json(200, { workarounds, games });
}

/** Describes a workaround, or changes its words. Its effect is the app's: an id the app does not know is shown to nobody. */
async function saveWorkaround(message, env, _table, environment) {
  const [table] = workaroundTables(environment);
  if (typeof message.id !== "string" || !WORKAROUND_ID.test(message.id)) return json(400, { error: "bad id" });
  const words = [["name_en", 80], ["name_fr", 80], ["text_en", 400], ["text_fr", 400]].map(([key, most]) => {
    const text = typeof message[key] === "string" ? message[key].trim() : "";
    return text.length > 0 && text.length <= most ? text : null;
  });
  if (words.includes(null)) return json(400, { error: "every text is needed" });
  await env.DB.prepare(`INSERT INTO ${table} (id, name_en, name_fr, text_en, text_fr, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name_en = excluded.name_en, name_fr = excluded.name_fr, text_en = excluded.text_en, text_fr = excluded.text_fr, updated = excluded.updated`)
    .bind(message.id, ...words, new Date().toISOString().slice(0, 10)).run();
  log("workaround-save", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Takes a workaround away, with the games it was on for. */
async function removeWorkaround(message, env, _table, environment) {
  const [table, games] = workaroundTables(environment);
  if (typeof message.id !== "string" || !WORKAROUND_ID.test(message.id)) return json(400, { error: "bad id" });
  await env.DB.prepare(`DELETE FROM ${games} WHERE id = ?`).bind(message.id).run();
  await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(message.id).run();
  log("workaround-remove", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Switches a described workaround on or off for a game on one family of device. */
async function setGameWorkaround(message, env, _table, environment) {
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

// What the copy of the production data into the test set takes: the tables whose lines are told apart by a key of their own (a line of the test set with the same key is kept)
// and the ones that only grow (the lines of a player for a game come together, and only when the test set has none of that player for that game: what the test set holds is never
// passed over by a copied line, and a second copy adds only the new players and games). Never the reports nor the libraries the players sent.
const COPY_KEYED = ["incompatible_reasons", "incompatible", "game_notices", "game_defaults", "workarounds", "game_workarounds", "player_labels", "player_contacts", "controller_feedback", "vote_features", "vote_context"];
const COPY_LINES = ["vote_history", "controller_feedback_history", "run_figures", "vote_launch"];

/** Adds to the test set everything the production holds about the games and the players. Nothing of the test set is removed or changed, and doing it again adds only what is new. */
async function copyToTest(_message, env, _table, environment) {
  if (environment !== "test") return json(400, { error: "only into the test set" });
  const columnsOf = async (table) => (await env.DB.prepare(`PRAGMA table_info(${table})`).all()).results.map((column) => column.name);
  const shared = async (table) => {
    const there = new Set(await columnsOf(`${table}_test`));
    return (await columnsOf(table)).filter((column) => there.has(column));
  };
  const added = {};
  const skipped = [];
  const run = async (name, sql) => {
    const result = await env.DB.prepare(sql).run();
    added[name] = (added[name] ?? 0) + Number(result.meta?.changes ?? result.changes ?? 0);
  };
  // A database that lacks a table (a migration not run) is told, and the rest is copied.
  const each = async (name, work) => {
    try {
      await work();
    } catch {
      skipped.push(name);
    }
  };
  for (const table of COPY_KEYED) {
    await each(table, async () => {
      // A number the database gives itself is left to the test set; a name that is the key (a reason's id) is copied.
      const columns = (await shared(table)).filter((column) => !(column === "id" && table === "controller_feedback"));
      await run(table, `INSERT OR IGNORE INTO ${table}_test (${columns.join(", ")}) SELECT ${columns.join(", ")} FROM ${table}`);
    });
  }
  for (const table of COPY_LINES) {
    await each(table, async () => {
      const columns = (await shared(table)).filter((column) => column !== "id");
      await run(table, `INSERT INTO ${table}_test (${columns.join(", ")}) SELECT ${columns.join(", ")} FROM ${table} WHERE (app_id, voter) NOT IN (SELECT app_id, voter FROM ${table}_test) ORDER BY id`);
    });
  }
  log("copy-to-test", { added, skipped });
  return json(200, { added, skipped });
}

const WRITES = { "/console/api/copy-to-test": copyToTest, "/console/api/game-default-set": setDefault, "/console/api/workaround-save": saveWorkaround, "/console/api/workaround-remove": removeWorkaround, "/console/api/game-workaround-set": setGameWorkaround, "/console/api/add": add, "/console/api/change": change, "/console/api/remove": remove, "/console/api/report-handled": handleReport, "/console/api/report-remove": removeReport, "/console/api/reports-purge": purgeReports, "/console/api/incompatible-set": setIncompatible, "/console/api/reason-set": setReason, "/console/api/reason-remove": removeReason, "/console/api/incompatible-remove": removeIncompatible, "/console/api/notice-set": setNotice, "/console/api/notice-remove": removeNotice,"/console/api/seen": seen, "/console/api/player-label": setLabel };

/** The page answers at /console and at an address that names the set and what is open: /console/prod, /console/test/1125240, /console/prod/version/0.9.4, /console/prod/reports, /console/prod/news, /console/test/reasons. */
const PAGE_PATH = /^\/console\/?$|^\/console\/(test|prod)(\/(\d{1,10}|reports|news|reasons|incompatible|notices|defaults|players|performance|player\/[0-9a-f]{12}|version\/\d{1,3}\.\d{1,3}\.\d{1,3}(?:-alpha\.\d{1,5})?|device\/[\w%.\-:]{1,80}))?\/?$/;

/** The routes of the console. Returns a response, or null when the path is not one of the console's. */
export async function handleConsole(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname !== "/console" && !url.pathname.startsWith("/console/")) return null;
  if (!(await isSignedIn(request, env))) return notFound();
  if (!env.DB) return json(500, { error: "relay not configured" });
  try {
    if (PAGE_PATH.test(url.pathname)) {
      if (request.method !== "GET") return json(405, { error: "use GET" });
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
      return new Response(consolePage(nonce), {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self' https://raw.githubusercontent.com; img-src https://*.steamstatic.com data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
        },
      });
    }
    if (url.pathname === "/console/api/performance") return request.method === "GET" ? await performance(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/votes") return request.method === "GET" ? await list(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/controllers") return request.method === "GET" ? await controllersOf(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/models") return request.method === "GET" ? json(200, { models: searchModels(url.searchParams.get("q")) }) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/app") return request.method === "GET" ? await appInfo(url) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/price") return request.method === "GET" ? await appPrice(url) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/news") return request.method === "GET" ? await news(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/incompatible") return request.method === "GET" ? await listIncompatible(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/notices") return request.method === "GET" ? await listNotices(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/reports") return request.method === "GET" ? await listReports(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/workarounds") return request.method === "GET" ? await listWorkarounds(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/game-defaults") return request.method === "GET" ? await listDefaults(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/players") return request.method === "GET" ? await playersList(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/player") return request.method === "GET" ? await player(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/version") return request.method === "GET" ? await version(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/newest-release") return request.method === "GET" ? await newestReleaseOf(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/home") return request.method === "GET" ? await home(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/device") return request.method === "GET" ? await deviceGroup(url, env) : json(405, { error: "use GET" });
    if (url.pathname === "/console/api/report") return request.method === "GET" ? await downloadReport(url, env) : json(405, { error: "use GET" });
    const write = WRITES[url.pathname];
    if (!write) return notFound();
    if (request.method !== "POST") return json(405, { error: "use POST" });
    if (!fromThePage(request)) return json(403, { error: "not from the console" });
    const { message, error, status } = await body(request);
    if (error) return json(status, { error });
    const table = TABLES[message.env];
    if (!table) return json(400, { error: "bad env" });
    return await write(message, env, table, message.env, ctx, url.origin);
  } catch {
    return json(500, { error: "not done" });
  }
}
