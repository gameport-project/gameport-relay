// The community ports in the console: a category of its own, read from its own tables and never counted with the games.
import { json, log, validVoter } from "../console/common.ts";
import { PORT_ID } from "../api/input.ts";
import { deviceName as nameOf } from "../services/device_names.ts";

const PORT_TABLES = { prod: "port_votes", test: "port_votes_test" };
const MAX_LISTED = 500;

/** Every port someone answered about, with how the answers split: the most recently answered first. */
export async function listPorts(url, env) {
  const table = PORT_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const ports = (await env.DB.prepare(`SELECT port_id AS id, SUM(verdict = 'works') AS works, SUM(verdict = 'fails') AS fails, MAX(updated) AS last FROM ${table} GROUP BY port_id ORDER BY last DESC, id LIMIT ?`).bind(MAX_LISTED).all()).results;
  return json(200, { ports });
}

/** The answers about one port, one line per player, the most recent first. */
export async function portLines(url, env) {
  const table = PORT_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const id = url.searchParams.get("id") ?? "";
  if (!PORT_ID.test(id)) return json(400, { error: "bad port" });
  const rows = (await env.DB.prepare(`SELECT voter, verdict, version, app, device, model, codename, updated FROM ${table} WHERE port_id = ? ORDER BY updated DESC, device, model LIMIT ?`).bind(id, MAX_LISTED).all()).results;
  const lines = rows.map((row) => ({ voter: row.voter, day: row.updated, verdict: row.verdict, version: row.version ?? null, app: row.app, device: row.device, name: row.model ? nameOf(row.model, row.codename, row.device) ?? row.model : null }));
  return json(200, { id, lines });
}

/** Takes one player's answer about one port away (spam, a test). The answers of the games are not touched. */
export async function removePortVote(message, env, _table, environment) {
  if (typeof message.id !== "string" || !PORT_ID.test(message.id)) return json(400, { error: "bad port" });
  if (!validVoter(message.voter)) return json(400, { error: "bad voter" });
  const table = PORT_TABLES[environment];
  const [row] = (await env.DB.prepare(`SELECT verdict FROM ${table} WHERE port_id = ? AND voter = ?`).bind(message.id, message.voter).all()).results;
  if (!row) return json(404, { error: "no such vote" });
  await env.DB.prepare(`DELETE FROM ${table} WHERE port_id = ? AND voter = ?`).bind(message.id, message.voter).run();
  log("port-remove", { env: environment, port: message.id, voter: message.voter });
  return json(200, { ok: true });
}
