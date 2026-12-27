// The problem reports: listed, marked as handled, downloaded, removed.
import { FILE_TABLES, forgetFiles, hasFiles } from "../db/game-files.ts";
import { unnameSteamOnline } from "../db/steam-online.ts";
import { deviceName as nameOf } from "../services/device_names.ts";
import { deviceName, readReport } from "../worker.ts";
import { CONTACT_TABLES, KINDS, LABEL_TABLES, LIBRARY_TABLES, MAX_REPORTS_LISTED, MAX_REPORTS_PAGE, PART_TABLES, PURGE_DAYS, REPORTS_PAGE, REPORT_TABLES, SELECT, VOTE_OF_REPORTS, json, log, validId, zipTable } from "../console/common.ts";
import { list, remove } from "./votes.ts";
import { latestOf } from "../db/answers.ts";
import { player } from "./players.ts";
import { KNOWN_CAUSES } from "../services/known-causes.ts";
import { analysisText, analyzeReport, appendToZip, crossReport, readZip } from "../services/report-analysis.ts";

/**
 * The reports of a game, or the latest ones of every game when no game is given, the ones not handled first, a page at a time (`limit` and `offset`): the libraries a player sent come in the same
 * list, each line saying its `kind` ("report" or "libraries"). Not the zips: those are downloaded one by one. Each report carries the answer of the same player for the same game (it may have
 * changed since the report was sent), and the answer is null when the player has no vote. `unhandled` counts every report still waiting in the set, `waiting` how many wait for each game,
 * `total` how many lines match, not only the ones listed.
 */
