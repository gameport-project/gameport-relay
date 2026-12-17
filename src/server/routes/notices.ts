// The messages shown on the page of a game.
import { NOTICE_TABLES, NOTICE_TONES, SELECT, json, log, validId } from "../console/common.ts";
import { list, remove } from "./votes.ts";
import { checkDevices, checkTexts, validReasonId } from "./incompatible.ts";

/** The messages shown on the page of a game, for the chosen set. Nothing to do with the compatibility list: a game with a message is neither incompatible nor flagged. */
export async function listNotices(url, env) {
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
export async function setNotice(message, env, _table, environment) {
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
export async function removeNotice(message, env, _table, environment) {
  const table = NOTICE_TABLES[environment];
  if (!validId(message.appId)) return json(400, { error: "bad appId" });
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const [row] = (await env.DB.prepare(`SELECT name FROM ${table} WHERE app_id = ? AND id = ?`).bind(message.appId, message.id).all()).results;
  if (!row) return json(404, { error: "no such message" });
  await env.DB.prepare(`DELETE FROM ${table} WHERE app_id = ? AND id = ?`).bind(message.appId, message.id).run();
  log("notice-remove", { env: environment, appId: message.appId, name: row.name, id: message.id });
  return json(200, { ok: true });
}
