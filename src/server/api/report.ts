// A problem report arrives, with its files.
import { notifyLibraries, notifyReport } from "../services/notify.ts";
import { CHUNK_BYTES, LIBRARIES, MAX_LIBRARY_BYTES, MAX_REPORT_BYTES, PARTS, REPORT_DAYS, cleanDiscordName, looksLikeZip, toBase64, validateReportMeta, voterHash } from "./input.ts";
import { saveContact } from "../db/answers-write.ts";
import { reply } from "./reply.ts";
import { vote } from "./vote.ts";
import { WANTED, analyzeReport, readZip, summaryOf } from "../services/report-analysis.ts";
import { ENGINE_FILES, buildOfReport, engineOfReport } from "../services/report-engine.ts";
import { STEAM_CALLS_FILE, steamOnlineOfReport } from "../services/report-steam-online.ts";
import { saveReportEngine } from "../db/engines.ts";
import { saveReportSteamOnline, unnameSteamOnline } from "../db/steam-online.ts";
import { answerRequests } from "../db/requests.ts";

/** Reads the report that was just saved and keeps what it found (the code of the main finding and the fingerprint) on its line, the engine of the game, and Steam's online functions it used. Never throws: a report without it is still a report. */
async function keepFinding(env, table, appId, voter, bytes, verdict) {
  let files: Record<string, string> = {};
  try {
    const zip = await readZip(bytes, [...new Set([...WANTED, ...ENGINE_FILES, STEAM_CALLS_FILE])]);
    files = zip.files;
    const { finding, fingerprint } = summaryOf(analyzeReport(zip.files, { verdict }));
    await env.DB.prepare(`UPDATE ${table} SET finding = ?, fingerprint = ? WHERE app_id = ? AND voter = ?`).bind(finding, fingerprint, appId, voter).run();
  } catch (error) {
    // A database without migration 0041, or a zip that cannot be read: the report stays as it is.
    console.log(JSON.stringify({ report: "finding-failed", error: String(error) }));
  }
  // Each one apart: none is lost for another.
  try {
    const { engine, build } = engineOfReport(files);
    if (engine) await saveReportEngine(env, table, appId, build, engine);
  } catch (error) {
    console.log(JSON.stringify({ report: "engine-failed", error: String(error) }));
  }
  try {
    const codes = steamOnlineOfReport(files);
    if (codes?.length) await saveReportSteamOnline(env, table, appId, voter, buildOfReport(files), codes);
  } catch (error) {
    // A database without migration 0051 keeps nothing of it.
    console.log(JSON.stringify({ report: "steam-online-failed", error: String(error) }));
  }
}

