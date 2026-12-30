// What players say of the community ports: received, and told back. A set apart from the games: its own tables, its own routes, keyed by the id of the port.
import { MAX_BODY_BYTES, validatePortVote, voterHash } from "./input.ts";
import { deviceName as nameOf } from "../services/device_names.ts";
import { reply } from "./reply.ts";

/** How many lines the page of a port lists at most. */
export const MAX_PORT_LINES = 100;

/** Keeps a player's answer about a port. One current line for each port and player, under the same short hash and the same limit per address as the votes. */
export async function portVote(request, env, table) {
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `ports:${request.headers.get("CF-Connecting-IP") ?? "unknown"}` });
    if (!success) return reply(429, { error: "too many votes" });
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply(413, { error: "too large" });
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return reply(400, { error: "not json" });
  }
  const { vote, error } = validatePortVote(message);
  if (error) return reply(400, { error });
  const voter = await voterHash(vote.voter, env.VOTER_SALT);
  const today = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare(`INSERT OR REPLACE INTO ${table} (port_id, voter, verdict, version, app, device, model, codename, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(vote.port, voter, vote.verdict, vote.version ?? null, vote.app, vote.device, vote.model ?? null, vote.codename ?? null, today).run();
  } catch {
    // What the database said stays here: the app only learns that it was not saved, and sends again later.
    return reply(500, { error: "not saved" });
  }
  return reply(204);
}

/** What the page of a port shows: how many say it works or not, and one line for each device model, answer and version of the port, the most recent first. Nothing about any player. */
export async function portReports(env, table, port) {
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT device, COALESCE(model, '') AS model, MAX(codename) AS codename, verdict, COALESCE(version, '') AS version, COUNT(*) AS n, MAX(updated) AS day FROM ${table} WHERE port_id = ? GROUP BY device, COALESCE(model, ''), verdict, COALESCE(version, '') ORDER BY day DESC, n DESC, device, model, version`).bind(port).all()).results;
  } catch {
    return reply(500, { error: "not read" });
  }
  const total = (verdict) => rows.reduce((sum, row) => sum + (row.verdict === verdict ? row.n : 0), 0);
  const reports = rows.slice(0, MAX_PORT_LINES).map((row) => {
    const name = row.model ? nameOf(row.model, row.codename, row.device) : null;
    return { device: row.device, ...(row.model ? { model: row.model } : {}), ...(name ? { name } : {}), verdict: row.verdict, ...(row.version ? { version: row.version } : {}), n: row.n, day: row.day };
  });
  return reply(200, { v: 1, port, works: total("works"), fails: total("fails"), reports }, { "cache-control": "public, max-age=60" });
}
