// What the console shows of the runs where Valve's own Steam client did not connect.
import { OFFICIAL_CLIENT_TABLES } from "../api/official-client.ts";
import { json } from "../console/common.ts";

/** The days the console looks back on, and the lines it is given at most. */
const DAYS = 7;
const MAX_LINES = 200;

/** The counts of the last days, by day, build, game and reason: how many devices said it, and on which versions and kinds of device. Nothing about any player. */
export async function listOfficialClient(url, env) {
  const table = OFFICIAL_CLIENT_TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const from = new Date(Date.now() - (DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  let failures = [];
  try {
    failures = (await env.DB.prepare(`SELECT day, build, app_id AS appId, reason, result, COUNT(*) AS n, GROUP_CONCAT(DISTINCT app) AS apps, GROUP_CONCAT(DISTINCT COALESCE(model, device)) AS devices FROM ${table} WHERE day >= ? GROUP BY day, build, app_id, reason, result ORDER BY day DESC, n DESC, app_id LIMIT ${MAX_LINES}`).bind(from).all()).results;
  } catch (error) {
    // A database that did not run migration 0048 has no such table: nothing to show.
    if (!/no such table/i.test(String((error as any)?.message))) throw error;
  }
  return json(200, { days: DAYS, failures });
}