export async function report(request, env, table, ctx) {
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `report:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) return reply(429, { error: "too many reports" });
  }
  const params = new URL(request.url).searchParams;
  const { meta, error } = validateReportMeta(params);
  if (error) return reply(400, { error });
  // The libraries of a game never come without a name to talk to the player on Discord: no name, nothing is kept.
  const library = table in LIBRARIES;
  const discord = library ? cleanDiscordName(params.get("discord")) : null;
  if (library && !discord) return reply(400, { error: "discord name needed" });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > (library ? MAX_LIBRARY_BYTES : MAX_REPORT_BYTES)) return reply(413, { error: "too large" });
  if (!looksLikeZip(bytes)) return reply(400, { error: "not a zip" });
  const voter = await voterHash(meta.voter, env.VOTER_SALT);
  const now = new Date();
  // The moment the zip arrived, by the relay's clock, to the minute and in UTC: the console writes it in the hour of France. A line from before this holds the day alone.
  const today = `${now.toISOString().slice(0, 16)}:00Z`;
  const oldest = new Date(now.getTime() - REPORT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const whole = bytes.length <= CHUNK_BYTES;
  try {
    await env.DB.prepare(`INSERT INTO ${table} (app_id, voter, app, device, size, data, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (app_id, voter) DO UPDATE SET app = excluded.app, device = excluded.device, size = excluded.size, data = excluded.data, updated = excluded.updated, handled = NULL`)
      .bind(meta.appId, voter, meta.app, meta.device, bytes.length, whole ? toBase64(bytes) : "", today).run();
    const [saved] = (await env.DB.prepare(`SELECT id FROM ${table} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).all()).results;
    if (!whole) {
      // The parts of the report this one replaces go first; a large report needs the table of parts, a small one does not (a database that has not had the migration yet still takes it).
      await env.DB.prepare(`DELETE FROM ${PARTS[table]} WHERE report_id = ?`).bind(saved.id).run();
      for (let seq = 0, at = 0; at < bytes.length; seq++, at += CHUNK_BYTES) {
        await env.DB.prepare(`INSERT INTO ${PARTS[table]} (report_id, seq, data) VALUES (?, ?, ?)`).bind(saved.id, seq, toBase64(bytes.subarray(at, at + CHUNK_BYTES))).run();
      }
    } else {
      try {
        await env.DB.prepare(`DELETE FROM ${PARTS[table]} WHERE report_id = ?`).bind(saved.id).run();
      } catch {
        // No table of parts yet: there is nothing to forget.
      }
    }
    await env.DB.prepare(`DELETE FROM ${table} WHERE updated < ?`).bind(oldest).run();
    try {
      await env.DB.prepare(`DELETE FROM ${PARTS[table]} WHERE report_id NOT IN (SELECT id FROM ${table})`).run();
    } catch {
      // Same: no table of parts yet.
    }
  } catch {
    // A report cut short must not stay: it would be listed and could not be read.
    try {
      await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).run();
      await env.DB.prepare(`DELETE FROM ${PARTS[table]} WHERE report_id NOT IN (SELECT id FROM ${table})`).run();
    } catch {
      // Nothing more can be done here.
    }
    // The report it replaced is gone with it.
    if (!library) await unnameSteamOnline(env, table);
    return reply(500, { error: "not saved" });
  }
  if (library) {
    await saveContact(env, LIBRARIES[table], voter, discord);
    const environment = table === "libraries" ? "prod" : "test";
    let id = 0;
    try {
      const [saved] = (await env.DB.prepare(`SELECT id FROM ${table} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).all()).results;
      id = saved ? saved.id : 0;
    } catch {
      // The message goes without its link.
    }
    notifyLibraries(env, ctx, new URL(request.url).origin, { id, appId: meta.appId, app: meta.app, device: meta.device, size: bytes.length, discord }, environment, voter);
  }
  if (table === "reports" || table === "reports_test") {
    const environment = table === "reports" ? "prod" : "test";
    const votes = table === "reports" ? "votes" : "votes_test";
    let answer = null;
    let id = 0;
    try {
      const [own] = (await env.DB.prepare(`SELECT verdict FROM ${votes} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).all()).results;
      // What the app says goes first: the vote of the same player that is stored may be the one before this answer.
      answer = meta.answer ?? (own ? own.verdict : null);
      const [saved] = (await env.DB.prepare(`SELECT id FROM ${table} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).all()).results;
      id = saved ? saved.id : 0;
    } catch {
      // The report is told without the player's answer, and without its link.
    }
    // The model of the player's device, from the vote they already sent: the message names the exact device. A database without it leaves the kind of device.
    let model = null;
    let codename = null;
    try {
      const [named] = (await env.DB.prepare(`SELECT model, codename FROM ${votes} WHERE app_id = ? AND voter = ?`).bind(meta.appId, voter).all()).results;
      model = named?.model ?? null;
      codename = named?.codename ?? null;
    } catch {
      // No model to tell.
    }
    // The reports too old have just gone: what they showed of Steam no longer names its player.
    await unnameSteamOnline(env, table);
    // The developer's message to this player for this game is answered by this report.
    await answerRequests(env, table === "reports" ? "votes" : "votes_test", voter, meta.appId);
    const analysis = keepFinding(env, table, meta.appId, voter, bytes, answer);
    if (ctx?.waitUntil) ctx.waitUntil(analysis); else await analysis;
    notifyReport(env, ctx, new URL(request.url).origin, { id, appId: meta.appId, app: meta.app, device: meta.device, model, codename, size: bytes.length, noControls: meta.noControls === true }, answer, environment, voter);
  }
  return reply(204);
}
