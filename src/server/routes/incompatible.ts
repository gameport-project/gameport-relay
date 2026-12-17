// The games known as incompatible, and the reasons.
import type { Texts } from "../../shared/vote.ts";
import { INCOMPATIBLE_TABLES, SELECT, json, log, validId } from "../console/common.ts";
import { list, remove } from "./votes.ts";

const LANGUAGES = ["en", "fr"];
/** A title or an explanation: text in each language, written for any reader, so no semicolon and no line break. */
export function checkTexts(value, max) {
  if (value === null || typeof value !== "object") return null;
  const out = {} as Texts;
  for (const language of LANGUAGES) {
    const text = typeof value[language] === "string" ? value[language].trim() : "";
    if (!text || text.length > max || /[;\n\r<>]/.test(text)) return null;
    out[language] = text;
  }
  return out;
}

export const validReasonId = (id) => typeof id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id.length <= 40;

/** The reasons (with how many games name each) and the games on the list, for the chosen set. */
export async function listIncompatible(url, env) {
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
export function checkDevices(value) {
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
export async function setReason(message, env, _table, environment) {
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
export async function removeReason(message, env, _table, environment) {
  const tables = INCOMPATIBLE_TABLES[environment];
  if (!validReasonId(message.id)) return json(400, { error: "bad id" });
  const [used] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tables.games} WHERE reason = ?`).bind(message.id).all()).results;
  if (used.n > 0) return json(409, { error: "games still name this reason" });
  await env.DB.prepare(`DELETE FROM ${tables.reasons} WHERE id = ?`).bind(message.id).run();
  log("reason-remove", { env: environment, id: message.id });
  return json(200, { ok: true });
}

/** Adds a game to the incompatible list with one of the reasons, or changes its reason. */
export async function setIncompatible(message, env, _table, environment) {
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
export async function removeIncompatible(message, env, _table, environment) {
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
