// The engines of all the games of a set, for the filter of the list.
import { TABLES, json } from "../console/common.ts";
import { enginesOf } from "../db/engines.ts";

/** For each game, the engine and the version its page shows. */
export async function listEngines(url, env) {
  const table = TABLES[url.searchParams.get("env")];
  if (!table) return json(400, { error: "bad env" });
  const games = {};
  for (const { appId, name, version, current } of await enginesOf(env, table)) if (current) games[appId] = { name, version };
  return json(200, { games });
}