export async function listReports(url, env) {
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
  // The badge of the console only needs how many reports wait and for which games: no line is read for it (`light=1`), which is a few rows instead of tens of thousands.
  const light = url.searchParams.get("light") === "1";
  let rows = [];
  let withLibraries;
  if (light) {
    try {
      await env.DB.prepare(`SELECT 1 FROM ${LIBRARY_TABLES[environment]} LIMIT 1`).all();
      withLibraries = true;
    } catch {
      withLibraries = false;
    }
  } else {
    ({ rows, withLibraries } = await reportPage(environment, where, binds, env, limit, offset));
  }
  const tables = [table, ...(withLibraries ? [LIBRARY_TABLES[environment]] : []), ...(await hasFiles(env, environment) ? [FILE_TABLES[environment]] : [])];
  const count = async (sql) => (await Promise.all(tables.map((t) => env.DB.prepare(sql.replaceAll("$T", t)).all()))).flatMap((r) => r.results);
  const unhandled = (await count("SELECT COUNT(*) AS n FROM $T WHERE handled IS NULL")).reduce((sum, row) => sum + row.n, 0);
  const waiting = {};
  for (const row of await count("SELECT app_id AS appId, COUNT(*) AS n FROM $T WHERE handled IS NULL GROUP BY app_id")) waiting[row.appId] = (waiting[row.appId] ?? 0) + row.n;
  if (light) return json(200, { unhandled, waiting });
  const total = (await Promise.all(tables.map((t) => env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} r${where}`).bind(...binds).all()))).reduce((sum, r) => sum + r.results[0].n, 0);
  return json(200, { unhandled, waiting, total, offset, hasMore: offset + rows.length < total, reports: rows });
}

/** What every line of the list is read from: the reports, and the libraries and the files of games when the database has them, each marked with its kind. */
const zipLines = (environment, withLibraries, withFinding = false, withFiles = false) =>
  `(SELECT id, app_id, voter, app, device, size, updated, handled, ${withFinding ? "finding, fingerprint, " : ""}NULL AS names, 'report' AS kind FROM ${REPORT_TABLES[environment]}` +
  (withLibraries ? ` UNION ALL SELECT id, app_id, voter, app, device, size, updated, handled, ${withFinding ? "NULL AS finding, NULL AS fingerprint, " : ""}NULL AS names, 'libraries' AS kind FROM ${LIBRARY_TABLES[environment]}` : "") +
  (withFiles ? ` UNION ALL SELECT id, app_id, voter, app, device, size, updated, handled, ${withFinding ? "NULL AS finding, NULL AS fingerprint, " : ""}names, 'files' AS kind FROM ${FILE_TABLES[environment]}` : "") + ")";

/** The reports that match [where], newest first, the ones not handled before the others: each with the answer and the device of the same player for the same game, the player and the name given to them. */
export async function reportRows(environment, where, binds, env) {
  return (await reportPage(environment, where, binds, env, MAX_REPORTS_LISTED, 0)).rows;
}

/**
 * One page of those lines, and whether the libraries were part of it: a database that has not had migration 0028 (the libraries) or 0022 (the Discord names) answers with what it has.
 */
async function reportPage(environment, where, binds, env, limit, offset) {
  const votes = VOTE_OF_REPORTS[REPORT_TABLES[environment]];
  const labels = LABEL_TABLES[environment];
  const contacts = CONTACT_TABLES[environment];
  const withFiles = await hasFiles(env, environment);
  // The name is the one the developer gave, else the Discord name the player typed.
  const statementFor = (withContact, withLibraries, withFinding) => env.DB.prepare(
    `SELECT r.id, r.kind, r.app_id AS appId, r.voter, ${withContact ? "COALESCE(l.label, c.discord)" : "l.label"} AS label, r.app, r.device, v.model, v.codename, r.size, r.updated, r.handled, ${withFinding ? "r.finding, r.fingerprint, " : ""}r.names, v.verdict, v.offline, v.issues FROM ${zipLines(environment, withLibraries, withFinding, withFiles)} r ` +
    `LEFT JOIN ${latestOf(votes, "r")} LEFT JOIN ${labels} l ON l.voter = r.voter ${withContact ? `LEFT JOIN ${contacts} c ON c.voter = r.voter` : ""}${where} ` +
    `ORDER BY r.handled IS NOT NULL, r.updated DESC, r.id DESC LIMIT ${limit} OFFSET ${offset}`,
  );
  const readRows = async (withContact, withLibraries, withFinding = false) => (await (binds.length ? statementFor(withContact, withLibraries, withFinding).bind(...binds) : statementFor(withContact, withLibraries, withFinding)).all()).results;
  let rows;
  let withLibraries = true;
  try {
    // A database that has not had migration 0041 has no finding to list: the same list comes without it.
    try {
      rows = await readRows(true, true, true);
    } catch {
      rows = await readRows(true, true);
    }
  } catch {
    withLibraries = false;
    try {
      rows = await readRows(true, false);
    } catch {
      rows = await readRows(false, false);
    }
  }
  return { withLibraries, rows: rows.map(({ names, ...row }) => ({ ...row, ...(names ? { files: JSON.parse(names) } : {}), label: row.label ?? null, finding: row.finding ?? null, fingerprint: row.fingerprint ?? null, known: KNOWN_CAUSES[row.finding]?.status ?? null, deviceName: nameOf(row.model, row.codename, row.device), verdict: row.verdict ?? null, offline: row.verdict === null || row.verdict === undefined ? null : row.offline === 1 })) };
}

/** Marks a report (or the libraries a player sent) as handled (the day), or as waiting again. */
export async function handleReport(message, env, _table, environment) {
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

/** Removes one report, or the libraries of one player, with the parts of its zip. There is no way back. What a report showed of Steam's functions stays, without its player. */
export async function removeReport(message, env, _table, environment) {
  const kind = message.kind ?? "report";
  const table = KINDS.includes(kind) ? zipTable(environment, kind) : null;
  if (!table) return json(400, { error: "bad kind" });
  if (!Number.isInteger(message.id) || message.id < 1) return json(400, { error: "bad id" });
  const [row] = (await env.DB.prepare(`SELECT id, app_id AS appId FROM ${table} WHERE id = ?`).bind(message.id).all()).results;
  if (!row) return json(404, { error: "no such report" });
  await forget(env, table, "id = ?", [message.id]);
  await unnameSteamOnline(env, REPORT_TABLES[environment]);
  log("report-remove", { env: environment, kind, id: message.id, appId: row.appId });
  return json(200, { ok: true });
}

/** Deletes the lines of [table] that match [where], and the parts of their zips first (the parts are found through the lines). A table of parts that does not exist yet has nothing to forget. */
export async function forget(env, table, where, binds) {
  // The files of a game have their bytes in the bucket, not in parts.
  if (Object.values(FILE_TABLES).includes(table)) return forgetFiles(env, table, where, binds);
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
 * The answers are not touched, and what the reports showed of Steam's functions stays, without its player.
 */
export async function purgeReports(message, env, _table, environment) {
  if (!PURGE_DAYS.has(message.days)) return json(400, { error: "bad days" });
  const cutoff = dayBefore(message.days);
  const tables = [REPORT_TABLES[environment], LIBRARY_TABLES[environment], FILE_TABLES[environment]];
  const counts = {};
  for (const table of tables) {
    try {
      counts[table] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE updated < ?`).bind(cutoff).all()).results[0].n;
    } catch {
      // The libraries (migration 0028) or the files (migration 0047) are not there yet: there are none to remove.
      counts[table] = 0;
    }
  }
  const count = (Object.values(counts) as number[]).reduce((sum, n) => sum + n, 0);
  if (message.confirm !== true) return json(200, { ok: true, count, removed: false });
  for (const table of tables) if (counts[table] > 0) await forget(env, table, "updated < ?", [cutoff]);
  await unnameSteamOnline(env, REPORT_TABLES[environment]);
  log("report-purge", { env: environment, days: message.days, count });
  return json(200, { ok: true, count, removed: true });
}

