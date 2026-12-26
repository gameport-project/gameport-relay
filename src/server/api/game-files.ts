// The files of a game that a player chose to send with a report: one zip, sent in parts because it can be large, kept in the R2 bucket.
//   POST /files/start?appId=…&app=…&device=…&voter=…&discord=…   { "files": [{ "name": …, "size": … }] }   →  { id, token, partBytes, maxBytes }
//   POST /files/part?id=…&seq=1…   the bytes, with the token in the x-gameport-upload header; the same part can be sent again
//   POST /files/finish?id=…&parts=…
import { FILE_TABLES, giveUpUploads, hasFiles, storedBytes, tidyFiles } from "../db/game-files.ts";
import { saveContact } from "../db/answers-write.ts";
import { notifyGameFiles } from "../services/notify.ts";
import { cleanDiscordName, looksLikeZip, validateReportMeta, voterHash } from "./input.ts";
import { reply } from "./reply.ts";

/** Every part but the last has exactly this size, which R2 asks for. */
export const FILE_PART_BYTES = 8 * 1024 * 1024;
/** The largest zip taken. */
export const MAX_FILES_BYTES = 300_000_000;
/** The bucket is free up to 10 GB: nothing more is taken past this. */
export const MAX_STORED_BYTES = 8_000_000_000;
/** What one player can have waiting for the developer, all games together: one of them never takes the room of the others. */
export const MAX_PLAYER_BYTES = 1_000_000_000;
const MAX_LIST_BYTES = 100_000;
const MAX_FILES = 300;
const FILE_NAME = /^[\w][\w .+\-/]{0,199}$/;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const hashOf = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** The files the app says it sends: a name inside the game and a size each. Null when the list is not one. */
export function cleanFileList(message) {
  const files = message?.files;
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) return null;
  const kept = files.map((file) => ({ name: file?.name, size: file?.size }));
  return kept.every((file) => typeof file.name === "string" && FILE_NAME.test(file.name) && !file.name.includes("..") && Number.isSafeInteger(file.size) && file.size >= 0) ? kept : null;
}

/** [step] is "start", "part" or "finish", [environment] "prod" or "test". */
export async function gameFiles(request, env, step, environment, ctx) {
  // A relay that was not given its bucket yet: the app says to try later.
  if (!env.FILES) return reply(503, { error: "no file storage" });
  if (step === "start") return start(request, env, environment);
  const params = new URL(request.url).searchParams;
  const id = Number(params.get("id"));
  const token = request.headers.get("x-gameport-upload") ?? "";
  if (!Number.isInteger(id) || id < 1 || !/^[0-9a-f]{64}$/.test(token)) return reply(400, { error: "bad upload" });
  const [upload] = (await env.DB.prepare("SELECT * FROM game_file_uploads WHERE id = ? AND env = ? AND token = ?").bind(id, environment, await hashOf(token)).all()).results;
  if (!upload) return reply(404, { error: "no such upload" });
  return step === "part" ? part(request, env, upload, Number(params.get("seq"))) : finish(request, env, upload, Number(params.get("parts")), environment, ctx);
}

async function start(request, env, environment) {
  // The database did not have migration 0047.
  if (!(await hasFiles(env, environment))) return reply(503, { error: "no file storage" });
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `files:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) return reply(429, { error: "too many sendings" });
  }
  const params = new URL(request.url).searchParams;
  const { meta, error } = validateReportMeta(params);
  if (error) return reply(400, { error });
  const discord = cleanDiscordName(params.get("discord"));
  if (!discord) return reply(400, { error: "discord name needed" });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_LIST_BYTES) return reply(400, { error: "bad files" });
  const text = await request.text();
  let files = null;
  try {
    files = text.length <= MAX_LIST_BYTES ? cleanFileList(JSON.parse(text)) : null;
  } catch {
    // Not JSON: refused just below.
  }
  if (!files) return reply(400, { error: "bad files" });
  await tidyFiles(env);
  const voter = await voterHash(meta.voter, env.VOTER_SALT);
  // The same player starts again for the same game: what the first try left is no longer waited for.
  await giveUpUploads(env, "done = 0 AND env = ? AND app_id = ? AND voter = ?", [environment, meta.appId, voter]);
  if (await storedBytes(env) >= MAX_STORED_BYTES) return reply(507, { error: "storage full" });
  const [own] = (await env.DB.prepare(`SELECT COALESCE(SUM(size), 0) AS n FROM ${FILE_TABLES[environment]} WHERE voter = ?`).bind(voter).all()).results;
  if (own.n >= MAX_PLAYER_BYTES) return reply(429, { error: "too much waiting already" });
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const object = `${environment}/${meta.appId}/${crypto.randomUUID()}.zip`;
  // The object says by itself what it is, for whoever opens the bucket without the database.
  const made = await env.FILES.createMultipartUpload(object, { httpMetadata: { contentType: "application/zip" }, customMetadata: { appId: String(meta.appId), gameport: meta.app, device: meta.device } });
  try {
    await env.DB.prepare("INSERT INTO game_file_uploads (env, app_id, voter, app, device, discord, names, object, upload, token, started) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(environment, meta.appId, voter, meta.app, meta.device, discord, JSON.stringify(files), object, made.uploadId, await hashOf(token), Date.now()).run();
    const [row] = (await env.DB.prepare("SELECT id FROM game_file_uploads WHERE object = ?").bind(object).all()).results;
    return reply(200, { id: row.id, token, partBytes: FILE_PART_BYTES, maxBytes: MAX_FILES_BYTES });
  } catch (failure) {
    console.log(JSON.stringify({ files: "start-failed", error: String(failure) }));
    try {
      await made.abort();
    } catch {
      // R2 gives it up by itself after a week.
    }
    return reply(500, { error: "not started" });
  }
}

async function part(request, env, upload, seq) {
  if (upload.done) return reply(409, { error: "already finished" });
  if (!Number.isInteger(seq) || seq < 1) return reply(400, { error: "bad part" });
  if (Number(request.headers.get("content-length") ?? 0) > FILE_PART_BYTES) return reply(413, { error: "too large" });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > FILE_PART_BYTES || (seq - 1) * FILE_PART_BYTES + bytes.length > MAX_FILES_BYTES) return reply(413, { error: "too large" });
  if (bytes.length === 0 || (seq === 1 && !looksLikeZip(bytes))) return reply(400, { error: "not a zip" });
  if (await storedBytes(env) + bytes.length > MAX_STORED_BYTES) return reply(507, { error: "storage full" });
  try {
    const { etag } = await env.FILES.resumeMultipartUpload(upload.object, upload.upload).uploadPart(seq, bytes);
    await env.DB.prepare("INSERT OR REPLACE INTO game_file_upload_parts (upload_id, seq, etag, size) VALUES (?, ?, ?, ?)").bind(upload.id, seq, etag, bytes.length).run();
  } catch (failure) {
    console.log(JSON.stringify({ files: "part-failed", id: upload.id, seq, error: String(failure) }));
    return reply(500, { error: "not saved" });
  }
  return reply(204);
}

async function finish(request, env, upload, count, environment, ctx) {
  // The answer of the first call was lost on the way and the app asks again: it is already done.
  if (upload.done) return reply(204);
  const parts = (await env.DB.prepare("SELECT seq, etag, size FROM game_file_upload_parts WHERE upload_id = ? ORDER BY seq").bind(upload.id).all()).results;
  const whole = parts.length > 0 && parts.length === count && parts.every((p, i) => p.seq === i + 1 && (i === parts.length - 1 || p.size === FILE_PART_BYTES));
  if (!whole) return reply(400, { error: "parts missing" });
  const size = parts.reduce((sum, p) => sum + p.size, 0);
  const table = FILE_TABLES[environment];
  let id = 0;
  try {
    try {
      await env.FILES.resumeMultipartUpload(upload.object, upload.upload).complete(parts.map((p) => ({ partNumber: p.seq, etag: p.etag })));
    } catch (failure) {
      // Put together by an earlier call that stopped before the line was written: the object is there, only the line is missing.
      if (!(await env.FILES.head(upload.object))) throw failure;
    }
    const updated = `${new Date().toISOString().slice(0, 16)}:00Z`;
    // Both or none: a sending that is listed is always a finished one.
    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO ${table} (app_id, voter, app, device, size, names, object, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(upload.app_id, upload.voter, upload.app, upload.device, size, upload.names, upload.object, updated),
      env.DB.prepare("UPDATE game_file_uploads SET done = 1 WHERE id = ?").bind(upload.id),
    ]);
  } catch (failure) {
    console.log(JSON.stringify({ files: "finish-failed", id: upload.id, error: String(failure) }));
    return reply(500, { error: "not saved" });
  }
  try {
    [{ id }] = (await env.DB.prepare(`SELECT id FROM ${table} WHERE object = ?`).bind(upload.object).all()).results;
  } catch {
    // The message goes without its link.
  }
  await saveContact(env, environment === "test" ? "votes_test" : "votes", upload.voter, upload.discord);
  notifyGameFiles(env, ctx, new URL(request.url).origin, { id, appId: upload.app_id, app: upload.app, device: upload.device, size, discord: upload.discord, files: JSON.parse(upload.names) }, environment, upload.voter);
  return reply(204);
}