/** The zip of a sending of files, as a stream from the bucket (it can be larger than what the worker may hold). Null when there is no such sending, or its bytes are gone. */
async function readFiles(env, table, id) {
  const [row] = (await env.DB.prepare(`SELECT app_id AS appId, object FROM ${table} WHERE id = ?`).bind(id).all()).results;
  const object = row && env.FILES ? await env.FILES.get(row.object) : null;
  return object ? { appId: row.appId, bytes: object.body } : null;
}

/** One report, or the libraries of a player, as the zip file it is, to be saved. */
export async function downloadReport(url, env) {
  const kind = url.searchParams.get("kind") ?? "report";
  const table = KINDS.includes(kind) ? zipTable(url.searchParams.get("env"), kind) : null;
  const id = Number(url.searchParams.get("id"));
  if (!table) return json(400, { error: "bad env" });
  if (!Number.isInteger(id) || id < 1) return json(400, { error: "bad id" });
  const found = kind === "files" ? await readFiles(env, table, id) : await readReport(env, table, id);
  if (!found) return json(404, { error: "no such report" });
  // Taking the zip, from the console or from the link of the Discord message, is what handles a report: the day it was first taken stays.
  try {
    await env.DB.prepare(`UPDATE ${table} SET handled = ? WHERE id = ? AND handled IS NULL`).bind(new Date().toISOString().slice(0, 10), id).run();
  } catch (error) {
    log("report-handled-failed", { env: url.searchParams.get("env"), kind, id, error: String(error) });
  }
  const name = `gameport-${kind}-${found.appId}-${id}.zip`;
  // A report travels with its analysis, made now (so a better rule reads the old reports too). The stored zip is never changed, and any doubt gives the zip as it is.
  let bytes = found.bytes;
  if (kind === "report") {
    try {
      const made = await analysisOf(env, url.searchParams.get("env"), table, id, found);
      if (made) bytes = appendToZip(found.bytes, "analyse.txt", analysisText(made.findings, made.cross, made.warnings));
    } catch (error) {
      log("report-analysis-attach-failed", { env: url.searchParams.get("env"), id, error: String(error) });
    }
  }
  return new Response(bytes, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

/**
 * What a report says by itself, and what the other answers for the same game add: the findings of the rules (each with the lines that prove it), and the notes of the comparison with the other
 * players (same version of the game, other versions, other devices, other versions of GamePort). Made when the report is opened, nothing is stored. A database or a zip that cannot be read gives
 * what could be read, never an error for the part that failed.
 */
export async function analyseReport(url, env) {
  const environment = url.searchParams.get("env");
  const table = REPORT_TABLES[environment];
  const id = Number(url.searchParams.get("id"));
  if (!table) return json(400, { error: "bad env" });
  if (!Number.isInteger(id) || id < 1) return json(400, { error: "bad id" });
  const made = await analysisOf(env, environment, table, id, await readReport(env, table, id));
  if (!made) return json(404, { error: "no such report" });
  return json(200, { findings: made.findings, cross: made.cross ? { counts: made.cross.counts, notes: made.cross.notes } : null, filesRead: made.read, warnings: made.warnings });
}

/** The analysis of one report: the findings of its zip and the comparison with the other players. Null when the line does not exist. [found] is the zip as [readReport] gave it, or null. */
async function analysisOf(env, environment, table, id, found) {
  const [row] = (await env.DB.prepare(`SELECT app_id AS appId, voter FROM ${table} WHERE id = ?`).bind(id).all()).results;
  if (!row) return null;
  let cross = null;
  try {
    cross = await crossReport(env, environment === "test" ? "vote_history_test" : "vote_history", row.appId, row.voter);
  } catch (error) {
    log("report-cross-failed", { env: environment, id, error: String(error) });
  }
  let findings = [];
  let warnings: string[] = [];
  let read = 0;
  if (found) {
    const zip = await readZip(found.bytes);
    read = Object.keys(zip.files).length;
    warnings = zip.warnings;
    findings = analyzeReport(zip.files, { verdict: cross?.last?.verdict ?? null });
  } else {
    warnings = ["the report could not be read from the database"];
  }
  if (found && !read && !warnings.length) warnings = ["no known file in this zip"];
  return { findings, cross, read, warnings };
}
